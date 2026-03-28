import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const MAX_VIDEO_RETRIES = 5;

// Dynamic refund: look up video length from project to determine 15 or 25 credits
function getRefundCredits(videoLength: number): number {
  if (videoLength >= 30) return 20;
  if (videoLength >= 20) return 15;
  return 10;
}

async function downloadAndStoreVideo(videoUrl: string, storagePath: string, sb: any): Promise<string> {
  const resp = await fetch(videoUrl);
  if (!resp.ok) throw new Error(`Failed to download video: ${resp.status}`);
  const buffer = await resp.arrayBuffer();
  await sb.storage.from("landing-images").upload(storagePath, new Uint8Array(buffer), { contentType: "video/mp4", upsert: true });
  const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
  return urlData.publicUrl;
}

function extractVideoUrl(payload: any): string | null {
  // VEO 3.1 format: data.info.resultUrls or data.info.result_urls
  const info = payload?.data?.info;
  if (info) {
    const veoUrl = info?.resultUrls?.[0] || info?.result_urls?.[0];
    if (veoUrl) return veoUrl;
  }

  const resultJsonStr = payload?.data?.resultJson || payload?.resultJson;
  if (resultJsonStr) {
    try {
      const resultJson = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
      const url = resultJson?.resultUrls?.[0] || resultJson?.url || resultJson?.video_url || null;
      if (url) return url;
    } catch (e) {
      console.error("Failed to parse resultJson:", e);
    }
  }
  return payload?.data?.resultUrl || payload?.data?.videoUrl || payload?.data?.url || null;
}

function getRetryFunctionName(project: any, pipeline: Record<string, any>): string {
  const model = pipeline?.pipelineModel;
  if (model === "seedance") return "generate-seedance-scene";
  return "generate-veo-video";
}

// ─── GROK IMAGINE EXTEND HELPER ───
async function fireGrokExtend(args: {
  supabaseUrl: string;
  supabaseServiceKey: string;
  projectId: string;
  kieTaskId: string;
  prompt: string;
  extend_times: string;
  sceneIndex: number;
  totalScenes: number;
}): Promise<void> {
  const { supabaseUrl, supabaseServiceKey, projectId, kieTaskId, prompt, extend_times, sceneIndex, totalScenes } = args;
  const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
  if (!KIE_API_KEY) throw new Error("KIE_API_KEY not configured");

  const webhookParams = new URLSearchParams({ projectId, sceneIndex: String(sceneIndex), totalScenes: String(totalScenes) });
  const callBackUrl = `${supabaseUrl}/functions/v1/kie-webhook?${webhookParams.toString()}`;

  const body = {
    model: "grok-imagine/extend",
    input: {
      task_id: kieTaskId,
      prompt: prompt.substring(0, 5000),
      extend_at: 0,
      extend_times: extend_times,
    },
    callBackUrl,
  };

  console.log(`[GrokExtend] Firing extend (${extend_times}s) for project ${projectId}, task ${kieTaskId}`);

  const resp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
    method: "POST",
    headers: { "Authorization": `Bearer ${KIE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await resp.json();
  console.log(`[GrokExtend] Response: ${JSON.stringify(data).substring(0, 300)}`);
  if (!resp.ok || data?.code !== 200) {
    throw new Error(`Extend failed: ${JSON.stringify(data).substring(0, 200)}`);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const payload = await req.json();
    console.log(`kie-webhook received:`, JSON.stringify(payload).substring(0, 500));

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId");
    const sceneIndex = parseInt(url.searchParams.get("sceneIndex") || "0", 10);
    const totalScenes = parseInt(url.searchParams.get("totalScenes") || "1", 10);

    if (!projectId) {
      console.error("kie-webhook: missing projectId");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    let state = payload?.data?.state || payload?.state;
    const taskId = payload?.data?.taskId || payload?.taskId || "unknown";

    // VEO 3.1 sends no state field — detect success by checking for result URLs + code 200
    if (!state && payload?.code === 200 && (payload?.data?.info?.resultUrls?.length || payload?.data?.info?.result_urls?.length)) {
      state = "success";
      console.log(`kie-webhook: VEO 3.1 format detected — treating as success`);
    }

    console.log(`kie-webhook: project=${projectId}, scene=${sceneIndex}/${totalScenes}, state=${state}, task=${taskId}`);

    // ─── FAILURE — RETRY LOGIC ───
    if (state === "fail" || state === "failed" || state === "error") {
      const failMsg = payload?.data?.failMsg || payload?.data?.errorMsg || payload?.error || "unknown error";
      console.error(`kie-webhook: task ${taskId} failed for project ${projectId} scene ${sceneIndex}: ${failMsg}`);

      const { data: proj } = await sb.from("projects").select("user_id, text_content, status, generated_images, generation_flow").eq("id", projectId).single();
      
      // Already failed by another scene — skip
      if (proj?.status === "failed") {
        console.log(`kie-webhook: project ${projectId} already failed, skipping`);
        return new Response(JSON.stringify({ ok: true, status: "already_failed" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const textContent = (proj?.text_content || {}) as Record<string, any>;
      const pipeline = textContent.pipeline || {};
      const retries = pipeline.retries || {};
      const sceneKey = String(sceneIndex);
      const currentRetryCount = retries[sceneKey] || 0;

      console.log(`kie-webhook: scene ${sceneIndex} retry count: ${currentRetryCount}/${MAX_VIDEO_RETRIES}`);

      if (currentRetryCount < MAX_VIDEO_RETRIES) {
        // ── INCREMENT RETRY COUNT AND RE-FIRE THE VIDEO JOB ──
        retries[sceneKey] = currentRetryCount + 1;
        pipeline.retries = retries;
        textContent.pipeline = pipeline;

        await sb.from("projects").update({
          text_content: textContent,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        // Get scene config to re-fire the job
        const sceneConfigs = pipeline.sceneConfigs || [];
        const sceneConfig = sceneConfigs[sceneIndex];
        const images = (proj?.generated_images as any[]) || [];
        const sceneImage = images[sceneIndex];
        
        // The reference image is the first frame URL stored in generated_images
        const referenceImageUrl = sceneImage?.url || null;
        const prompt = sceneConfig?.prompt || "";
        const aspectRatio = pipeline.aspectRatio || "9:16";
        const durationSeconds = sceneConfig?.durationSeconds || 15;

        const retryFunctionName = getRetryFunctionName(proj, pipeline);
        console.log(`kie-webhook: retrying scene ${sceneIndex} via ${retryFunctionName} (attempt ${currentRetryCount + 1}/${MAX_VIDEO_RETRIES}) for project ${projectId}`);

        // Fire the video generation job again
        const retryFunctionUrl = `${supabaseUrl}/functions/v1/${retryFunctionName}`;
        EdgeRuntime.waitUntil(
          fetch(retryFunctionUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
            body: JSON.stringify({
              projectId,
              prompt,
              aspectRatio,
              durationSeconds,
              referenceImageUrl,
              sceneIndex,
              totalScenes,
            }),
          }).then(async (r) => {
            const t = await r.text();
            console.log(`kie-webhook retry fire [${r.status}]: ${t.substring(0, 200)}`);
          }).catch((err) => {
            console.error(`kie-webhook retry fire failed:`, err);
          })
        );

        return new Response(JSON.stringify({ ok: true, status: "retrying", attempt: currentRetryCount + 1, maxRetries: MAX_VIDEO_RETRIES }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // ── ALL RETRIES EXHAUSTED — FAIL THE PROJECT ──
      console.error(`kie-webhook: scene ${sceneIndex} failed after ${MAX_VIDEO_RETRIES} retries for project ${projectId}`);

      const videoLength = (textContent as any)?.intake_inputs?.videoLength || 15;
      const refundAmount = getRefundCredits(videoLength);
      
      if (proj?.user_id) {
        await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video ad generation failed after ${MAX_VIDEO_RETRIES} retries — refund (${refundAmount} credits)` });
      }
      
      const isOverload = /heavy load|overload|not responding|rate limit|too many/i.test(failMsg);
      const userFriendlyError = isOverload
        ? "Video servers are currently overloaded. Please try again in a few minutes."
        : "Video generation failed after multiple attempts. Please try again.";
      textContent.failureReason = userFriendlyError;
      
      await sb.from("projects").update({ status: "failed", text_content: textContent, updated_at: new Date().toISOString() }).eq("id", projectId);
      await sb.from("generation_failures").insert({
        project_id: projectId,
        user_id: proj?.user_id || "",
        error_summary: `Kie.ai Sora2 failed after ${MAX_VIDEO_RETRIES} retries (scene ${sceneIndex + 1}/${totalScenes}): ${failMsg}`,
      });

      return new Response(JSON.stringify({ ok: true, status: "failed_permanently" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── SUCCESS ───
    if (state === "success" || state === "completed") {
      const videoUrl = extractVideoUrl(payload);

      if (!videoUrl) {
        console.error(`kie-webhook: no video URL in success payload for project ${projectId} scene ${sceneIndex}`);
        // Treat missing URL as a failure — trigger retry
      const { data: proj } = await sb.from("projects").select("user_id, text_content, status, generated_images, generation_flow").eq("id", projectId).single();
        if (proj?.status === "failed") {
          return new Response(JSON.stringify({ ok: false, error: "no video URL, project already failed" }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const textContent = (proj?.text_content || {}) as Record<string, any>;
        const pipeline = textContent.pipeline || {};
        const retries = pipeline.retries || {};
        const sceneKey = String(sceneIndex);
        const currentRetryCount = retries[sceneKey] || 0;

        if (currentRetryCount < MAX_VIDEO_RETRIES) {
          retries[sceneKey] = currentRetryCount + 1;
          pipeline.retries = retries;
          textContent.pipeline = pipeline;
          await sb.from("projects").update({ text_content: textContent, updated_at: new Date().toISOString() }).eq("id", projectId);

          const sceneConfigs = pipeline.sceneConfigs || [];
          const sceneConfig = sceneConfigs[sceneIndex];
          const images = (proj?.generated_images as any[]) || [];
          const sceneImage = images[sceneIndex];

          const retryFunctionName = getRetryFunctionName(proj, pipeline);
          console.log(`kie-webhook: no video URL, retrying scene ${sceneIndex} via ${retryFunctionName} (attempt ${currentRetryCount + 1}/${MAX_VIDEO_RETRIES})`);
          EdgeRuntime.waitUntil(
            fetch(`${supabaseUrl}/functions/v1/${retryFunctionName}`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
              body: JSON.stringify({
                projectId,
                prompt: sceneConfig?.prompt || "",
                aspectRatio: pipeline.aspectRatio || "9:16",
                durationSeconds: sceneConfig?.durationSeconds || 15,
                referenceImageUrl: sceneImage?.url || null,
                sceneIndex,
                totalScenes,
              }),
            }).catch((err) => console.error(`Retry fire failed:`, err))
          );
          return new Response(JSON.stringify({ ok: true, status: "retrying_no_url" }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Exhausted retries for missing URL case
        const videoLength = (textContent as any)?.intake_inputs?.videoLength || 15;
        const refundAmount = getRefundCredits(videoLength);
        if (proj?.user_id) {
          await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video generation succeeded but no URL found after ${MAX_VIDEO_RETRIES} retries — refund (${refundAmount} credits)` });
        }
        await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", projectId);
        return new Response(JSON.stringify({ ok: false, error: "no video URL after retries" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`kie-webhook: task ${taskId} succeeded, scene ${sceneIndex}, video URL: ${videoUrl.substring(0, 100)}...`);

      // Download and store in Supabase storage
      const storagePath = totalScenes > 1
        ? `video-ads/${projectId}/video-scene-${sceneIndex}.mp4`
        : `video-ads/${projectId}/video-final.mp4`;
      const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);
      console.log(`Video stored: ${publicVideoUrl}`);

      // Update the correct scene in generated_images
      const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
      const images = (project?.generated_images as any[]) || [];
      const textContent = (project?.text_content || {}) as Record<string, any>;

      // Update the matching scene's videoUrl
      if (totalScenes > 1) {
        if (images[sceneIndex]) {
          images[sceneIndex].videoUrl = publicVideoUrl;
          images[sceneIndex].lipSyncStatus = "not_needed";
        }

        const completedScenes = images.filter((img: any) => img?.videoUrl).length;
        if (textContent.pipeline) {
          textContent.pipeline.completedScenes = completedScenes;
        }

        console.log(`Scene ${sceneIndex + 1}/${totalScenes} complete. Total completed: ${completedScenes}/${totalScenes}`);

        await sb.from("projects").update({
          generated_images: images,
          text_content: textContent,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        // Log cost for THIS successful scene — differentiate by pipeline model
        const pipelineModelCost = textContent?.pipeline?.pipelineModel || "sora2";
        const isVeoCost = pipelineModelCost === "veo";
        await sb.from("generation_costs").insert({
          project_id: projectId,
          model: isVeoCost ? "grok-imagine" : "sora-2",
          call_type: isVeoCost ? "kie_grok_imagine_video" : "kie_sora2_video",
          block_index: sceneIndex,
          cost_usd: isVeoCost ? 0.15 : 0.175,
        });

        // If all scenes are done, trigger server-side merge
        if (completedScenes >= totalScenes) {
          console.log(`All ${totalScenes} scenes complete for project ${projectId}. Triggering merge...`);

          const sceneVideoUrls = images
            .filter((img: any) => img?.videoUrl)
            .map((img: any) => img.videoUrl);
          textContent.sceneVideoUrls = sceneVideoUrls;

          await sb.from("projects").update({
            status: "merging",
            generated_images: images,
            text_content: textContent,
            updated_at: new Date().toISOString(),
          }).eq("id", projectId);

          const mergeUrl = `${supabaseUrl}/functions/v1/merge-video-scenes`;
          EdgeRuntime.waitUntil(
            fetch(mergeUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
              body: JSON.stringify({ projectId }),
            }).then(async (r) => {
              const t = await r.text();
              console.log(`merge-video-scenes [${r.status}]: ${t.substring(0, 200)}`);
            }).catch(async (err) => {
              console.error("Merge trigger failed, marking ready anyway:", err);
              await sb.from("projects").update({ status: "ready", updated_at: new Date().toISOString() }).eq("id", projectId);
            })
          );

          console.log(`Project ${projectId}: merge triggered (${totalScenes} scenes)`);
        }
      } else {
        // Single scene
        if (images.length > 0) {
          images[0].videoUrl = publicVideoUrl;
          images[0].lipSyncStatus = "not_needed";
        }

        // Log cost
        const singlePipelineModel = textContent?.pipeline?.pipelineModel || "sora2";
        const isVeo = singlePipelineModel === "veo";
        const extendStep = textContent?.pipeline?.extendStep || 0;
        await sb.from("generation_costs").insert({
          project_id: projectId,
          model: isVeo ? "grok-imagine" : "sora-2",
          call_type: isVeo ? (extendStep > 0 ? "kie_grok_extend" : "kie_grok_imagine_video") : "kie_sora2_video",
          block_index: extendStep,
          cost_usd: isVeo ? 0.15 : 0.175,
        });

        // ─── VEO EXTEND CHAINING ───
        // Check if this VEO project needs more extends
        const totalExtends = textContent?.pipeline?.totalExtends || 0;
        const currentExtendStep = textContent?.pipeline?.extendStep || 0;

        if (isVeo && currentExtendStep < totalExtends) {
          // Need more extends — fire next extend using the taskId from this callback
          const nextStep = currentExtendStep + 1;
          textContent.pipeline.extendStep = nextStep;
          textContent.pipeline.lastKieTaskId = taskId;

          await sb.from("projects").update({
            generated_images: images,
            text_content: textContent,
            updated_at: new Date().toISOString(),
          }).eq("id", projectId);

          // Read extend config for this step (0-indexed: step 1 = extendConfigs[0], step 2 = extendConfigs[1])
          const extendConfigs = textContent?.pipeline?.extendConfigs || [];
          const extendConfig = extendConfigs[currentExtendStep] || {};
          const extendPrompt = extendConfig.prompt || textContent?.pipeline?.sceneConfigs?.[0]?.prompt || "";
          const extendTimes = extendConfig.extend_times || "10";
          const segmentType = extendConfig.segmentType || "unknown";

          console.log(`[VEO Extend] Firing extend ${nextStep}/${totalExtends} (${extendTimes}s, ${segmentType}) for project ${projectId}`);

          EdgeRuntime.waitUntil(
            fireGrokExtend({
              supabaseUrl,
              supabaseServiceKey,
              projectId,
              kieTaskId: taskId,
              prompt: extendPrompt,
              extend_times: extendTimes,
              sceneIndex: 0,
              totalScenes: 1,
            }).catch((err) => {
              console.error(`[VEO Extend] Failed:`, err);
              // If extend fails, mark project as ready with what we have
              sb.from("projects").update({ status: "ready", updated_at: new Date().toISOString() }).eq("id", projectId);
            })
          );

          console.log(`Project ${projectId}: extend ${nextStep}/${totalExtends} triggered`);
          return new Response(JSON.stringify({ ok: true, videoUrl: publicVideoUrl, extending: true, step: nextStep }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // No more extends needed — finalize
        await sb.from("projects").update({
          status: "ready",
          generated_images: images,
          text_content: textContent,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        console.log(`Project ${projectId} finalized as READY`);
      }

      return new Response(JSON.stringify({ ok: true, videoUrl: publicVideoUrl, sceneIndex }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── UNKNOWN STATE (e.g. "processing") — just acknowledge ───
    console.log(`kie-webhook: task ${taskId} state="${state}" — acknowledged (waiting for final state)`);
    return new Response(JSON.stringify({ ok: true, state }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("kie-webhook error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
