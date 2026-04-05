import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/**
 * Scheduled function: runs daily via pg_cron.
 * Grants monthly credits AND project quota to yearly subscribers whose last refresh was 30+ days ago.
 * Both credits and projects stack on top of existing balance.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data: eligibleUsers, error: queryError } = await supabase
      .from("profiles")
      .select("id, plan, last_credit_refresh")
      .eq("billing_period", "yearly")
      .neq("plan", "free")
      .not("last_credit_refresh", "is", null)
      .lt("last_credit_refresh", thirtyDaysAgo.toISOString());

    if (queryError) {
      console.error("[refresh-yearly-credits] Query error:", queryError);
      return new Response(JSON.stringify({ error: queryError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!eligibleUsers || eligibleUsers.length === 0) {
      console.log("[refresh-yearly-credits] No users eligible for refresh");
      return new Response(JSON.stringify({ refreshed: 0 }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log(`[refresh-yearly-credits] Found ${eligibleUsers.length} eligible users`);

    let refreshed = 0;
    const errors: string[] = [];

    for (const user of eligibleUsers) {
      const { data: plans } = await supabase
        .from("pricing_plans")
        .select("credits, quota_projects, name")
        .ilike("name", user.plan)
        .eq("is_active", true)
        .limit(1);

      const plan = plans?.[0];
      if (!plan) {
        errors.push(`Plan "${user.plan}" not found for user ${user.id}`);
        continue;
      }

      // Add credits (legacy)
      if (plan.credits > 0) {
        const { error: creditError } = await supabase.rpc("add_credits", {
          p_user_id: user.id,
          p_amount: plan.credits,
          p_type: "plan_purchase",
          p_description: `${plan.name} yearly plan - monthly credit refresh (${plan.credits} credits)`,
        });
        if (creditError) {
          errors.push(`Failed to add credits for user ${user.id}: ${creditError.message}`);
        }
      }

      // Add project quota
      if (plan.quota_projects > 0) {
        const { error: quotaError } = await supabase.rpc("add_project_quota", {
          p_user_id: user.id,
          p_amount: plan.quota_projects,
          p_type: "plan_purchase",
          p_description: `${plan.name} yearly plan - monthly project refresh (${plan.quota_projects} projects)`,
        });
        if (quotaError) {
          errors.push(`Failed to add project quota for user ${user.id}: ${quotaError.message}`);
          continue;
        }
      }

      // Update last_credit_refresh
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ last_credit_refresh: new Date().toISOString() })
        .eq("id", user.id);

      if (updateError) {
        errors.push(`Failed to update last_credit_refresh for user ${user.id}: ${updateError.message}`);
        continue;
      }

      refreshed++;
      console.log(`[refresh-yearly-credits] Refreshed ${plan.quota_projects} projects + ${plan.credits} credits for user ${user.id} (${plan.name})`);
    }

    console.log(`[refresh-yearly-credits] Done: ${refreshed}/${eligibleUsers.length} refreshed`);
    if (errors.length > 0) {
      console.error("[refresh-yearly-credits] Errors:", errors);
    }

    return new Response(
      JSON.stringify({ refreshed, total: eligibleUsers.length, errors }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[refresh-yearly-credits] Error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
