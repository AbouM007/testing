import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DEFAULT_THRESHOLD_MINUTES = 45;
const MIN_THRESHOLD_MINUTES = 15;
const MAX_THRESHOLD_MINUTES = 240;
function getRefundCredits(videoLength: number): number {
  return videoLength >= 30 ? 25 : 15;
}

function clampThreshold(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_THRESHOLD_MINUTES;
  return Math.min(Math.max(Math.round(value), MIN_THRESHOLD_MINUTES), MAX_THRESHOLD_MINUTES);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const authHeader = req.headers.get("Authorization");

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      throw new Error("Missing backend configuration");
    }

    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: authHeader },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const thresholdMinutes = clampThreshold(Number(body?.thresholdMinutes));
    const cutoffIso = new Date(Date.now() - thresholdMinutes * 60 * 1000).toISOString();

    const serviceClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    const { data: staleProjects, error: staleProjectsError } = await serviceClient
      .from("projects")
      .select("id, user_id, name, updated_at, text_content")
      .eq("user_id", user.id)
      .eq("status", "generating")
      .eq("generation_flow", "video_ad")
      .lt("updated_at", cutoffIso);

    if (staleProjectsError) {
      throw staleProjectsError;
    }

    if (!staleProjects?.length) {
      return new Response(JSON.stringify({ cleanedCount: 0, projectIds: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const projectIds = staleProjects.map((project) => project.id);

    const { data: refundRows, error: refundRowsError } = await serviceClient
      .from("credit_transactions")
      .select("project_id")
      .eq("user_id", user.id)
      .eq("type", "refund")
      .in("project_id", projectIds);

    if (refundRowsError) {
      throw refundRowsError;
    }

    const refundedProjectIds = new Set((refundRows ?? []).map((row) => row.project_id).filter(Boolean));
    const cleanedProjectIds: string[] = [];

    for (const project of staleProjects) {
      const { data: updatedProjects, error: updateError } = await serviceClient
        .from("projects")
        .update({ status: "failed", updated_at: new Date().toISOString() })
        .eq("id", project.id)
        .eq("status", "generating")
        .select("id");

      if (updateError) {
        console.error(`Failed to update project ${project.id}:`, updateError);
        continue;
      }

      if (!updatedProjects?.length) {
        continue;
      }

      if (!refundedProjectIds.has(project.id)) {
        const videoLength = (project as any)?.text_content?.intake_inputs?.videoLength || 15;
        const refundAmount = getRefundCredits(videoLength);
        const { error: refundError } = await serviceClient.rpc("add_credits", {
          p_user_id: project.user_id,
          p_amount: refundAmount,
          p_type: "refund",
          p_description: `Video ad generation timed out — refund (${refundAmount} credits)`,
          p_performed_by: project.user_id,
        });

        if (refundError) {
          console.error(`Failed to refund project ${project.id}:`, refundError);
        }
      }

      const { error: failureInsertError } = await serviceClient.from("generation_failures").insert({
        project_id: project.id,
        user_id: project.user_id,
        error_summary: `Video generation exceeded ${thresholdMinutes} minutes and was marked as failed automatically.`,
      });

      if (failureInsertError) {
        console.error(`Failed to log generation failure ${project.id}:`, failureInsertError);
      }

      cleanedProjectIds.push(project.id);
    }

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