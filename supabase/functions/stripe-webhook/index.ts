import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function createAffiliateCommission(
  supabase: any,
  userId: string,
  transactionAmount: number,
  description: string
): Promise<void> {
  try {
    const { data: referral } = await supabase
      .from("affiliate_referrals")
      .select("referrer_id")
      .eq("referred_user_id", userId)
      .single();
    if (!referral) return;
    const { data: setting } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "affiliate_commission_rate")
      .single();
    const rate = setting?.value ? Number(setting.value) : 30;
    const commissionAmount = (transactionAmount * rate) / 100;
    const now = new Date();
    const eligibleMonth = now.getMonth() + 2;
    const eligibleYear = eligibleMonth > 12 ? now.getFullYear() + 1 : now.getFullYear();
    const normalizedMonth = eligibleMonth > 12 ? eligibleMonth - 12 : eligibleMonth;
    const eligibleDate = `${eligibleYear}-${String(normalizedMonth).padStart(2, "0")}-30`;
    await supabase.from("affiliate_commissions").insert({
      referrer_id: referral.referrer_id,
      referred_user_id: userId,
      transaction_description: description,
      transaction_amount: transactionAmount,
      commission_rate: rate,
      commission_amount: commissionAmount,
      status: "pending",
      eligible_date: eligibleDate,
    });
    console.log("[stripe-webhook] Affiliate commission created:", { referrerId: referral.referrer_id, userId, amount: commissionAmount });
  } catch (err) {
    console.error("[stripe-webhook] Failed to create affiliate commission:", err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
    apiVersion: "2023-10-16",
  });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  // Get the raw body for signature verification
  const body = await req.text();
  const signature = req.headers.get("stripe-signature");

  let event: Stripe.Event;

  // If webhook secret is configured, verify signature
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (webhookSecret && signature) {
    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
    } catch (err: any) {
      console.error("Webhook signature verification failed:", err.message);
      return new Response(JSON.stringify({ error: "Invalid signature" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } else {
    // Parse without verification (dev mode)
    event = JSON.parse(body);
  }

  console.log("Stripe event:", event.type);

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.supabase_user_id;
        const credits = parseInt(session.metadata?.credits || "0");
        const planName = session.metadata?.plan_name?.toLowerCase() || "starter";
        const subscriptionId = session.subscription as string;

        console.log("checkout.session.completed metadata:", JSON.stringify({
          userId, credits, planName, subscriptionId,
          allMetadata: session.metadata,
        }));

        if (userId) {
          // Determine if yearly from metadata or subscription interval
          const isYearly = session.metadata?.yearly === 'true';
          const now = new Date().toISOString();

          // Update profile with subscription info and plan
          const { error: profileError } = await supabase
            .from("profiles")
            .update({
              stripe_subscription_id: subscriptionId,
              plan: planName,
              billing_period: isYearly ? "yearly" : "monthly",
              last_credit_refresh: now,
              updated_at: now,
            })
            .eq("id", userId);

          if (profileError) {
            console.error("Profile update error:", JSON.stringify(profileError));
          } else {
            console.log("Profile updated successfully for user:", userId);
          }

          // Add credits
          if (credits > 0) {
            const { error: creditError } = await supabase.rpc("add_credits", {
              p_user_id: userId,
              p_amount: credits,
              p_type: "plan_purchase",
              p_description: `${planName} plan subscription - ${credits} credits`,
            });

            if (creditError) {
              console.error("add_credits error:", JSON.stringify(creditError));
            } else {
              console.log("Credits added successfully:", credits, "for user:", userId);
            }
          } else {
            console.log("No credits to add (credits=0)");
          }

          // ─── Welcome credits: 5 free credits on first-ever plan purchase ───
          const { data: existingWelcome } = await supabase
            .from("credit_transactions")
            .select("id")
            .eq("user_id", userId)
            .eq("type", "admin_gift")
            .eq("description", "Welcome credits (first plan purchase)")
            .limit(1);

          if ((existingWelcome?.length ?? 0) === 0) {
            const { error: welcomeErr } = await supabase.rpc("add_credits", {
              p_user_id: userId,
              p_amount: 5,
              p_type: "admin_gift",
              p_description: "Welcome credits (first plan purchase)",
              p_performed_by: userId,
            });
            if (welcomeErr) {
              console.error("Welcome credits error:", JSON.stringify(welcomeErr));
            } else {
              console.log("Welcome credits (5) granted to user:", userId);
            }
          }

          // Affiliate commission
          const amountTotal = (session.amount_total || 0) / 100;
          if (amountTotal > 0) {
            await createAffiliateCommission(supabase, userId, amountTotal, `${planName} plan (Stripe)`);
          }
        } else {
          console.error("No userId found in session metadata!");
        }
        break;
      }

      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = invoice.subscription as string;
        console.log("invoice.paid:", JSON.stringify({
          subscriptionId,
          billing_reason: invoice.billing_reason,
        }));

        if (subscriptionId && invoice.billing_reason === "subscription_cycle") {
          const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("id, plan")
            .eq("stripe_subscription_id", subscriptionId)
            .single();

          console.log("Found profile for renewal:", JSON.stringify({ profile, profileError }));

          if (profile) {
            const { data: plans } = await supabase
              .from("pricing_plans")
              .select("credits, name")
              .ilike("name", profile.plan)
              .eq("is_active", true)
              .limit(1);

            const plan = plans?.[0];
            if (plan) {
              const { error: creditError } = await supabase.rpc("add_credits", {
                p_user_id: profile.id,
                p_amount: plan.credits,
                p_type: "plan_purchase",
                p_description: `${plan.name} monthly renewal - ${plan.credits} credits`,
              });
              console.log("Renewal credits result:", JSON.stringify({ creditError }));
            }
          }
        } else {
          console.log("invoice.paid skipped - not a subscription_cycle renewal");
        }
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        // Find user and downgrade
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("stripe_subscription_id", subscription.id)
          .single();

        if (profile) {
          await supabase
            .from("profiles")
            .update({
              plan: "free",
              stripe_subscription_id: null,
              billing_period: "monthly",
              last_credit_refresh: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", profile.id);
        }
        break;
      }

      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        if (subscription.status === "past_due" || subscription.status === "unpaid") {
          const { data: profile } = await supabase
            .from("profiles")
            .select("id")
            .eq("stripe_subscription_id", subscription.id)
            .single();

          if (profile) {
            console.log(`Subscription ${subscription.id} status: ${subscription.status}`);
          }
        }
        break;
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Webhook handler error:", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
