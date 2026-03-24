import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const VIDEO_AD_REFUND_CREDITS = 12;

async function downloadAndStoreVideo(videoUrl: string, storagePath: string, sb: any): Promise<string> {
  const resp = await fetch(videoUrl);
  if (!resp.ok) throw new Error(`Failed to download video: ${resp.status}`);
  const buffer = await resp.arrayBuffer();
  await sb.storage.from("landing-images").upload(storagePath, new Uint8Array(buffer), { contentType: "video/mp4", upsert: true });
  const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
  return urlData.publicUrl;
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

    if (!projectId) {
      console.error("kie-webhook: missing projectId");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    const state = payload?.data?.state || payload?.state;
    const taskId = payload?.data?.taskId || payload?.taskId || "unknown";

    // ─── FAILURE ───
    if (state === "fail" || state === "failed" || state === "error") {
      console.error(`kie-webhook: task ${taskId} failed for project ${projectId}`, payload?.data?.errorMsg || payload?.error);

      const { data: proj } = await sb.from("projects").select("user_id").eq("id", projectId).single();
      if (proj?.user_id) {
        await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: VIDEO_AD_REFUND_CREDITS, p_type: "refund", p_description: "Video ad generation failed — refund" });
      }
      await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", projectId);
      await sb.from("generation_failures").insert({
        project_id: projectId,
        user_id: proj?.user_id || "",
        error_summary: `Kie.ai Sora2 failed: ${payload?.data?.errorMsg || "unknown error"}`,
      });

      return new Response(JSON.stringify({ ok: true, status: "failed" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── SUCCESS ───
    if (state === "success" || state === "completed") {
      // Parse resultJson to get video URL
      let videoUrl: string | null = null;

      // Try resultJson (JSON string containing resultUrls array)
      const resultJsonStr = payload?.data?.resultJson || payload?.resultJson;
      if (resultJsonStr) {
        try {
          const resultJson = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
          videoUrl = resultJson?.resultUrls?.[0] || resultJson?.url || resultJson?.video_url || null;
        } catch (e) {
          console.error("Failed to parse resultJson:", e);
        }
      }

      // Fallback: check other common fields
      if (!videoUrl) {
        videoUrl = payload?.data?.resultUrl || payload?.data?.videoUrl || payload?.data?.url || null;
      }

      if (!videoUrl) {
        console.error(`kie-webhook: no video URL in success payload for project ${projectId}`);
        // Refund since we can't get the video
        const { data: proj } = await sb.from("projects").select("user_id").eq("id", projectId).single();
        if (proj?.user_id) {
          await sb.rpc("add_credits", { p_user_id: proj.user_id, p_amount: VIDEO_AD_REFUND_CREDITS, p_type: "refund", p_description: "Video generation succeeded but no URL found — refund" });
        }
        await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", projectId);
        return new Response(JSON.stringify({ ok: false, error: "no video URL" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`kie-webhook: task ${taskId} succeeded, video URL: ${videoUrl.substring(0, 100)}...`);

      // Download and store in Supabase storage
      const storagePath = `video-ads/${projectId}/video-final.mp4`;
      const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);
      console.log(`Video stored: ${publicVideoUrl}`);

      // Update project with the video
      const { data: project } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
      const images = (project?.generated_images as any[]) || [];

      if (images.length > 0) {
        images[0].videoUrl = publicVideoUrl;
        images[0].lipSyncStatus = "not_needed";
      }

      await sb.from("projects").update({
        status: "ready",
        generated_images: images,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      // Log cost
      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "sora-2",
        call_type: "kie_sora2_video",
        block_index: 0,
      });

      console.log(`Project ${projectId} finalized as READY`);

      return new Response(JSON.stringify({ ok: true, videoUrl: publicVideoUrl }), {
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
