import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, webhook-id, webhook-signature, webhook-timestamp",
};

async function verifyWebhookSignature(
  body: string,
  webhookId: string,
  webhookTimestamp: string,
  webhookSignature: string,
  secret: string
): Promise<boolean> {
  try {
    // DodoPayments uses standardwebhooks format
    // Secret is base64-encoded, may have "whsec_" prefix
    const rawSecret = secret.replace(/^whsec_/, "");
    console.log("[DodoPay] Secret prefix removed, length:", rawSecret.length);
    
    let secretBytes: Uint8Array;
    try {
      secretBytes = Uint8Array.from(
        atob(rawSecret),
        (c) => c.charCodeAt(0)
      );
    } catch (decodeErr) {
      console.error("[DodoPay] Base64 decode failed, trying as UTF-8:", (decodeErr as Error).message);
      // Fallback: use raw secret as UTF-8 bytes
      secretBytes = new TextEncoder().encode(rawSecret);
    }

    const encoder = new TextEncoder();
    const signedContent = `${webhookId}.${webhookTimestamp}.${body}`;

    const key = await crypto.subtle.importKey(
      "raw",
      secretBytes,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(signedContent));
    const computed = btoa(String.fromCharCode(...new Uint8Array(sig)));

    // webhook-signature can contain multiple signatures separated by spaces
    const signatures = webhookSignature.split(" ");
    console.log("[DodoPay] Computed sig:", computed.slice(0, 20) + "...");
    console.log("[DodoPay] Received sigs:", webhookSignature.slice(0, 80));
    
    return signatures.some((s) => {
      const sigValue = s.split(",").pop() || "";
      return sigValue === computed;
    });
  } catch (err) {
    console.error("[DodoPay] Signature verification error:", (err as Error).message);
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    console.log("[DodoPay] Webhook received! Method:", req.method, "URL:", req.url);
    console.log("[DodoPay] Headers:", JSON.stringify(Object.fromEntries(req.headers.entries())));

    const secret = Deno.env.get("DODO_WEBHOOK_SECRET");
    if (!secret) {
      console.error("[DodoPay] DODO_WEBHOOK_SECRET not configured");
      return new Response(JSON.stringify({ error: "Server config error" }), {
        status: 500,
        headers: corsHeaders,
      });
    }

    const rawBody = await req.text();
    console.log("[DodoPay] Raw body (first 1000 chars):", rawBody.slice(0, 1000));

    // Verify signature using standardwebhooks headers
    const webhookId = req.headers.get("webhook-id") || "";
    const webhookTimestamp = req.headers.get("webhook-timestamp") || "";
    const webhookSignature = req.headers.get("webhook-signature") || "";

    if (
      !webhookId ||
      !webhookTimestamp ||
      !webhookSignature ||
      !(await verifyWebhookSignature(rawBody, webhookId, webhookTimestamp, webhookSignature, secret))
    ) {
      console.error("[DodoPay] Invalid webhook signature");
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    // Check timestamp tolerance (5 minutes)
    const now = Math.floor(Date.now() / 1000);
    const ts = parseInt(webhookTimestamp, 10);
    if (Math.abs(now - ts) > 300) {
      console.error("[DodoPay] Webhook timestamp too old");
      return new Response(JSON.stringify({ error: "Timestamp expired" }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const payload = JSON.parse(rawBody);
    const eventType = payload.type || payload.event_type || "";
    console.log(`[DodoPay] Received event: ${eventType}`);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    if (eventType === "payment.succeeded" || eventType === "subscription.active") {
      await handlePaymentSuccess(supabase, payload);
    } else if (eventType === "subscription.cancelled" || eventType === "subscription.expired") {
      await handleSubscriptionEnd(supabase, payload);
    } else {
      console.log(`[DodoPay] Ignoring event type: ${eventType}`);
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[DodoPay] Webhook error:", (err as Error).message);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: corsHeaders,
    });
  }
});

async function handlePaymentSuccess(supabase: any, payload: any) {
  const data = payload.data || payload;
  // product_id can be top-level or inside product_cart array
  const productId = data.product_id || data.productId 
    || (Array.isArray(data.product_cart) && data.product_cart[0]?.product_id)
    || "";
  const metadata = data.metadata || {};
  const userId = metadata.user_id || metadata.userId || "";
  const paymentId = data.payment_id || data.id || data.paymentId || "";

  if (!userId) {
    console.error("[DodoPay] No user_id in metadata:", JSON.stringify(metadata));
    return;
  }

  console.log(`[DodoPay] Processing product: ${productId} for user: ${userId}`);

  // Find matching plan by dodo_product_id
  const { data: plans } = await supabase
    .from("pricing_plans")
    .select("*")
    .or(`dodo_product_id.eq.${productId},dodo_product_id_yearly.eq.${productId}`)
    .limit(1);

  const plan = plans?.[0];
  if (!plan) {
    console.error(`[DodoPay] No plan found for product: ${productId}`);
    return;
  }

  const isYearly = plan.dodo_product_id_yearly === productId;

  // Idempotency check
  const idempotencyKey = `dodo:${paymentId}:${productId}`;
  const { data: existing } = await supabase
    .from("credit_transactions")
    .select("id")
    .eq("user_id", userId)
    .eq("description", idempotencyKey)
    .maybeSingle();

  if (existing) {
    console.log(`[DodoPay] Already fulfilled: ${idempotencyKey}`);
    return;
  }

  // Grant quota
  const quota = plan.quota_projects || 0;
  if (quota > 0) {
    await supabase.rpc("add_project_quota", {
      p_user_id: userId,
      p_amount: quota,
      p_type: "plan_purchase",
      p_description: idempotencyKey,
    });
  }

  // Update user plan
  await supabase
    .from("profiles")
    .update({
      plan: plan.name,
      billing_period: isYearly ? "yearly" : "monthly",
    })
    .eq("id", userId);

  console.log(`[DodoPay] Granted ${quota} projects to ${userId}, plan=${plan.name}`);

  // Welcome bonus for first-time subscribers
  const { data: prevTx } = await supabase
    .from("credit_transactions")
    .select("id")
    .eq("user_id", userId)
    .eq("type", "admin_gift")
    .eq("description", "Welcome project (first DodoPayments plan)")
    .maybeSingle();

  if (!prevTx) {
    await supabase.rpc("add_project_quota", {
      p_user_id: userId,
      p_amount: 5,
      p_type: "admin_gift",
      p_description: "Welcome AI credits (first DodoPayments plan)",
    });
    console.log(`[DodoPay] Welcome bonus granted to ${userId}`);
  }
}

async function handleSubscriptionEnd(supabase: any, payload: any) {
  const data = payload.data || payload;
  const metadata = data.metadata || {};
  const userId = metadata.user_id || metadata.userId || "";

  if (!userId) {
    console.error("[DodoPay] No user_id in subscription end event");
    return;
  }

  await supabase
    .from("profiles")
    .update({ plan: "free" })
    .eq("id", userId);

  console.log(`[DodoPay] Deactivated plan for user: ${userId}`);
}
