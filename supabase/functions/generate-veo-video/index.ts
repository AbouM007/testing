import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const KIE_API_URL = "https://api.kie.ai/api/v1/jobs/createTask";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let reqBody: any = {};
  try {
    reqBody = await req.json();
    const { projectId, prompt, aspectRatio, durationSeconds, referenceImageUrl, sceneIndex, totalScenes } = reqBody;

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
    if (!KIE_API_KEY) throw new Error("KIE_API_KEY is not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

    // Map aspect ratio to Kie.ai format
    let kieAspectRatio = "portrait";
    if (aspectRatio === "16:9") kieAspectRatio = "landscape";
    else if (aspectRatio === "1:1") kieAspectRatio = "square";

    // Duration: "10" or "15"
    const kieDuration = (durationSeconds || 15) >= 15 ? "15" : "10";

    // Build webhook URL with sceneIndex and totalScenes
    const webhookParams = new URLSearchParams({ projectId });
    if (sceneIndex !== undefined && sceneIndex !== null) {
      webhookParams.set("sceneIndex", String(sceneIndex));
    }
    if (totalScenes !== undefined && totalScenes !== null) {
      webhookParams.set("totalScenes", String(totalScenes));
    }
    const callBackUrl = `${supabaseUrl}/functions/v1/kie-webhook?${webhookParams.toString()}`;

    // Decide model: image-to-video if we have a product image, otherwise text-to-video
    const useImageToVideo = !!referenceImageUrl;
    const model = useImageToVideo ? "sora-2-image-to-video" : "sora-2-text-to-video";

    // Kie.ai/Sora2 has a prompt length limit (~1000 chars). Truncate to stay safe.
    const maxPromptLength = 950;
    const trimmedPrompt = prompt.length > maxPromptLength
      ? prompt.substring(0, maxPromptLength).replace(/\s+\S*$/, '') + '...'
      : prompt;

    const input: any = {
      prompt: trimmedPrompt,
      aspect_ratio: kieAspectRatio,
      n_frames: kieDuration,
      remove_watermark: true,
      upload_method: "s3",
    };

    // Add the product image as first frame for image-to-video
    if (useImageToVideo) {
      input.image_urls = [referenceImageUrl];
    }

    const kieBody = {
      model,
      callBackUrl,
      input,
    };

    console.log(`[Kie/${model}] Submitting video (${kieDuration}s, ${kieAspectRatio}) for project ${projectId}, scene ${sceneIndex ?? 0}/${totalScenes ?? 1}`);
    console.log(`[Kie/${model}] Reference image: ${useImageToVideo ? referenceImageUrl.substring(0, 100) : "none (text-only)"}`);
    console.log(`[Kie/${model}] Prompt (first 200 chars): ${prompt.substring(0, 200)}...`);

    const resp = await fetch(KIE_API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${KIE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(kieBody),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`Kie.ai submit failed [${resp.status}]:`, errText);
      throw new Error(`Kie.ai submit error [${resp.status}]: ${errText}`);
    }

    const data = await resp.json();
    const taskId = data?.data?.taskId || data?.taskId || "unknown";
    console.log(`[Kie/${model}] Task submitted: ${taskId}`);

    return new Response(
      JSON.stringify({ success: true, taskId, mode: "webhook", model, sceneIndex }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("generate-veo-video error:", err);

    // Cleanup: refund credits and mark project failed (only for single-scene or if this is a critical failure)
    try {
      if (reqBody?.projectId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);
        const { data: proj } = await sb.from("projects").select("user_id").eq("id", reqBody.projectId).single();

        if (proj?.user_id) {
          const refundAmount = (reqBody.durationSeconds ?? 15) >= 30 ? 25 : 15;
          await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video ad generation failed — refund (${refundAmount} credits)` });
        }
        await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", reqBody.projectId);
        await sb.from("generation_failures").insert({ project_id: reqBody.projectId, user_id: proj?.user_id || "", error_summary: `Video provider error: ${err.message}` });
      }
    } catch (cleanupErr) {
      console.error("Cleanup error:", cleanupErr);
    }

    return new Response(
      JSON.stringify({ error: "Video generation failed. Please try again later.", code: "generation_error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
