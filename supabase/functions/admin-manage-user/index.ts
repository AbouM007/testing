import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const ALLOWED_PLANS = ['free', 'starter', 'pro', 'team', 'studio'] as const;

type AllowedPlan = (typeof ALLOWED_PLANS)[number];

type ManageUserPayload = {
  userId?: string;
  plan?: string;
  creditsDelta?: number;
  type?: string;
  description?: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Backend secrets are not configured');
    }

    const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: userError } = await authClient.auth.getUser(token);
    const requester = userData.user;

    if (userError || !requester) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const { data: adminRole, error: roleError } = await adminClient
      .from('user_roles')
      .select('id')
      .eq('user_id', requester.id)
      .eq('role', 'admin')
      .maybeSingle();

    if (roleError) {
      throw roleError;
    }

    if (!adminRole) {
      return json({ error: 'Forbidden' }, 403);
    }

    const body = (await req.json()) as ManageUserPayload;
    const userId = typeof body.userId === 'string' ? body.userId : '';
    const requestedPlan = typeof body.plan === 'string' ? body.plan.trim().toLowerCase() : undefined;
    const parsedCreditsDelta =
      typeof body.creditsDelta === 'number'
        ? body.creditsDelta
        : body.creditsDelta === undefined
          ? undefined
          : Number(body.creditsDelta);

    const hasCreditsUpdate = Number.isFinite(parsedCreditsDelta) && parsedCreditsDelta !== 0;
    const hasPlanUpdate = !!requestedPlan;

    if (!userId || (!hasCreditsUpdate && !hasPlanUpdate)) {
      return json({ error: 'Missing update payload' }, 400);
    }

    if (hasCreditsUpdate && !Number.isInteger(parsedCreditsDelta)) {
      return json({ error: 'Credits adjustment must be a whole number' }, 400);
    }

    if (requestedPlan && !ALLOWED_PLANS.includes(requestedPlan as AllowedPlan)) {
      return json({ error: 'Invalid plan' }, 400);
    }

    const { data: targetUser, error: targetError } = await adminClient
      .from('profiles')
      .select('id, email, full_name, credits, created_at, is_admin, plan')
      .eq('id', userId)
      .single();

    if (targetError || !targetUser) {
      return json({ error: 'User not found' }, 404);
    }

    const currentCredits = Number(targetUser.credits ?? 0);
    const nextCredits = hasCreditsUpdate
      ? Math.max(0, currentCredits + (parsedCreditsDelta as number))
      : currentCredits;
    const appliedCreditsDelta = nextCredits - currentCredits;
    const normalizedPlan = requestedPlan as AllowedPlan | undefined;
    const planChanged = !!normalizedPlan && normalizedPlan !== targetUser.plan;

    if (!planChanged && appliedCreditsDelta === 0) {
      return json({ user: targetUser, appliedCreditsDelta: 0 });
    }

    const updates: Record<string, string | number> = {
      updated_at: new Date().toISOString(),
    };

    if (planChanged && normalizedPlan) {
      updates.plan = normalizedPlan;
    }

    if (hasCreditsUpdate) {
      updates.credits = nextCredits;
    }

    const { data: updatedUser, error: updateError } = await adminClient
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select('id, email, full_name, credits, created_at, is_admin, plan')
      .single();

    if (updateError || !updatedUser) {
      throw updateError ?? new Error('Failed to update user');
    }

    if (hasCreditsUpdate && appliedCreditsDelta !== 0) {
      const type = typeof body.type === 'string' && body.type.trim()
        ? body.type.trim()
        : 'admin_adjustment';
      const description = typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : `Admin adjusted credits by ${appliedCreditsDelta}`;

      const { error: transactionError } = await adminClient
        .from('credit_transactions')
        .insert({
          user_id: userId,
          amount: appliedCreditsDelta,
          type,
          description,
          performed_by: requester.id,
        });

      if (transactionError) {
        throw transactionError;
      }
    }

    return json({ user: updatedUser, appliedCreditsDelta });
  } catch (error) {
    console.error('admin-manage-user error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      500,
    );
  }
});
