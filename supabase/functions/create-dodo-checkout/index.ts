import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const dodoApiKey = Deno.env.get("DODO_PAYMENTS_API_KEY");

    if (!dodoApiKey) {
      return new Response(JSON.stringify({ error: "DodoPayments not configured" }), {
        status: 500,
        headers: corsHeaders,
      });
    }

    // Authenticate user
    const authHeader = req.headers.get("Authorization") || "";
    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const { productId, planId, yearly } = await req.json();
    if (!productId) {
      return new Response(JSON.stringify({ error: "Missing productId" }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    // Verify the plan exists
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { data: plan } = await supabaseAdmin
      .from("pricing_plans")
      .select("id, name, admin_only")
      .eq("id", planId)
      .single();

    if (!plan) {
      return new Response(JSON.stringify({ error: "Plan not found" }), {
        status: 404,
        headers: corsHeaders,
      });
    }

    // Check admin-only
    if (plan.admin_only) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();
      if (!profile?.is_admin) {
        return new Response(JSON.stringify({ error: "Plan not found" }), {
          status: 404,
          headers: corsHeaders,
        });
      }
    }

    // Determine return URL
    const origin = req.headers.get("origin") || "https://pagez.lovable.app";

    // Create DodoPayments payment link
    const dodoMode = Deno.env.get("DODO_PAYMENTS_MODE") || "test";
    const dodoBase = dodoMode === "live" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
    const dodoResponse = await fetch(`${dodoBase}/payments`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${dodoApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        billing: {
          city: null,
          country: "US",
          state: null,
          street: null,
          zipcode: null,
        },
        customer: {
          email: user.email || "",
          name: user.user_metadata?.full_name || user.email || "",
        },
        payment_link: true,
        product_cart: [
          {
            product_id: productId,
            quantity: 1,
          },
        ],
        return_url: `${origin}/pricing?payment=success`,
        metadata: {
          user_id: user.id,
          plan_id: planId,
          billing_period: yearly ? "yearly" : "monthly",
        },
      }),
    });

    const responseText = await dodoResponse.text();

    if (!dodoResponse.ok) {
      console.error("[DodoCheckout] API error:", responseText);
      return new Response(JSON.stringify({ error: "Failed to create checkout" }), {
        status: 500,
        headers: corsHeaders,
      });
    }

    const dodoData = JSON.parse(responseText);
    const checkoutUrl = dodoData.payment_link || dodoData.url || dodoData.checkout_url;

    if (!checkoutUrl) {
      console.error("[DodoCheckout] No URL in response:", responseText);
      return new Response(JSON.stringify({ error: "No checkout URL returned" }), {
        status: 500,
        headers: corsHeaders,
      });
    }

    return new Response(JSON.stringify({ url: checkoutUrl }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[DodoCheckout] Error:", (err as Error).message);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: corsHeaders,
    });
  }
});
