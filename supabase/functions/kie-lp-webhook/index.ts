import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function extractImageUrl(payload: any): string | null {
  const resultJsonStr = payload?.data?.resultJson || payload?.resultJson;
  if (resultJsonStr) {
    try {
      const resultJson = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
      const url = resultJson?.resultUrls?.[0] || resultJson?.url || resultJson?.image_url || null;
      if (url) return url;
    } catch (e) {
      console.error("Failed to parse resultJson:", e);
    }
  }
  return payload?.data?.resultUrl || payload?.data?.imageUrl || payload?.data?.url || null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const payload = await req.json();
    console.log(`kie-lp-webhook received:`, JSON.stringify(payload).substring(0, 500));

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId");
    const blockIndex = parseInt(url.searchParams.get("blockIndex") || "0", 10);
    const totalBlocks = parseInt(url.searchParams.get("totalBlocks") || "3", 10);
    const runId = url.searchParams.get("runId") || "unknown";

    if (!projectId) {
      console.error("kie-lp-webhook: missing projectId");
      return new Response(JSON.stringify({ error: "missing projectId" }), { status: 400, headers: corsHeaders });
    }

    const state = payload?.data?.state || payload?.state;
    const taskId = payload?.data?.taskId || payload?.taskId || "unknown";

    console.log(`kie-lp-webhook: project=${projectId}, block=${blockIndex}/${totalBlocks}, state=${state}, task=${taskId}`);

    // ─── FAILURE ───
    if (state === "fail" || state === "failed" || state === "error") {
      const failMsg = payload?.data?.failMsg || payload?.data?.errorMsg || payload?.error || "unknown error";
      console.error(`kie-lp-webhook: task ${taskId} failed for project ${projectId} block ${blockIndex}: ${failMsg}`);

      const { data: proj } = await sb.from("projects").select("user_id, text_content, status, generation_flow").eq("id", projectId).single();
      const alreadyFailed = proj?.status === "failed";

      if (!alreadyFailed) {
        // Determine refund amount from LP type
        const lpType = (proj?.text_content as any)?.intake_inputs?.lpType || "simple";
        const refundAmount = lpType === "advanced" ? 10 : lpType === "detailed" ? 8 : 5;

        if (proj?.user_id) {
          await sb.rpc("add_credits", {
            p_user_id: proj.user_id,
            p_amount: refundAmount,
            p_type: "refund",
            p_description: `LP image generation failed — refund (${refundAmount} credits)`,
          });
        }

        await sb.from("projects").update({
          status: "failed",
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        await sb.from("generation_failures").insert({
          project_id: projectId,
          user_id: proj?.user_id || "",
          error_summary: `Kie.ai LP image failed (block ${blockIndex + 1}/${totalBlocks}): ${failMsg}`,
        });
      }

      return new Response(JSON.stringify({ ok: true, status: "failed" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── SUCCESS ───
    if (state === "success" || state === "completed") {
      const imageUrl = extractImageUrl(payload);

      if (!imageUrl) {
        console.error(`kie-lp-webhook: no image URL in success payload for project ${projectId} block ${blockIndex}`);
        // Don't fail the whole project for one missing URL — let recovery handle it
        return new Response(JSON.stringify({ ok: false, error: "no image URL" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`kie-lp-webhook: block ${blockIndex} succeeded, image URL: ${imageUrl.substring(0, 100)}...`);

      // Download image from Kie and upload to our storage
      const storagePath = `runs/${runId}/section-${blockIndex + 1}.png`;
      const imgResp = await fetch(imageUrl);
      if (!imgResp.ok) {
        console.error(`kie-lp-webhook: download failed for block ${blockIndex}: ${imgResp.status}`);
        return new Response(JSON.stringify({ ok: false, error: "download failed" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const imgBody = imgResp.body;
      if (!imgBody) {
        console.error(`kie-lp-webhook: no response body for block ${blockIndex}`);
        return new Response(JSON.stringify({ ok: false, error: "no body" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const contentType = imgResp.headers.get("content-type") || "image/png";
      const { error: uploadError } = await sb.storage.from("landing-images").upload(storagePath, imgBody, {
        contentType, upsert: true, cacheControl: "3600", duplex: "half",
      } as any);

      if (uploadError) {
        console.error(`kie-lp-webhook: upload error for block ${blockIndex}:`, uploadError);
        return new Response(JSON.stringify({ ok: false, error: "upload failed" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
      const publicImageUrl = urlData.publicUrl;
      console.log(`kie-lp-webhook: block ${blockIndex} stored: ${publicImageUrl.substring(0, 80)}`);

      // Update generated_images array in the project
      const { data: project } = await sb.from("projects")
        .select("generated_images, text_content, status, user_id, sections, is_non_latin, generation_flow, name")
        .eq("id", projectId)
        .single();

      if (!project) {
        console.error(`kie-lp-webhook: project ${projectId} not found`);
        return new Response(JSON.stringify({ ok: false, error: "project not found" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // If project already failed or is ready, skip
      if (project.status === "failed" || project.status === "ready") {
        console.log(`kie-lp-webhook: project ${projectId} already ${project.status}, skipping block ${blockIndex}`);
        return new Response(JSON.stringify({ ok: true, skipped: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Build/update generated_images array
      const images: string[] = (project.generated_images as string[]) || new Array(totalBlocks).fill("");
      // Ensure array is large enough
      while (images.length < totalBlocks) images.push("");
      images[blockIndex] = publicImageUrl;

      // Log cost — all tiers use 2K resolution ($0.06)
      const kieCostUsd = 0.06;
      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "nano-banana-2",
        call_type: "image",
        block_index: blockIndex,
        cost_usd: kieCostUsd,
      });

      // Check if all blocks are complete
      const completedBlocks = images.filter((img) => !!img && img !== "__KIE_TASK_STILL_RUNNING__").length;
      const allDone = completedBlocks >= totalBlocks;

      console.log(`kie-lp-webhook: block ${blockIndex + 1}/${totalBlocks} complete. Total completed: ${completedBlocks}/${totalBlocks}`);

      if (allDone) {
        // All blocks done — mark project as ready
        const tc = (project.text_content || {}) as Record<string, any>;
        const existingIntake = tc.intake_inputs || {};

        await sb.from("projects").update({
          generated_images: images,
          text_content: { ...tc, intake_inputs: existingIntake },
          status: "ready",
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        // Clear failures and cooldowns for this user
        if (project.user_id) {
          await sb.from("generation_failures").delete().eq("user_id", project.user_id);
          await sb.from("profiles").update({
            generation_cooldown_until: null,
            updated_at: new Date().toISOString(),
          }).eq("id", project.user_id);
        }

        console.log(`✅ Project ${projectId} finalized as READY (all ${totalBlocks} blocks complete)`);

        // Send project-ready email
        try {
          if (project.user_id) {
            const { data: ownerProfile } = await sb.from("profiles").select("email").eq("id", project.user_id).single();
            if (ownerProfile?.email) {
              const SU = Deno.env.get("SUPABASE_URL")!;
              const SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
              const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
              const er = await fetch(`${SU}/functions/v1/send-transactional-email`, {
                method: "POST",
                headers: { Authorization: `Bearer ${SK}`, apikey: AK, "Content-Type": "application/json" },
                body: JSON.stringify({ templateName: "project-ready", recipientEmail: ownerProfile.email, idempotencyKey: `project-ready-${projectId}`, templateData: { projectName: project.name || "Your project", projectId } }),
              });
              if (!er.ok) { const t = await er.text().catch(() => ""); console.error("Project ready email error:", er.status, t); }
            }
          }
        } catch (emailErr) { console.error("Failed to send project-ready email:", emailErr); }
      } else {
        // Partial — save progress
        await sb.from("projects").update({
          generated_images: images,
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);
      }

      return new Response(JSON.stringify({ ok: true, blockIndex, publicImageUrl, allDone }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── UNKNOWN STATE ───
    console.log(`kie-lp-webhook: task ${taskId} state="${state}" — acknowledged`);
    return new Response(JSON.stringify({ ok: true, state }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("kie-lp-webhook error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
