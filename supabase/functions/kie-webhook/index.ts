import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Dynamic refund: look up video length from project to determine 15 or 25 credits
function getRefundCredits(videoLength: number): number {
  return videoLength >= 30 ? 25 : 15;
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
  // Try resultJson (JSON string containing resultUrls array)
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
  // Fallback: check other common fields
  return payload?.data?.resultUrl || payload?.data?.videoUrl || payload?.data?.url || null;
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

    const state = payload?.data?.state || payload?.state;
    const taskId = payload?.data?.taskId || payload?.taskId || "unknown";

    console.log(`kie-webhook: project=${projectId}, scene=${sceneIndex}/${totalScenes}, state=${state}, task=${taskId}`);

    // ─── FAILURE ───
    if (state === "fail" || state === "failed" || state === "error") {
      const failMsg = payload?.data?.failMsg || payload?.data?.errorMsg || payload?.error || "unknown error";
      const isOverload = /heavy load|overload|not responding|rate limit|too many/i.test(failMsg);
      const userFriendlyError = isOverload
        ? "Video servers are currently overloaded. Please try again in a few minutes."
        : "Video generation failed. Please try again.";
      
      console.error(`kie-webhook: task ${taskId} failed for project ${projectId} scene ${sceneIndex}: ${failMsg}`);

      const { data: proj } = await sb.from("projects").select("user_id, text_content, status").eq("id", projectId).single();
      
      // Only refund ONCE: skip if project is already marked as failed (another scene already triggered the refund)
      const alreadyFailed = proj?.status === "failed";
      
      if (!alreadyFailed) {
        const videoLength = (proj?.text_content as any)?.intake_inputs?.videoLength || 15;
        const refundAmount = getRefundCredits(videoLength);
        if (proj?.user_id) {
          await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video ad generation failed — refund (${refundAmount} credits)` });
        }
        
        // Store error reason in text_content so the frontend can show it
        const textContent = (proj?.text_content || {}) as Record<string, any>;
        textContent.failureReason = userFriendlyError;
        
        await sb.from("projects").update({ status: "failed", text_content: textContent, updated_at: new Date().toISOString() }).eq("id", projectId);
        await sb.from("generation_failures").insert({
          project_id: projectId,
          user_id: proj?.user_id || "",
          error_summary: `Kie.ai Sora2 failed (scene ${sceneIndex + 1}/${totalScenes}): ${failMsg}`,
        });
      } else {
        console.log(`kie-webhook: project ${projectId} already failed, skipping duplicate refund for scene ${sceneIndex}`);
      }

      return new Response(JSON.stringify({ ok: true, status: "failed" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── SUCCESS ───
    if (state === "success" || state === "completed") {
      const videoUrl = extractVideoUrl(payload);

      if (!videoUrl) {
        console.error(`kie-webhook: no video URL in success payload for project ${projectId} scene ${sceneIndex}`);
        const { data: proj } = await sb.from("projects").select("user_id, text_content, status").eq("id", projectId).single();
        const alreadyFailed = proj?.status === "failed";
        if (!alreadyFailed) {
          const videoLength = (proj?.text_content as any)?.intake_inputs?.videoLength || 15;
          const refundAmount = getRefundCredits(videoLength);
          if (proj?.user_id) {
            await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video generation succeeded but no URL found — refund (${refundAmount} credits)` });
          }
          await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", projectId);
        }
        return new Response(JSON.stringify({ ok: false, error: "no video URL" }), {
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
        // Multi-scene: update specific scene by index
        if (images[sceneIndex]) {
          images[sceneIndex].videoUrl = publicVideoUrl;
          images[sceneIndex].lipSyncStatus = "not_needed";
        }

        // Track completed scenes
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

        // If all scenes are done, trigger server-side merge
        if (completedScenes >= totalScenes) {
          console.log(`All ${totalScenes} scenes complete for project ${projectId}. Triggering merge...`);

          const sceneVideoUrls = images
            .filter((img: any) => img?.videoUrl)
            .map((img: any) => img.videoUrl);
          textContent.sceneVideoUrls = sceneVideoUrls;

          // Mark as "merging" while merge runs
          await sb.from("projects").update({
            status: "merging",
            generated_images: images,
            text_content: textContent,
            updated_at: new Date().toISOString(),
          }).eq("id", projectId);

          // Log cost: 2x Sora2 15s = 2 × 35 Kie credits = 2 × $0.175 = $0.35
          await sb.from("generation_costs").insert({
            project_id: projectId,
            model: "sora-2",
            call_type: "kie_sora2_video_30s",
            block_index: 0,
            cost_usd: 0.35,
          });

          // Fire merge-video-scenes (it will mark project as "ready" when done)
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
        // Single scene: original logic
        if (images.length > 0) {
          images[0].videoUrl = publicVideoUrl;
          images[0].lipSyncStatus = "not_needed";
        }

        await sb.from("projects").update({
          status: "ready",
          generated_images: images,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        // Log cost: 1x Sora2 15s = 35 Kie credits = $0.175
        await sb.from("generation_costs").insert({
          project_id: projectId,
          model: "sora-2",
          call_type: "kie_sora2_video",
          block_index: 0,
          cost_usd: 0.175,
        });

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
