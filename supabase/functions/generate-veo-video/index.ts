import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const FAL_BASE = "https://queue.fal.run";
const IMAGE_TO_VIDEO_MODEL = "fal-ai/kling-video/v3/pro/image-to-video";
const TEXT_TO_VIDEO_MODEL = "fal-ai/kling-video/v3/pro/text-to-video";
const MAX_POLL_TIME_MS = 600_000; // 10 minutes
const POLL_INTERVAL_MS = 10_000;
const VIDEO_AD_REFUND_CREDITS = 12;

const NEGATIVE_PROMPT = "scene cuts, transitions, jump cuts, multiple camera angles, split screen, text overlay, subtitles, captions, watermarks, logos, CGI, 3D render, animation, cartoon, illustration, painting, drawing, unrealistic skin, plastic skin, mannequin, blurry face, distorted face, extra fingers, deformed hands, letterboxing, pillarboxing, black bars, phone mockup, browser frame, UI elements";

/** Clamp duration to valid Kling v3 range (3-15 seconds as string) */
function normalizeKlingDuration(seconds: number): string {
  const clamped = Math.max(3, Math.min(15, Math.round(seconds)));
  return String(clamped);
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
    console.log(`Project ${projectId} finalized as FAILED (no valid scenes)`);
  } else {
    await sb.from("projects").update({
      status: "ready",
      generated_images: validImages,
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);
    console.log(`Project ${projectId} finalized as READY (${validImages.length} scenes)`);
  }
}

async function submitToFal(
  falKey: string,
  prompt: string,
  aspectRatio: string,
  durationSeconds: number,
  imageUrl?: string | null,
): Promise<{ requestId: string; statusUrl: string; responseUrl: string; duration: string }> {
  const duration = normalizeKlingDuration(durationSeconds);

  // Kling v3 has a 2500 character prompt limit — if still over, trim from the middle (keep start + end instructions)
  if (prompt.length > 2500) {
    console.warn(`Prompt still over limit (${prompt.length} chars) after optimization, trimming`);
    // Keep first 1800 chars (scene setup) + last 600 chars (voice/language/rules)
    prompt = prompt.substring(0, 1800) + " ... " + prompt.substring(prompt.length - 695);
  }
  const hasImage = !!imageUrl;
  const model = hasImage ? IMAGE_TO_VIDEO_MODEL : TEXT_TO_VIDEO_MODEL;

  const body: Record<string, any> = {
    prompt,
    duration,
    aspect_ratio: aspectRatio,
    negative_prompt: NEGATIVE_PROMPT,
    generate_audio: true, // Enable native Kling audio generation
  };

  // CRITICAL: image-to-video uses "start_image_url", NOT "image_url"
  if (hasImage) {
    body.start_image_url = imageUrl;
  }

  console.log(`Submitting to fal.ai ${model} (${duration}s, image=${hasImage}, ar=${aspectRatio})`);

  const resp = await fetch(`${FAL_BASE}/${model}`, {
    method: "POST",
    headers: {
      "Authorization": `Key ${falKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    console.error(`fal.ai submit failed [${resp.status}]:`, errText);
    throw new Error(`fal.ai submit error [${resp.status}]: ${errText}`);
  }

  const data = await resp.json();
  console.log(`fal.ai request submitted: ${data.request_id}`);
  return {
    requestId: data.request_id,
    statusUrl: data.status_url,
    responseUrl: data.response_url,
    duration,
  };
}

async function pollFalStatus(
  falKey: string,
  statusUrl: string,
  responseUrl: string,
): Promise<{ videoUrl: string }> {
  const startTime = Date.now();

  while (Date.now() - startTime < MAX_POLL_TIME_MS) {
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

    const resp = await fetch(statusUrl, {
      headers: { "Authorization": `Key ${falKey}` },
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`Poll failed [${resp.status}]:`, errText);
      continue;
    }

    const data = await resp.json();
    console.log(`Poll status: ${data.status} (${Math.round((Date.now() - startTime) / 1000)}s elapsed)`);

    if (data.status === "COMPLETED") {
      // Fetch the actual response
      const resultResp = await fetch(responseUrl, {
        headers: { "Authorization": `Key ${falKey}` },
      });
      if (!resultResp.ok) {
        const errBody = await resultResp.text();
        throw new Error(`Failed to fetch result [${resultResp.status}]: ${errBody}`);
      }
      const result = await resultResp.json();
      const videoUrl = result?.video?.url;
      if (!videoUrl) {
        throw new Error(`No video URL in response: ${JSON.stringify(result).substring(0, 500)}`);
      }
      return { videoUrl };
    }

    if (data.status === "FAILED") {
      const errorDetail = data.error || data.detail || JSON.stringify(data);
      throw new Error(`fal.ai generation failed: ${typeof errorDetail === 'string' ? errorDetail : JSON.stringify(errorDetail)}`);
    }
  }

  throw new Error("Video generation timed out after 10 minutes.");
}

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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const reqBody = await req.json();
    const { projectId, sceneIndex, prompt, aspectRatio, imageUrl, durationSeconds,
            pipeline, totalScenes } = reqBody;

    const FAL_KEY = Deno.env.get("FAL_KEY");
    if (!FAL_KEY) throw new Error("FAL_KEY is not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const requestedDuration = durationSeconds || 10;
    console.log(`Scene ${sceneIndex}: "${prompt.substring(0, 80)}..." (${requestedDuration}s, ar=${aspectRatio})`);

    // Submit to fal.ai (Kling 3.0 Pro)
    let result: { videoUrl: string };
    let usedDuration: string;

    try {
      const submission = await submitToFal(FAL_KEY, prompt, aspectRatio || "9:16", requestedDuration, imageUrl);
      usedDuration = submission.duration;
      result = await pollFalStatus(FAL_KEY, submission.statusUrl, submission.responseUrl);
    } catch (err) {
      // If first attempt fails with image, retry without image (text-only)
      if (imageUrl) {
        console.log(`Retrying scene ${sceneIndex} without start image: ${err.message}`);
        const submission = await submitToFal(FAL_KEY, prompt, aspectRatio || "9:16", requestedDuration, null);
        usedDuration = submission.duration;
        result = await pollFalStatus(FAL_KEY, submission.statusUrl, submission.responseUrl);
      } else {
        throw err;
      }
    }

    // If content was filtered or no video, retry with safe prompt
    if (!result.videoUrl) {
      console.log(`Scene ${sceneIndex} returned no video, retrying with safe prompt...`);
      const safePrompt = "A person naturally presenting a product to camera with smooth cinematic motion. Professional product showcase video with gentle zoom and pan.";
      const submission = await submitToFal(FAL_KEY, safePrompt, aspectRatio || "9:16", requestedDuration, imageUrl);
      usedDuration = submission.duration;
      result = await pollFalStatus(FAL_KEY, submission.statusUrl, submission.responseUrl);
    }

    const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
    const publicVideoUrl = await downloadAndStoreVideo(result.videoUrl, storagePath, sb);

    // Update project record
    const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].videoUrl = publicVideoUrl;
        images[sceneIndex].videoDurationSeconds = parseInt(usedDuration);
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

    console.log(`Scene ${sceneIndex} video generated successfully (${usedDuration}s)`);

    /* ── Pipeline chaining: fire next scene or finalize ────────── */
    if (pipeline && totalScenes) {
      const nextSceneIndex = sceneIndex + 1;
      if (nextSceneIndex < totalScenes) {
        const pipelineConfig = (project?.text_content as any)?.pipeline;
        const nextSceneConfig = pipelineConfig?.sceneConfigs?.[nextSceneIndex];
        if (nextSceneConfig) {
          const functionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
          console.log(`Pipeline: firing scene ${nextSceneIndex + 1}/${totalScenes}`);
          fetch(functionUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
            body: JSON.stringify({
              projectId, sceneIndex: nextSceneIndex,
              prompt: nextSceneConfig.prompt,
              aspectRatio: pipelineConfig.aspectRatio || aspectRatio || "9:16",
              durationSeconds: 15,
              imageUrl: pipelineConfig.referenceImageUrl || undefined,
              pipeline: true, totalScenes,
            }),
          }).catch(err => console.warn(`Scene ${nextSceneIndex} fire error:`, err));
        } else {
          await finalizeProject(sb, projectId);
        }
      } else {
        console.log(`Pipeline: all ${totalScenes} scenes done, finalizing`);
        await finalizeProject(sb, projectId);
      }
    }

    return new Response(
      JSON.stringify({ success: true, videoUrl: publicVideoUrl, sceneIndex, durationSeconds: parseInt(usedDuration) }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("generate-veo-video error:", err);

    // If this is part of a pipeline, handle failure gracefully
    let pipelineMode = false;
    let pId = "";
    try {
      const body = await req.clone().json().catch(() => ({}));
      pipelineMode = !!body?.pipeline;
      pId = body?.projectId || "";
    } catch {}

    if (pipelineMode && pId) {
      try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);

        const { data: proj } = await sb.from("projects").select("user_id, generated_images, text_content").eq("id", pId).single();
        const images = (proj?.generated_images as any[]) || [];
        const completedScenes = images.filter((img: any) => img?.videoUrl).length;

        if (completedScenes === 0) {
          if (proj?.user_id) {
            await sb.rpc("add_credits", {
              p_user_id: proj.user_id,
              p_amount: VIDEO_AD_REFUND_CREDITS,
              p_type: "refund",
              p_description: "Video ad generation failed — refund",
            });
          }
          await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", pId);
          await sb.from("generation_failures").insert({
            project_id: pId,
            user_id: proj?.user_id || "",
            error_summary: `Scene generation failed: ${err.message}`,
          });
          console.log(`Pipeline failed completely for ${pId}, refunded ${VIDEO_AD_REFUND_CREDITS} credits`);
        } else {
          const validImages = images.filter((img: any) => img?.videoUrl);
          await sb.from("projects").update({
            status: "ready",
            generated_images: validImages,
            updated_at: new Date().toISOString(),
          }).eq("id", pId);
          console.log(`Pipeline partially completed for ${pId}: ${completedScenes} scenes saved`);
        }
      } catch (cleanupErr) {
        console.error("Pipeline cleanup error:", cleanupErr);
      }
    }

    return new Response(
      JSON.stringify({ error: err.message, code: "kling_error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
