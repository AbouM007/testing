import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * Cancel a previous Whop membership to prevent double-billing.
 * Uses the Whop v2 "terminate" endpoint which immediately invalidates the old membership.
 * This is safe because the user already has a new active membership replacing it.
 */
async function terminateOldMembership(oldMembershipId: string, newMembershipId: string): Promise<void> {
  if (!oldMembershipId || oldMembershipId === newMembershipId) return;

  const WHOP_API_KEY = Deno.env.get("WHOP_API_KEY");
  if (!WHOP_API_KEY) {
    console.error("[whop-webhook] Cannot terminate old membership — WHOP_API_KEY not set");
    return;
  }

  try {
    console.log(`[whop-webhook] Terminating old membership ${oldMembershipId} (replaced by ${newMembershipId})`);
    const resp = await fetch(`https://api.whop.com/api/v2/memberships/${oldMembershipId}/terminate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${WHOP_API_KEY}` },
    });

    if (resp.ok) {
      console.log(`[whop-webhook] Successfully terminated old membership ${oldMembershipId}`);
    } else {
      const errText = await resp.text();
      // 404 = already terminated/expired — that's fine
      if (resp.status === 404) {
        console.log(`[whop-webhook] Old membership ${oldMembershipId} already gone (404)`);
      } else {
        console.error(`[whop-webhook] Failed to terminate old membership ${oldMembershipId} [${resp.status}]:`, errText);
      }
    }
  } catch (err) {
    console.error(`[whop-webhook] Error terminating old membership ${oldMembershipId}:`, err);
  }
}

/**
 * Create an affiliate commission if the paying user was referred by someone.
 */
async function createAffiliateCommission(
  supabase: any,
  userId: string,
  transactionAmount: number,
  description: string
): Promise<void> {
  try {
    // Check if this user was referred
    const { data: referral } = await supabase
      .from("affiliate_referrals")
      .select("referrer_id")
      .eq("referred_user_id", userId)
      .single();

    if (!referral) return;

    // Get commission rate
    const { data: setting } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "affiliate_commission_rate")
      .single();

    const rate = setting?.value ? Number(setting.value) : 30;
    const commissionAmount = (transactionAmount * rate) / 100;

    // Eligible date = 30th of next month
    const now = new Date();
    const eligibleMonth = now.getMonth() + 2; // next month (0-indexed + 1 for next)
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

    console.log("[whop-webhook] Affiliate commission created:", {
      referrerId: referral.referrer_id,
      userId,
      amount: commissionAmount,
      eligibleDate,
    });
  } catch (err) {
    console.error("[whop-webhook] Failed to create affiliate commission:", err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  try {
    const body = await req.json();

    // Whop may send event type in headers or body
    const event =
      req.headers.get("x-whop-event") ||
      body.action ||
      body.event ||
      inferEventFromPayload(body);

    console.log("[whop-webhook] event:", event, JSON.stringify(body).slice(0, 800));

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Handle one-time credit purchases
    if (event === "membership.went_valid" || event === "membership.activated" || event === "membership_active") {
      const membership = body.data || body;
      let metadata = membership?.plan?.metadata || membership?.metadata || {};
      const planId = membership?.plan?.id;

      // Whop often doesn't include plan metadata in webhook payloads
      // Fetch it from the API if missing
      if ((!metadata?.type) && planId) {
        const WHOP_API_KEY = Deno.env.get("WHOP_API_KEY");
        if (WHOP_API_KEY) {
          try {
            const planRes = await fetch(`https://api.whop.com/api/v2/plans/${planId}`, {
              headers: { Authorization: `Bearer ${WHOP_API_KEY}` },
            });
            if (planRes.ok) {
              const planInfo = await planRes.json();
              metadata = planInfo.metadata || {};
              console.log("[whop-webhook] Fetched plan metadata from API:", JSON.stringify(metadata));
            }
          } catch (e) {
            console.error("[whop-webhook] Failed to fetch plan metadata:", e);
          }
        }
      }

      // Handle one-time project pack purchases (new model)
      if (metadata?.type === "project_purchase") {
        const userId = metadata.user_id;
        const projects = parseInt(metadata.projects, 10);

        if (!userId || !projects || projects <= 0) {
          console.error("[whop-webhook] Invalid project purchase metadata:", JSON.stringify(metadata));
          return new Response(JSON.stringify({ error: "Invalid metadata" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const topupKey = `Whop top-up ${planId}`;
        const { data: existingTopup } = await supabase
          .from("credit_transactions")
          .select("id")
          .eq("user_id", userId)
          .eq("type", "plan_purchase")
          .ilike("description", `${topupKey}%`)
          .maybeSingle();

        if (existingTopup) {
          console.log("[whop-webhook] Project top-up already processed:", { userId, planId });
          return new Response(JSON.stringify({ ok: true, skipped: "already_processed" }), {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const { error: quotaError } = await supabase.rpc("add_project_quota", {
          p_user_id: userId,
          p_amount: projects,
          p_type: "plan_purchase",
          p_description: `${topupKey} - ${projects} projects ($${metadata.amount_usd || "?"})`,
        });

        if (quotaError) {
          console.error("[whop-webhook] Failed to add purchased projects:", quotaError);
          return new Response(JSON.stringify({ error: "Failed to add projects" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        console.log("[whop-webhook] Project purchase completed:", { userId, projects, planId });
        return new Response(JSON.stringify({ ok: true, projects }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Handle legacy one-time credit purchases
      if (metadata?.type === "credit_purchase") {
        const userId = metadata.user_id;
        const credits = parseInt(metadata.credits, 10);

        if (!userId || !credits || credits <= 0) {
          console.error("[whop-webhook] Invalid credit purchase metadata:", JSON.stringify(metadata));
          return new Response(JSON.stringify({ error: "Invalid metadata" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const topupKey = `Whop top-up ${planId}`;
        const { data: existingTopup } = await supabase
          .from("credit_transactions")
          .select("id")
          .eq("user_id", userId)
          .eq("type", "plan_purchase")
          .ilike("description", `${topupKey}%`)
          .maybeSingle();

        if (existingTopup) {
          console.log("[whop-webhook] Credit top-up already processed:", { userId, planId });
          return new Response(JSON.stringify({ ok: true, skipped: "already_processed" }), {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const { error: creditError } = await supabase.rpc("add_credits", {
          p_user_id: userId,
          p_amount: credits,
          p_type: "plan_purchase",
          p_description: `${topupKey} - ${credits} credits ($${metadata.amount_usd || "?"})`,
        });

        if (creditError) {
          console.error("[whop-webhook] Failed to add purchased credits:", creditError);
          return new Response(JSON.stringify({ error: "Failed to add credits" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        console.log("[whop-webhook] Credit purchase completed:", { userId, credits, planId });
        return new Response(JSON.stringify({ ok: true, credits }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const userEmail = membership?.user?.email;
      const membershipPlanId = membership?.plan?.id;
      const membershipId = membership?.id;

      // Try metadata user_id first, then fall back to email matching
      let userId = membership?.metadata?.user_id;

      if (!userId && userEmail) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id")
          .eq("email", userEmail)
          .single();
        userId = profile?.id;
        console.log("[whop-webhook] Matched user by email:", userEmail, "->", userId);
      }

      if (!userId) {
        console.error("[whop-webhook] Could not identify user. email:", userEmail);
        return new Response(JSON.stringify({ error: "User not found" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!membershipPlanId) {
        console.error("[whop-webhook] Missing plan_id");
        return new Response(JSON.stringify({ error: "Missing plan_id" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Look up the plan by whop_plan_id (monthly) or whop_plan_id_yearly
      let plan: any = null;
      let isYearlyPlan = false;

      // Try monthly first
      const { data: monthlyPlan } = await supabase
        .from("pricing_plans")
        .select("*")
        .eq("whop_plan_id", membershipPlanId)
        .single();

      if (monthlyPlan) {
        plan = monthlyPlan;
      } else {
        // Try yearly
        const { data: yearlyPlan } = await supabase
          .from("pricing_plans")
          .select("*")
          .eq("whop_plan_id_yearly", membershipPlanId)
          .single();
        plan = yearlyPlan;
        isYearlyPlan = !!yearlyPlan;
      }

      if (!plan) {
        console.error("[whop-webhook] Plan not found for whop_plan_id:", membershipPlanId);
        return new Response(JSON.stringify({ error: "Plan not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const now = new Date().toISOString();

      // ─── Cancel any existing old Whop membership to prevent double-billing ───
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("whop_membership_id")
        .eq("id", userId)
        .single();

      if (existingProfile?.whop_membership_id && existingProfile.whop_membership_id !== membershipId) {
        await terminateOldMembership(existingProfile.whop_membership_id, membershipId);
      }

      // Update profile with billing period tracking
      const { error: profileError } = await supabase
        .from("profiles")
        .update({
          plan: plan.name.toLowerCase(),
          whop_membership_id: membershipId,
          billing_period: isYearlyPlan ? "yearly" : "monthly",
          last_credit_refresh: now,
          updated_at: now,
        })
        .eq("id", userId);

      if (profileError) {
        console.error("[whop-webhook] Failed to update profile:", profileError);
        return new Response(JSON.stringify({ error: "Profile update failed" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Add credits + project quota (first month's worth) — with idempotency check
      const billingLabel = isYearlyPlan ? "yearly" : "monthly";
      const creditDescKey = `${plan.name} plan (Whop, ${billingLabel}) mem:${membershipId}`;

      // Check if already granted for this exact membership
      const { data: existingGrant } = await supabase
        .from("credit_transactions")
        .select("id")
        .eq("user_id", userId)
        .eq("type", "plan_purchase")
        .ilike("description", `%mem:${membershipId}%`)
        .maybeSingle();

      if (existingGrant) {
        console.log("[whop-webhook] Credits/quota already granted for membership:", membershipId, "- skipping");
      } else {
        // Add credits (legacy)
        if (plan.credits > 0) {
          const { error: creditsError } = await supabase.rpc("add_credits", {
            p_user_id: userId,
            p_amount: plan.credits,
            p_type: "plan_purchase",
            p_description: `${creditDescKey} - ${plan.credits} credits`,
          });
          if (creditsError) console.error("[whop-webhook] Failed to add credits:", creditsError);
        }

        // Add project quota
        const quotaProjects = plan.quota_projects || 0;
        if (quotaProjects > 0) {
          const { error: quotaError } = await supabase.rpc("add_project_quota", {
            p_user_id: userId,
            p_amount: quotaProjects,
            p_type: "plan_purchase",
            p_description: `${creditDescKey} - ${quotaProjects} projects`,
          });
          if (quotaError) console.error("[whop-webhook] Failed to add project quota:", quotaError);
          else console.log("[whop-webhook] Project quota added:", quotaProjects, "for user:", userId);
        }
      }

      // ─── Welcome project: 1 free project on first-ever plan purchase ───
      const { data: existingWelcome } = await supabase
        .from("credit_transactions")
        .select("id")
        .eq("user_id", userId)
        .eq("type", "admin_gift")
        .eq("description", "Welcome project (first plan purchase)")
        .limit(1);

      const { data: existingOldWelcome } = await supabase
        .from("credit_transactions")
        .select("id")
        .eq("user_id", userId)
        .eq("type", "admin_gift")
        .eq("description", "Welcome credits (first plan purchase)")
        .limit(1);

      if ((existingWelcome?.length ?? 0) === 0 && (existingOldWelcome?.length ?? 0) === 0) {
        const { error: welcomeErr } = await supabase.rpc("add_project_quota", {
          p_user_id: userId,
          p_amount: 5,
          p_type: "admin_gift",
          p_description: "Welcome AI credits (first plan purchase)",
          p_performed_by: userId,
        });
        if (welcomeErr) {
          console.error("[whop-webhook] Failed to add welcome project:", welcomeErr);
        } else {
          console.log("[whop-webhook] Welcome project (1) granted to user:", userId);
        }
      }

      console.log("[whop-webhook] membership activated:", {
        userId,
        plan: plan.name,
        credits: plan.credits,
        quotaProjects: plan.quota_projects,
        billingPeriod: billingLabel,
      });

      // Create affiliate commission for this plan purchase
      await createAffiliateCommission(supabase, userId, plan.price_mad, `${plan.name} plan (${billingLabel})`);

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Handle payment.processed for credit purchases (one-time payments)
    if (event === "payment.processed") {
      const payment = body.data || body;
      const paymentStatus = payment?.status;
      const planId = payment?.plan?.id;

      if ((paymentStatus === "paid" || payment?.substatus === "succeeded") && planId) {
        const { data: existingPlan } = await supabase
          .from("pricing_plans")
          .select("id")
          .or(`whop_plan_id.eq.${planId},whop_plan_id_yearly.eq.${planId}`)
          .maybeSingle();

        if (!existingPlan) {
          const WHOP_API_KEY = Deno.env.get("WHOP_API_KEY");

          if (WHOP_API_KEY) {
            try {
              const planRes = await fetch(`https://api.whop.com/api/v2/plans/${planId}`, {
                headers: { Authorization: `Bearer ${WHOP_API_KEY}` },
              });

              if (planRes.ok) {
                const planInfo = await planRes.json();
                const metadata = planInfo.metadata || {};

                // Handle project_purchase (new model)
                if (metadata.type === "project_purchase" && metadata.user_id && metadata.projects) {
                  const projects = parseInt(metadata.projects, 10);
                  const userId = metadata.user_id;
                  const topupKey = `Whop top-up ${planId}`;

                  const { data: existingTopup } = await supabase
                    .from("credit_transactions")
                    .select("id")
                    .eq("user_id", userId)
                    .eq("type", "plan_purchase")
                    .ilike("description", `${topupKey}%`)
                    .maybeSingle();

                  if (existingTopup) {
                    console.log("[whop-webhook] payment.processed top-up already processed:", { userId, planId });
                    return new Response(JSON.stringify({ ok: true, skipped: "already_processed" }), {
                      status: 200,
                      headers: { ...corsHeaders, "Content-Type": "application/json" },
                    });
                  }

                  const { error: quotaError } = await supabase.rpc("add_project_quota", {
                    p_user_id: userId,
                    p_amount: projects,
                    p_type: "plan_purchase",
                    p_description: `${topupKey} - ${projects} projects ($${metadata.amount_usd || "?"})`,
                  });

                  if (quotaError) {
                    console.error("[whop-webhook] payment.processed project add failed:", quotaError);
                  } else {
                    console.log("[whop-webhook] payment.processed projects added:", { userId, projects, planId });
                    return new Response(JSON.stringify({ ok: true, projects }), {
                      status: 200,
                      headers: { ...corsHeaders, "Content-Type": "application/json" },
                    });
                  }
                }

                // Handle legacy credit_purchase
                if (metadata.type === "credit_purchase" && metadata.user_id && metadata.credits) {
                  const credits = parseInt(metadata.credits, 10);
                  const userId = metadata.user_id;
                  const topupKey = `Whop top-up ${planId}`;

                  const { data: existingTopup } = await supabase
                    .from("credit_transactions")
                    .select("id")
                    .eq("user_id", userId)
                    .eq("type", "plan_purchase")
                    .ilike("description", `${topupKey}%`)
                    .maybeSingle();

                  if (existingTopup) {
                    console.log("[whop-webhook] payment.processed top-up already processed:", { userId, planId });
                    return new Response(JSON.stringify({ ok: true, skipped: "already_processed" }), {
                      status: 200,
                      headers: { ...corsHeaders, "Content-Type": "application/json" },
                    });
                  }

                  const { error: creditError } = await supabase.rpc("add_credits", {
                    p_user_id: userId,
                    p_amount: credits,
                    p_type: "plan_purchase",
                    p_description: `${topupKey} - ${credits} credits ($${metadata.amount_usd || "?"})`,
                  });

                  if (creditError) {
                    console.error("[whop-webhook] payment.processed credit add failed:", creditError);
                  } else {
                    console.log("[whop-webhook] payment.processed credits added:", { userId, credits, planId });
                    return new Response(JSON.stringify({ ok: true, credits }), {
                      status: 200,
                      headers: { ...corsHeaders, "Content-Type": "application/json" },
                    });
                  }
                }
              }
            } catch (e) {
              console.error("[whop-webhook] Failed to fetch plan details:", e);
            }
          }
        }
      }

      return new Response(JSON.stringify({ ok: true, skipped: "payment_processed" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Handle monthly renewal payments
    if (event === "payment.succeeded" || event === "payment_succeeded") {
      const payment = body.data || body;
      const membershipId = payment?.membership_id || payment?.membership?.id;
      const isRenewal = payment?.is_renewal === true || payment?.billing_reason === "subscription_cycle";

      console.log("[whop-webhook] payment.succeeded:", JSON.stringify({ membershipId, isRenewal }).slice(0, 500));

      // Only process renewals, not first payments (those are handled by membership.went_valid)
      if (!membershipId) {
        console.log("[whop-webhook] payment.succeeded skipped - no membership_id");
        return new Response(JSON.stringify({ ok: true, skipped: "no_membership_id" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Find user by membership ID
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, plan, billing_period")
        .eq("whop_membership_id", membershipId)
        .single();

      if (!profile) {
        console.log("[whop-webhook] payment.succeeded - no profile found for membership:", membershipId);
        return new Response(JSON.stringify({ ok: true, skipped: "no_profile" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Skip if this is a yearly subscriber (they get credits via cron)
      if (profile.billing_period === "yearly") {
        console.log("[whop-webhook] payment.succeeded skipped - yearly subscriber, credits via cron");
        return new Response(JSON.stringify({ ok: true, skipped: "yearly_handled_by_cron" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: plans } = await supabase
        .from("pricing_plans")
        .select("credits, quota_projects, name")
        .ilike("name", profile.plan)
        .eq("is_active", true)
        .limit(1);

      const plan = plans?.[0];
      if (!plan) {
        console.error("[whop-webhook] Plan not found for renewal:", profile.plan);
        return new Response(JSON.stringify({ ok: true, skipped: "plan_not_found" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Add renewal credits (legacy)
      if (plan.credits > 0) {
        const { error: creditError } = await supabase.rpc("add_credits", {
          p_user_id: profile.id,
          p_amount: plan.credits,
          p_type: "plan_purchase",
          p_description: `${plan.name} monthly renewal (Whop) - ${plan.credits} credits`,
        });
        if (creditError) console.error("[whop-webhook] Failed to add renewal credits:", creditError);
      }

      // Add renewal project quota
      const quotaProjects = plan.quota_projects || 0;
      if (quotaProjects > 0) {
        const { error: quotaError } = await supabase.rpc("add_project_quota", {
          p_user_id: profile.id,
          p_amount: quotaProjects,
          p_type: "plan_purchase",
          p_description: `${plan.name} monthly renewal (Whop) - ${quotaProjects} projects`,
        });
        if (quotaError) console.error("[whop-webhook] Failed to add renewal quota:", quotaError);
        else console.log("[whop-webhook] Renewal projects added:", quotaProjects, "for user:", profile.id);
      }

      if (plan.credits > 0 || quotaProjects > 0) {
        // Update last_credit_refresh
        await supabase
          .from("profiles")
          .update({ last_credit_refresh: new Date().toISOString() })
          .eq("id", profile.id);
        console.log("[whop-webhook] Renewal credits added:", plan.credits, "for user:", profile.id);

        // Create affiliate commission for renewal
        // Look up the plan's price from pricing_plans
        const { data: planDetails } = await supabase
          .from("pricing_plans")
          .select("price_mad")
          .ilike("name", profile.plan)
          .eq("is_active", true)
          .limit(1);
        const renewalPrice = planDetails?.[0]?.price_mad || 0;
        if (renewalPrice > 0) {
          await createAffiliateCommission(supabase, profile.id, renewalPrice, `${plan.name} renewal`);
        }
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    if (event === "membership.went_invalid" || event === "membership.deactivated" || event === "membership_inactive") {
      const membership = body.data || body;
      const userEmail = membership?.user?.email;
      const membershipId = membership?.id;

      // CRITICAL: Only downgrade if this membership ID matches the one currently stored in the profile.
      // This prevents old/terminated memberships from accidentally downgrading users who have a newer active subscription.
      if (membershipId) {
        const { data: matchedProfile } = await supabase
          .from("profiles")
          .select("id")
          .eq("whop_membership_id", membershipId)
          .single();

        if (matchedProfile) {
          await supabase
            .from("profiles")
            .update({
              plan: "free",
              whop_membership_id: null,
              billing_period: "monthly",
              last_credit_refresh: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", matchedProfile.id);
          console.log("[whop-webhook] membership deactivated for user:", matchedProfile.id, "membership:", membershipId);
        } else {
          console.log("[whop-webhook] Ignoring went_invalid for non-current membership:", membershipId,
            "email:", userEmail, "— user likely has a newer active membership");
        }
      } else {
        console.error("[whop-webhook] membership.went_invalid with no membership ID — ignoring");
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Unknown event — acknowledge
    return new Response(JSON.stringify({ ok: true, skipped: event }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[whop-webhook] Error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

/**
 * Infer event type from the payload when no explicit event field is present.
 * Whop sends the raw membership/payment object directly.
 */
function inferEventFromPayload(body: Record<string, unknown>): string | undefined {
  const data = (body.data as Record<string, unknown>) || body;
  const id = data.id as string | undefined;
  const status = data.status as string | undefined;

  // Membership objects have IDs starting with "mem_"
  if (id?.startsWith("mem_")) {
    if (status === "active" || status === "completed") return "membership.went_valid";
    if (status === "inactive" || status === "cancelled" || status === "expired") return "membership.went_invalid";
  }

  // Payment objects start with "pay_" — skip, we handle via membership events
  if (id?.startsWith("pay_")) {
    return "payment.processed";
  }

  return undefined;
}
