import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function getRefundCredits(videoLength: number): number {
  return videoLength >= 30 ? 25 : 15;
}

async function downloadAndStoreVideo(videoUrl: string, storagePath: string, sb: any): Promise<string> {
  const resp = await fetch(videoUrl);
  if (!resp.ok) throw new Error(`Failed to download video: ${resp.status}`);
  const buffer = await resp.arrayBuffer();
  await sb.storage.from("landing-images").upload(storagePath, new Uint8Array(buffer), {
    contentType: "video/mp4", upsert: true,
  });
  const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
  return urlData.publicUrl;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const eventType = body?.event_type;
    const eventData = body?.event_data || {};
    const videoId = eventData?.video_id;
    const callbackId = eventData?.callback_id; // This is our projectId

    console.log(`[HeyGenWebhook] Received event: ${eventType}, videoId: ${videoId}, callbackId: ${callbackId}`);

    if (!callbackId) {
      console.warn("[HeyGenWebhook] No callback_id (projectId) in webhook payload");
      return new Response(JSON.stringify({ ok: true, skipped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const projectId = callbackId;
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    // ── VIDEO AGENT FAILED ──
    if (eventType === "video_agent.fail") {
      const errorMsg = eventData?.msg || "HeyGen video generation failed";
      console.error(`[HeyGenWebhook] Video ${videoId} failed: ${errorMsg}`);

      const { data: proj } = await sb.from("projects").select("user_id, text_content").eq("id", projectId).single();
      if (proj?.user_id) {
        const videoLength = (proj.text_content as any)?.intake_inputs?.videoLength || 15;
        const refundAmount = getRefundCredits(videoLength);
        await sb.rpc("add_credits", {
          p_user_id: proj.user_id, p_amount: refundAmount,
          p_type: "refund", p_description: `HeyGen video failed — refund (${refundAmount} credits)`,
        });
      }

      const textContent = (proj?.text_content || {}) as Record<string, any>;
      textContent.failureReason = "Video generation failed. Please try again.";
      await sb.from("projects").update({
        status: "failed", text_content: textContent,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      await sb.from("generation_failures").insert({
        project_id: projectId, user_id: proj?.user_id || "",
        error_summary: `HeyGen video ${videoId} failed: ${errorMsg}`,
      });

      return new Response(JSON.stringify({ ok: true, status: "failed" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── VIDEO AGENT SUCCESS ──
    if (eventType === "video_agent.success") {
      const videoUrl = eventData?.url;
      if (!videoUrl) {
        console.error(`[HeyGenWebhook] Success event but no video URL`);
        return new Response(JSON.stringify({ ok: false, error: "No video URL" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`[HeyGenWebhook] Video ${videoId} completed! Downloading...`);

      // Download and store
      const storagePath = `video-ads/${projectId}/video-final.mp4`;
      const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);
      console.log(`[HeyGenWebhook] Video stored: ${publicVideoUrl}`);

      // Update project
      const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
      const images = (project?.generated_images as any[]) || [];
      const textContent = (project?.text_content || {}) as Record<string, any>;

      // Set videoUrl on all scenes
      for (const img of images) {
        if (img) img.videoUrl = publicVideoUrl;
      }

      if (textContent.pipeline) {
        textContent.pipeline.completedScenes = images.length;
        textContent.pipeline.heygenStatus = "completed";
      }

      // Store thumbnail from share page if available
      const sharePageUrl = eventData?.video_share_page_url;
      if (sharePageUrl) {
        textContent.pipeline = textContent.pipeline || {};
        textContent.pipeline.sharePageUrl = sharePageUrl;
      }

      await sb.from("projects").update({
        status: "ready",
        generated_images: images,
        text_content: textContent,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      // Log cost
      const videoLengthSec = textContent?.intake_inputs?.videoLength || 15;
      const heygenCostEstimate = videoLengthSec * 0.01;
      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "heygen-video-agent",
        call_type: "heygen_video",
        block_index: 0,
        cost_usd: heygenCostEstimate,
      });

      console.log(`[HeyGenWebhook] Project ${projectId} finalized as READY`);
      return new Response(JSON.stringify({ ok: true, status: "completed", videoUrl: publicVideoUrl }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Unknown event — just acknowledge
    console.log(`[HeyGenWebhook] Ignoring event type: ${eventType}`);
    return new Response(JSON.stringify({ ok: true, ignored: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("[HeyGenWebhook] Error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
