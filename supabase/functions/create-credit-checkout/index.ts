import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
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
    const WHOP_PRODUCT_ID = Deno.env.get("WHOP_PRODUCT_ID");
    const WHOP_COMPANY_ID = Deno.env.get("WHOP_COMPANY_ID");

    if (!WHOP_API_KEY || !WHOP_PRODUCT_ID || !WHOP_COMPANY_ID) {
      console.error("[create-credit-checkout] Missing Whop configuration");
      return new Response(
        JSON.stringify({ error: "Payment system not configured" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const checkoutBody: Record<string, unknown> = {
      mode: "payment",
      company_id: WHOP_COMPANY_ID,
      plan: {
        company_id: WHOP_COMPANY_ID,
        product_id: WHOP_PRODUCT_ID,
        currency: "usd",
        plan_type: "one_time",
        initial_price: amount,
        release_method: "buy_now",
      },
      metadata: {
        user_id: user.id,
        credits: String(credits),
        type: "credit_purchase",
        amount_usd: String(amount),
      },
      redirect_url: `${req.headers.get("origin") || ""}/dashboard?checkout=success&provider=whop`,
      source_url: req.headers.get("origin") || undefined,
    };

    console.log("[create-credit-checkout] Creating checkout configuration:", JSON.stringify(checkoutBody));

    const whopRes = await fetch("https://api.whop.com/api/v2/checkout_configurations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${WHOP_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(checkoutBody),
    });

    const responseText = await whopRes.text();
    console.log("[create-credit-checkout] Whop response:", whopRes.status, responseText.slice(0, 500));

    if (!whopRes.ok) {
      console.error("[create-credit-checkout] Whop API error:", whopRes.status, responseText);
      return new Response(
        JSON.stringify({ error: "Failed to create checkout", details: responseText.slice(0, 200) }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const whopCheckout = JSON.parse(responseText);
    console.log("[create-credit-checkout] Checkout configuration created:", whopCheckout.id);

    return new Response(JSON.stringify({ sessionId: whopCheckout.id, credits, amount }), {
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
