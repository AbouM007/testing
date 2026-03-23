import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const VEO_MODEL = "veo-3.0-generate-preview";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MAX_POLL_TIME_MS = 300_000; // 5 minutes max polling
const POLL_INTERVAL_MS = 10_000;

async function imageUrlToBase64(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const buf = await resp.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  } catch {
    return null;
  }
}

async function startVideoGeneration(
  apiKey: string,
  prompt: string,
  aspectRatio: string,
  durationSeconds: number,
  startFrameBase64?: string,
  endFrameBase64?: string,
): Promise<string> {
  const instance: any = { prompt };

  // Use start frame (current scene image) for visual continuity
  if (startFrameBase64) {
    instance.image = { bytesBase64Encoded: startFrameBase64 };
  }

  // Use end frame (next scene image) to guide transition
  if (endFrameBase64) {
    instance.endImage = { bytesBase64Encoded: endFrameBase64 };
  }

  const body: any = {
    instances: [instance],
    parameters: {
      aspectRatio,
      sampleCount: 1,
      durationSeconds: Math.min(Math.max(durationSeconds, 5), 8),
      personGeneration: "allow_all",
    },
  };

  const resp = await fetch(
    `${API_BASE}/models/${VEO_MODEL}:predictLongRunning?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  if (!resp.ok) {
    const errText = await resp.text();
    console.error(`Veo 3 start failed [${resp.status}]:`, errText);
    throw new Error(`Veo 3 API error: ${resp.status} - ${errText}`);
  }

  const data = await resp.json();
  const operationName = data.name;
  if (!operationName) throw new Error("No operation name returned from Veo 3");

  console.log(`Veo 3 operation started: ${operationName}`);
  return operationName;
}

async function pollOperation(
  apiKey: string,
  operationName: string,
): Promise<{ videoUri: string; mimeType: string } | null> {
  const startTime = Date.now();

  while (Date.now() - startTime < MAX_POLL_TIME_MS) {
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

    const resp = await fetch(`${API_BASE}/${operationName}?key=${apiKey}`, { method: "GET" });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`Poll failed [${resp.status}]:`, errText);
      if (resp.status === 404 || resp.status === 400) {
        throw new Error(`Veo 3 operation failed: ${errText}`);
      }
      continue;
    }

    const data = await resp.json();

    if (data.done) {
      if (data.error) throw new Error(`Veo 3 error: ${JSON.stringify(data.error)}`);
      const samples = data.response?.generateVideoResponse?.generatedSamples;
      if (!samples?.length) throw new Error("No video samples generated");
      return { videoUri: samples[0].video.uri, mimeType: samples[0].video.mimeType || "video/mp4" };
    }

    console.log(`Polling... ${Math.round((Date.now() - startTime) / 1000)}s elapsed`);
  }

  return null;
}

async function downloadAndStoreVideo(
  apiKey: string, videoUri: string, storagePath: string, sb: any,
): Promise<string> {
  const downloadUrl = videoUri.includes("key=") ? videoUri : `${videoUri}${videoUri.includes("?") ? "&" : "?"}key=${apiKey}`;

  let buffer: ArrayBuffer;
  const resp = await fetch(downloadUrl);
  if (resp.ok) {
    buffer = await resp.arrayBuffer();
  } else {
    const resp2 = await fetch(videoUri);
    if (!resp2.ok) throw new Error(`Failed to download video: ${resp.status}`);
    buffer = await resp2.arrayBuffer();
  }

  await sb.storage.from("landing-images").upload(storagePath, new Uint8Array(buffer), {
    contentType: "video/mp4", upsert: true,
  });

  const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
  return urlData.publicUrl;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const {
      projectId, sceneIndex, prompt, aspectRatio,
      imageUrl,         // Current scene image (start frame)
      nextImageUrl,     // Next scene image (end frame) — for visual continuity
      durationSeconds,  // Target duration for this clip (6-8s)
    } = await req.json();

    const VERTEX_AI_API_KEY = Deno.env.get("VERTEX_AI_API_KEY");
    if (!VERTEX_AI_API_KEY) throw new Error("VERTEX_AI_API_KEY is not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    // Load start frame (current scene storyboard image)
    const startFrameBase64 = imageUrl ? await imageUrlToBase64(imageUrl) : undefined;
    if (startFrameBase64) console.log(`Loaded start frame for scene ${sceneIndex}`);

    // Load end frame (next scene storyboard image) for continuity
    const endFrameBase64 = nextImageUrl ? await imageUrlToBase64(nextImageUrl) : undefined;
    if (endFrameBase64) console.log(`Loaded end frame for scene ${sceneIndex}`);

    const clipDuration = durationSeconds || 8;
    console.log(`Starting Veo 3 for scene ${sceneIndex}: ${clipDuration}s, "${prompt.substring(0, 80)}..."`);

    const operationName = await startVideoGeneration(
      VERTEX_AI_API_KEY, prompt, aspectRatio || "9:16",
      clipDuration, startFrameBase64 || undefined, endFrameBase64 || undefined,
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

    // Update project generated_images with video URL
    const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].videoUrl = publicVideoUrl;
        await sb.from("projects").update({
          generated_images: images, updated_at: new Date().toISOString(),
        }).eq("id", projectId);
      }
    }

    await sb.from("generation_costs").insert({
      project_id: projectId, model: `google/${VEO_MODEL}`,
      call_type: "veo_video_scene", block_index: sceneIndex,
    });

    console.log(`Scene ${sceneIndex} video generated successfully`);

    return new Response(
      JSON.stringify({ success: true, videoUrl: publicVideoUrl, sceneIndex }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("generate-veo-video error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
