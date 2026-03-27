import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const STALE_THRESHOLD_MINUTES = 10;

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
    const { data: staleProjects, error: staleErr } = await serviceClient
      .from("projects")
      .select("id, user_id, name, updated_at, text_content, generation_flow")
      .eq("status", "generating")
      .lt("updated_at", cutoffIso);

    if (staleErr) throw staleErr;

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

    for (const project of staleProjects) {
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

    console.log(`Cleaned ${cleanedProjectIds.length} stale project(s): ${cleanedProjectIds.join(', ')}`);
    return new Response(JSON.stringify({ cleanedCount: cleanedProjectIds.length, projectIds: cleanedProjectIds }), {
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