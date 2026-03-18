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
    const event = body.action || body.event;
    const data = body.data;

    console.log("[whop-webhook] event:", event, JSON.stringify(data).slice(0, 500));

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    if (event === "membership.went_valid" || event === "membership.activated") {
      const membership = data;
      const userId = membership?.metadata?.user_id;
      const planId = membership?.plan_id;
      const membershipId = membership?.id;

      if (!userId || !planId) {
        console.error("[whop-webhook] Missing user_id or plan_id in metadata");
        return new Response(JSON.stringify({ error: "Missing metadata" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Look up the plan by whop_plan_id
      const { data: plan, error: planError } = await supabase
        .from("pricing_plans")
        .select("*")
        .eq("whop_plan_id", planId)
        .single();

      if (planError || !plan) {
        console.error("[whop-webhook] Plan not found for whop_plan_id:", planId);
        return new Response(JSON.stringify({ error: "Plan not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Update profile
      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          plan: plan.name.toLowerCase(),
          whop_membership_id: membershipId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId);

      if (profileError) {
        console.error("[whop-webhook] Failed to update profile:", profileError);
        return new Response(JSON.stringify({ error: "Profile update failed" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Add credits
      const { error: creditsError } = await supabase.rpc("add_credits", {
        p_user_id: userId,
        p_amount: plan.credits,
        p_type: "subscription",
        p_description: `Whop subscription: ${plan.name} (${plan.credits} credits)`,
      });

      if (creditsError) {
        console.error("[whop-webhook] Failed to add credits:", creditsError);
      }

      console.log("[whop-webhook] membership.went_valid processed:", {
        userId,
        plan: plan.name,
        credits: plan.credits,
      });

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (event === "membership.went_invalid" || event === "membership.deactivated") {
      const membership = data;
      const userId = membership?.metadata?.user_id;
      const membershipId = membership?.id;

      if (!userId && membershipId) {
        // Try to find user by membership ID
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("whop_membership_id", membershipId)
          .single();

        if (profile) {
          await supabase
            .from("profiles")
            .update({
              plan: "free",
              whop_membership_id: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", profile.id);

          console.log("[whop-webhook] membership.went_invalid for user:", profile.id);
        }
      } else if (userId) {
        await supabase
          .from("profiles")
          .update({
            plan: "free",
            whop_membership_id: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", userId);

        console.log("[whop-webhook] membership.went_invalid for user:", userId);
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
