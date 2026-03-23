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
    const callbackType = url.searchParams.get("type") || "kling"; // "kling" or "lipsync"

    if (!projectId) {
      console.error("fal-webhook: missing projectId in query params");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    // ─── LIPSYNC CALLBACK ───
    if (callbackType === "lipsync") {
      return await handleLipsyncCallback(payload, sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex, totalScenes);
    }

    // ─── KLING VIDEO CALLBACK ───
    if (payload.status === "ERROR") {
      console.error(`fal-webhook: Scene ${sceneIndex} failed:`, payload.error || payload.detail);
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
      } else {
        await finalizeProject(sb, projectId);
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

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

    // Try submitting lip-sync via webhook (non-blocking)
    if (FAL_KEY && sceneVoiceover?.url) {
      console.log(`Submitting lip-sync webhook for scene ${sceneIndex}`);
      const lipsyncWebhookUrl = `${supabaseUrl}/functions/v1/fal-webhook?projectId=${projectId}&sceneIndex=${sceneIndex}&totalScenes=${totalScenes}&type=lipsync`;

      // Store the raw Kling video first so we have a fallback
      const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video-raw.mp4`;
      const rawPublicUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);

      // Save raw video URL immediately
      if (project?.generated_images) {
        const images = project.generated_images as any[];
        if (images[sceneIndex]) {
          images[sceneIndex].videoUrl = rawPublicUrl;
          images[sceneIndex].videoDurationSeconds = 15;
          images[sceneIndex].lipSynced = false;
          images[sceneIndex].rawVideoUrl = rawPublicUrl;
          await sb.from("projects").update({
            generated_images: images,
            updated_at: new Date().toISOString(),
          }).eq("id", projectId);
        }
      }

      // Submit lip-sync with webhook callback
      try {
        const submitResp = await fetch(`${FAL_BASE}/${LIPSYNC_MODEL}?fal_webhook=${encodeURIComponent(lipsyncWebhookUrl)}`, {
          method: "POST",
          headers: {
            "Authorization": `Key ${FAL_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            video_url: videoUrl,
            audio_url: sceneVoiceover.url,
            model: "lipsync-2",
            sync_mode: "cut_off",
          }),
        });

        if (submitResp.ok) {
          const lipsyncData = await submitResp.json();
          console.log(`Lip-sync submitted via webhook: ${lipsyncData.request_id}`);
          // Don't finalize yet — wait for lipsync webhook callback
          await sb.from("generation_costs").insert({
            project_id: projectId,
            model: "kling/v3-pro",
            call_type: "kling_video_scene",
            block_index: sceneIndex,
          });
          return new Response(
            JSON.stringify({ ok: true, videoUrl: rawPublicUrl, sceneIndex, lipsyncPending: true }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        } else {
          console.warn(`Lip-sync submit failed, proceeding without it`);
        }
      } catch (err) {
        console.warn(`Lip-sync submit error, proceeding without:`, err);
      }
    }

    // No lip-sync needed or lip-sync submit failed — store video and continue
    const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
    const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);

    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].videoUrl = publicVideoUrl;
        images[sceneIndex].videoDurationSeconds = 15;
        images[sceneIndex].lipSynced = false;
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

    console.log(`Scene ${sceneIndex} stored (no lipsync)`);

    if (sceneIndex + 1 < totalScenes) {
      await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
    } else {
      await finalizeProject(sb, projectId);
    }

    return new Response(
      JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex }),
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

// ─── LIPSYNC WEBHOOK CALLBACK HANDLER ───
async function handleLipsyncCallback(
  payload: any,
  sb: any,
  supabaseUrl: string,
  supabaseServiceKey: string,
  projectId: string,
  sceneIndex: number,
  totalScenes: number,
): Promise<Response> {
  if (payload.status === "ERROR") {
    console.error(`Lipsync failed for scene ${sceneIndex}:`, payload.error || payload.detail);
    // Fallback: keep raw video, continue pipeline
    if (sceneIndex + 1 < totalScenes) {
      await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
    } else {
      await finalizeProject(sb, projectId);
    }
    return new Response(JSON.stringify({ ok: true, lipsyncFailed: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const lipsyncedVideoUrl = payload.payload?.video?.url;
  if (!lipsyncedVideoUrl) {
    console.error(`Lipsync callback has no video URL:`, JSON.stringify(payload).substring(0, 500));
    if (sceneIndex + 1 < totalScenes) {
      await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
    } else {
      await finalizeProject(sb, projectId);
    }
    return new Response(JSON.stringify({ ok: true, lipsyncFailed: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  // Download and store the lip-synced video
  const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
  const publicVideoUrl = await downloadAndStoreVideo(lipsyncedVideoUrl, storagePath, sb);

  // Update project with lip-synced version
  const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
  if (project?.generated_images) {
    const images = project.generated_images as any[];
    if (images[sceneIndex]) {
      images[sceneIndex].videoUrl = publicVideoUrl;
      images[sceneIndex].lipSynced = true;
      await sb.from("projects").update({
        generated_images: images,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);
    }
  }

  await sb.from("generation_costs").insert({
    project_id: projectId,
    model: "sync-lipsync/v2",
    call_type: "lipsync_scene",
    block_index: sceneIndex,
  });

  console.log(`Lipsync completed for scene ${sceneIndex}, stored: ${publicVideoUrl}`);

  // Continue pipeline
  if (sceneIndex + 1 < totalScenes) {
    await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
  } else {
    await finalizeProject(sb, projectId);
  }

  return new Response(
    JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex, lipSynced: true }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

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
