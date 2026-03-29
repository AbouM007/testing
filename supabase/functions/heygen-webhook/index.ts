import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  // HeyGen sends an OPTIONS preflight to validate the webhook URL
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    console.log("[HeyGen-Webhook] Received:", JSON.stringify(body).substring(0, 800));

    // HeyGen Video Agent events use: event_type = "video_agent.success" | "video_agent.fail"
    // event_data contains: video_id, url, callback_id, callback_url, msg (on fail)
    const eventType = body.event_type;
    const eventData = body.event_data || body.data || body;

    // Extract projectId from callback_id
    const projectId = eventData.callback_id;
    if (!projectId) {
      console.warn("[HeyGen-Webhook] No callback_id (projectId) in payload");
      return json({ received: true });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Check if already processed
    const { data: project } = await sb.from("projects").select("status, text_content, generated_images, user_id").eq("id", projectId).single();
    if (!project) {
      console.warn(`[HeyGen-Webhook] Project ${projectId} not found`);
      return json({ received: true });
    }

    if (project.status === "done") {
      console.log(`[HeyGen-Webhook] Project ${projectId} already done, skipping`);
      return json({ received: true });
    }
    // NOTE: We intentionally do NOT skip "failed" projects here.
    // The generate-hg-video-ad function may time out and mark the project as "failed"
    // before HeyGen finishes. If HeyGen later sends a success webhook, we should
    // override the premature failure and mark it as done.

    // Handle success: video_agent.success
    const isSuccess = eventType === "video_agent.success" || eventData.status === "completed";
    const isFail = eventType === "video_agent.fail" || eventData.status === "failed" || eventData.status === "error";

    // Get video URL from various possible fields
    const videoUrl = eventData.url || eventData.video_url;

    if (isSuccess && videoUrl) {
      console.log(`[HeyGen-Webhook] Video completed for project ${projectId}, URL: ${videoUrl.substring(0, 100)}...`);

      // Download and store the video in our storage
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
          console.log(`[HeyGen-Webhook] Video stored at: ${finalUrl}`);
        } else {
          const respText = await videoResp.text();
          console.warn(`[HeyGen-Webhook] Failed to download video [${videoResp.status}]: ${respText.substring(0, 200)}`);
        }
      } catch (dlErr) {
        console.warn("[HeyGen-Webhook] Failed to store video, using direct URL:", dlErr);
      }

      const images = (project.generated_images as any[]) || [];
      if (images[0]) {
        images[0].videoUrl = finalUrl;
      } else {
        images.push({ url: "", videoUrl: finalUrl, type: "video_scene", sceneIndex: 0 });
      }

      const { error: updateError } = await sb.from("projects").update({
        status: "done",
        generated_images: images,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      if (updateError) {
        console.error(`[HeyGen-Webhook] DB update FAILED for project ${projectId}:`, updateError);
      } else {
        console.log(`[HeyGen-Webhook] Project ${projectId} finalized as DONE`);
      }
    } else if (isFail) {
      const failMsg = eventData.msg || eventData.message || "HeyGen video generation failed";
      console.error(`[HeyGen-Webhook] Video failed for project ${projectId}: ${failMsg}`);

      const vl = (project.text_content as any)?.intake_inputs?.videoLength ?? 15;
      const refundAmount = vl >= 45 ? 40 : vl >= 30 ? 30 : 15;

      await sb.rpc("add_credits", {
        p_user_id: project.user_id,
        p_amount: refundAmount,
        p_type: "refund",
        p_description: `HG Video ad failed — refund (${refundAmount} credits)`,
      });

      const textContent = (project.text_content || {}) as any;
      textContent.failureReason = `HeyGen: ${failMsg}. Credits have been refunded.`;
      await sb.from("projects").update({ status: "failed", text_content: textContent }).eq("id", projectId);
      await sb.from("generation_failures").insert({
        project_id: projectId,
        user_id: project.user_id,
        error_summary: `HeyGen webhook: ${failMsg}`,
      });

      console.log(`[HeyGen-Webhook] Project ${projectId} marked as FAILED, ${refundAmount} credits refunded`);
    } else {
      console.log(`[HeyGen-Webhook] Unhandled event_type=${eventType}, status=${eventData.status} for project ${projectId}`);
    }

    return json({ received: true });
  } catch (err) {
    console.error("[HeyGen-Webhook] Error:", err);
    return json({ error: "Webhook processing failed" }, 500);
  }
});
