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
    const dodoApiKey = Deno.env.get("DODO_PAYMENTS_API_KEY")?.trim();
    const dodoMode = Deno.env.get("DODO_PAYMENTS_MODE") === "live" ? "live" : "test";
    const dodoBaseUrl = dodoMode === "live" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";

    if (!dodoApiKey) {
      return new Response(JSON.stringify({ ok: false, error: "DodoPayments is not configured" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Auth
    const authHeader = req.headers.get("Authorization") || "";
    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => null);
    const productId = typeof body?.productId === "string" ? body.productId : "";
    const planId = typeof body?.planId === "string" ? body.planId : "";
    const yearly = Boolean(body?.yearly);
    const CREDITS_PER_DOLLAR = 5;
    const isCreditPurchase = planId === "credits";
    const creditAmount = typeof body?.creditAmount === "number" ? body.creditAmount : 0;
    const creditProjects = isCreditPurchase ? Math.floor(creditAmount * CREDITS_PER_DOLLAR) : 0;
    const lang = typeof body?.lang === "string" ? body.lang : "en";
    const dodoLangMap: Record<string, string> = { ar: "ar", en: "en", fr: "fr", es: "es" };
    const forceLanguage = dodoLangMap[lang] || "en";

    if (!productId || (!planId)) {
      return new Response(JSON.stringify({ ok: false, error: "Missing productId or planId" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // For credit purchases, skip plan verification
    if (!isCreditPurchase) {
      const { data: plan } = await supabaseAdmin
        .from("pricing_plans")
        .select("id, name, admin_only")
        .eq("id", planId)
        .single();

      if (!plan) {
        return new Response(JSON.stringify({ ok: false, error: "Plan not found" }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (plan.admin_only) {
        const { data: profile } = await supabaseAdmin
          .from("profiles").select("is_admin").eq("id", user.id).single();
        if (!profile?.is_admin) {
          return new Response(JSON.stringify({ ok: false, error: "Plan not found" }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    const origin = req.headers.get("origin") || "https://pagez.lovable.app";
    const userName = user.user_metadata?.full_name || user.user_metadata?.name || "";

    // Use Checkout Sessions API (recommended by DodoPayments docs)
    const checkoutPayload = {
      product_cart: [{ product_id: productId, quantity: isCreditPurchase ? Math.max(1, Math.round(creditAmount)) : 1 }],
      customer: {
        email: user.email || "",
        name: userName || undefined,
      },
      force_language: forceLanguage,
      payment_link: true,
      minimal_address: true,
      feature_flags: {
        show_order_details: false,
        allow_phone_number_collection: false,
        allow_customer_editing_zipcode: false,
      },
      allowed_payment_method_types: ["credit", "debit", "apple_pay", "google_pay"],
      return_url: `${origin}/pricing?payment=success&provider=dodo`,
      cancel_url: `${origin}/pricing`,
      metadata: isCreditPurchase
        ? {
            user_id: user.id,
            type: "credit_purchase",
            credit_amount: String(creditAmount),
            credit_projects: String(creditProjects),
          }
        : {
            user_id: user.id,
            plan_id: planId,
            billing_period: yearly ? "yearly" : "monthly",
          },
    };

    console.log("[DodoCheckout] Calling", `${dodoBaseUrl}/checkouts`, JSON.stringify(checkoutPayload));

    const dodoResponse = await fetch(`${dodoBaseUrl}/checkouts`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${dodoApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(checkoutPayload),
    });

    const responseText = await dodoResponse.text();
    console.log("[DodoCheckout] Response:", dodoResponse.status, responseText.slice(0, 500));

    if (!dodoResponse.ok) {
      return new Response(JSON.stringify({
        ok: false,
        error: `DodoPayments API error (${dodoResponse.status})`,
        details: responseText.slice(0, 500),
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const dodoData = JSON.parse(responseText);
    let checkoutUrl = dodoData.checkout_url || dodoData.payment_link || dodoData.url;

    if (!checkoutUrl) {
      return new Response(JSON.stringify({
        ok: false,
        error: "No checkout URL returned",
        details: responseText.slice(0, 500),
      }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Append disable flags to hide pre-filled fields
    const sep = checkoutUrl.includes("?") ? "&" : "?";
    const params = new URLSearchParams();
    if (user.email) {
      params.set("email", user.email);
      params.set("disableEmail", "true");
    }
    if (userName) {
      params.set("name", userName);
    }
    checkoutUrl = `${checkoutUrl}${sep}${params.toString()}`;

    return new Response(JSON.stringify({
      ok: true,
      data: { url: checkoutUrl, sessionId: dodoData.session_id ?? null },
    }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[DodoCheckout] Error:", (err as Error).message);
    return new Response(JSON.stringify({ ok: false, error: (err as Error).message }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
