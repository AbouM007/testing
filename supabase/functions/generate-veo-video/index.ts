import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const VEO_MODELS = [
  "veo-3.1-generate-preview",
  "veo-3.0-fast-generate-preview",
  "veo-3.0-generate-preview",
] as const;
const PERSON_GENERATION_MODES = ["allow_adult", undefined] as const;
const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MAX_POLL_TIME_MS = 300_000;
const POLL_INTERVAL_MS = 10_000;

class VeoStartError extends Error {
  status: number;
  details: string;
  code?: string;

  constructor(message: string, status: number, details: string, code?: string) {
    super(message);
    this.name = "VeoStartError";
    this.status = status;
    this.details = details;
    this.code = code;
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

    return {
      bytesBase64Encoded: btoa(binary),
      mimeType,
    };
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
  endFrame?: { bytesBase64Encoded: string; mimeType: string } | null,
): Promise<{ operationName: string; model: string; durationSeconds: 4 | 6 | 8 }> {
  const normalizedDuration = normalizeVeoDuration(durationSeconds);
  const attemptVariants = [
    { label: "start+end", startFrame: startFrame ?? null, endFrame: endFrame ?? null },
    ...(startFrame && endFrame ? [{ label: "start-only", startFrame, endFrame: null }] : []),
    ...(startFrame || endFrame ? [{ label: "text-only", startFrame: null, endFrame: null }] : []),
  ];

  const seenAttemptKeys = new Set<string>();
  let lastError = "Unknown Veo error";
  let sawQuotaError = false;
  let unsupportedUseCaseError: VeoStartError | null = null;
  let lastNotFoundError: VeoStartError | null = null;

  for (const attempt of attemptVariants) {
    const attemptKey = `${attempt.label}:${Boolean(attempt.startFrame)}:${Boolean(attempt.endFrame)}`;
    if (seenAttemptKeys.has(attemptKey)) continue;
    seenAttemptKeys.add(attemptKey);

    const baseInstance: Record<string, any> = { prompt };
    if (attempt.startFrame) {
      baseInstance.image = attempt.startFrame;
    }
    if (attempt.endFrame) {
      baseInstance.lastFrame = attempt.endFrame;
    }

    console.log(
      `Trying Veo generation with ${attempt.label} for ${normalizedDuration}s`,
    );

    for (const model of VEO_MODELS) {
      for (const personGeneration of PERSON_GENERATION_MODES) {
        const body = {
          instances: [baseInstance],
          parameters: {
            aspectRatio,
            sampleCount: 1,
            durationSeconds: normalizedDuration,
            ...(personGeneration ? { personGeneration } : {}),
          },
        };

        const resp = await fetch(`${API_BASE}/models/${model}:predictLongRunning`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(body),
        });

        if (resp.ok) {
          const data = await resp.json();
          const operationName = data.name;
          if (!operationName) {
            throw new Error(`No operation name returned from ${model}`);
          }
          console.log(
            `Veo operation started with model ${model}: ${operationName} (${normalizedDuration}s, personGeneration=${personGeneration ?? "default"}, attempt=${attempt.label})`,
          );
          return { operationName, model, durationSeconds: normalizedDuration };
        }

        const errText = await resp.text();
        lastError = `${resp.status} - ${errText}`;
        console.error(
          `Veo start failed for ${model} [${resp.status}] with personGeneration=${personGeneration ?? "default"}, attempt=${attempt.label}:`,
          errText,
        );

        const unsupportedPersonMode =
          resp.status === 400 && errText.includes("personGeneration") && personGeneration;
        if (unsupportedPersonMode) {
          continue;
        }

        if (resp.status === 429) {
          sawQuotaError = true;
          continue;
        }

        const unsupportedUseCase =
          resp.status === 400 && errText.includes("Your use case is currently not supported");
        if (unsupportedUseCase) {
          unsupportedUseCaseError = new VeoStartError(
            `Veo rejected this scene setup. Try a simpler scene or animate without transition frames. (${model})`,
            400,
            lastError,
            "unsupported_use_case",
          );
          continue;
        }

        if (resp.status === 404) {
          lastNotFoundError = new VeoStartError(
            `Veo model unavailable (${model}): ${lastError}`,
            404,
            lastError,
            "model_unavailable",
          );
          continue;
        }

        if (resp.status === 400) {
          unsupportedUseCaseError ??= new VeoStartError(
            `Veo API error (${model}): ${lastError}`,
            400,
            lastError,
            "unsupported_use_case",
          );
          continue;
        }

        throw new VeoStartError(`Veo API error (${model}): ${lastError}`, resp.status, errText, "veo_error");
      }
    }
  }

  if (unsupportedUseCaseError) {
    throw unsupportedUseCaseError;
  }

  if (sawQuotaError) {
    throw new VeoStartError(
      `Veo API quota exceeded across available models: ${lastError}`,
      429,
      lastError,
      "quota_exceeded",
    );
  }

  if (lastNotFoundError) {
    throw new VeoStartError(
      `No working Veo model is currently available: ${lastNotFoundError.details}`,
      503,
      lastNotFoundError.details,
      "model_unavailable",
    );
  }

  throw new VeoStartError(`No compatible Veo model available: ${lastError}`, 500, lastError, "veo_error");
}

async function pollOperation(
  apiKey: string,
  operationName: string,
): Promise<{ videoUri: string; mimeType: string } | null> {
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
        throw new Error(`Veo operation failed: ${errText}`);
      }
      continue;
    }

    const data = await resp.json();

    if (data.done) {
      if (data.error) {
        throw new VeoStartError(
          `Veo error: ${JSON.stringify(data.error)}`,
          502,
          JSON.stringify(data.error),
          "veo_error",
        );
      }
      const samples = data.response?.generateVideoResponse?.generatedSamples;
      if (!samples?.length) {
        throw new VeoStartError(
          "Veo completed the job but returned no video clip.",
          422,
          JSON.stringify(data.response ?? data),
          "empty_result",
        );
      }
      return {
        videoUri: samples[0].video.uri,
        mimeType: samples[0].video.mimeType || "video/mp4",
      };
    }

    console.log(`Polling... ${Math.round((Date.now() - startTime) / 1000)}s elapsed`);
  }

  return null;
}

async function downloadAndStoreVideo(
  apiKey: string,
  videoUri: string,
  storagePath: string,
  sb: any,
): Promise<string> {
  let resp = await fetch(videoUri, {
    headers: { "x-goog-api-key": apiKey },
  });

  if (!resp.ok) {
    const downloadUrl = `${videoUri}${videoUri.includes("?") ? "&" : "?"}key=${apiKey}`;
    resp = await fetch(downloadUrl);
  }

  if (!resp.ok) {
    resp = await fetch(videoUri);
  }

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
    const {
      projectId, sceneIndex, prompt, aspectRatio,
      imageUrl, nextImageUrl, durationSeconds,
    } = await req.json();

    const VERTEX_AI_API_KEY = Deno.env.get("VERTEX_AI_API_KEY");
    if (!VERTEX_AI_API_KEY) throw new Error("VERTEX_AI_API_KEY is not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const startFrame = imageUrl ? await imageUrlToBase64(imageUrl) : null;
    if (startFrame) console.log(`Loaded start frame for scene ${sceneIndex} (${startFrame.mimeType})`);

    const endFrame = nextImageUrl ? await imageUrlToBase64(nextImageUrl) : null;
    if (endFrame) console.log(`Loaded end frame for scene ${sceneIndex} (${endFrame.mimeType})`);

    const requestedDuration = durationSeconds || 8;
    console.log(`Starting Veo for scene ${sceneIndex}: requested ${requestedDuration}s, normalized ${normalizeVeoDuration(requestedDuration)}s, "${prompt.substring(0, 80)}..."`);

    const { operationName, model, durationSeconds: usedDuration } = await startVideoGeneration(
      VERTEX_AI_API_KEY,
      prompt,
      aspectRatio || "9:16",
      requestedDuration,
      startFrame,
      endFrame,
    );

    const result = await pollOperation(VERTEX_AI_API_KEY, operationName);

    if (!result) {
      return new Response(
        JSON.stringify({ error: "Video generation timed out.", operationName }),
        { status: 202, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
    const publicVideoUrl = await downloadAndStoreVideo(VERTEX_AI_API_KEY, result.videoUri, storagePath, sb);

    const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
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
      model: `google/${model}`,
      call_type: "veo_video_scene",
      block_index: sceneIndex,
    });

    console.log(`Scene ${sceneIndex} video generated successfully`);

    return new Response(
      JSON.stringify({ success: true, videoUrl: publicVideoUrl, sceneIndex, durationSeconds: usedDuration }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("generate-veo-video error:", err);
    const status = err instanceof VeoStartError ? err.status : 500;
    const code = err instanceof VeoStartError ? err.code ?? "veo_error" : "veo_error";
    return new Response(
      JSON.stringify({ error: err.message, code }),
      { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});