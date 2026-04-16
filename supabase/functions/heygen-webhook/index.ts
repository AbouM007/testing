import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  // HeyGen sends an OPTIONS preflight to validate the webhook URL
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // KIE Grok callbacks encode projectId and part in the URL query params
    const reqUrl = new URL(req.url);
    const qProjectId = reqUrl.searchParams.get("projectId");
    const qPart = reqUrl.searchParams.get("part"); // "0" = single Grok, "1"/"2" = split parts
    const isKiePath = !!qProjectId;

    const body = await req.json();
    console.log("[HeyGen-Webhook] Received:", JSON.stringify(body).substring(0, 800));

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // ── Determine projectId and part ─────────────────────
    let projectId: string;
    let part: number | null = null;

    if (isKiePath) {
      projectId = qProjectId!;
      part = qPart !== null ? parseInt(qPart, 10) : 0;
    } else {
      // Legacy HeyGen path — projectId from event_data.callback_id
      const eventData = body.event_data || body.data || body;
      projectId = eventData.callback_id;
      if (!projectId) {
        console.warn("[HeyGen-Webhook] No callback_id (projectId) in payload");
        return json({ received: true });
      }
    }

    // ── Load project ──────────────────────────────────────
    const { data: project } = await sb
      .from("projects")
      .select("status, text_content, generated_images, user_id, name")
      .eq("id", projectId)
      .single();

    if (!project) {
      console.warn(`[HeyGen-Webhook] Project ${projectId} not found`);
      return json({ received: true });
    }

    if (project.status === "done") {
      console.log(`[HeyGen-Webhook] Project ${projectId} already done, skipping`);
      return json({ received: true });
    }
    // NOTE: We intentionally do NOT skip "failed" projects — a late success should still override.

    // ── Parse success/fail and video URL ─────────────────
    let isSuccess: boolean;
    let isFail: boolean;
    let videoUrl: string | null = null;

    if (isKiePath) {
      // KIE Grok callback shape: { data: { state, resultJson, taskId } }
      const kieData = body.data || body;
      const kieState = kieData?.state;
      isSuccess = kieState === "success";
      isFail = kieState === "fail" || kieState === "failed" || kieState === "error";

      if (isSuccess && kieData.resultJson) {
        try {
          const parsed = typeof kieData.resultJson === "string"
            ? JSON.parse(kieData.resultJson)
            : kieData.resultJson;
          videoUrl = parsed?.resultUrls?.[0] ?? kieData.resultUrl ?? null;
        } catch {
          console.warn("[HeyGen-Webhook] KIE resultJson parse error");
        }
      }
    } else {
      // Legacy HeyGen format (Video Agent + Studio API v2)
      const eventType = body.event_type;
      const eventData = body.event_data || body.data || body;
      isSuccess = eventType === "video_agent.success"
        || eventType === "avatar_video.success"
        || eventData.status === "completed";
      isFail = eventType === "video_agent.fail"
        || eventType === "avatar_video.fail"
        || eventData.status === "failed"
        || eventData.status === "error";
      videoUrl = eventData.url || eventData.video_url;
    }

    // ════════════════════════════════════════════════════
    // SUCCESS PATH
    // ════════════════════════════════════════════════════
    if (isSuccess && videoUrl) {

      // ── Path A: HeyGen legacy OR single Grok (part=0) ──
      if (!isKiePath || part === 0) {
        console.log(`[HeyGen-Webhook] Video completed for project ${projectId}, URL: ${videoUrl.substring(0, 100)}...`);

        // Check if this project has a Darijat VO that needs to be swapped in
        const textContent = (project.text_content || {}) as any;
        const darijatVoUrl = textContent?.hg_pipeline?.voiceAudioUrl;

        let finalUrl = videoUrl;
        try {
          const videoResp = await fetch(videoUrl);
          if (videoResp.ok) {
            const videoBlob = await videoResp.blob();
            const storagePath = darijatVoUrl
              ? `video-ads/${projectId}/heygen-original.mp4`
              : `video-ads/${projectId}/heygen-final.mp4`;
            await sb.storage.from("landing-images").upload(storagePath, videoBlob, {
              contentType: "video/mp4",
              upsert: true,
            });
            const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
            finalUrl = urlData.publicUrl;
            console.log(`[HeyGen-Webhook] Video stored at: ${finalUrl}`);
          } else {
            console.warn(`[HeyGen-Webhook] Failed to download video [${videoResp.status}]`);
          }
        } catch (dlErr) {
          console.warn("[HeyGen-Webhook] Failed to store video, using direct URL:", dlErr);
        }

        // ── Darijat audio swap post-processing ──
        if (darijatVoUrl) {
          console.log(`[HeyGen-Webhook] Darijat VO detected, triggering audio swap for project ${projectId}`);
          console.log(`[HeyGen-Webhook] Video: ${finalUrl}`);
          console.log(`[HeyGen-Webhook] Audio: ${darijatVoUrl}`);

          try {
            // Download both video and audio
            const [videoResp2, audioResp] = await Promise.all([
              fetch(finalUrl),
              fetch(darijatVoUrl),
            ]);

            if (!videoResp2.ok || !audioResp.ok) {
              throw new Error(`Download failed: video=${videoResp2.status}, audio=${audioResp.status}`);
            }

            const videoBytes = new Uint8Array(await videoResp2.arrayBuffer());
            const audioBytes = new Uint8Array(await audioResp.arrayBuffer());

            console.log(`[HeyGen-Webhook] Downloaded video (${videoBytes.length} bytes) and audio (${audioBytes.length} bytes)`);

            // Use ffmpeg via a temporary edge function call or process inline
            // Since edge functions don't have ffmpeg, we'll use the merge-video-scenes function
            // which has ffmpeg capabilities, or we use a simpler approach:
            // Upload both files and trigger a dedicated audio-swap function
            
            // For now, store original + VO URL and trigger merge-video-scenes with audio swap mode
            const SUPABASE_URL2 = Deno.env.get("SUPABASE_URL")!;
            const SUPABASE_SERVICE_ROLE_KEY2 = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

            const swapResp = await fetch(`${SUPABASE_URL2}/functions/v1/merge-video-scenes`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY2}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                projectId,
                mode: "audio_swap",
                videoUrl: finalUrl,
                audioUrl: darijatVoUrl,
              }),
            });

            const swapRespText = await swapResp.text();
            console.log(`[HeyGen-Webhook] Audio swap trigger [${swapResp.status}]: ${swapRespText.substring(0, 300)}`);

            if (swapResp.ok) {
              console.log(`[HeyGen-Webhook] Audio swap triggered for ${projectId}, project will be finalized by merge function`);
              return json({ received: true, audioSwapTriggered: true });
            } else {
              console.warn(`[HeyGen-Webhook] Audio swap failed, finalizing with original audio`);
              // Fall through to normal finalization
            }
          } catch (swapErr) {
            console.warn(`[HeyGen-Webhook] Audio swap error, finalizing with original audio:`, swapErr);
            // Fall through to normal finalization with original audio
          }
        }

        const images = (project.generated_images as any[]) || [];
        if (images[0]) {
          images[0].videoUrl = finalUrl;
        } else {
          images.push({ url: "", videoUrl: finalUrl, type: "video_scene", sceneIndex: 0 });
        }

        const { error: updateError } = await sb.from("projects").update({
          status: "done",
          generated_images: images,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        if (updateError) {
          console.error(`[HeyGen-Webhook] DB update FAILED for project ${projectId}:`, updateError);
        } else {
          console.log(`[HeyGen-Webhook] Project ${projectId} finalized as DONE`);

          // ── Project ready email trigger ──
          try {
            if (project.user_id) {
              const { data: ownerProfile } = await sb.from("profiles").select("email").eq("id", project.user_id).single();
              if (ownerProfile?.email) {
                const SU = Deno.env.get("SUPABASE_URL");
                const SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
                const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
                if (SU && SK) {
                  const er = await fetch(`${SU}/functions/v1/send-transactional-email`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${SK}`, apikey: AK, "Content-Type": "application/json" },
                    body: JSON.stringify({
                      templateName: "project-ready",
                      recipientEmail: ownerProfile.email,
                      idempotencyKey: `project-ready-${projectId}`,
                      templateData: { projectName: project.name || "Your project", projectId },
                    }),
                  });
                  if (!er.ok) { const t = await er.text().catch(() => ""); console.error("Project ready email error:", er.status, t); }
                }
              }
            }
          } catch (emailErr) { console.error("Project ready email failed:", emailErr); }
        }

      // ── Path B: Grok split part (part=1 or part=2) ─────
      } else if (isKiePath && (part === 1 || part === 2)) {
        console.log(`[HeyGen-Webhook] Grok part ${part} ready for project ${projectId}`);

        // Download and store the arriving part
        const partStoragePath = `video-ads/${projectId}/grok-part${part}.mp4`;
        let storedPartUrl = videoUrl;
        try {
          const videoResp = await fetch(videoUrl);
          if (videoResp.ok) {
            const videoBlob = await videoResp.blob();
            await sb.storage.from("landing-images").upload(partStoragePath, videoBlob, {
              contentType: "video/mp4",
              upsert: true,
            });
            const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(partStoragePath);
            storedPartUrl = urlData.publicUrl;
            console.log(`[HeyGen-Webhook] Part ${part} stored at: ${storedPartUrl}`);
          } else {
            console.warn(`[HeyGen-Webhook] Part ${part} download failed [${videoResp.status}], using direct URL`);
          }
        } catch (dlErr) {
          console.warn(`[HeyGen-Webhook] Part ${part} storage failed, using direct URL:`, dlErr);
        }

        // Re-read project from DB (fresh, to avoid race condition if both parts arrive together)
        const { data: freshProject } = await sb
          .from("projects")
          .select("text_content")
          .eq("id", projectId)
          .single();

        const textContent = ((freshProject?.text_content || project.text_content) || {}) as any;
        const hgPipeline = textContent.hg_pipeline || {};

        const partKey = part === 1 ? "grok_part1_url" : "grok_part2_url";
        hgPipeline[partKey] = storedPartUrl;
        textContent.hg_pipeline = hgPipeline;

        await sb.from("projects").update({
          text_content: textContent,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        // Check if both parts are now ready → trigger merge
        const part1Url = hgPipeline.grok_part1_url;
        const part2Url = hgPipeline.grok_part2_url;

        if (part1Url && part2Url) {
          console.log(`[HeyGen-Webhook] Both Grok parts ready for ${projectId}, triggering merge`);
          fetch(`${SUPABASE_URL}/functions/v1/merge-video-scenes`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              projectId,
              videoUrls: [part1Url, part2Url],
            }),
          }).catch(err => console.error("[HeyGen-Webhook] Merge trigger failed:", err));
        } else {
          console.log(`[HeyGen-Webhook] Part ${part} stored, waiting for other part`);
        }
      }

    // ════════════════════════════════════════════════════
    // FAILURE PATH
    // ════════════════════════════════════════════════════
    } else if (isFail) {
      const isKieFail = isKiePath;
      const kieData = body.data || body;
      const eventData = body.event_data || body.data || body;
      const failMsg = isKieFail
        ? (kieData?.errorMsg || kieData?.message || `Grok video generation failed (part ${part ?? 0})`)
        : (eventData.msg || eventData.message || "HeyGen video generation failed");

      console.error(`[HeyGen-Webhook] Video failed for project ${projectId}: ${failMsg}`);

      const vl = (project.text_content as any)?.intake_inputs?.videoLength ?? 15;
      const refundAmount = vl >= 45 ? 40 : vl >= 30 ? 30 : 15;

      await sb.rpc("add_credits", {
        p_user_id: project.user_id,
        p_amount: refundAmount,
        p_type: "refund",
        p_description: `Video ad failed — refund (${refundAmount} credits)`,
      });

      const textContent = (project.text_content || {}) as any;
      textContent.failureReason = `${isKieFail ? "Grok" : "HeyGen"}: ${failMsg}. Credits have been refunded.`;
      await sb.from("projects").update({ status: "failed", text_content: textContent }).eq("id", projectId);
      await sb.from("generation_failures").insert({
        project_id: projectId,
        user_id: project.user_id,
        error_summary: `${isKieFail ? "Grok" : "HeyGen"} webhook: ${failMsg}`,
      });

      console.log(`[HeyGen-Webhook] Project ${projectId} marked as FAILED, ${refundAmount} credits refunded`);
    } else {
      console.log(`[HeyGen-Webhook] Unhandled event for project ${projectId}, part=${part ?? "n/a"}, isKie=${isKiePath}`);
    }

    return json({ received: true });
  } catch (err) {
    console.error("[HeyGen-Webhook] Error:", err);
    return json({ error: "Webhook processing failed" }, 500);
  }
});
