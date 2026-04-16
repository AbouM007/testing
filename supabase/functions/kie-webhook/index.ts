import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const MAX_VIDEO_RETRIES = 5;

// Dynamic refund: look up video length from project to determine 15 or 25 credits
function getRefundCredits(videoLength: number): number {
  if (videoLength >= 30) return 20;
  if (videoLength >= 20) return 15;
  return 10;
}

async function downloadAndStoreVideo(videoUrl: string, storagePath: string, sb: any): Promise<string> {
  const resp = await fetch(videoUrl);
  if (!resp.ok) throw new Error(`Failed to download video: ${resp.status}`);
  const buffer = await resp.arrayBuffer();
  await sb.storage.from("landing-images").upload(storagePath, new Uint8Array(buffer), { contentType: "video/mp4", upsert: true });
  const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
  return urlData.publicUrl;
}

function extractVideoUrl(payload: any): string | null {
  // VEO 3.1 format: data.info.resultUrls or data.info.result_urls
  const info = payload?.data?.info;
  if (info) {
    const veoUrl = info?.resultUrls?.[0] || info?.result_urls?.[0];
    if (veoUrl) return veoUrl;
  }

  const resultJsonStr = payload?.data?.resultJson || payload?.resultJson;
  if (resultJsonStr) {
    try {
      const resultJson = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
      const url = resultJson?.resultUrls?.[0] || resultJson?.url || resultJson?.video_url || null;
      if (url) return url;
    } catch (e) {
      console.error("Failed to parse resultJson:", e);
    }
  }
  return payload?.data?.resultUrl || payload?.data?.videoUrl || payload?.data?.url || null;
}

function getRetryFunctionName(project: any, pipeline: Record<string, any>): string {
  const model = pipeline?.pipelineModel;
  if (model === "seedance") return "generate-seedance-scene";
  if (model === "grok_ugc_v2") return "generate-ugc-v2-ad";
  if (model === "grok_hg" || model === "infinitalk_hg" || model === "kling_hg") return "generate-hg-video-ad";
  return "generate-veo-video";
}


serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const payload = await req.json();
    console.log(`kie-webhook received:`, JSON.stringify(payload).substring(0, 500));

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId");
    const sceneIndex = parseInt(url.searchParams.get("sceneIndex") || "0", 10);
    const totalScenes = parseInt(url.searchParams.get("totalScenes") || "1", 10);

    if (!projectId) {
      console.error("kie-webhook: missing projectId");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    let state = payload?.data?.state || payload?.state;
    const taskId = payload?.data?.taskId || payload?.taskId || "unknown";

    // VEO 3.1 sends no state field — detect success by checking for result URLs + code 200
    if (!state && payload?.code === 200 && (payload?.data?.info?.resultUrls?.length || payload?.data?.info?.result_urls?.length)) {
      state = "success";
      console.log(`kie-webhook: VEO 3.1 format detected — treating as success`);
    }

    console.log(`kie-webhook: project=${projectId}, scene=${sceneIndex}/${totalScenes}, state=${state}, task=${taskId}`);

    // ─── FAILURE — RETRY LOGIC ───
    if (state === "fail" || state === "failed" || state === "error") {
      const failMsg = payload?.data?.failMsg || payload?.data?.errorMsg || payload?.error || "unknown error";
      console.error(`kie-webhook: task ${taskId} failed for project ${projectId} scene ${sceneIndex}: ${failMsg}`);

      const { data: proj } = await sb.from("projects").select("user_id, text_content, status, generated_images, generation_flow").eq("id", projectId).single();
      
      // Already failed by another scene — skip
      if (proj?.status === "failed") {
        console.log(`kie-webhook: project ${projectId} already failed, skipping`);
        return new Response(JSON.stringify({ ok: true, status: "already_failed" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const textContent = (proj?.text_content || {}) as Record<string, any>;
      const pipeline = textContent.pipeline || {};
      const retries = pipeline.retries || {};
      const sceneKey = String(sceneIndex);
      const currentRetryCount = retries[sceneKey] || 0;

      console.log(`kie-webhook: scene ${sceneIndex} retry count: ${currentRetryCount}/${MAX_VIDEO_RETRIES}`);

      if (currentRetryCount < MAX_VIDEO_RETRIES) {
        // ── INCREMENT RETRY COUNT AND RE-FIRE THE VIDEO JOB ──
        retries[sceneKey] = currentRetryCount + 1;
        pipeline.retries = retries;
        textContent.pipeline = pipeline;

        await sb.from("projects").update({
          text_content: textContent,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        // Get scene config to re-fire the job
        const sceneConfigs = pipeline.sceneConfigs || [];
        const sceneConfig = sceneConfigs[sceneIndex];
        const images = (proj?.generated_images as any[]) || [];
        const sceneImage = images[sceneIndex];
        
        // The reference image is the first frame URL stored in generated_images
        const referenceImageUrl = sceneImage?.url || null;
        const prompt = sceneConfig?.prompt || "";
        const aspectRatio = pipeline.aspectRatio || "9:16";
        const durationSeconds = sceneConfig?.durationSeconds || 15;
        const voiceAudioUrl = pipeline.voiceAudioUrl || null;

        const retryFunctionName = getRetryFunctionName(proj, pipeline);
        console.log(`kie-webhook: retrying scene ${sceneIndex} via ${retryFunctionName} (attempt ${currentRetryCount + 1}/${MAX_VIDEO_RETRIES}) for project ${projectId}`);

        // Fire the video generation job again
        const retryFunctionUrl = `${supabaseUrl}/functions/v1/${retryFunctionName}`;
        // @ts-ignore EdgeRuntime is available in Supabase edge runtime
        (globalThis as any).EdgeRuntime.waitUntil(
          fetch(retryFunctionUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
            body: JSON.stringify({
              projectId,
              prompt,
              aspectRatio,
              durationSeconds,
              referenceImageUrl,
              voiceAudioUrl,
              sceneIndex,
              totalScenes,
            }),
          }).then(async (r) => {
            const t = await r.text();
            console.log(`kie-webhook retry fire [${r.status}]: ${t.substring(0, 200)}`);
          }).catch((err) => {
            console.error(`kie-webhook retry fire failed:`, err);
          })
        );

        return new Response(JSON.stringify({ ok: true, status: "retrying", attempt: currentRetryCount + 1, maxRetries: MAX_VIDEO_RETRIES }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // ── ALL RETRIES EXHAUSTED — FAIL THE PROJECT ──
      console.error(`kie-webhook: scene ${sceneIndex} failed after ${MAX_VIDEO_RETRIES} retries for project ${projectId}`);

      const videoLength = (textContent as any)?.intake_inputs?.videoLength || 15;
      const refundAmount = getRefundCredits(videoLength);
      
      if (proj?.user_id) {
        await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video ad generation failed after ${MAX_VIDEO_RETRIES} retries — refund (${refundAmount} credits)` });
      }
      
      const isOverload = /heavy load|overload|not responding|rate limit|too many/i.test(failMsg);
      const userFriendlyError = isOverload
        ? "Video servers are currently overloaded. Please try again in a few minutes."
        : "Video generation failed after multiple attempts. Please try again.";
      textContent.failureReason = userFriendlyError;
      
      await sb.from("projects").update({ status: "failed", text_content: textContent, updated_at: new Date().toISOString() }).eq("id", projectId);
      await sb.from("generation_failures").insert({
        project_id: projectId,
        user_id: proj?.user_id || "",
        error_summary: `Kie.ai Sora2 failed after ${MAX_VIDEO_RETRIES} retries (scene ${sceneIndex + 1}/${totalScenes}): ${failMsg}`,
      });

      return new Response(JSON.stringify({ ok: true, status: "failed_permanently" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── SUCCESS ───
    if (state === "success" || state === "completed") {
      const videoUrl = extractVideoUrl(payload);

      if (!videoUrl) {
        console.error(`kie-webhook: no video URL in success payload for project ${projectId} scene ${sceneIndex}`);
        // Treat missing URL as a failure — trigger retry
      const { data: proj } = await sb.from("projects").select("user_id, text_content, status, generated_images, generation_flow").eq("id", projectId).single();
        if (proj?.status === "failed") {
          return new Response(JSON.stringify({ ok: false, error: "no video URL, project already failed" }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const textContent = (proj?.text_content || {}) as Record<string, any>;
        const pipeline = textContent.pipeline || {};
        const retries = pipeline.retries || {};
        const sceneKey = String(sceneIndex);
        const currentRetryCount = retries[sceneKey] || 0;

        if (currentRetryCount < MAX_VIDEO_RETRIES) {
          retries[sceneKey] = currentRetryCount + 1;
          pipeline.retries = retries;
          textContent.pipeline = pipeline;
          await sb.from("projects").update({ text_content: textContent, updated_at: new Date().toISOString() }).eq("id", projectId);

          const sceneConfigs = pipeline.sceneConfigs || [];
          const sceneConfig = sceneConfigs[sceneIndex];
          const images = (proj?.generated_images as any[]) || [];
          const sceneImage = images[sceneIndex];

          const retryFunctionName = getRetryFunctionName(proj, pipeline);
          console.log(`kie-webhook: no video URL, retrying scene ${sceneIndex} via ${retryFunctionName} (attempt ${currentRetryCount + 1}/${MAX_VIDEO_RETRIES})`);
          // @ts-ignore EdgeRuntime is available in Supabase edge runtime
          (globalThis as any).EdgeRuntime.waitUntil(
            fetch(`${supabaseUrl}/functions/v1/${retryFunctionName}`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
              body: JSON.stringify({
                projectId,
                prompt: sceneConfig?.prompt || "",
                aspectRatio: pipeline.aspectRatio || "9:16",
                durationSeconds: sceneConfig?.durationSeconds || 15,
                referenceImageUrl: sceneImage?.url || null,
                voiceAudioUrl: pipeline.voiceAudioUrl || null,
                sceneIndex,
                totalScenes,
              }),
            }).catch((err) => console.error(`Retry fire failed:`, err))
          );
          return new Response(JSON.stringify({ ok: true, status: "retrying_no_url" }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Exhausted retries for missing URL case
        const videoLength = (textContent as any)?.intake_inputs?.videoLength || 15;
        const refundAmount = getRefundCredits(videoLength);
        if (proj?.user_id) {
          await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video generation succeeded but no URL found after ${MAX_VIDEO_RETRIES} retries — refund (${refundAmount} credits)` });
        }
        await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", projectId);
        return new Response(JSON.stringify({ ok: false, error: "no video URL after retries" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`kie-webhook: task ${taskId} succeeded, scene ${sceneIndex}, video URL: ${videoUrl.substring(0, 100)}...`);

      // Download and store in Supabase storage
      const storagePath = totalScenes > 1
        ? `video-ads/${projectId}/video-scene-${sceneIndex}.mp4`
        : `video-ads/${projectId}/video-final.mp4`;
      const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);
      console.log(`Video stored: ${publicVideoUrl}`);

      if (totalScenes > 1) {
        // ── Atomic update: set this scene's videoUrl in the DB and get back
        // the total number of completed scenes.  This avoids the race condition
        // where concurrent callbacks overwrite each other's writes.
        const { data: completedCount, error: rpcErr } = await sb.rpc("update_scene_video_url", {
          p_project_id: projectId,
          p_scene_index: sceneIndex,
          p_video_url: publicVideoUrl,
        });

        if (rpcErr) {
          // Fallback to legacy read-modify-write if the RPC is not yet deployed
          console.warn(`kie-webhook: update_scene_video_url RPC failed (${rpcErr.message}), falling back to read-modify-write`);
          const { data: proj2 } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
          const imgs2 = (proj2?.generated_images as any[]) || [];
          if (imgs2[sceneIndex]) { imgs2[sceneIndex].videoUrl = publicVideoUrl; imgs2[sceneIndex].lipSyncStatus = "not_needed"; }
          await sb.from("projects").update({ generated_images: imgs2, updated_at: new Date().toISOString() }).eq("id", projectId);
        }

        const completedScenes = typeof completedCount === "number" ? completedCount : 0;
        console.log(`Scene ${sceneIndex + 1}/${totalScenes} complete. Total completed: ${completedScenes}/${totalScenes}`);

        // Log cost for this clip
        await sb.from("generation_costs").insert({
          project_id: projectId,
          model: "grok-imagine/image-to-video",
          call_type: "kie_grok_video",
          block_index: sceneIndex,
          cost_usd: 0.15,
        });

        // If all scenes are done, trigger server-side merge
        if (completedScenes >= totalScenes) {
          console.log(`All ${totalScenes} scenes complete for project ${projectId}. Triggering merge...`);

          await sb.from("projects").update({
            status: "merging",
            updated_at: new Date().toISOString(),
          }).eq("id", projectId);

          const mergeUrl = `${supabaseUrl}/functions/v1/merge-video-scenes`;
          // @ts-ignore EdgeRuntime is available in Supabase edge runtime
          (globalThis as any).EdgeRuntime.waitUntil(
            fetch(mergeUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
              body: JSON.stringify({ projectId }),
            }).then(async (r) => {
              const t = await r.text();
              console.log(`merge-video-scenes [${r.status}]: ${t.substring(0, 200)}`);
            }).catch(async (err) => {
              console.error("Merge trigger failed, marking ready anyway:", err);
              await sb.from("projects").update({ status: "ready", updated_at: new Date().toISOString() }).eq("id", projectId);
            })
          );

          console.log(`Project ${projectId}: merge triggered (${totalScenes} scenes)`);
        }
      } else {
        // Single scene — no merge needed
        const { data: proj } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
        const images = (proj?.generated_images as any[]) || [];
        const textContent = (proj?.text_content || {}) as Record<string, any>;

        if (images.length > 0) {
          images[0].videoUrl = publicVideoUrl;
          images[0].lipSyncStatus = "not_needed";
        }

        await sb.from("projects").update({
          status: "ready",
          generated_images: images,
          text_content: textContent,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        console.log(`Project ${projectId} finalized as READY`);

        // Send project-ready email
        try {
          const { data: projOwner } = await sb.from("projects").select("name, user_id").eq("id", projectId).single();
          if (projOwner?.user_id) {
            const { data: ownerProfile } = await sb.from("profiles").select("email").eq("id", projOwner.user_id).single();
            if (ownerProfile?.email) {
              const SU = Deno.env.get("SUPABASE_URL")!;
              const SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
              const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
              const er = await fetch(`${SU}/functions/v1/send-transactional-email`, {
                method: "POST",
                headers: { Authorization: `Bearer ${SK}`, apikey: AK, "Content-Type": "application/json" },
                body: JSON.stringify({ templateName: "project-ready", recipientEmail: ownerProfile.email, idempotencyKey: `project-ready-${projectId}`, templateData: { projectName: projOwner.name || "Your project", projectId } }),
              });
              if (!er.ok) { const t = await er.text().catch(() => ""); console.error("Project ready email error:", er.status, t); }
            }
          }
        } catch (emailErr) { console.error("Failed to send project-ready email:", emailErr); }
      }

      return new Response(JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── UNKNOWN STATE (e.g. "processing") — just acknowledge ───
    console.log(`kie-webhook: task ${taskId} state="${state}" — acknowledged (waiting for final state)`);
    return new Response(JSON.stringify({ ok: true, state }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("kie-webhook error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
