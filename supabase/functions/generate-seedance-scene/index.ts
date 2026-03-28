import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const KIE_API_URL = "https://api.kie.ai/api/v1/jobs/createTask";
const MAX_SUBMISSION_RETRIES = 3;

function extractTaskId(data: any): string | null {
  const candidates = [
    data?.data?.taskId,
    data?.taskId,
    data?.data?.task_id,
    data?.task_id,
    data?.data?.id,
    data?.id,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string") {
      const trimmed = candidate.trim();
      if (trimmed && trimmed.toLowerCase() !== "unknown" && trimmed.toLowerCase() !== "null") {
        return trimmed;
      }
    }
  }

  return null;
}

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

    // Duration: Seedance 1.5 Pro supports 4, 8, or 12 seconds only
    const validDurations = [4, 8, 12];
    const targetDur = durationSeconds || 12;
    const kieDuration = String(validDurations.reduce((prev, curr) =>
      Math.abs(curr - targetDur) < Math.abs(prev - targetDur) ? curr : prev
    ));

    // Build webhook URL with sceneIndex and totalScenes
    const webhookParams = new URLSearchParams({ projectId });
    if (sceneIndex !== undefined && sceneIndex !== null) {
      webhookParams.set("sceneIndex", String(sceneIndex));
    }
    if (totalScenes !== undefined && totalScenes !== null) {
      webhookParams.set("totalScenes", String(totalScenes));
    }
    const callBackUrl = `${supabaseUrl}/functions/v1/kie-webhook?${webhookParams.toString()}`;

    // Seedance 1.5 Pro — single model, mode determined by presence of image_urls
    const useImageToVideo = !!referenceImageUrl;
    const model = "bytedance/seedance-1.5-pro";

    // Seedance 2.0 prompt length limit — truncate to stay safe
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

    console.log(`[Kie/Seedance2/${model}] Submitting video (${kieDuration}s, ${kieAspectRatio}) for project ${projectId}, scene ${sceneIndex ?? 0}/${totalScenes ?? 1}`);
    console.log(`[Kie/Seedance2/${model}] Reference image: ${useImageToVideo ? referenceImageUrl.substring(0, 100) : "none (text-only)"}`);
    console.log(`[Kie/Seedance2/${model}] Prompt (first 200 chars): ${prompt.substring(0, 200)}...`);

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
          console.error(`[Kie/Seedance2/${model}] Submission attempt ${attempt}/${MAX_SUBMISSION_RETRIES} failed [${resp.status}]:`, errText);
          
          // Don't retry on 4xx client errors (except 429 rate limit)
          if (resp.status >= 400 && resp.status < 500 && resp.status !== 429) {
            break;
          }
          
          // Wait before retry (exponential backoff)
          if (attempt < MAX_SUBMISSION_RETRIES) {
            const waitMs = attempt * 3000;
            console.log(`[Kie/Seedance2/${model}] Waiting ${waitMs}ms before retry...`);
            await new Promise(r => setTimeout(r, waitMs));
          }
          continue;
        }

        const rawText = await resp.text();
        console.log(`[Kie/Seedance2/${model}] Raw submit response (attempt ${attempt}): ${rawText.substring(0, 500)}`);

        let data: any;
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch (parseErr) {
          lastError = `Kie.ai submit returned non-JSON success payload: ${rawText.substring(0, 300)}`;
          console.error(`[Kie/Seedance2/${model}] Could not parse success payload:`, parseErr);

          if (attempt < MAX_SUBMISSION_RETRIES) {
            await new Promise(r => setTimeout(r, attempt * 3000));
          }
          continue;
        }

        const taskId = extractTaskId(data);
        if (!taskId) {
          lastError = `Kie.ai submit returned 200 but no valid taskId: ${rawText.substring(0, 300)}`;
          console.error(`[Kie/Seedance2/${model}] Missing valid taskId in submit response`, data);

          if (attempt < MAX_SUBMISSION_RETRIES) {
            await new Promise(r => setTimeout(r, attempt * 3000));
          }
          continue;
        }

        console.log(`[Kie/Seedance2/${model}] Task submitted (attempt ${attempt}): ${taskId}`);

        return new Response(
          JSON.stringify({ success: true, taskId, mode: "webhook", model, sceneIndex }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      } catch (fetchErr) {
        lastError = `Network error: ${fetchErr instanceof Error ? fetchErr.message : String(fetchErr)}`;
        console.error(`[Kie/Seedance2/${model}] Submission attempt ${attempt}/${MAX_SUBMISSION_RETRIES} network error:`, fetchErr);
        if (attempt < MAX_SUBMISSION_RETRIES) {
          await new Promise(r => setTimeout(r, attempt * 3000));
        }
      }
    }

    // All submission retries failed
    throw new Error(`All ${MAX_SUBMISSION_RETRIES} submission attempts failed. Last error: ${lastError}`);
  } catch (err) {
    console.error("generate-seedance-scene error:", err);

    try {
      if (reqBody?.projectId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);
        
        const { data: proj } = await sb.from("projects").select("user_id, text_content, status").eq("id", reqBody.projectId).single();
        
        if (proj?.status === "failed") {
          console.log(`generate-seedance-scene: project ${reqBody.projectId} already failed, skipping`);
        } else {
          const textContent = (proj?.text_content || {}) as Record<string, any>;
          const pipeline = textContent.pipeline || {};
          const retries = pipeline.retries || {};
          const sceneKey = String(reqBody.sceneIndex ?? 0);
          const currentRetryCount = retries[sceneKey] || 0;

          if (currentRetryCount < 5) {
            retries[sceneKey] = currentRetryCount + 1;
            pipeline.retries = retries;
            textContent.pipeline = pipeline;
            await sb.from("projects").update({ text_content: textContent, updated_at: new Date().toISOString() }).eq("id", reqBody.projectId);

            console.log(`generate-seedance-scene: submission failed, scheduling retry ${currentRetryCount + 1}/5 for scene ${sceneKey}`);

            const selfUrl = `${supabaseUrl}/functions/v1/generate-seedance-scene`;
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
            console.error(`generate-seedance-scene: all retries exhausted for project ${reqBody.projectId} scene ${sceneKey}`);
            const videoLength = textContent?.intake_inputs?.videoLength || 15;
            const refundAmount = videoLength >= 30 ? 25 : 15;
            if (proj?.user_id) {
              await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Seedance video generation failed after retries — refund (${refundAmount} credits)` });
            }
            textContent.failureReason = "Video generation service is temporarily unavailable. Please try again later.";
            await sb.from("projects").update({ status: "failed", text_content: textContent, updated_at: new Date().toISOString() }).eq("id", reqBody.projectId);
            await sb.from("generation_failures").insert({ project_id: reqBody.projectId, user_id: proj?.user_id || "", error_summary: `Seedance video submission failed after all retries: ${err.message}` });
          }
        }
      }
    } catch (cleanupErr) {
      console.error("Error handling failed:", cleanupErr);
    }

    return new Response(
      JSON.stringify({ error: "Seedance video generation submission failed. Retrying automatically.", code: "submission_error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
