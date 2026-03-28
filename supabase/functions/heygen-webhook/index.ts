import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    console.log("[HeyGen-Webhook] Received:", JSON.stringify(body).substring(0, 500));

    const eventType = body.event_type || body.type;
    const eventData = body.data || body;
    const videoId = eventData.video_id;
    const callbackId = eventData.callback_id; // This is our projectId

    if (!callbackId) {
      console.warn("[HeyGen-Webhook] No callback_id (projectId) in payload");
      return json({ received: true });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const projectId = callbackId;

    // Check if already processed
    const { data: project } = await sb.from("projects").select("status, text_content, generated_images, user_id").eq("id", projectId).single();
    if (!project) {
      console.warn(`[HeyGen-Webhook] Project ${projectId} not found`);
      return json({ received: true });
    }

    if (project.status === "done" || project.status === "failed") {
      console.log(`[HeyGen-Webhook] Project ${projectId} already ${project.status}, skipping`);
      return json({ received: true });
    }

    const status = eventData.status;
    const videoUrl = eventData.video_url || eventData.url;

    if (status === "completed" && videoUrl) {
      console.log(`[HeyGen-Webhook] Video completed for project ${projectId}`);

      // Download and store the video
      let finalUrl = videoUrl;
      try {
        const videoResp = await fetch(videoUrl);
        if (videoResp.ok) {
          const videoBlob = await videoResp.blob();
          const storagePath = `video-ads/${projectId}/heygen-final.mp4`;
          await sb.storage.from("landing-images").upload(storagePath, videoBlob, {
            contentType: "video/mp4",
            upsert: true,
          });
          const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
          finalUrl = urlData.publicUrl;
        }
      } catch (dlErr) {
        console.warn("[HeyGen-Webhook] Failed to store video, using direct URL:", dlErr);
      }

      const images = (project.generated_images as any[]) || [];
      if (images[0]) {
        images[0].videoUrl = finalUrl;
      }

      await sb.from("projects").update({
        status: "done",
        generated_images: images,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[HeyGen-Webhook] Project ${projectId} finalized`);
    } else if (status === "failed" || status === "error") {
      console.error(`[HeyGen-Webhook] Video failed for project ${projectId}`);

      const vl = (project.text_content as any)?.intake_inputs?.videoLength ?? 10;
      const refundAmount = vl >= 30 ? 20 : vl >= 20 ? 15 : 10;

      await sb.rpc("add_credits", {
        p_user_id: project.user_id,
        p_amount: refundAmount,
        p_type: "refund",
        p_description: `HG Video ad failed — refund (${refundAmount} credits)`,
      });

      const textContent = (project.text_content || {}) as any;
      textContent.failureReason = "HeyGen video generation failed. Credits have been refunded.";
      await sb.from("projects").update({ status: "failed", text_content: textContent }).eq("id", projectId);
      await sb.from("generation_failures").insert({
        project_id: projectId,
        user_id: project.user_id,
        error_summary: `HeyGen webhook: video failed`,
      });
    }

    return json({ received: true });
  } catch (err) {
    console.error("[HeyGen-Webhook] Error:", err);
    return json({ error: "Webhook processing failed" }, 500);
  }
});
