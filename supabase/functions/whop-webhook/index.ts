import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  try {
    const body = await req.json();

    // Whop may send event type in headers or body
    const event =
      req.headers.get("x-whop-event") ||
      body.action ||
      body.event ||
      inferEventFromPayload(body);

    console.log("[whop-webhook] event:", event, JSON.stringify(body).slice(0, 800));

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    if (event === "membership.went_valid" || event === "membership.activated" || event === "membership_active") {
      const membership = body.data || body;
      const userEmail = membership?.user?.email;
      const planId = membership?.plan?.id;
      const membershipId = membership?.id;

      // Try metadata user_id first, then fall back to email matching
      let userId = membership?.metadata?.user_id;

      if (!userId && userEmail) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", userEmail)
          .single();
        userId = profile?.id;
        console.log("[whop-webhook] Matched user by email:", userEmail, "->", userId);
      }

      if (!userId) {
        console.error("[whop-webhook] Could not identify user. email:", userEmail);
        return new Response(JSON.stringify({ error: "User not found" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!planId) {
        console.error("[whop-webhook] Missing plan_id");
        return new Response(JSON.stringify({ error: "Missing plan_id" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Look up the plan by whop_plan_id (monthly) or whop_plan_id_yearly
      let plan: any = null;
      let isYearlyPlan = false;

      // Try monthly first
      const { data: monthlyPlan } = await supabase
        .from("pricing_plans")
        .select("*")
        .eq("whop_plan_id", planId)
        .single();

      if (monthlyPlan) {
        plan = monthlyPlan;
      } else {
        // Try yearly
        const { data: yearlyPlan } = await supabase
          .from("pricing_plans")
          .select("*")
          .eq("whop_plan_id_yearly", planId)
          .single();
        plan = yearlyPlan;
        isYearlyPlan = !!yearlyPlan;
      }

      if (!plan) {
        console.error("[whop-webhook] Plan not found for whop_plan_id:", planId);
        return new Response(JSON.stringify({ error: "Plan not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const now = new Date().toISOString();

      // Update profile with billing period tracking
      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          plan: plan.name.toLowerCase(),
          whop_membership_id: membershipId,
          billing_period: isYearlyPlan ? "yearly" : "monthly",
          last_credit_refresh: now,
          updated_at: now,
        })
        .eq("id", userId);

      if (profileError) {
        console.error("[whop-webhook] Failed to update profile:", profileError);
        return new Response(JSON.stringify({ error: "Profile update failed" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Add credits (first month's worth)
      const billingLabel = isYearlyPlan ? "yearly" : "monthly";
      const { error: creditsError } = await supabase.rpc("add_credits", {
        p_user_id: userId,
        p_amount: plan.credits,
        p_type: "plan_purchase",
        p_description: `${plan.name} plan (Whop, ${billingLabel}) - ${plan.credits} credits`,
      });

      if (creditsError) {
        console.error("[whop-webhook] Failed to add credits:", creditsError);
      }

      console.log("[whop-webhook] membership activated:", {
        userId,
        plan: plan.name,
        credits: plan.credits,
        billingPeriod: billingLabel,
      });

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (event === "membership.went_invalid" || event === "membership.deactivated" || event === "membership_inactive") {
      const membership = body.data || body;
      const userEmail = membership?.user?.email;
      const membershipId = membership?.id;
      let userId = membership?.metadata?.user_id;

      // Try email matching
      if (!userId && userEmail) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", userEmail)
          .single();
        userId = profile?.id;
      }

      // Try membership ID matching
      if (!userId && membershipId) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("whop_membership_id", membershipId)
          .single();
        userId = profile?.id;
      }

      if (userId) {
        await supabase
          .from("profiles")
          .update({
            plan: "free",
            whop_membership_id: null,
            billing_period: "monthly",
            last_credit_refresh: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", userId);
        console.log("[whop-webhook] membership deactivated for user:", userId);
      } else {
        console.error("[whop-webhook] Could not find user for deactivation");
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Unknown event — acknowledge
    return new Response(JSON.stringify({ ok: true, skipped: event }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[whop-webhook] Error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

/**
 * Infer event type from the payload when no explicit event field is present.
 * Whop sends the raw membership/payment object directly.
 */
function inferEventFromPayload(body: Record<string, unknown>): string | undefined {
  const data = (body.data as Record<string, unknown>) || body;
  const id = data.id as string | undefined;
  const status = data.status as string | undefined;

  // Membership objects have IDs starting with "mem_"
  if (id?.startsWith("mem_")) {
    if (status === "active") return "membership.went_valid";
    if (status === "inactive" || status === "cancelled" || status === "expired") return "membership.went_invalid";
  }

  // Payment objects start with "pay_" — skip, we handle via membership events
  if (id?.startsWith("pay_")) {
    return "payment.processed";
  }

  return undefined;
}
