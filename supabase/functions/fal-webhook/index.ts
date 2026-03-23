import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const VIDEO_AD_REFUND_CREDITS = 12;
const FAL_BASE = "https://queue.fal.run";
const LIPSYNC_MODEL = "fal-ai/sync-lipsync/v2";
const LIPSYNC_POLL_INTERVAL_MS = 5000;
const LIPSYNC_MAX_POLLS = 60; // 5min max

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

/** Submit video + audio to fal.ai lip-sync, poll until done, return lip-synced video URL */
async function applyLipSync(
  videoUrl: string,
  audioUrl: string,
  falKey: string,
): Promise<string | null> {
  try {
    console.log(`Lipsync: submitting video + audio to ${LIPSYNC_MODEL}`);

    const submitResp = await fetch(`${FAL_BASE}/${LIPSYNC_MODEL}`, {
      method: "POST",
      headers: {
        "Authorization": `Key ${falKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        video_url: videoUrl,
        audio_url: audioUrl,
        model: "lipsync-2",
        sync_mode: "cut_off",
      }),
    });

    if (!submitResp.ok) {
      const errText = await submitResp.text();
      console.error(`Lipsync submit failed [${submitResp.status}]: ${errText}`);
      return null;
    }

    const { request_id, status_url, response_url } = await submitResp.json();
    console.log(`Lipsync submitted: ${request_id}, polling...`);

    // Poll for completion
    for (let i = 0; i < LIPSYNC_MAX_POLLS; i++) {
      await new Promise(r => setTimeout(r, LIPSYNC_POLL_INTERVAL_MS));

      const statusResp = await fetch(status_url, {
        headers: { "Authorization": `Key ${falKey}` },
      });
      if (!statusResp.ok) {
        console.warn(`Lipsync poll failed [${statusResp.status}]`);
        continue;
      }

      const statusData = await statusResp.json();
      console.log(`Lipsync poll ${i + 1}: ${statusData.status}`);

      if (statusData.status === "COMPLETED") {
        // Fetch result
        const resultResp = await fetch(response_url, {
          headers: { "Authorization": `Key ${falKey}` },
        });
        if (!resultResp.ok) {
          console.error(`Lipsync result fetch failed: ${resultResp.status}`);
          return null;
        }
        const result = await resultResp.json();
        const syncedUrl = result?.video?.url;
        if (syncedUrl) {
          console.log(`Lipsync completed: ${syncedUrl}`);
          return syncedUrl;
        }
        console.error("Lipsync result has no video URL:", JSON.stringify(result).substring(0, 300));
        return null;
      }

      if (statusData.status === "FAILED" || statusData.status === "ERROR") {
        console.error(`Lipsync failed:`, statusData.error || statusData);
        return null;
      }
    }

    console.error("Lipsync timed out after polling");
    return null;
  } catch (err) {
    console.error("Lipsync error:", err);
    return null;
  }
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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const payload = await req.json();
    console.log(`fal-webhook received: status=${payload.status}, request_id=${payload.request_id}`);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const FAL_KEY = Deno.env.get("FAL_KEY");
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId");
    const sceneIndex = parseInt(url.searchParams.get("sceneIndex") || "0");
    const totalScenes = parseInt(url.searchParams.get("totalScenes") || "1");

    if (!projectId) {
      console.error("fal-webhook: missing projectId in query params");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    if (payload.status === "ERROR") {
      console.error(`fal-webhook: Scene ${sceneIndex} failed:`, payload.error || payload.detail);
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
      } else {
        await finalizeProject(sb, projectId);
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Status "OK" means success
    const videoUrl = payload.payload?.video?.url;
    if (!videoUrl) {
      console.error(`fal-webhook: No video URL in payload for scene ${sceneIndex}:`, JSON.stringify(payload).substring(0, 500));
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
      } else {
        await finalizeProject(sb, projectId);
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Get pipeline config for voiceover info
    const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
    const pipelineConfig = (project?.text_content as any)?.pipeline;
    const sceneVoiceover = pipelineConfig?.sceneVoiceovers?.[sceneIndex];

    // Apply lip-sync if we have both FAL_KEY and a scene voiceover
    let finalVideoUrl = videoUrl;
    if (FAL_KEY && sceneVoiceover?.url) {
      console.log(`Applying lip-sync for scene ${sceneIndex} with voiceover: ${sceneVoiceover.url}`);
      const lipsyncedUrl = await applyLipSync(videoUrl, sceneVoiceover.url, FAL_KEY);
      if (lipsyncedUrl) {
        finalVideoUrl = lipsyncedUrl;
        console.log(`Lip-sync succeeded for scene ${sceneIndex}`);
      } else {
        console.warn(`Lip-sync failed for scene ${sceneIndex}, using original video (voiceover will overlay client-side)`);
      }
    } else {
      console.log(`Skipping lip-sync: FAL_KEY=${!!FAL_KEY}, voiceover=${!!sceneVoiceover?.url}`);
    }

    // Download and store the (possibly lip-synced) video
    const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
    const publicVideoUrl = await downloadAndStoreVideo(finalVideoUrl, storagePath, sb);

    // Update project record
    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].videoUrl = publicVideoUrl;
        images[sceneIndex].videoDurationSeconds = 15;
        images[sceneIndex].lipSynced = finalVideoUrl !== videoUrl;
        await sb.from("projects").update({
          generated_images: images,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);
      }
    }

    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: "kling/v3-pro",
      call_type: "kling_video_scene",
      block_index: sceneIndex,
    });

    // Log lipsync cost separately if applied
    if (finalVideoUrl !== videoUrl) {
      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "sync-lipsync/v2",
        call_type: "lipsync_scene",
        block_index: sceneIndex,
      });
    }

    console.log(`Scene ${sceneIndex} video stored successfully (lipsynced=${finalVideoUrl !== videoUrl})`);

    // Pipeline chaining: fire next scene or finalize
    if (sceneIndex + 1 < totalScenes) {
      await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
    } else {
      console.log(`All ${totalScenes} scenes done, finalizing`);
      await finalizeProject(sb, projectId);
    }

    return new Response(
      JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex, lipSynced: finalVideoUrl !== videoUrl }),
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
