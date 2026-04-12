import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function getRefundCredits(videoLength: number): number {
  return videoLength >= 30 ? 25 : 15;
}
const FAL_BASE = "https://queue.fal.run";
const LIPSYNC_MODEL = "fal-ai/sync-lipsync/v2";

// ─── Helpers ───

async function downloadAndStoreVideo(videoUrl: string, storagePath: string, sb: any): Promise<string> {
  const resp = await fetch(videoUrl);
  if (!resp.ok) throw new Error(`Failed to download video: ${resp.status}`);
  const buffer = await resp.arrayBuffer();
  await sb.storage.from("landing-images").upload(storagePath, new Uint8Array(buffer), { contentType: "video/mp4", upsert: true });
  const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
  return urlData.publicUrl;
}

async function finalizeProject(sb: any, projectId: string, supabaseUrl?: string, supabaseServiceKey?: string): Promise<void> {
  const { data: proj } = await sb.from("projects").select("generated_images, user_id").eq("id", projectId).single();
  const images = (proj?.generated_images as any[]) || [];
  const validImages = images.filter((img: any) => img?.videoUrl);

  if (validImages.length === 0) {
    if (proj?.user_id) {
      // Look up video length from project text_content for dynamic refund
      const { data: projFull } = await sb.from("projects").select("text_content").eq("id", projectId).single();
      const videoLength = (projFull?.text_content as any)?.intake_inputs?.videoLength || 15;
      const refundAmount = getRefundCredits(videoLength);
      await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video ad generation failed — refund (${refundAmount} credits)` });
    }
    await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", projectId);
    await sb.from("generation_failures").insert({ project_id: projectId, user_id: proj?.user_id || "", error_summary: "All video scenes failed during pipeline generation" });
    console.log(`Project ${projectId} finalized as FAILED`);
  } else {
    await sb.from("projects").update({ status: "ready", generated_images: validImages, updated_at: new Date().toISOString() }).eq("id", projectId);
    console.log(`Project ${projectId} finalized as READY (${validImages.length} scenes)`);

    // ── Project ready email trigger ──
    try {
      const { data: projOwner } = await sb.from("projects").select("name, user_id").eq("id", projectId).single();
      if (projOwner?.user_id) {
        const { data: ownerProfile } = await sb.from("profiles").select("email").eq("id", projOwner.user_id).single();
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
                templateData: { projectName: projOwner.name || "Your project", projectId },
              }),
            });
            if (!er.ok) { const t = await er.text().catch(() => ""); console.error("Project ready email error:", er.status, t); }
          }
        }
      }
    } catch (emailErr) { console.error("Project ready email failed:", emailErr); }

    // Trigger server-side merge
    if (validImages.length > 1 && supabaseUrl && supabaseServiceKey) {
      const mergeUrl = `${supabaseUrl}/functions/v1/merge-video-scenes`;
      console.log(`Triggering server-side merge for ${validImages.length} scenes`);
      fetch(mergeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
        body: JSON.stringify({ projectId }),
      }).then(async (resp) => {
        const text = await resp.text();
        console.log(`Merge response [${resp.status}]: ${text.substring(0, 200)}`);
      }).catch((err) => console.error("Server-side merge trigger failed:", err));
    }
  }
}

// ─── Fire next scene ───

async function fireNextScene(
  sb: any, supabaseUrl: string, supabaseServiceKey: string,
  projectId: string, nextSceneIndex: number, totalScenes: number,
  pipelineModel?: string,
): Promise<void> {
  const { data: proj } = await sb.from("projects").select("text_content").eq("id", projectId).single();
  const pipelineConfig = (proj?.text_content as any)?.pipeline;
  const nextSceneConfig = pipelineConfig?.sceneConfigs?.[nextSceneIndex];

  if (!nextSceneConfig) {
    console.log(`No config for scene ${nextSceneIndex}, finalizing`);
    await finalizeProject(sb, projectId, supabaseUrl, supabaseServiceKey);
    return;
  }

  const sceneVoiceover = pipelineConfig?.sceneVoiceovers?.[nextSceneIndex];
  const sceneDuration = nextSceneConfig?.durationSeconds || 5;
  const sceneType = nextSceneConfig?.sceneType || "aroll";
  const isOvi = (pipelineModel || pipelineConfig?.pipelineModel) === "ovi";
  const isWan = !isOvi;

  const sceneImageUrls = pipelineConfig?.sceneImageUrls as (string | null)[] | undefined;
  // B-roll: use product image (from sceneImageUrls or the main product image) for realistic image-to-video
  // A-roll: use presenter reference image
  const sceneImageUrl = sceneType === "broll"
    ? (sceneImageUrls?.[nextSceneIndex] || pipelineConfig?.productImageUrl || pipelineConfig?.referenceImageUrl || undefined)
    : (sceneImageUrls?.[nextSceneIndex] || pipelineConfig?.referenceImageUrl || undefined);

  const functionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
  console.log(`Pipeline: firing scene ${nextSceneIndex + 1}/${totalScenes} (${sceneType}, ${sceneDuration}s, image=${!!sceneImageUrl}, model=${isOvi ? "ovi" : "wan"})`);

  try {
    const bodyPayload: Record<string, any> = {
      projectId,
      sceneIndex: nextSceneIndex,
      prompt: nextSceneConfig.prompt,
      aspectRatio: pipelineConfig.aspectRatio || "9:16",
      durationSeconds: sceneDuration,
      imageUrl: sceneImageUrl,
      sceneType,
      pipelineModel: isOvi ? "ovi" : "wan",
      pipeline: true,
      totalScenes,
    };

    if (isOvi) {
      // OVI: pass narration text for speech embedding, no audioUrl
      bodyPayload.narrationText = nextSceneConfig.narration || undefined;
    } else {
      // Wan: pass audioUrl for ALL scenes (A-roll for lip-sync, B-roll for audio overlay)
      bodyPayload.audioUrl = sceneVoiceover?.url || undefined;
    }

    const resp = await fetch(functionUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
      body: JSON.stringify(bodyPayload),
    });
    const text = await resp.text();
    console.log(`Scene ${nextSceneIndex} fire response: ${text.substring(0, 200)}`);
  } catch (err) {
    console.error(`Failed to fire scene ${nextSceneIndex}:`, err);
  }
}

// ─── Submit lip-sync job ───

async function submitLipsyncJob(
  videoUrl: string, audioUrl: string, falKey: string, webhookUrl: string,
): Promise<string | null> {
  try {
    console.log(`Submitting lip-sync: video=${videoUrl.substring(0, 60)}... audio=${audioUrl.substring(0, 60)}...`);
    const resp = await fetch(`${FAL_BASE}/${LIPSYNC_MODEL}?fal_webhook=${encodeURIComponent(webhookUrl)}`, {
      method: "POST",
      headers: { "Authorization": `Key ${falKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ video_url: videoUrl, audio_url: audioUrl, model: "lipsync-2", sync_mode: "cut_off" }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`Lip-sync submit failed [${resp.status}]:`, errText);
      return null;
    }
    const data = await resp.json();
    console.log(`Lip-sync submitted: ${data.request_id}`);
    return data.request_id;
  } catch (err) {
    console.error("Lip-sync submit error:", err);
    return null;
  }
}

// ─── Main webhook handler ───

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const payload = await req.json();
    console.log(`fal-webhook received: status=${payload.status}, request_id=${payload.request_id}`);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const falKey = Deno.env.get("FAL_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId");
    const sceneIndex = parseInt(url.searchParams.get("sceneIndex") || "0");
    const totalScenes = parseInt(url.searchParams.get("totalScenes") || "1");
    const stage = url.searchParams.get("stage") || "wan";
    const audioUrl = url.searchParams.get("audioUrl") || null;
    const sceneType = url.searchParams.get("sceneType") || "aroll";
    const pipelineModel = url.searchParams.get("pipelineModel") || "wan";

    const isOvi = pipelineModel === "ovi";

    if (!projectId) {
      console.error("fal-webhook: missing projectId");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    // ─── ERROR HANDLING ───
    if (payload.status === "ERROR") {
      console.error(`fal-webhook: ${stage} scene ${sceneIndex} (${sceneType}, ${pipelineModel}) failed:`, payload.error || payload.detail);

      if (stage === "lipsync") {
        console.warn(`Lip-sync failed for scene ${sceneIndex}, keeping raw video`);
        const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
        if (project?.generated_images) {
          const images = project.generated_images as any[];
          if (images[sceneIndex]) {
            images[sceneIndex].lipSyncStatus = "skipped";
            await sb.from("projects").update({ generated_images: images, updated_at: new Date().toISOString() }).eq("id", projectId);
          }
        }
      }

      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes, pipelineModel);
      } else {
        await finalizeProject(sb, projectId, supabaseUrl, supabaseServiceKey);
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ═══════════════════════════════════════════════════
    // STAGE: LIP-SYNC COMPLETED (Wan A-roll only)
    // ═══════════════════════════════════════════════════
    if (stage === "lipsync") {
      const lipsyncVideoUrl = payload.payload?.video?.url || payload.video?.url;
      if (!lipsyncVideoUrl) {
        console.error(`Lip-sync webhook: no video URL for scene ${sceneIndex}`);
      } else {
        const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
        const publicVideoUrl = await downloadAndStoreVideo(lipsyncVideoUrl, storagePath, sb);

        const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
        if (project?.generated_images) {
          const images = project.generated_images as any[];
          if (images[sceneIndex]) {
            images[sceneIndex].videoUrl = publicVideoUrl;
            images[sceneIndex].lipSyncStatus = "completed";
            await sb.from("projects").update({ generated_images: images, updated_at: new Date().toISOString() }).eq("id", projectId);
          }
        }

        await sb.from("generation_costs").insert({ project_id: projectId, model: "sync-lipsync-v2", call_type: "lipsync_scene", block_index: sceneIndex });
        console.log(`Scene ${sceneIndex} lip-sync completed: ${publicVideoUrl}`);
      }

      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes, pipelineModel);
      } else {
        await finalizeProject(sb, projectId, supabaseUrl, supabaseServiceKey);
      }

      return new Response(
        JSON.stringify({ ok: true, stage: "lipsync", sceneIndex }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ═══════════════════════════════════════════════════
    // STAGE: VIDEO RECEIVED (Wan or OVI)
    // ═══════════════════════════════════════════════════
    const videoUrl = payload.payload?.video?.url || payload.video?.url;
    if (!videoUrl) {
      console.error(`fal-webhook: No video URL for scene ${sceneIndex}`, JSON.stringify(payload).substring(0, 500));
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes, pipelineModel);
      } else {
        await finalizeProject(sb, projectId, supabaseUrl, supabaseServiceKey);
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Store the raw video
    const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
    const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);

    // Determine lip-sync status
    let lipSyncStatus: string;
    if (isOvi) {
      lipSyncStatus = "not_needed"; // OVI bakes audio in natively
    } else if (sceneType === "broll") {
      lipSyncStatus = "not_needed"; // B-roll skips lip-sync; audio overlaid during merge
    } else if (audioUrl) {
      lipSyncStatus = "processing";
    } else {
      lipSyncStatus = "no_audio";
    }

    // Update project with raw video
    const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].videoUrl = publicVideoUrl;
        images[sceneIndex].lipSyncStatus = lipSyncStatus;
        await sb.from("projects").update({ generated_images: images, updated_at: new Date().toISOString() }).eq("id", projectId);
      }
    }

    const costModel = isOvi ? "ovi" : "wan-2.5-preview";
    await sb.from("generation_costs").insert({ project_id: projectId, model: costModel, call_type: `${costModel}_${sceneType}_scene`, block_index: sceneIndex });
    console.log(`Scene ${sceneIndex} (${sceneType}, ${pipelineModel}) raw video stored: ${publicVideoUrl}`);

    // ─── OVI: Skip lip-sync entirely, audio is baked in ───
    if (isOvi) {
      console.log(`[OVI] Scene ${sceneIndex} complete — audio baked in, skipping lip-sync`);
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes, pipelineModel);
      } else {
        await finalizeProject(sb, projectId, supabaseUrl, supabaseServiceKey);
      }
      return new Response(
        JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex, pipelineModel: "ovi" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ─── Wan B-ROLL: Skip lip-sync, store voiceover URL for merge-step audio overlay ───
    if (sceneType === "broll") {
      if (audioUrl) {
        console.log(`Scene ${sceneIndex} is B-roll with audio — storing voiceover URL for merge (skipping lip-sync to save cost)`);
        // Store the voiceover URL in generated_images so merge can overlay it
        const { data: brollProject } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
        if (brollProject?.generated_images) {
          const brollImages = brollProject.generated_images as any[];
          if (brollImages[sceneIndex]) {
            brollImages[sceneIndex].pendingAudioOverlay = audioUrl;
            await sb.from("projects").update({ generated_images: brollImages, updated_at: new Date().toISOString() }).eq("id", projectId);
          }
        }
      } else {
        console.log(`Scene ${sceneIndex} is B-roll without audio — skipping`);
      }
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes, pipelineModel);
      } else {
        await finalizeProject(sb, projectId, supabaseUrl, supabaseServiceKey);
      }
      return new Response(
        JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex, sceneType: "broll" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ─── Wan A-ROLL: Apply lip-sync if audio available ───
    if (audioUrl) {
      await new Promise(resolve => setTimeout(resolve, 2000)); // Wait for storage propagation
      const lipsyncWebhookParams = new URLSearchParams({
        projectId, sceneIndex: String(sceneIndex),
        totalScenes: String(totalScenes), stage: "lipsync",
        sceneType: "aroll",
        pipelineModel: "wan",
      });
      const lipsyncWebhookUrl = `${supabaseUrl}/functions/v1/fal-webhook?${lipsyncWebhookParams.toString()}`;
      const lipsyncRequestId = await submitLipsyncJob(publicVideoUrl, audioUrl, falKey, lipsyncWebhookUrl);

      if (lipsyncRequestId) {
        console.log(`Scene ${sceneIndex}: lip-sync job submitted (${lipsyncRequestId}), waiting for callback`);
        return new Response(
          JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex, lipsyncPending: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      } else {
        console.warn(`Scene ${sceneIndex}: lip-sync submission failed, using raw video`);
      }
    }

    // No audio or lip-sync failed — fire next scene or finalize
    if (sceneIndex + 1 < totalScenes) {
      await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes, pipelineModel);
    } else {
      await finalizeProject(sb, projectId, supabaseUrl, supabaseServiceKey);
    }

    return new Response(
      JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("fal-webhook error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
