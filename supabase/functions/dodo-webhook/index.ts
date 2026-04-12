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

    if (
      eventType === "payment.succeeded" ||
      eventType === "subscription.active" ||
      eventType === "subscription.renewed"
    ) {
      await handlePaymentSuccess(supabase, payload, eventType);
    } else if (
      eventType === "subscription.cancelled" ||
      eventType === "subscription.expired" ||
      eventType === "subscription.failed"
    ) {
      await handleSubscriptionEnd(supabase, payload);
    } else if (eventType === "subscription.on_hold") {
      console.log(`[DodoPay] Subscription on hold — no action taken`);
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

async function cancelDodoSubscription(subscriptionId: string) {
  const apiKey = Deno.env.get("DODO_PAYMENTS_API_KEY");
  const mode = Deno.env.get("DODO_PAYMENTS_MODE") || "test";
  const baseUrl = mode === "live"
    ? "https://api.dodopayments.com"
    : "https://test.dodopayments.com";

  try {
    const res = await fetch(`${baseUrl}/subscriptions/${subscriptionId}`, {
      method: "PATCH",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status: "cancelled" }),
    });
    console.log(`[DodoPay] Cancel subscription ${subscriptionId}: ${res.status}`);
  } catch (err) {
    console.error(`[DodoPay] Failed to cancel subscription ${subscriptionId}:`, (err as Error).message);
  }
}

async function handlePaymentSuccess(supabase: any, payload: any, eventType: string) {
  const data = payload.data || payload;
  const productId = data.product_id || data.productId 
    || (Array.isArray(data.product_cart) && data.product_cart[0]?.product_id)
    || "";
  const metadata = data.metadata || {};
  const userId = metadata.user_id || metadata.userId || "";
  const paymentId = data.payment_id || data.id || data.paymentId || data.subscription_id || "";

  if (!userId) {
    console.error("[DodoPay] No user_id in metadata:", JSON.stringify(metadata));
    return;
  }

  console.log(`[DodoPay] Processing event=${eventType} product=${productId} user=${userId}`);

  // Check if this is a credit top-up purchase
  if (metadata.type === "credit_purchase") {
    const creditProjects = parseInt(metadata.credit_projects || "0", 10);
    if (creditProjects <= 0) {
      console.error("[DodoPay] Invalid credit_projects in metadata:", metadata.credit_projects);
      return;
    }

    const idempotencyKey = `dodo:credit:${paymentId}`;
    const { data: existing } = await supabase
      .from("credit_transactions")
      .select("id")
      .eq("user_id", userId)
      .eq("description", idempotencyKey)
      .maybeSingle();

    if (existing) {
      console.log(`[DodoPay] Already fulfilled credit purchase: ${idempotencyKey}`);
      return;
    }

    await supabase.rpc("add_project_quota", {
      p_user_id: userId,
      p_amount: creditProjects,
      p_type: "plan_purchase",
      p_description: idempotencyKey,
    });

    console.log(`[DodoPay] Granted ${creditProjects} AI credits (top-up) to ${userId}`);
    return;
  }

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
  const subId = data.subscription_id || paymentId;

  // --- Handle plan upgrade: cancel old subscription ---
  if (eventType === "subscription.active") {
    const { data: profile } = await supabase
      .from("profiles")
      .select("dodo_subscription_id")
      .eq("id", userId)
      .maybeSingle();

    const oldSubId = profile?.dodo_subscription_id;
    if (oldSubId && oldSubId !== subId) {
      console.log(`[DodoPay] User ${userId} upgrading: cancelling old subscription ${oldSubId}`);
      await cancelDodoSubscription(oldSubId);
    }
  }

  // --- Dedup: skip subscription.renewed if .active just fired ---
  if (eventType === "subscription.renewed") {
    // Only process if this is the user's active subscription
    const { data: profile } = await supabase
      .from("profiles")
      .select("dodo_subscription_id")
      .eq("id", userId)
      .maybeSingle();

    if (profile?.dodo_subscription_id && profile.dodo_subscription_id !== subId) {
      console.log(`[DodoPay] Ignoring renewal for old subscription ${subId}, active is ${profile.dodo_subscription_id}`);
      return;
    }

    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const { data: recentActive } = await supabase
      .from("credit_transactions")
      .select("id")
      .eq("user_id", userId)
      .like("description", `dodo:sub:${subId}:%`)
      .gte("created_at", fiveMinAgo)
      .limit(1);

    if (recentActive && recentActive.length > 0) {
      console.log(`[DodoPay] Skipping subscription.renewed — .active already granted for ${subId}`);
      await supabase
        .from("profiles")
        .update({ last_credit_refresh: new Date().toISOString() })
        .eq("id", userId);
      return;
    }
  }

  // Idempotency key per billing cycle
  const cyclePaymentId = data.payment_id || data.id || paymentId;
  const idempotencyKey = `dodo:sub:${subId}:${cyclePaymentId}:${productId}`;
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

  // Grant AI credits
  const quota = plan.quota_projects || 0;
  if (quota > 0) {
    await supabase.rpc("add_project_quota", {
      p_user_id: userId,
      p_amount: quota,
      p_type: "plan_purchase",
      p_description: idempotencyKey,
    });
  }

  // Update profile: plan, billing, active subscription
  await supabase
    .from("profiles")
    .update({
      plan: plan.name,
      billing_period: isYearly ? "yearly" : "monthly",
      last_credit_refresh: new Date().toISOString(),
      dodo_subscription_id: subId,
    })
    .eq("id", userId);

  // ── Plan purchase email trigger ──
  try {
    const { data: up } = await supabase.from("profiles").select("email").eq("id", userId).single();
    if (up?.email) {
      const SU = Deno.env.get("SUPABASE_URL")!; const SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!; const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
      const er = await fetch(`${SU}/functions/v1/send-transactional-email`, { method: "POST", headers: { Authorization: `Bearer ${SK}`, apikey: AK, "Content-Type": "application/json" }, body: JSON.stringify({ templateName: "plan-purchase", recipientEmail: up.email, idempotencyKey: `plan-purchase-dodo-${userId}-${subId}`, templateData: { planName: plan.name, credits: quota, billingPeriod: isYearly ? "yearly" : "monthly" } }) });
      if (!er.ok) { const t = await er.text().catch(() => ""); console.error("Plan email error:", er.status, t); }
    }
  } catch (_) {}

  console.log(`[DodoPay] Granted ${quota} AI credits to ${userId}, plan=${plan.name}, sub=${subId}`);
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
