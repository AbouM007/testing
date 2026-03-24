import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const FAL_BASE = "https://queue.fal.run";
const WAN_IMAGE_TO_VIDEO = "fal-ai/wan-25-preview/image-to-video";
const WAN_TEXT_TO_VIDEO = "fal-ai/wan-25-preview/text-to-video";

const NEGATIVE_PROMPT = "scene cuts, transitions, jump cuts, multiple camera angles, split screen, text overlay, subtitles, captions, watermarks, logos, CGI, 3D render, animation, cartoon, illustration, painting, drawing, unrealistic skin, plastic skin, mannequin, blurry face, distorted face, extra fingers, deformed hands, letterboxing, pillarboxing, black bars, phone mockup, browser frame, UI elements, jitter, bad hands, blur, distortion, hands touching face, product covering mouth";

function normalizeWanDuration(seconds: number): "5" | "10" {
  return seconds > 7 ? "10" : "5";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let reqBody: any = {};
  try {
    reqBody = await req.json();
    const {
      projectId, sceneIndex, prompt, aspectRatio, imageUrl, audioUrl,
      durationSeconds, pipeline, totalScenes, sceneType,
    } = reqBody;

    const FAL_KEY = Deno.env.get("FAL_KEY");
    if (!FAL_KEY) throw new Error("FAL_KEY is not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

    const isBroll = sceneType === "broll";
    const hasImage = !!imageUrl;
    const duration = normalizeWanDuration(durationSeconds || 5);

    // B-roll: prefer text-to-video for product shots (no presenter face needed)
    // A-roll: use image-to-video if start frame available
    const model = isBroll
      ? WAN_TEXT_TO_VIDEO  // B-roll always text-to-video
      : (hasImage ? WAN_IMAGE_TO_VIDEO : WAN_TEXT_TO_VIDEO);

    let finalPrompt = prompt;
    if (finalPrompt.length > 780) {
      const trimmed = finalPrompt.substring(0, 780);
      const lastPeriod = trimmed.lastIndexOf('.');
      finalPrompt = lastPeriod > 400 ? trimmed.substring(0, lastPeriod + 1) : trimmed;
    }

    const body: Record<string, any> = {
      prompt: finalPrompt,
      duration,
      resolution: "720p",
      negative_prompt: NEGATIVE_PROMPT,
      enable_prompt_expansion: false,
    };

    // Only pass image for A-roll scenes
    if (hasImage && !isBroll) body.image_url = imageUrl;

    // Build webhook URL
    const webhookParams = new URLSearchParams({
      projectId, sceneIndex: String(sceneIndex),
      totalScenes: String(totalScenes || 1), stage: "wan",
      sceneType: sceneType || "aroll",
    });
    // A-roll: pass audioUrl for lip-sync
    // B-roll: pass audioUrl for background audio overlay (no lip-sync)
    if (audioUrl) webhookParams.set("audioUrl", audioUrl);

    const webhookUrl = `${supabaseUrl}/functions/v1/fal-webhook?${webhookParams.toString()}`;

    console.log(`Submitting scene ${sceneIndex} (${sceneType || "aroll"}) to ${model} (${duration}s, 720p, image=${hasImage && !isBroll}, audio=${!!audioUrl})`);

    const resp = await fetch(`${FAL_BASE}/${model}?fal_webhook=${encodeURIComponent(webhookUrl)}`, {
      method: "POST",
      headers: { "Authorization": `Key ${FAL_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`Wan 2.5 submit failed [${resp.status}]:`, errText);

      // If image-to-video fails, retry as text-only (A-roll only)
      if (hasImage && !isBroll) {
        console.log(`Retrying scene ${sceneIndex} without image`);
        delete body.image_url;
        const retryResp = await fetch(`${FAL_BASE}/${WAN_TEXT_TO_VIDEO}?fal_webhook=${encodeURIComponent(webhookUrl)}`, {
          method: "POST",
          headers: { "Authorization": `Key ${FAL_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!retryResp.ok) {
          const retryErr = await retryResp.text();
          throw new Error(`Wan 2.5 retry failed [${retryResp.status}]: ${retryErr}`);
        }
        const retryData = await retryResp.json();
        console.log(`Scene ${sceneIndex} submitted (text-only retry): ${retryData.request_id}`);
        return new Response(
          JSON.stringify({ success: true, requestId: retryData.request_id, sceneIndex, mode: "webhook", model: "wan-2.5" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      throw new Error(`Wan 2.5 submit error [${resp.status}]: ${errText}`);
    }

    const data = await resp.json();
    console.log(`Scene ${sceneIndex} (${sceneType || "aroll"}) submitted to Wan 2.5: ${data.request_id}`);

    return new Response(
      JSON.stringify({ success: true, requestId: data.request_id, sceneIndex, mode: "webhook", model: "wan-2.5" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("generate-veo-video error:", err);

    try {
      const body = reqBody || {};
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
      JSON.stringify({ error: err.message, code: "wan_error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
