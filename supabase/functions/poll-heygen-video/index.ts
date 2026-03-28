import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// HeyGen video generation typically takes 2-5 minutes
const MAX_POLLS = 60; // 60 polls
const POLL_INTERVAL_MS = 10000; // 10 seconds between polls → up to ~10 minutes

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
    const { projectId, videoId } = await req.json();
    if (!projectId || !videoId) {
      return new Response(JSON.stringify({ error: "Missing projectId or videoId" }), {
        status: 400, headers: corsHeaders,
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const HEYGEN_API_KEY = Deno.env.get("HEYGEN_API_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    console.log(`[PollHeyGen] Starting poll for video ${videoId}, project ${projectId}`);

    // Poll HeyGen status
    for (let i = 0; i < MAX_POLLS; i++) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

      try {
        const statusResp = await fetch(
          `https://api.heygen.com/v1/video_status.get?video_id=${videoId}`,
          {
            headers: {
              accept: "application/json",
              "x-api-key": HEYGEN_API_KEY,
            },
          }
        );

        if (!statusResp.ok) {
          console.warn(`[PollHeyGen] Status check failed [${statusResp.status}] (poll ${i + 1}/${MAX_POLLS})`);
          continue;
        }

        const statusData = await statusResp.json();
        const status = statusData?.data?.status;

        if (status === "pending" || status === "processing") {
          if (i % 6 === 0) {
            console.log(`[PollHeyGen] Video ${videoId} still ${status} (poll ${i + 1}/${MAX_POLLS})`);
          }
          continue;
        }

        if (status === "failed") {
          const errorMsg = statusData?.data?.error || "HeyGen video generation failed";
          console.error(`[PollHeyGen] Video ${videoId} failed: ${errorMsg}`);

          // Refund and mark failed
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

          return new Response(JSON.stringify({ ok: false, status: "failed", error: errorMsg }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (status === "completed") {
          const videoUrl = statusData?.data?.video_url;
          const thumbnailUrl = statusData?.data?.thumbnail_url;

          if (!videoUrl) {
            console.error(`[PollHeyGen] Video completed but no URL found`);
            continue; // Keep polling in case it appears
          }

          console.log(`[PollHeyGen] Video ${videoId} completed! URL: ${videoUrl.substring(0, 100)}...`);

          // Download and store in Supabase
          const storagePath = `video-ads/${projectId}/video-final.mp4`;
          const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);
          console.log(`[PollHeyGen] Video stored: ${publicVideoUrl}`);

          // Update project
          const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
          const images = (project?.generated_images as any[]) || [];
          const textContent = (project?.text_content || {}) as Record<string, any>;

          // Set videoUrl on all scenes (HeyGen produces a single merged video)
          for (const img of images) {
            if (img) img.videoUrl = publicVideoUrl;
          }

          if (textContent.pipeline) {
            textContent.pipeline.completedScenes = images.length;
            textContent.pipeline.heygenStatus = "completed";
          }

          // Store thumbnail if available
          if (thumbnailUrl) {
            try {
              const thumbResp = await fetch(thumbnailUrl);
              if (thumbResp.ok) {
                const thumbBytes = new Uint8Array(await thumbResp.arrayBuffer());
                const thumbPath = `video-ads/${projectId}/thumbnail.jpg`;
                await sb.storage.from("landing-images").upload(thumbPath, thumbBytes, {
                  contentType: "image/jpeg", upsert: true,
                });
              }
            } catch (thumbErr) {
              console.warn("[PollHeyGen] Thumbnail download failed:", thumbErr);
            }
          }

          await sb.from("projects").update({
            status: "ready",
            generated_images: images,
            text_content: textContent,
            updated_at: new Date().toISOString(),
          }).eq("id", projectId);

          // Log HeyGen cost (approximate: ~$0.01/credit, talking photo uses ~1 credit per second)
          // HeyGen pricing: 1 credit = 1 second of video
          const videoLengthSec = textContent?.intake_inputs?.videoLength || 15;
          const heygenCostEstimate = videoLengthSec * 0.01; // rough estimate
          await sb.from("generation_costs").insert({
            project_id: projectId,
            model: "heygen-talking-photo",
            call_type: "heygen_video",
            block_index: 0,
            cost_usd: heygenCostEstimate,
          });

          console.log(`[PollHeyGen] Project ${projectId} finalized as READY`);
          return new Response(JSON.stringify({ ok: true, status: "completed", videoUrl: publicVideoUrl }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Unknown status
        console.log(`[PollHeyGen] Video ${videoId} unknown status: ${status} (poll ${i + 1}/${MAX_POLLS})`);
      } catch (pollErr) {
        console.warn(`[PollHeyGen] Poll ${i + 1} error:`, pollErr);
      }
    }

    // Timeout — all polls exhausted
    console.error(`[PollHeyGen] Video ${videoId} timed out after ${MAX_POLLS * POLL_INTERVAL_MS / 1000}s`);

    const { data: proj } = await sb.from("projects").select("user_id, text_content").eq("id", projectId).single();
    if (proj?.user_id) {
      const videoLength = (proj.text_content as any)?.intake_inputs?.videoLength || 15;
      const refundAmount = getRefundCredits(videoLength);
      await sb.rpc("add_credits", {
        p_user_id: proj.user_id, p_amount: refundAmount,
        p_type: "refund", p_description: `HeyGen video timed out — refund (${refundAmount} credits)`,
      });
    }

    const textContent = (proj?.text_content || {}) as Record<string, any>;
    textContent.failureReason = "Video generation timed out. Please try again.";
    await sb.from("projects").update({
      status: "failed", text_content: textContent,
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    return new Response(JSON.stringify({ ok: false, status: "timeout" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("[PollHeyGen] Error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
