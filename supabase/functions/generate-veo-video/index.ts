import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const VEO_MODEL = "veo-3.0-generate-preview";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MAX_POLL_TIME_MS = 240_000; // 4 minutes max polling
const POLL_INTERVAL_MS = 10_000; // poll every 10 seconds

async function startVideoGeneration(
  apiKey: string,
  prompt: string,
  aspectRatio: string,
  imageBase64?: string,
): Promise<string> {
  const instance: any = { prompt };

  // If we have a starting frame image, include it
  if (imageBase64) {
    instance.image = {
      bytesBase64Encoded: imageBase64,
    };
  }

  const body: any = {
    instances: [instance],
    parameters: {
      aspectRatio,
      sampleCount: 1,
      durationSeconds: 8,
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
  // The response contains the operation name for polling
  const operationName = data.name;
  if (!operationName) {
    throw new Error("No operation name returned from Veo 3");
  }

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

    const resp = await fetch(
      `${API_BASE}/${operationName}?key=${apiKey}`,
      { method: "GET" },
    );

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`Poll failed [${resp.status}]:`, errText);
      // Don't throw — keep polling unless it's a permanent error
      if (resp.status === 404 || resp.status === 400) {
        throw new Error(`Veo 3 operation failed: ${errText}`);
      }
      continue;
    }

    const data = await resp.json();

    if (data.done) {
      // Check for errors
      if (data.error) {
        throw new Error(`Veo 3 generation error: ${JSON.stringify(data.error)}`);
      }

      // Extract generated video
      const samples = data.response?.generateVideoResponse?.generatedSamples;
      if (!samples || samples.length === 0) {
        throw new Error("No video samples generated");
      }

      const video = samples[0].video;
      return {
        videoUri: video.uri,
        mimeType: video.mimeType || "video/mp4",
      };
    }

    const elapsed = Math.round((Date.now() - startTime) / 1000);
    console.log(`Polling... ${elapsed}s elapsed, done=${data.done}`);
  }

  console.error("Veo 3 polling timed out");
  return null;
}

async function downloadAndStoreVideo(
  apiKey: string,
  videoUri: string,
  storagePath: string,
  sb: any,
): Promise<string> {
  // The video URI from Veo is a Google-hosted URL that may need the API key
  let downloadUrl = videoUri;
  if (!videoUri.includes("key=")) {
    downloadUrl = `${videoUri}${videoUri.includes("?") ? "&" : "?"}key=${apiKey}`;
  }

  const resp = await fetch(downloadUrl);
  if (!resp.ok) {
    // Try without key — some URIs are publicly accessible
    const resp2 = await fetch(videoUri);
    if (!resp2.ok) {
      throw new Error(`Failed to download video: ${resp.status}`);
    }
    const buffer = await resp2.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    await sb.storage.from("landing-images").upload(storagePath, bytes, {
      contentType: "video/mp4",
      upsert: true,
    });
  } else {
    const buffer = await resp.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    await sb.storage.from("landing-images").upload(storagePath, bytes, {
      contentType: "video/mp4",
      upsert: true,
    });
  }

  const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
  return urlData.publicUrl;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { projectId, sceneIndex, prompt, aspectRatio, imageUrl } = await req.json();

    const VERTEX_AI_API_KEY = Deno.env.get("VERTEX_AI_API_KEY");
    if (!VERTEX_AI_API_KEY) {
      throw new Error("VERTEX_AI_API_KEY is not configured");
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    // Optionally fetch the storyboard image as base64 starting frame
    let imageBase64: string | undefined;
    if (imageUrl) {
      try {
        const imgResp = await fetch(imageUrl);
        if (imgResp.ok) {
          const imgBuffer = await imgResp.arrayBuffer();
          // Convert to base64
          const bytes = new Uint8Array(imgBuffer);
          let binary = "";
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          imageBase64 = btoa(binary);
          console.log(`Loaded starting frame: ${bytes.length} bytes`);
        }
      } catch (err) {
        console.warn("Could not load starting frame image:", err);
      }
    }

    // Step 1: Start Veo 3 generation
    console.log(`Starting Veo 3 for scene ${sceneIndex}: "${prompt.substring(0, 100)}..."`);
    const operationName = await startVideoGeneration(
      VERTEX_AI_API_KEY,
      prompt,
      aspectRatio || "9:16",
      imageBase64,
    );

    // Step 2: Poll for completion
    console.log("Polling for video completion...");
    const result = await pollOperation(VERTEX_AI_API_KEY, operationName);

    if (!result) {
      return new Response(
        JSON.stringify({
          error: "Video generation timed out. The video may still be processing.",
          operationName,
        }),
        {
          status: 202,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Step 3: Download video and store in Supabase storage
    const storagePath = `video-ads/${projectId}/scene-${sceneIndex}-video.mp4`;
    console.log(`Downloading and storing video: ${storagePath}`);
    const publicVideoUrl = await downloadAndStoreVideo(
      VERTEX_AI_API_KEY,
      result.videoUri,
      storagePath,
      sb,
    );

    // Step 4: Update the project's generated_images with the video URL
    const { data: project } = await sb
      .from("projects")
      .select("generated_images")
      .eq("id", projectId)
      .single();

    if (project?.generated_images) {
      const images = project.generated_images as any[];
      if (images[sceneIndex]) {
        images[sceneIndex].videoUrl = publicVideoUrl;
        await sb
          .from("projects")
          .update({
            generated_images: images,
            updated_at: new Date().toISOString(),
          })
          .eq("id", projectId);
      }
    }

    // Log cost
    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: `google/${VEO_MODEL}`,
      call_type: "veo_video_scene",
      block_index: sceneIndex,
    });

    console.log(`Scene ${sceneIndex} video generated successfully`);

    return new Response(
      JSON.stringify({
        success: true,
        videoUrl: publicVideoUrl,
        sceneIndex,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (err) {
    console.error("generate-veo-video error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
