import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const CREDITS_PER_DOLLAR = 4;
const MIN_AMOUNT = 1.25;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { amount } = await req.json();

    if (!amount || typeof amount !== "number" || amount < MIN_AMOUNT) {
      return new Response(
        JSON.stringify({ error: `Minimum amount is $${MIN_AMOUNT}` }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const credits = Math.floor(amount * CREDITS_PER_DOLLAR);

    const WHOP_API_KEY = Deno.env.get("WHOP_API_KEY");
    const WHOP_COMPANY_ID = Deno.env.get("WHOP_COMPANY_ID");
    const WHOP_PRODUCT_ID = Deno.env.get("WHOP_PRODUCT_ID");

    if (!WHOP_API_KEY || !WHOP_COMPANY_ID || !WHOP_PRODUCT_ID) {
      console.error("[create-credit-checkout] Missing Whop configuration");
      return new Response(
        JSON.stringify({ error: "Payment system not configured" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Create a one-time plan on Whop
    const whopRes = await fetch("https://api.whop.com/api/v5/company/plans", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${WHOP_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        product_id: WHOP_PRODUCT_ID,
        plan_type: "one_time",
        initial_price: amount * 100, // Whop uses cents
        currency: "usd",
        internal_notes: `Credit purchase: ${credits} credits for $${amount} by ${user.id}`,
        metadata: {
          user_id: user.id,
          credits: credits,
          type: "credit_purchase",
          amount_usd: amount,
        },
      }),
    });

    if (!whopRes.ok) {
      const errorText = await whopRes.text();
      console.error("[create-credit-checkout] Whop API error:", whopRes.status, errorText);
      return new Response(
        JSON.stringify({ error: "Failed to create checkout" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const whopPlan = await whopRes.json();
    console.log("[create-credit-checkout] Plan created:", whopPlan.id);

    // The purchase URL is the direct checkout link
    const purchaseUrl =
      whopPlan.checkout_link ||
      whopPlan.purchase_url ||
      `https://whop.com/checkout/${whopPlan.id}?d2c=true`;

    return new Response(JSON.stringify({ url: purchaseUrl }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[create-credit-checkout] Error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
