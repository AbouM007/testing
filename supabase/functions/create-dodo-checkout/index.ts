import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
  diagnostics?: {
    error_stage?: string;
    requested_url?: string;
    dodo_mode?: "test" | "live";
    status_code?: number;
    response_preview?: string;
    processing_time_ms?: number;
  };
}

function respond<T>(payload: ApiResponse<T>) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  const startTime = Date.now();

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const dodoApiKey = Deno.env.get("DODO_PAYMENTS_API_KEY");
    const dodoApiKeyTrimmed = dodoApiKey?.trim();
    const dodoMode = Deno.env.get("DODO_PAYMENTS_MODE") === "live" ? "live" : "test";
    const dodoBaseUrl = dodoMode === "live" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
    const checkoutEndpoint = `${dodoBaseUrl}/checkouts`;

    if (!dodoApiKeyTrimmed) {
      return respond({
        ok: false,
        error: "DodoPayments is not configured",
        diagnostics: {
          error_stage: "missing_secret",
          dodo_mode: dodoMode,
          processing_time_ms: Date.now() - startTime,
        },
      });
    }

    const authHeader = req.headers.get("Authorization") || "";
    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authError,
    } = await supabaseClient.auth.getUser();

    if (authError || !user) {
      return respond({
        ok: false,
        error: "Unauthorized",
        diagnostics: {
          error_stage: "auth_failed",
          dodo_mode: dodoMode,
          processing_time_ms: Date.now() - startTime,
        },
      });
    }

    const body = await req.json().catch(() => null);
    const productId = typeof body?.productId === "string" ? body.productId : "";
    const planId = typeof body?.planId === "string" ? body.planId : "";
    const yearly = Boolean(body?.yearly);

    if (!productId || !planId) {
      return respond({
        ok: false,
        error: "Missing productId or planId",
        diagnostics: {
          error_stage: "invalid_input",
          dodo_mode: dodoMode,
          processing_time_ms: Date.now() - startTime,
        },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { data: plan } = await supabaseAdmin
      .from("pricing_plans")
      .select("id, name, admin_only")
      .eq("id", planId)
      .single();

    if (!plan) {
      return respond({
        ok: false,
        error: "Plan not found",
        diagnostics: {
          error_stage: "plan_not_found",
          dodo_mode: dodoMode,
          processing_time_ms: Date.now() - startTime,
        },
      });
    }

    if (plan.admin_only) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();

      if (!profile?.is_admin) {
        return respond({
          ok: false,
          error: "Plan not found",
          diagnostics: {
            error_stage: "admin_only_plan",
            dodo_mode: dodoMode,
            processing_time_ms: Date.now() - startTime,
          },
        });
      }
    }

    const origin = req.headers.get("origin") || "https://pagez.lovable.app";
    const customerName = user.user_metadata?.full_name || user.email || "Customer";

    const dodoResponse = await fetch(checkoutEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${dodoApiKeyTrimmed}`,
        "X-Api-Key": dodoApiKeyTrimmed,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        product_cart: [
          {
            product_id: productId,
            quantity: 1,
          },
        ],
        customer: {
          email: user.email || "",
          name: customerName,
        },
        billing_address: {
          country: "US",
          city: "Test City",
          state: "CA",
          street: "123 Test Street",
          zipcode: "94102",
        },
        return_url: `${origin}/pricing?payment=success&provider=dodo`,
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
      return respond({
        ok: false,
        error: `DodoPayments API error (${dodoResponse.status})`,
        diagnostics: {
          error_stage: "dodo_api_error",
          requested_url: checkoutEndpoint,
          dodo_mode: dodoMode,
          status_code: dodoResponse.status,
          response_preview: responseText.slice(0, 500),
          processing_time_ms: Date.now() - startTime,
        },
      });
    }

    const dodoData = JSON.parse(responseText);
    const checkoutUrl = dodoData.checkout_url || dodoData.payment_link || dodoData.url;

    if (!checkoutUrl) {
      console.error("[DodoCheckout] No checkout URL in response:", responseText);
      return respond({
        ok: false,
        error: "No checkout URL returned by DodoPayments",
        diagnostics: {
          error_stage: "missing_checkout_url",
          requested_url: checkoutEndpoint,
          dodo_mode: dodoMode,
          response_preview: responseText.slice(0, 500),
          processing_time_ms: Date.now() - startTime,
        },
      });
    }

    return respond({
      ok: true,
      data: {
        url: checkoutUrl,
        sessionId: dodoData.session_id ?? null,
      },
      diagnostics: {
        requested_url: checkoutEndpoint,
        dodo_mode: dodoMode,
        processing_time_ms: Date.now() - startTime,
      },
    });
  } catch (err) {
    console.error("[DodoCheckout] Error:", (err as Error).message);
    return respond({
      ok: false,
      error: (err as Error).message,
      diagnostics: {
        error_stage: "unexpected_error",
        processing_time_ms: Date.now() - startTime,
      },
    });
  }
});
