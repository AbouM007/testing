import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const KIE_API_URL = "https://api.kie.ai/api/v1/jobs/createTask";
const MAX_SUBMISSION_RETRIES = 3;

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

    // ── RETRY SUBMISSION UP TO 3 TIMES ──
    let lastError = "";
    for (let attempt = 1; attempt <= MAX_SUBMISSION_RETRIES; attempt++) {
      try {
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
          lastError = `Kie.ai submit error [${resp.status}]: ${errText}`;
          console.error(`[Kie/${model}] Submission attempt ${attempt}/${MAX_SUBMISSION_RETRIES} failed [${resp.status}]:`, errText);
          
          // Don't retry on 4xx client errors (except 429 rate limit)
          if (resp.status >= 400 && resp.status < 500 && resp.status !== 429) {
            break;
          }
          
          // Wait before retry (exponential backoff)
          if (attempt < MAX_SUBMISSION_RETRIES) {
            const waitMs = attempt * 3000;
            console.log(`[Kie/${model}] Waiting ${waitMs}ms before retry...`);
            await new Promise(r => setTimeout(r, waitMs));
          }
          continue;
        }

        const data = await resp.json();
        const taskId = data?.data?.taskId || data?.taskId || "unknown";
        console.log(`[Kie/${model}] Task submitted (attempt ${attempt}): ${taskId}`);

        return new Response(
          JSON.stringify({ success: true, taskId, mode: "webhook", model, sceneIndex }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      } catch (fetchErr) {
        lastError = `Network error: ${fetchErr instanceof Error ? fetchErr.message : String(fetchErr)}`;
        console.error(`[Kie/${model}] Submission attempt ${attempt}/${MAX_SUBMISSION_RETRIES} network error:`, fetchErr);
        if (attempt < MAX_SUBMISSION_RETRIES) {
          await new Promise(r => setTimeout(r, attempt * 3000));
        }
      }
    }

    // All submission retries failed — throw to trigger error handling
    throw new Error(`All ${MAX_SUBMISSION_RETRIES} submission attempts failed. Last error: ${lastError}`);
  } catch (err) {
    console.error("generate-veo-video error:", err);

    // DON'T fail the project here — the kie-webhook retry mechanism handles retries.
    // Only log the error. The project stays in "generating" status.
    // If the submission fails, the webhook won't fire, but the kie-webhook retry
    // won't trigger either. In that case, we need to explicitly trigger a retry.
    try {
      if (reqBody?.projectId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);
        
        const { data: proj } = await sb.from("projects").select("user_id, text_content, status").eq("id", reqBody.projectId).single();
        
        // If project already failed, skip
        if (proj?.status === "failed") {
          console.log(`generate-veo-video: project ${reqBody.projectId} already failed, skipping`);
        } else {
          // Simulate a webhook failure to trigger the retry mechanism in kie-webhook
          const textContent = (proj?.text_content || {}) as Record<string, any>;
          const pipeline = textContent.pipeline || {};
          const retries = pipeline.retries || {};
          const sceneKey = String(reqBody.sceneIndex ?? 0);
          const currentRetryCount = retries[sceneKey] || 0;

          if (currentRetryCount < 5) {
            // Increment retry and re-fire after a delay
            retries[sceneKey] = currentRetryCount + 1;
            pipeline.retries = retries;
            textContent.pipeline = pipeline;
            await sb.from("projects").update({ text_content: textContent, updated_at: new Date().toISOString() }).eq("id", reqBody.projectId);

            console.log(`generate-veo-video: submission failed, scheduling retry ${currentRetryCount + 1}/5 for scene ${sceneKey}`);

            // Re-fire self after a delay
            const selfUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
            EdgeRuntime.waitUntil(
              new Promise(r => setTimeout(r, 10000)).then(() =>
                fetch(selfUrl, {
                  method: "POST",
                  headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
                  body: JSON.stringify(reqBody),
                }).catch(e => console.error("Self-retry failed:", e))
              )
            );
          } else {
            // All retries exhausted — now fail the project
            console.error(`generate-veo-video: all retries exhausted for project ${reqBody.projectId} scene ${sceneKey}`);
            const videoLength = textContent?.intake_inputs?.videoLength || 15;
            const refundAmount = videoLength >= 30 ? 25 : 15;
            if (proj?.user_id) {
              await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video ad submission failed after retries — refund (${refundAmount} credits)` });
            }
            textContent.failureReason = "Video generation service is temporarily unavailable. Please try again later.";
            await sb.from("projects").update({ status: "failed", text_content: textContent, updated_at: new Date().toISOString() }).eq("id", reqBody.projectId);
            await sb.from("generation_failures").insert({ project_id: reqBody.projectId, user_id: proj?.user_id || "", error_summary: `Video submission failed after all retries: ${err.message}` });
          }
        }
      }
    } catch (cleanupErr) {
      console.error("Error handling failed:", cleanupErr);
    }

    return new Response(
      JSON.stringify({ error: "Video generation submission failed. Retrying automatically.", code: "submission_error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
