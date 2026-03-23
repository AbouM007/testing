import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const FAL_BASE = "https://queue.fal.run";
const IMAGE_TO_VIDEO_MODEL = "fal-ai/kling-video/v3/standard/image-to-video";
const TEXT_TO_VIDEO_MODEL = "fal-ai/kling-video/v3/standard/text-to-video";

const NEGATIVE_PROMPT = "scene cuts, transitions, jump cuts, multiple camera angles, split screen, text overlay, subtitles, captions, watermarks, logos, CGI, 3D render, animation, cartoon, illustration, painting, drawing, unrealistic skin, plastic skin, mannequin, blurry face, distorted face, extra fingers, deformed hands, letterboxing, pillarboxing, black bars, phone mockup, browser frame, UI elements";

/** Clamp duration to valid Kling v3 range.
 *  image-to-video: 3-15s, text-to-video: 5 or 10s only */
function normalizeKlingDuration(seconds: number, hasImage: boolean): string {
  if (hasImage) {
    return String(Math.max(3, Math.min(15, Math.round(seconds))));
  }
  // text-to-video only supports "5" or "10"
  return seconds >= 8 ? "10" : "5";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { projectId, sceneIndex, prompt, aspectRatio, imageUrl, durationSeconds,
            pipeline, totalScenes } = await req.json();

    const FAL_KEY = Deno.env.get("FAL_KEY");
    if (!FAL_KEY) throw new Error("FAL_KEY is not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

    const hasImage = !!imageUrl;
    const duration = normalizeKlingDuration(durationSeconds || 15, hasImage);
    const model = hasImage ? IMAGE_TO_VIDEO_MODEL : TEXT_TO_VIDEO_MODEL;

    // Truncate prompt if needed — keep start (scene) + end (voice/narration/rules)
    let finalPrompt = prompt;
    if (finalPrompt.length > 2500) {
      console.warn(`Prompt over limit (${finalPrompt.length} chars), smart-trimming`);
      finalPrompt = finalPrompt.substring(0, 1800) + " ... " + finalPrompt.substring(finalPrompt.length - 695);
    }

    const body: Record<string, any> = {
      prompt: finalPrompt,
      duration,
      aspect_ratio: aspectRatio || "9:16",
      negative_prompt: NEGATIVE_PROMPT,
      // Explicitly disable Kling's native audio — it produces random English speech.
      // ElevenLabs voiceover is lip-synced separately via fal-ai/sync-lipsync.
      with_audio: false,
    };
    if (hasImage) body.start_image_url = imageUrl;

    // Build webhook URL with context params
    const webhookUrl = `${supabaseUrl}/functions/v1/fal-webhook?projectId=${projectId}&sceneIndex=${sceneIndex}&totalScenes=${totalScenes || 1}`;

    console.log(`Submitting scene ${sceneIndex} to ${model} (${duration}s, image=${hasImage}, ar=${aspectRatio})`);
    console.log(`Webhook: ${webhookUrl}`);

    const resp = await fetch(`${FAL_BASE}/${model}?fal_webhook=${encodeURIComponent(webhookUrl)}`, {
      method: "POST",
      headers: {
        "Authorization": `Key ${FAL_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`fal.ai submit failed [${resp.status}]:`, errText);

      // If image-to-video fails, retry as text-only
      if (hasImage) {
        console.log(`Retrying scene ${sceneIndex} without image`);
        body.start_image_url = undefined;
        delete body.start_image_url;
        const retryModel = TEXT_TO_VIDEO_MODEL;
        const retryResp = await fetch(`${FAL_BASE}/${retryModel}?fal_webhook=${encodeURIComponent(webhookUrl)}`, {
          method: "POST",
          headers: { "Authorization": `Key ${FAL_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!retryResp.ok) {
          const retryErr = await retryResp.text();
          throw new Error(`fal.ai retry failed [${retryResp.status}]: ${retryErr}`);
        }
        const retryData = await retryResp.json();
        console.log(`Scene ${sceneIndex} submitted (text-only retry): ${retryData.request_id}`);
        return new Response(
          JSON.stringify({ success: true, requestId: retryData.request_id, sceneIndex, mode: "webhook" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      throw new Error(`fal.ai submit error [${resp.status}]: ${errText}`);
    }

    const data = await resp.json();
    console.log(`Scene ${sceneIndex} submitted: ${data.request_id} — fal.ai will call webhook when done`);

    return new Response(
      JSON.stringify({ success: true, requestId: data.request_id, sceneIndex, mode: "webhook" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("generate-veo-video error:", err);

    // Handle pipeline failure
    try {
      const body = await req.clone().json().catch(() => ({}));
      if (body?.pipeline && body?.projectId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);
        const { data: proj } = await sb.from("projects").select("user_id, generated_images").eq("id", body.projectId).single();
        const images = (proj?.generated_images as any[]) || [];
        const completed = images.filter((img: any) => img?.videoUrl).length;

        if (completed === 0) {
          if (proj?.user_id) {
            await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: 12, p_type: "refund", p_description: "Video ad generation failed — refund" });
          }
          await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", body.projectId);
          await sb.from("generation_failures").insert({ project_id: body.projectId, user_id: proj?.user_id || "", error_summary: `Scene failed: ${err.message}` });
        } else {
          await sb.from("projects").update({ status: "ready", generated_images: images.filter((i: any) => i?.videoUrl), updated_at: new Date().toISOString() }).eq("id", body.projectId);
        }
      }
    } catch (cleanupErr) {
      console.error("Cleanup error:", cleanupErr);
    }

    return new Response(
      JSON.stringify({ error: err.message, code: "kling_error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
