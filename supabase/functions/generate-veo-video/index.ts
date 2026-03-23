import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MODEL = "veo-3.1-generate-preview";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MAX_POLL_TIME_MS = 300_000;
const POLL_INTERVAL_MS = 10_000;
const VIDEO_AD_REFUND_CREDITS = 12;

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

function normalizeVeoDuration(seconds: number): 4 | 6 | 8 {
  if (seconds <= 4) return 4;
  if (seconds <= 6) return 6;
  return 8;
}

async function imageUrlToBase64(url: string): Promise<{ bytesBase64Encoded: string; mimeType: string } | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const buf = await resp.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const mimeType = resp.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return { bytesBase64Encoded: btoa(binary), mimeType };
  } catch {
    return null;
  }
}

async function startVideoGeneration(
  apiKey: string,
  prompt: string,
  aspectRatio: string,
  durationSeconds: number,
  startFrame?: { bytesBase64Encoded: string; mimeType: string } | null,
): Promise<{ operationName: string; durationSeconds: 4 | 6 | 8 }> {
  const normalizedDuration = normalizeVeoDuration(durationSeconds);

  const instance: Record<string, any> = { prompt };
  if (startFrame) {
    instance.image = startFrame;
  }

  const body = {
    instances: [instance],
    parameters: {
      aspectRatio,
      sampleCount: 1,
      durationSeconds: normalizedDuration,
    },
  };

  console.log(`Calling ${MODEL} (${normalizedDuration}s, startFrame=${!!startFrame}, aspectRatio=${aspectRatio})`);

  const resp = await fetch(`${API_BASE}/models/${MODEL}:predictLongRunning`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(body),
  });

  if (resp.ok) {
    const data = await resp.json();
    if (!data.name) throw new Error("No operation name returned");
    console.log(`Veo operation started: ${data.name}`);
    return { operationName: data.name, durationSeconds: normalizedDuration };
  }

  const errText = await resp.text();
  console.error(`Veo start failed [${resp.status}]:`, errText);

  if (resp.status === 429) {
    throw new VeoError("AI video quota exhausted. Please try again later.", 429, errText, "quota_exceeded");
  }
  if (resp.status === 404) {
    throw new VeoError("AI video model temporarily unavailable.", 503, errText, "model_unavailable");
  }

  throw new VeoError(`Veo API error: ${errText}`, resp.status, errText, "veo_error");
}

class VeoError extends Error {
  status: number;
  details: string;
  code: string;
  constructor(message: string, status: number, details: string, code: string) {
    super(message);
    this.name = "VeoError";
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

async function pollOperation(
  apiKey: string,
  operationName: string,
): Promise<{ videoUri: string; mimeType: string; filtered: boolean }> {
  const startTime = Date.now();

  while (Date.now() - startTime < MAX_POLL_TIME_MS) {
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

    const resp = await fetch(`${API_BASE}/${operationName}`, {
      method: "GET",
      headers: { "x-goog-api-key": apiKey },
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`Poll failed [${resp.status}]:`, errText);
      if (resp.status === 404 || resp.status === 400) {
        throw new VeoError(`Veo operation failed: ${errText}`, resp.status, errText, "veo_error");
      }
      continue;
    }

    const data = await resp.json();

    if (data.done) {
      if (data.error) {
        throw new VeoError(`Veo error: ${JSON.stringify(data.error)}`, 502, JSON.stringify(data.error), "veo_error");
      }

      const videoResp = data.response?.generateVideoResponse;
      const samples = videoResp?.generatedSamples;

      // Safety filter check
      if (videoResp?.raiMediaFilteredCount > 0) {
        return { videoUri: "", mimeType: "", filtered: true };
      }

      if (!samples?.length) {
        throw new VeoError("Veo completed but returned no video clip.", 422, JSON.stringify(data.response ?? data), "empty_result");
      }

      return {
        videoUri: samples[0].video.uri,
        mimeType: samples[0].video.mimeType || "video/mp4",
        filtered: false,
      };
    }

    console.log(`Polling... ${Math.round((Date.now() - startTime) / 1000)}s elapsed`);
  }

  throw new VeoError("Video generation timed out after 5 minutes.", 504, "timeout", "timeout");
}

async function downloadAndStoreVideo(
  apiKey: string,
  videoUri: string,
  storagePath: string,
  sb: any,
): Promise<string> {
  let resp = await fetch(videoUri, { headers: { "x-goog-api-key": apiKey } });
  if (!resp.ok) {
    const downloadUrl = `${videoUri}${videoUri.includes("?") ? "&" : "?"}key=${apiKey}`;
    resp = await fetch(downloadUrl);
  }
  if (!resp.ok) resp = await fetch(videoUri);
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

    const VERTEX_AI_API_KEY = Deno.env.get("VERTEX_AI_API_KEY");
    if (!VERTEX_AI_API_KEY) throw new Error("VERTEX_AI_API_KEY is not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const startFrame = imageUrl ? await imageUrlToBase64(imageUrl) : null;
    if (startFrame) console.log(`Loaded start frame for scene ${sceneIndex} (${startFrame.mimeType})`);

    const requestedDuration = durationSeconds || 8;
    console.log(`Scene ${sceneIndex}: "${prompt.substring(0, 80)}..." (${requestedDuration}s)`);

    // Attempt 1: with start frame + original prompt
    let result: { videoUri: string; mimeType: string; filtered: boolean };
    let usedDuration: 4 | 6 | 8;

    try {
      const gen = await startVideoGeneration(VERTEX_AI_API_KEY, prompt, aspectRatio || "9:16", requestedDuration, startFrame);
      usedDuration = gen.durationSeconds;
      result = await pollOperation(VERTEX_AI_API_KEY, gen.operationName);
    } catch (err) {
      // If first attempt fails, retry without start frame (text-only)
      if (startFrame) {
        console.log(`Retrying scene ${sceneIndex} without start frame...`);
        const gen = await startVideoGeneration(VERTEX_AI_API_KEY, prompt, aspectRatio || "9:16", requestedDuration, null);
        usedDuration = gen.durationSeconds;
        result = await pollOperation(VERTEX_AI_API_KEY, gen.operationName);
      } else {
        throw err;
      }
    }

    // If safety-filtered, retry with a generic safe prompt
    if (result.filtered) {
      console.log(`Scene ${sceneIndex} was safety-filtered, retrying with safe prompt...`);
      const safePrompt = "Animate this image with smooth cinematic camera motion. Slow zoom in with gentle pan. Professional product showcase video.";
      const gen = await startVideoGeneration(VERTEX_AI_API_KEY, safePrompt, aspectRatio || "9:16", requestedDuration, startFrame);
      usedDuration = gen.durationSeconds;
      result = await pollOperation(VERTEX_AI_API_KEY, gen.operationName);

      if (result.filtered) {
        throw new VeoError("Scene was rejected by safety filters even with a simplified prompt.", 422, "safety_filtered", "empty_result");
      }
    }

    const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
    const publicVideoUrl = await downloadAndStoreVideo(VERTEX_AI_API_KEY, result.videoUri, storagePath, sb);

    // Update project record
    const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].videoUrl = publicVideoUrl;
        images[sceneIndex].videoDurationSeconds = usedDuration;
        await sb.from("projects").update({
          generated_images: images,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);
      }
    }

    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: `google/${MODEL}`,
      call_type: "veo_video_scene",
      block_index: sceneIndex,
    });

    console.log(`Scene ${sceneIndex} video generated successfully`);

    /* ── Pipeline chaining: fire next scene or finalize ────────── */
    if (pipeline && totalScenes) {
      const nextSceneIndex = sceneIndex + 1;
      if (nextSceneIndex < totalScenes) {
        const pipelineConfig = (project?.text_content as any)?.pipeline;
        const nextSceneConfig = pipelineConfig?.sceneConfigs?.[nextSceneIndex];
        if (nextSceneConfig) {
          const veoFunctionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
          console.log(`Pipeline: firing scene ${nextSceneIndex + 1}/${totalScenes}`);
          fetch(veoFunctionUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
            body: JSON.stringify({
              projectId, sceneIndex: nextSceneIndex,
              prompt: nextSceneConfig.prompt,
              aspectRatio: pipelineConfig.aspectRatio || aspectRatio || "9:16",
              durationSeconds: 8,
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
      JSON.stringify({ success: true, videoUrl: publicVideoUrl, sceneIndex, durationSeconds: usedDuration }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("generate-veo-video error:", err);
    const status = err instanceof VeoError ? err.status : 500;
    const code = err instanceof VeoError ? err.code : "veo_error";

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

        // Check if we have any completed scenes
        const { data: proj } = await sb.from("projects").select("user_id, generated_images, text_content").eq("id", pId).single();
        const images = (proj?.generated_images as any[]) || [];
        const completedScenes = images.filter((img: any) => img?.videoUrl).length;

        if (completedScenes === 0) {
          // No scenes at all — full failure, refund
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
          // Some scenes completed — mark as ready with partial results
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
      JSON.stringify({ error: err.message, code }),
      { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
