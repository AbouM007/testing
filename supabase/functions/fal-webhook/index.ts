import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const VIDEO_AD_REFUND_CREDITS = 12;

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

// ─── Fire next scene ───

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

  const sceneVoiceover = pipelineConfig?.sceneVoiceovers?.[nextSceneIndex];
  const sceneDuration = pipelineConfig?.sceneConfigs?.[nextSceneIndex]?.durationSeconds || 10;

  const functionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
  console.log(`Pipeline: firing scene ${nextSceneIndex + 1}/${totalScenes} (${sceneDuration}s)`);

  try {
    const resp = await fetch(functionUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
      body: JSON.stringify({
        projectId,
        sceneIndex: nextSceneIndex,
        prompt: nextSceneConfig.prompt,
        aspectRatio: pipelineConfig.aspectRatio || "9:16",
        durationSeconds: sceneDuration,
        imageUrl: pipelineConfig.referenceImageUrl || undefined,
        audioUrl: sceneVoiceover?.url || undefined, // Only pass audio if this scene has its own voiceover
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
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId");
    const sceneIndex = parseInt(url.searchParams.get("sceneIndex") || "0");
    const totalScenes = parseInt(url.searchParams.get("totalScenes") || "1");

    if (!projectId) {
      console.error("fal-webhook: missing projectId");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    // ─── ERROR HANDLING ───
    if (payload.status === "ERROR") {
      console.error(`fal-webhook: scene ${sceneIndex} failed:`, payload.error || payload.detail);

      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
      } else {
        await finalizeProject(sb, projectId);
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Wan 2.5 returns video in payload.video.url
    const videoUrl = payload.payload?.video?.url || payload.video?.url;
    if (!videoUrl) {
      console.error(`fal-webhook: No video URL for scene ${sceneIndex}`, JSON.stringify(payload).substring(0, 500));
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
      } else {
        await finalizeProject(sb, projectId);
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ═══════════════════════════════════════════════════
    // Video received — Wan 2.5 already includes lip-synced audio
    // ═══════════════════════════════════════════════════
    const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
    const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);

    // Update project with the final video (no separate lip-sync step needed)
    const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].videoUrl = publicVideoUrl;
        images[sceneIndex].lipSyncStatus = "completed"; // Wan 2.5 handles this natively
        await sb.from("projects").update({
          generated_images: images,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);
      }
    }

    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: "wan-2.5-preview",
      call_type: "wan_video_scene",
      block_index: sceneIndex,
    });

    console.log(`Scene ${sceneIndex} complete (lip-synced by Wan 2.5): ${publicVideoUrl}`);

    // Fire next scene or finalize
    if (sceneIndex + 1 < totalScenes) {
      await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
    } else {
      // Check if all scenes are done
      const { data: latestProj } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
      const allImages = (latestProj?.generated_images as any[]) || [];
      const completedCount = allImages.filter((img: any) => img?.videoUrl).length;
      if (completedCount >= totalScenes) {
        await finalizeProject(sb, projectId);
      }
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
