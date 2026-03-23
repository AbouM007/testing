import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const VIDEO_AD_REFUND_CREDITS = 12;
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

async function queueLipSync(
  videoUrl: string,
  audioUrl: string,
  webhookUrl: string,
  falKey: string,
): Promise<{ requestId: string }> {
  const lipsyncResp = await fetch(
    `https://queue.fal.run/${LIPSYNC_MODEL}?fal_webhook=${encodeURIComponent(webhookUrl)}`,
    {
      method: "POST",
      headers: {
        "Authorization": `Key ${falKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        video_url: videoUrl,
        audio_url: audioUrl,
        sync_mode: "cut_off",
      }),
    },
  );

  if (!lipsyncResp.ok) {
    throw new Error(`Lip-sync submit failed [${lipsyncResp.status}]: ${await lipsyncResp.text()}`);
  }

  const lipsyncData = await lipsyncResp.json();
  return { requestId: lipsyncData.request_id };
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
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId");
    const sceneIndex = parseInt(url.searchParams.get("sceneIndex") || "0");
    const totalScenes = parseInt(url.searchParams.get("totalScenes") || "1");
    const stage = url.searchParams.get("stage") || "kling"; // "kling" or "lipsync"

    if (!projectId) {
      console.error("fal-webhook: missing projectId in query params");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    // ─── ERROR HANDLING ───
    if (payload.status === "ERROR") {
      console.error(`fal-webhook: ${stage} scene ${sceneIndex} failed:`, payload.error || payload.detail);

      if (stage === "lipsync") {
        // Lip-sync failed — fall back to using the raw video (already stored)
        console.log(`Lip-sync failed for scene ${sceneIndex}, keeping raw video`);
        if (sceneIndex + 1 < totalScenes) {
          await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
        } else {
          await finalizeProject(sb, projectId);
        }
      } else {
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
      console.error(`fal-webhook: No video URL in payload for ${stage} scene ${sceneIndex}:`, JSON.stringify(payload).substring(0, 500));
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
      } else {
        await finalizeProject(sb, projectId);
      }
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (stage === "lipsync") {
      // ─── LIPSYNC CALLBACK ───
      // Download the lip-synced video and store it as the final video
      const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
      const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);

      const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
      if (project?.generated_images) {
        const images = project.generated_images as any[];
        if (images[sceneIndex]) {
          images[sceneIndex].videoUrl = publicVideoUrl;
          await sb.from("projects").update({
            generated_images: images,
            updated_at: new Date().toISOString(),
          }).eq("id", projectId);
        }
      }

      console.log(`Scene ${sceneIndex} lip-synced video stored: ${publicVideoUrl}`);

      // Chain next scene or finalize
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
      } else {
        await finalizeProject(sb, projectId);
      }

      return new Response(
        JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex, stage: "lipsync" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ─── KLING VIDEO CALLBACK (stage === "kling") ───
    // Store the raw video first as fallback
    const rawStoragePath = `video-ads/${projectId}/scene-${sceneIndex}-video-raw.mp4`;
    const publicRawUrl = await downloadAndStoreVideo(videoUrl, rawStoragePath, sb);

    // Update project with raw video URL immediately (fallback)
    const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].videoUrl = publicRawUrl;
        images[sceneIndex].videoDurationSeconds = 10;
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

    console.log(`Scene ${sceneIndex} raw video stored: ${publicRawUrl}`);

    // Get voiceover URL for this scene to trigger lip-sync
    const pipelineConfig = (project?.text_content as any)?.pipeline;
    const sceneVoiceover = pipelineConfig?.sceneVoiceovers?.[sceneIndex];
    const voiceoverUrl = sceneVoiceover?.url || pipelineConfig?.voiceoverUrl;

    if (voiceoverUrl) {
      // Trigger lip-sync via fal.ai webhook
      const FAL_KEY = Deno.env.get("FAL_KEY");
      if (FAL_KEY) {
        const lipsyncWebhookUrl = `${supabaseUrl}/functions/v1/fal-webhook?projectId=${projectId}&sceneIndex=${sceneIndex}&totalScenes=${totalScenes}&stage=lipsync`;

        console.log(`Triggering lip-sync for scene ${sceneIndex} with sync_mode=silence`);

        try {
          const lipsyncResp = await fetch(
            `https://queue.fal.run/${LIPSYNC_MODEL}?fal_webhook=${encodeURIComponent(lipsyncWebhookUrl)}`,
            {
              method: "POST",
              headers: {
                "Authorization": `Key ${FAL_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                video_url: videoUrl, // Use original fal URL (faster than re-downloading from storage)
                audio_url: voiceoverUrl,
                sync_mode: "silence", // Pad audio with silence instead of trimming video
              }),
            },
          );

          if (!lipsyncResp.ok) {
            const errText = await lipsyncResp.text();
            console.error(`Lip-sync submit failed [${lipsyncResp.status}]:`, errText);
            // Fall back: chain next scene without lip-sync (raw video already stored)
            if (sceneIndex + 1 < totalScenes) {
              await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
            } else {
              await finalizeProject(sb, projectId);
            }
          } else {
            const lipsyncData = await lipsyncResp.json();
            console.log(`Lip-sync queued for scene ${sceneIndex}: ${lipsyncData.request_id}`);
            // Don't chain next scene yet — wait for lipsync callback
          }
        } catch (err) {
          console.error(`Lip-sync request error:`, err);
          // Fall back without lip-sync
          if (sceneIndex + 1 < totalScenes) {
            await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
          } else {
            await finalizeProject(sb, projectId);
          }
        }
      } else {
        // No FAL_KEY — skip lip-sync
        if (sceneIndex + 1 < totalScenes) {
          await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
        } else {
          await finalizeProject(sb, projectId);
        }
      }
    } else {
      // No voiceover — skip lip-sync
      console.log(`No voiceover for scene ${sceneIndex}, skipping lip-sync`);
      if (sceneIndex + 1 < totalScenes) {
        await fireNextScene(sb, supabaseUrl, supabaseServiceKey, projectId, sceneIndex + 1, totalScenes);
      } else {
        await finalizeProject(sb, projectId);
      }
    }

    return new Response(
      JSON.stringify({ ok: true, videoUrl: publicRawUrl, sceneIndex }),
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
