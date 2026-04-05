import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function verifyPaddleSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string
): Promise<boolean> {
  const parts = signatureHeader.split(";");
  const tsStr = parts.find((p) => p.startsWith("ts="))?.replace("ts=", "");
  const h1 = parts.find((p) => p.startsWith("h1="))?.replace("h1=", "");
  if (!tsStr || !h1) return false;
  const signedPayload = `${tsStr}:${rawBody}`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(signedPayload));
  const computed = Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return computed === h1;
}

async function createAffiliateCommission(
  supabase: any, userId: string, transactionAmount: number, description: string
): Promise<void> {
  try {
    const { data: referral } = await supabase.from("affiliate_referrals").select("referrer_id").eq("referred_user_id", userId).single();
    if (!referral) return;
    const { data: setting } = await supabase.from("app_settings").select("value").eq("key", "affiliate_commission_rate").single();
    const rate = setting?.value ? Number(setting.value) : 30;
    const commissionAmount = (transactionAmount * rate) / 100;
    const now = new Date();
    const eligibleMonth = now.getMonth() + 2;
    const eligibleYear = eligibleMonth > 12 ? now.getFullYear() + 1 : now.getFullYear();
    const normalizedMonth = eligibleMonth > 12 ? eligibleMonth - 12 : eligibleMonth;
    const eligibleDate = `${eligibleYear}-${String(normalizedMonth).padStart(2, "0")}-30`;
    await supabase.from("affiliate_commissions").insert({
      referrer_id: referral.referrer_id, referred_user_id: userId,
      transaction_description: description, transaction_amount: transactionAmount,
      commission_rate: rate, commission_amount: commissionAmount,
      status: "pending", eligible_date: eligibleDate,
    });
    console.log("[paddle-webhook] Affiliate commission created:", { referrerId: referral.referrer_id, userId, amount: commissionAmount });
  } catch (err) { console.error("[paddle-webhook] Failed to create affiliate commission:", err); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const body = await req.text();
  const signatureHeader = req.headers.get("paddle-signature");

  const webhookSecret = Deno.env.get("PADDLE_WEBHOOK_SECRET");
  if (webhookSecret && signatureHeader) {
    const valid = await verifyPaddleSignature(body, signatureHeader, webhookSecret);
    if (!valid) {
      console.error("Paddle webhook signature verification failed");
      return new Response(JSON.stringify({ error: "Invalid signature" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } else if (webhookSecret && !signatureHeader) {
    console.error("Missing Paddle-Signature header");
    return new Response(JSON.stringify({ error: "Missing signature" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let event: any;
  try {
    event = JSON.parse(body);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const eventType = event.event_type;
  console.log("Paddle event:", eventType);

  try {
    switch (eventType) {
      case "subscription.activated":
      case "subscription.created": {
        const data = event.data;
        const customData = data.custom_data || {};
        const userId = customData.user_id;
        const customerId = data.customer_id;
        const subscriptionId = data.id;

        console.log("Paddle subscription activated:", JSON.stringify({ userId, customerId, subscriptionId, customData }));

        if (!userId) { console.error("No user_id in custom_data"); break; }

        const priceId = data.items?.[0]?.price?.id;
        let planName = "starter";
        let credits = 0;
        let quotaProjects = 0;
        let isYearlyPlan = false;

        if (priceId) {
          const { data: monthlyPlans } = await supabase
            .from("pricing_plans")
            .select("name, credits, quota_projects")
            .eq("paddle_price_id", priceId)
            .eq("is_active", true)
            .limit(1);

          if (monthlyPlans?.[0]) {
            planName = monthlyPlans[0].name.toLowerCase();
            credits = monthlyPlans[0].credits;
            quotaProjects = monthlyPlans[0].quota_projects || 0;
          } else {
            const { data: yearlyPlans } = await supabase
              .from("pricing_plans")
              .select("name, credits, quota_projects")
              .eq("paddle_price_id_yearly", priceId)
              .eq("is_active", true)
              .limit(1);

            if (yearlyPlans?.[0]) {
              planName = yearlyPlans[0].name.toLowerCase();
              credits = yearlyPlans[0].credits;
              quotaProjects = yearlyPlans[0].quota_projects || 0;
              isYearlyPlan = true;
            }
          }
        }

        const now = new Date().toISOString();

        const { error: profileError } = await supabase
          .from("profiles")
          .update({
            paddle_customer_id: customerId,
            paddle_subscription_id: subscriptionId,
            plan: planName,
            billing_period: isYearlyPlan ? "yearly" : "monthly",
            last_credit_refresh: now,
            updated_at: now,
          })
          .eq("id", userId);

        if (profileError) console.error("Profile update error:", JSON.stringify(profileError));

        // Add credits (legacy)
        if (credits > 0) {
          const { error: creditError } = await supabase.rpc("add_credits", {
            p_user_id: userId, p_amount: credits, p_type: "plan_purchase",
            p_description: `${planName} plan (Paddle) - ${credits} credits`,
          });
          if (creditError) console.error("add_credits error:", JSON.stringify(creditError));
        }

        // Add project quota
        if (quotaProjects > 0) {
          const { error: quotaError } = await supabase.rpc("add_project_quota", {
            p_user_id: userId, p_amount: quotaProjects, p_type: "plan_purchase",
            p_description: `${planName} plan (Paddle) - ${quotaProjects} projects`,
          });
          if (quotaError) console.error("add_project_quota error:", JSON.stringify(quotaError));
          else console.log("Project quota added:", quotaProjects, "for user:", userId);
        }

        // Welcome project
        const { data: existingWelcome } = await supabase
          .from("credit_transactions").select("id").eq("user_id", userId)
          .eq("type", "admin_gift").eq("description", "Welcome project (first plan purchase)").limit(1);
        const { data: existingOldWelcome } = await supabase
          .from("credit_transactions").select("id").eq("user_id", userId)
          .eq("type", "admin_gift").eq("description", "Welcome credits (first plan purchase)").limit(1);

        if ((existingWelcome?.length ?? 0) === 0 && (existingOldWelcome?.length ?? 0) === 0) {
          const { error: welcomeErr } = await supabase.rpc("add_project_quota", {
            p_user_id: userId, p_amount: 1, p_type: "admin_gift",
            p_description: "Welcome project (first plan purchase)", p_performed_by: userId,
          });
          if (welcomeErr) console.error("Paddle welcome project error:", JSON.stringify(welcomeErr));
          else console.log("Paddle welcome project (1) granted to user:", userId);
        }

        // Affiliate commission
        const paddleAmount = data.items?.[0]?.price?.unit_price?.amount;
        const amountUsd = paddleAmount ? Number(paddleAmount) / 100 : 0;
        if (amountUsd > 0) await createAffiliateCommission(supabase, userId, amountUsd, `${planName} plan (Paddle)`);

        break;
      }

      case "subscription.canceled": {
        const data = event.data;
        const subscriptionId = data.id;
        const { data: profile } = await supabase
          .from("profiles").select("id").eq("paddle_subscription_id", subscriptionId).single();

        if (profile) {
          await supabase.from("profiles").update({
            plan: "free", paddle_subscription_id: null,
            billing_period: "monthly", last_credit_refresh: null,
            updated_at: new Date().toISOString(),
          }).eq("id", profile.id);
          console.log("Paddle subscription canceled for user:", profile.id);
        }
        break;
      }

      case "transaction.completed": {
        const data = event.data;
        const subscriptionId = data.subscription_id;

        if (subscriptionId && data.origin === "subscription_charge") {
          const { data: profile } = await supabase
            .from("profiles").select("id, plan").eq("paddle_subscription_id", subscriptionId).single();

          if (profile) {
            const { data: plans } = await supabase
              .from("pricing_plans").select("credits, quota_projects, name")
              .ilike("name", profile.plan).eq("is_active", true).limit(1);

            const plan = plans?.[0];
            if (plan) {
              if (plan.credits > 0) {
                await supabase.rpc("add_credits", {
                  p_user_id: profile.id, p_amount: plan.credits, p_type: "plan_purchase",
                  p_description: `${plan.name} monthly renewal (Paddle) - ${plan.credits} credits`,
                });
              }
              if (plan.quota_projects > 0) {
                const { error: quotaError } = await supabase.rpc("add_project_quota", {
                  p_user_id: profile.id, p_amount: plan.quota_projects, p_type: "plan_purchase",
                  p_description: `${plan.name} monthly renewal (Paddle) - ${plan.quota_projects} projects`,
                });
                if (quotaError) console.error("Paddle renewal quota error:", JSON.stringify(quotaError));
                else console.log("Paddle renewal projects added:", plan.quota_projects, "for user:", profile.id);
              }
            }
          }
        }
        break;
      }

      default:
        console.log("Unhandled Paddle event:", eventType);
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("Paddle webhook handler error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
