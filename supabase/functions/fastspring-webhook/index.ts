import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function verifyHmac(body: string, signatureHeader: string, secret: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  const computed = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return computed === signatureHeader;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const secret = Deno.env.get("FASTSPRING_WEBHOOK_SECRET");
    if (!secret) {
      console.error("FASTSPRING_WEBHOOK_SECRET not configured");
      return new Response(JSON.stringify({ error: "Server config error" }), { status: 500, headers: corsHeaders });
    }

    const rawBody = await req.text();

    // Verify HMAC signature
    const signature = req.headers.get("x-fs-signature") || req.headers.get("X-FS-Signature") || "";
    if (!signature || !(await verifyHmac(rawBody, signature, secret))) {
      console.error("[FastSpring] Invalid HMAC signature");
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
    }

    const payload = JSON.parse(rawBody);
    const events = payload.events || [payload];

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    for (const event of events) {
      const eventType = event.type || event.event;
      console.log(`[FastSpring] Processing event: ${eventType}`);

      if (eventType === "order.completed" || eventType === "subscription.activated") {
        await handleOrderOrSubscription(supabase, event);
      } else if (eventType === "subscription.deactivated" || eventType === "subscription.canceled") {
        await handleDeactivation(supabase, event);
      }
    }

    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("[FastSpring] Webhook error:", (err as Error).message);
    return new Response(JSON.stringify({ error: (err as Error).message }), { status: 500, headers: corsHeaders });
  }
});

async function handleOrderOrSubscription(supabase: any, event: any) {
  // FastSpring sends order data with items and tags
  const data = event.data || event;
  const items = data.items || [];
  const tags = data.tags || {};
  const userId = tags.user_id || tags.userId;
  const orderId = data.id || data.order || data.reference || "";

  if (!userId) {
    console.error("[FastSpring] No user_id in tags:", JSON.stringify(tags));
    return;
  }

  for (const item of items) {
    const productPath = item.product || item.productPath || item.path || "";
    const isYearly = productPath.includes("yearly") || productPath.includes("annual");

    console.log(`[FastSpring] Processing product: ${productPath} for user: ${userId}`);

    // Find matching plan
    const { data: plans } = await supabase
      .from("pricing_plans")
      .select("*")
      .or(`fastspring_product_path.eq.${productPath},fastspring_product_path_yearly.eq.${productPath}`)
      .limit(1);

    const plan = plans?.[0];
    if (!plan) {
      console.error(`[FastSpring] No plan found for product path: ${productPath}`);
      continue;
    }

    // Idempotency check
    const idempotencyKey = `fs:${orderId}:${productPath}`;
    const { data: existing } = await supabase
      .from("credit_transactions")
      .select("id")
      .eq("user_id", userId)
      .eq("description", idempotencyKey)
      .maybeSingle();

    if (existing) {
      console.log(`[FastSpring] Already fulfilled: ${idempotencyKey}`);
      continue;
    }

    // Grant quota
    const quota = plan.quota_projects || 0;
    if (quota > 0) {
      await supabase.rpc("add_project_quota", {
        p_user_id: userId,
        p_amount: quota,
        p_type: "fastspring_purchase",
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

    console.log(`[FastSpring] Granted ${quota} projects to ${userId}, plan=${plan.name}`);

    // ── Plan purchase email trigger ──
    try {
      const { data: up } = await supabase.from("profiles").select("email").eq("id", userId).single();
      if (up?.email) {
        const SU = Deno.env.get("SUPABASE_URL")!; const SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!; const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
        const er = await fetch(`${SU}/functions/v1/send-transactional-email`, { method: "POST", headers: { Authorization: `Bearer ${SK}`, apikey: AK, "Content-Type": "application/json" }, body: JSON.stringify({ templateName: "plan-purchase", recipientEmail: up.email, idempotencyKey: `plan-purchase-fs-${userId}-${orderId}`, templateData: { planName: plan.name, credits: quota, billingPeriod: isYearly ? "yearly" : "monthly" } }) });
        if (!er.ok) { const t = await er.text().catch(() => ""); console.error("Plan email error:", er.status, t); }
      }
    } catch (_) {}
  }
}

async function handleDeactivation(supabase: any, event: any) {
  const data = event.data || event;
  const tags = data.tags || {};
  const userId = tags.user_id || tags.userId;

  if (!userId) {
    console.error("[FastSpring] No user_id in deactivation event");
    return;
  }

  await supabase
    .from("profiles")
    .update({ plan: "free" })
    .eq("id", userId);

  console.log(`[FastSpring] Deactivated plan for user: ${userId}`);
}
