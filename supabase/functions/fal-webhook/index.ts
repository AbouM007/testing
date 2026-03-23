import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const VIDEO_AD_REFUND_CREDITS = 12;
const LATENTSYNC_MODEL = "fal-ai/latentsync";
const FAL_QUEUE_BASE = "https://queue.fal.run";

// ─── Helpers ───

async function downloadAndStoreVideo(
  videoUrl: string,
  storagePath: string,
  sb: any,
): Promise<string> {
  const resp = await fetch(videoUrl);
  if (!resp.ok) throw new Error(`Failed to download video: ${resp.status}`);
  const buffer = await resp.arrayBuffer();
  await sb.storage.from("landing-images").upload(storagePath, new Uint8Array(buffer), {
    contentType: "video/mp4",
    upsert: true,
  });
  const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
  return urlData.publicUrl;
}

async function finalizeProject(sb: any, projectId: string): Promise<void> {
  const { data: proj } = await sb.from("projects")
    .select("generated_images, user_id")
    .eq("id", projectId)
    .single();

  const images = (proj?.generated_images as any[]) || [];
  const validImages = images.filter((img: any) => img?.videoUrl);

  if (validImages.length === 0) {
    if (proj?.user_id) {
      await sb.rpc("add_credits", {
        p_user_id: proj.user_id,
        p_amount: VIDEO_AD_REFUND_CREDITS,
        p_type: "refund",
        p_description: "Video ad generation failed — refund",
      });
    }
    await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", projectId);
    await sb.from("generation_failures").insert({
      project_id: projectId,
      user_id: proj?.user_id || "",
      error_summary: "All video scenes failed during pipeline generation",
    });
    console.log(`Project ${projectId} finalized as FAILED`);
  } else {
    await sb.from("projects").update({
      status: "ready",
      generated_images: validImages,
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);
    console.log(`Project ${projectId} finalized as READY (${validImages.length} scenes)`);
  }
}

// ─── Submit lip-sync job via LatentSync ───

async function submitLipSync(
  falKey: string,
  supabaseUrl: string,
  videoUrl: string,
  audioUrl: string,
  projectId: string,
  sceneIndex: number,
  totalScenes: number,
): Promise<boolean> {
  const webhookUrl = `${supabaseUrl}/functions/v1/fal-webhook?projectId=${projectId}&sceneIndex=${sceneIndex}&totalScenes=${totalScenes}&stage=lipsync`;

  console.log(`Submitting lip-sync for scene ${sceneIndex}: video=${videoUrl.substring(0, 80)}, audio=${audioUrl.substring(0, 80)}`);

  const resp = await fetch(`${FAL_QUEUE_BASE}/${LATENTSYNC_MODEL}?fal_webhook=${encodeURIComponent(webhookUrl)}`, {
    method: "POST",
    headers: {
      "Authorization": `Key ${falKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      video_url: videoUrl,
      audio_url: audioUrl,
      guidance_scale: 1,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    console.error(`LatentSync submit failed [${resp.status}]: ${errText}`);
    return false;
  }

  const data = await resp.json();
  console.log(`LatentSync submitted: request_id=${data.request_id}`);
  return true;
}

// ─── Fire next Kling scene ───

async function fireNextScene(
  sb: any,
  supabaseUrl: string,
  supabaseServiceKey: string,
  projectId: string,
  nextSceneIndex: number,
  totalScenes: number,
): Promise<void> {
  const { data: proj } = await sb.from("projects").select("text_content").eq("id", projectId).single();
  const pipelineConfig = (proj?.text_content as any)?.pipeline;
  const nextSceneConfig = pipelineConfig?.sceneConfigs?.[nextSceneIndex];

  if (!nextSceneConfig) {
    console.log(`No config for scene ${nextSceneIndex}, finalizing`);
    await finalizeProject(sb, projectId);
    return;
  }

  const functionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
  console.log(`Pipeline: firing scene ${nextSceneIndex + 1}/${totalScenes}`);

  try {
    const resp = await fetch(functionUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
      body: JSON.stringify({
        projectId,
        sceneIndex: nextSceneIndex,
        prompt: nextSceneConfig.prompt,
        aspectRatio: pipelineConfig.aspectRatio || "9:16",
        durationSeconds: 15,
        imageUrl: pipelineConfig.referenceImageUrl || undefined,
        pipeline: true,
        totalScenes,
      }),
    });
    const text = await resp.text();
    console.log(`Scene ${nextSceneIndex} fire response: ${text.substring(0, 200)}`);
  } catch (err) {
    console.error(`Failed to fire scene ${nextSceneIndex}:`, err);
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
    const stage = url.searchParams.get("stage") || "kling";

    if (!projectId) {
      console.error("fal-webhook: missing projectId");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    // ─── ERROR HANDLING ───
    if (payload.status === "ERROR") {
      console.error(`fal-webhook: ${stage} scene ${sceneIndex} failed:`, payload.error || payload.detail);

      if (stage === "lipsync") {
        // Lip-sync failed — keep raw video, mark lip-sync as failed, continue pipeline
        console.log(`Lip-sync failed for scene ${sceneIndex}, keeping raw video`);
        const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
        if (project?.generated_images) {
          const images = project.generated_images as any[];
          if (images[sceneIndex]) {
            images[sceneIndex].lipSyncStatus = "failed";
            // Keep rawVideoUrl as the final videoUrl
            if (!images[sceneIndex].videoUrl && images[sceneIndex].rawVideoUrl) {
              images[sceneIndex].videoUrl = images[sceneIndex].rawVideoUrl;
            }
            await sb.from("projects").update({ generated_images: images, updated_at: new Date().toISOString() }).eq("id", projectId);
          }
        }
        // Check if all scenes are done (lip-synced or failed)
        await checkAndFinalizeAfterLipSync(sb, projectId, sceneIndex, totalScenes);
      } else {
        // Kling scene failed
        if (sceneIndex + 1 < totalScenes) {
          await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
        } else {
          await finalizeProject(sb, projectId);
        }
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const videoUrl = payload.payload?.video?.url;
    if (!videoUrl) {
      console.error(`fal-webhook: No video URL for ${stage} scene ${sceneIndex}`);
      if (stage === "lipsync") {
        await checkAndFinalizeAfterLipSync(sb, projectId, sceneIndex, totalScenes);
      } else if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
      } else {
        await finalizeProject(sb, projectId);
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ═══════════════════════════════════════════════════
    // STAGE: LIPSYNC — LatentSync completed successfully
    // ═══════════════════════════════════════════════════
    if (stage === "lipsync") {
      const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
      const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);

      const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
      if (project?.generated_images) {
        const images = project.generated_images as any[];
        if (images[sceneIndex]) {
          images[sceneIndex].videoUrl = publicVideoUrl;
          images[sceneIndex].lipSyncStatus = "completed";
          await sb.from("projects").update({ generated_images: images, updated_at: new Date().toISOString() }).eq("id", projectId);
        }
      }

      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "fal-ai/latentsync",
        call_type: "lipsync_scene",
        block_index: sceneIndex,
      });

      console.log(`Scene ${sceneIndex} lip-synced: ${publicVideoUrl}`);
      await checkAndFinalizeAfterLipSync(sb, projectId, sceneIndex, totalScenes);

      return new Response(
        JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex, stage: "lipsync" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ═══════════════════════════════════════════════════
    // STAGE: KLING — Raw video received
    // ═══════════════════════════════════════════════════
    const rawStoragePath = `video-ads/${projectId}/scene-${sceneIndex}-raw.mp4`;
    const publicRawUrl = await downloadAndStoreVideo(videoUrl, rawStoragePath, sb);

    // Get voiceover URL for this scene from pipeline config
    const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
    const pipelineConfig = (project?.text_content as any)?.pipeline;
    const sceneVoiceover = pipelineConfig?.sceneVoiceovers?.[sceneIndex];
    const voiceoverUrl = sceneVoiceover?.url || pipelineConfig?.voiceoverUrl || null;

    // Update project with raw video
    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].rawVideoUrl = publicRawUrl;
        images[sceneIndex].lipSyncStatus = voiceoverUrl ? "processing" : "not_required";
        // If no voiceover, raw video IS the final video
        if (!voiceoverUrl) {
          images[sceneIndex].videoUrl = publicRawUrl;
        }
        await sb.from("projects").update({
          generated_images: images,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);
      }
    }

    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: "kling/v3-standard",
      call_type: "kling_video_scene",
      block_index: sceneIndex,
    });

    console.log(`Scene ${sceneIndex} raw video stored: ${publicRawUrl}`);

    // Fire next Kling scene immediately (don't wait for lip-sync)
    if (sceneIndex + 1 < totalScenes) {
      await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
    }

    // Submit lip-sync if voiceover exists
    if (voiceoverUrl && falKey) {
      const submitted = await submitLipSync(falKey, supabaseUrl, publicRawUrl, voiceoverUrl, projectId, sceneIndex, totalScenes);
      if (!submitted) {
        console.warn(`Lip-sync submit failed for scene ${sceneIndex}, using raw video`);
        if (project?.generated_images) {
          const images = project.generated_images as any[];
          if (images[sceneIndex]) {
            images[sceneIndex].videoUrl = publicRawUrl;
            images[sceneIndex].lipSyncStatus = "failed";
            await sb.from("projects").update({ generated_images: images, updated_at: new Date().toISOString() }).eq("id", projectId);
          }
        }
        // If this was the last scene and no lip-sync pending, finalize
        if (sceneIndex + 1 >= totalScenes) {
          await finalizeProject(sb, projectId);
        }
      }
    } else {
      // No voiceover — if last scene, finalize
      if (sceneIndex + 1 >= totalScenes) {
        await finalizeProject(sb, projectId);
      }
    }

    return new Response(
      JSON.stringify({ ok: true, rawVideoUrl: publicRawUrl, sceneIndex }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("fal-webhook error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});

// ─── Check if all lip-sync jobs are done, then finalize ───

async function checkAndFinalizeAfterLipSync(
  sb: any,
  projectId: string,
  _completedSceneIndex: number,
  totalScenes: number,
): Promise<void> {
  const { data: proj } = await sb.from("projects").select("generated_images, status").eq("id", projectId).single();
  if (!proj || proj.status === "ready" || proj.status === "failed") return;

  const images = (proj.generated_images as any[]) || [];
  
  // Check if all scenes have resolved lip-sync (completed, failed, or not_required)
  const allResolved = images.every((img: any) => {
    const status = img?.lipSyncStatus;
    return status === "completed" || status === "failed" || status === "not_required" || !img?.rawVideoUrl;
  });

  // Also check that all Kling videos have been received
  const allKlingDone = images.filter((img: any) => img?.rawVideoUrl || img?.videoUrl).length >= totalScenes;

  if (allResolved && allKlingDone) {
    console.log(`All ${totalScenes} scenes resolved (lip-sync done/failed), finalizing project`);
    await finalizeProject(sb, projectId);
  } else {
    console.log(`Waiting for more scenes/lip-sync: resolved=${allResolved}, klingDone=${allKlingDone}`);
  }
}
