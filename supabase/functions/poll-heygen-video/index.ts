import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Each invocation polls for ~4 minutes, then re-invokes itself if not done.
// This avoids the edge function timeout (~5 min) while supporting videos that
// take 10-20+ minutes to render.
const POLL_INTERVAL_MS = 10_000;       // 10s between polls
const MAX_POLL_DURATION_MS = 240_000;  // 4 minutes per invocation
const MAX_TOTAL_MINUTES = 30;          // absolute ceiling across all relay hops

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

async function markFailed(sb: any, projectId: string, reason: string, errorSummary: string) {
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
  textContent.failureReason = reason;
  await sb.from("projects").update({
    status: "failed", text_content: textContent,
    updated_at: new Date().toISOString(),
  }).eq("id", projectId);
  await sb.from("generation_failures").insert({
    project_id: projectId, user_id: proj?.user_id || "",
    error_summary: errorSummary,
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { projectId, videoId, startedAt: rawStartedAt } = await req.json();
    if (!projectId || !videoId) {
      return new Response(JSON.stringify({ error: "Missing projectId or videoId" }), {
        status: 400, headers: corsHeaders,
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const HEYGEN_API_KEY = Deno.env.get("HEYGEN_API_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    // Track the overall start time across relay hops
    const startedAt = rawStartedAt || Date.now();
    const invocationStart = Date.now();

    console.log(`[PollHeyGen] Polling video ${videoId}, project ${projectId} (started ${Math.round((Date.now() - startedAt) / 1000)}s ago)`);

    while (true) {
      // Check if this invocation has been running too long → relay
      if (Date.now() - invocationStart > MAX_POLL_DURATION_MS) {
        // Check absolute ceiling
        const totalElapsed = Date.now() - startedAt;
        if (totalElapsed > MAX_TOTAL_MINUTES * 60 * 1000) {
          console.error(`[PollHeyGen] Video ${videoId} timed out after ${MAX_TOTAL_MINUTES} minutes total`);
          await markFailed(sb, projectId, "Video generation timed out. Please try again.", `HeyGen video ${videoId} absolute timeout after ${MAX_TOTAL_MINUTES}min`);
          return new Response(JSON.stringify({ ok: false, status: "timeout" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Re-invoke self to continue polling
        console.log(`[PollHeyGen] Relay: re-invoking self for video ${videoId} (elapsed ${Math.round(totalElapsed / 1000)}s)`);
        EdgeRuntime.waitUntil(
          fetch(`${supabaseUrl}/functions/v1/poll-heygen-video`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${supabaseServiceKey}`,
            },
            body: JSON.stringify({ projectId, videoId, startedAt }),
          }).then(async (r) => {
            const t = await r.text();
            console.log(`[PollHeyGen] Relay response [${r.status}]: ${t.substring(0, 200)}`);
          }).catch((err) => console.error("[PollHeyGen] Relay failed:", err))
        );
        return new Response(JSON.stringify({ ok: true, status: "relayed" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

      try {
        const statusResp = await fetch(
          `https://api.heygen.com/v1/video_status.get?video_id=${videoId}`,
          { headers: { accept: "application/json", "x-api-key": HEYGEN_API_KEY } }
        );

        if (!statusResp.ok) {
          console.warn(`[PollHeyGen] Status check failed [${statusResp.status}]`);
          continue;
        }

        const statusData = await statusResp.json();
        const status = statusData?.data?.status;

        if (status === "pending" || status === "processing") {
          const elapsed = Math.round((Date.now() - startedAt) / 1000);
          if (elapsed % 60 < 15) console.log(`[PollHeyGen] Video ${videoId} still ${status} (${elapsed}s elapsed)`);
          continue;
        }

        if (status === "failed") {
          const errorMsg = statusData?.data?.error || "HeyGen video generation failed";
          console.error(`[PollHeyGen] Video ${videoId} failed: ${errorMsg}`);
          await markFailed(sb, projectId, "Video generation failed. Please try again.", `HeyGen video ${videoId} failed: ${errorMsg}`);
          return new Response(JSON.stringify({ ok: false, status: "failed", error: errorMsg }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (status === "completed") {
          const videoUrl = statusData?.data?.video_url;
          const thumbnailUrl = statusData?.data?.thumbnail_url;

          if (!videoUrl) {
            console.error(`[PollHeyGen] Video completed but no URL found`);
            continue;
          }

          console.log(`[PollHeyGen] Video ${videoId} completed! Downloading...`);

          const storagePath = `video-ads/${projectId}/video-final.mp4`;
          const publicVideoUrl = await downloadAndStoreVideo(videoUrl, storagePath, sb);
          console.log(`[PollHeyGen] Video stored: ${publicVideoUrl}`);

          const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
          const images = (project?.generated_images as any[]) || [];
          const textContent = (project?.text_content || {}) as Record<string, any>;

          for (const img of images) {
            if (img) img.videoUrl = publicVideoUrl;
          }

          if (textContent.pipeline) {
            textContent.pipeline.completedScenes = images.length;
            textContent.pipeline.heygenStatus = "completed";
          }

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

          const videoLengthSec = textContent?.intake_inputs?.videoLength || 15;
          const heygenCostEstimate = videoLengthSec * 0.01;
          await sb.from("generation_costs").insert({
            project_id: projectId,
            model: "heygen-video-agent",
            call_type: "heygen_video",
            block_index: 0,
            cost_usd: heygenCostEstimate,
          });

          console.log(`[PollHeyGen] Project ${projectId} finalized as READY`);
          return new Response(JSON.stringify({ ok: true, status: "completed", videoUrl: publicVideoUrl }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        console.log(`[PollHeyGen] Video ${videoId} unknown status: ${status}`);
      } catch (pollErr) {
        console.warn(`[PollHeyGen] Poll error:`, pollErr);
      }
    }
  } catch (err) {
    console.error("[PollHeyGen] Error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
