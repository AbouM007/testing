import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const STALE_THRESHOLD_MINUTES = 5;
const WEBHOOK_MANAGED_VIDEO_FLOWS = new Set(["video_ad", "veo_video_ad", "hg_video_ad", "ugc_v3_ad"]);
// Webhook-managed video flows must never be auto-failed here.

function getRefundAmount(project: any): number {
  const flow = project.generation_flow || 'subscribe';
  const inputs = project.text_content?.intake_inputs || {};
  if (flow === 'video_ad') {
    return (inputs.videoLength || 15) >= 30 ? 25 : 15;
  }
  if (flow === 'ad_image') return 3;
  // LP flows
  const lpType = inputs.lpType || 'simple';
  if (lpType === 'advanced') return 10;
  if (lpType === 'detailed') return 8;
  return 5;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Try to recover a Kie.ai LP project by checking if tasks completed
async function tryRecoverKieProject(
  project: any,
  serviceClient: any,
): Promise<boolean> {
  const kieTasks = project.text_content?.kie_tasks;
  if (!kieTasks || typeof kieTasks !== 'object') return false;

  const KIE_API_KEY = Deno.env.get('KIE_API_KEY');
  if (!KIE_API_KEY) return false;

  const taskEntries = Object.entries(kieTasks).filter(([_, v]) => typeof v === 'string' && v.length > 0);
  if (taskEntries.length === 0) return false;

  // Determine expected block count from LP type
  const lpType = project.text_content?.intake_inputs?.lpType || 'simple';
  const expectedBlocks = lpType === 'advanced' ? 6 : lpType === 'detailed' ? 5 : 4;
  if (taskEntries.length < expectedBlocks) {
    console.log(`[Recovery] Project ${project.id}: only ${taskEntries.length}/${expectedBlocks} task IDs saved — can't recover`);
    return false;
  }

  console.log(`[Recovery] Project ${project.id}: checking ${taskEntries.length} Kie.ai tasks...`);

  const imageUrls: Record<string, string> = {};
  let allCompleted = true;

  for (const [blockIdx, taskId] of taskEntries) {
    try {
      const pollResp = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`, {
        headers: { 'Authorization': `Bearer ${KIE_API_KEY}` },
      });
      if (!pollResp.ok) {
        console.warn(`[Recovery] Block ${blockIdx} poll failed: ${pollResp.status}`);
        allCompleted = false;
        break;
      }
      const pollData = await pollResp.json();
      const state = pollData?.data?.state || pollData?.data?.status;

      if (state === 'success' || state === 'completed') {
        let resultUrl = '';
        const resultJsonStr = pollData?.data?.resultJson;
        if (resultJsonStr) {
          try {
            const rj = typeof resultJsonStr === 'string' ? JSON.parse(resultJsonStr) : resultJsonStr;
            resultUrl = rj?.resultUrls?.[0] || rj?.url || '';
          } catch { /* ignore */ }
        }
        if (!resultUrl) {
          resultUrl = pollData?.data?.resultUrl || pollData?.data?.imageUrl || pollData?.data?.url || '';
        }
        if (resultUrl) {
          imageUrls[blockIdx] = resultUrl;
        } else {
          allCompleted = false;
          break;
        }
      } else {
        console.log(`[Recovery] Block ${blockIdx} state: ${state} — not completed`);
        allCompleted = false;
        break;
      }
    } catch (e) {
      console.error(`[Recovery] Block ${blockIdx} check error:`, e);
      allCompleted = false;
      break;
    }
  }

  if (!allCompleted || Object.keys(imageUrls).length < expectedBlocks) {
    console.log(`[Recovery] Project ${project.id}: not all blocks completed — will fail`);
    return false;
  }

  // All blocks completed! Download and upload to our storage
  console.log(`[Recovery] Project ${project.id}: all ${expectedBlocks} blocks completed in Kie.ai! Downloading...`);

  const runId = crypto.randomUUID();
  const generatedImages: string[] = new Array(expectedBlocks).fill('');

  for (const [blockIdx, kieUrl] of Object.entries(imageUrls)) {
    const idx = parseInt(blockIdx, 10);
    try {
      const imgResp = await fetch(kieUrl);
      if (!imgResp.ok || !imgResp.body) {
        console.error(`[Recovery] Block ${idx} download failed: ${imgResp.status}`);
        return false;
      }

      const storagePath = `runs/${runId}/section-${idx + 1}.png`;
      const contentType = imgResp.headers.get('content-type') || 'image/png';
      const { error: uploadError } = await serviceClient.storage.from('landing-images').upload(storagePath, imgResp.body, {
        contentType, upsert: true, cacheControl: '3600', duplex: 'half',
      } as any);

      if (uploadError) {
        console.error(`[Recovery] Block ${idx} upload error:`, uploadError);
        return false;
      }

      const { data: urlData } = serviceClient.storage.from('landing-images').getPublicUrl(storagePath);
      generatedImages[idx] = urlData.publicUrl;
      console.log(`[Recovery] Block ${idx + 1} uploaded: ${urlData.publicUrl.slice(0, 80)}`);

      // Log image generation cost — all tiers use 2K resolution ($0.06)
      const kieCostUsd = 0.06;
      await serviceClient.from('generation_costs').insert({
        project_id: project.id,
        model: 'nano-banana-2',
        call_type: 'image',
        block_index: idx,
        cost_usd: kieCostUsd,
      });
    } catch (e) {
      console.error(`[Recovery] Block ${idx} error:`, e);
      return false;
    }
  }

  if (!generatedImages.every(img => !!img)) {
    console.error(`[Recovery] Not all images uploaded for project ${project.id}`);
    return false;
  }

  // Update project to ready — sections and text_content were pre-saved
  const { error: updateError } = await serviceClient.from('projects').update({
    generated_images: generatedImages,
    status: 'ready',
    updated_at: new Date().toISOString(),
  }).eq('id', project.id).eq('status', 'generating');

  if (updateError) {
    console.error(`[Recovery] Failed to update project ${project.id}:`, updateError);
    return false;
  }

  // Clear failure history and cooldowns on success
  await serviceClient.from('generation_failures').delete().eq('user_id', project.user_id);
  await serviceClient.from('profiles').update({
    generation_cooldown_until: null,
    updated_at: new Date().toISOString(),
  }).eq('id', project.user_id);

  console.log(`✅ [Recovery] Project ${project.id} recovered successfully!`);

  // Send project-ready email
  try {
    const { data: ownerProfile } = await serviceClient.from("profiles").select("email").eq("id", project.user_id).single();
    if (ownerProfile?.email) {
      const SU = Deno.env.get("SUPABASE_URL")!;
      const SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
      const er = await fetch(`${SU}/functions/v1/send-transactional-email`, {
        method: "POST",
        headers: { Authorization: `Bearer ${SK}`, apikey: AK, "Content-Type": "application/json" },
        body: JSON.stringify({ templateName: "project-ready", recipientEmail: ownerProfile.email, idempotencyKey: `project-ready-${project.id}`, templateData: { projectName: project.name || "Your project", projectId: project.id } }),
      });
      if (!er.ok) { const t = await er.text().catch(() => ""); console.error("[Recovery] Project ready email error:", er.status, t); }
    }
  } catch (emailErr) { console.error("[Recovery] Failed to send project-ready email:", emailErr); }

  return true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      throw new Error("Missing backend configuration");
    }

    const serviceClient = createClient(supabaseUrl, supabaseServiceRoleKey);
    const cutoffIso = new Date(Date.now() - STALE_THRESHOLD_MINUTES * 60 * 1000).toISOString();

    // Find ALL stale generating projects (any flow)
    // Use a wider cutoff first, then filter by flow-specific thresholds
    const { data: allStaleProjects, error: staleErr } = await serviceClient
      .from("projects")
      .select("id, user_id, name, updated_at, text_content, generation_flow")
      .eq("status", "generating")
      .lt("updated_at", cutoffIso);

    if (staleErr) throw staleErr;

    // Filter: KIE video projects are NEVER auto-cleaned — they use kie-webhook callbacks
    const staleProjects = (allStaleProjects || []).filter((p) => {
      if (WEBHOOK_MANAGED_VIDEO_FLOWS.has(p.generation_flow || "")) {
        console.log(`[Cleanup] Skipping ${p.generation_flow} project ${p.id} — handled by kie-webhook`);
        return false;
      }
      return true;
    });

    if (!staleProjects?.length) {
      console.log("No stale generating projects found.");
      return new Response(JSON.stringify({ cleanedCount: 0 }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    console.log(`Found ${staleProjects.length} stale generating project(s)`);

    const projectIds = staleProjects.map((project) => project.id);

    // Check which already got refunded (prevent double refund)
    const { data: refundRows } = await serviceClient
      .from("credit_transactions")
      .select("project_id")
      .eq("type", "refund")
      .in("project_id", projectIds);

    const refundedProjectIds = new Set((refundRows ?? []).map((row) => row.project_id).filter(Boolean));
    const cleanedProjectIds: string[] = [];
    const recoveredProjectIds: string[] = [];

    for (const project of staleProjects) {
      // Try recovery first for Kie.ai LP projects
      const isKieLp = !project.generation_flow || project.generation_flow === 'test_lp' || project.generation_flow === 'subscribe';
      if (isKieLp && project.text_content?.kie_tasks) {
        try {
          const recovered = await tryRecoverKieProject(project, serviceClient);
          if (recovered) {
            recoveredProjectIds.push(project.id);
            console.log(`[Cleanup] Project ${project.id} recovered from Kie.ai — skipping failure`);
            continue;
          }
        } catch (e) {
          console.error(`[Cleanup] Recovery attempt failed for ${project.id}:`, e);
        }
      }

      // Recovery failed or not applicable — mark as failed
      const { data: updated, error: updateError } = await serviceClient
        .from("projects")
        .update({ status: "failed", updated_at: new Date().toISOString() })
        .eq("id", project.id)
        .eq("status", "generating")
        .select("id");

      if (updateError || !updated?.length) continue;

      if (!refundedProjectIds.has(project.id)) {
        const refundAmount = getRefundAmount(project);
        await serviceClient.rpc("add_credits", {
          p_user_id: project.user_id,
          p_amount: refundAmount,
          p_type: "refund",
          p_description: `Generation timed out — auto-refund (${refundAmount} credits)`,
        }).then(({ error }: any) => { if (error) console.error(`Refund failed for ${project.id}:`, error); });
        console.log(`Refunded ${refundAmount} credits for project ${project.id} (${project.generation_flow || 'lp'})`);
      }

      await serviceClient.from("generation_failures").insert({
        project_id: project.id,
        user_id: project.user_id,
        error_summary: `Generation exceeded ${STALE_THRESHOLD_MINUTES} minutes — auto-cleaned.`,
      }).then(({ error }: any) => { if (error) console.error(`Failure log failed for ${project.id}:`, error); });

      cleanedProjectIds.push(project.id);
    }

    console.log(`Cleaned ${cleanedProjectIds.length}, recovered ${recoveredProjectIds.length} stale project(s)`);
    return new Response(JSON.stringify({
      cleanedCount: cleanedProjectIds.length,
      recoveredCount: recoveredProjectIds.length,
      projectIds: cleanedProjectIds,
      recoveredIds: recoveredProjectIds,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("cleanup-stale-generations error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});