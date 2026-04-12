import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const ALLOWED_PLANS = ['free', 'tester', 'starter', 'pro', 'expert', 'team', 'studio', 'quick_start', 'solo_seller', 'growth_master', 'agency_elite', 'seller', 'growth', 'agency'] as const;

type AllowedPlan = (typeof ALLOWED_PLANS)[number];

type ManageUserPayload = {
  action?: string;
  userId?: string;
  plan?: string;
  creditsDelta?: number;
  quotaDelta?: number;
  type?: string;
  description?: string;
  triggerPendingGeneration?: boolean;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

async function verifyAdmin(req: Request) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: json({ error: 'Unauthorized' }, 401) };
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
    return { error: json({ error: 'Unauthorized' }, 401) };
  }

  const { data: adminRole, error: roleError } = await adminClient
    .from('user_roles')
    .select('id')
    .eq('user_id', requester.id)
    .eq('role', 'admin')
    .maybeSingle();

  if (roleError) throw roleError;
  if (!adminRole) return { error: json({ error: 'Forbidden' }, 403) };

  return { requester, adminClient };
}

async function handleDelete(adminClient: ReturnType<typeof createClient>, userId: string) {
  // Get user's project IDs first
  const { data: projects } = await adminClient
    .from('projects')
    .select('id')
    .eq('user_id', userId);

  const projectIds = (projects || []).map((p: { id: string }) => p.id);

  // Delete analytics events for user's projects
  if (projectIds.length > 0) {
    await adminClient
      .from('analytics_events')
      .delete()
      .in('project_id', projectIds);

    // Delete orders for user's projects
    await adminClient
      .from('orders')
      .delete()
      .in('project_id', projectIds);
  }

  // Delete credit transactions
  await adminClient
    .from('credit_transactions')
    .delete()
    .eq('user_id', userId);

  // Delete projects
  await adminClient
    .from('projects')
    .delete()
    .eq('user_id', userId);

  // Delete user roles
  await adminClient
    .from('user_roles')
    .delete()
    .eq('user_id', userId);

  // Delete profile
  await adminClient
    .from('profiles')
    .delete()
    .eq('id', userId);

  // Delete auth user
  const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(userId);
  if (authDeleteError) throw authDeleteError;

  return json({ success: true });
}

async function handleUpdate(
  adminClient: ReturnType<typeof createClient>,
  requester: { id: string },
  body: ManageUserPayload,
  userId: string,
  authHeader: string,
) {
  const requestedPlan = typeof body.plan === 'string' ? body.plan.trim().toLowerCase() : undefined;
  const normalizedType = typeof body.type === 'string' && body.type.trim()
    ? body.type.trim()
    : 'admin_adjustment';
  const parsedCreditsDelta =
    typeof body.creditsDelta === 'number'
      ? body.creditsDelta
      : body.creditsDelta === undefined
        ? undefined
        : Number(body.creditsDelta);
  const parsedQuotaDelta =
    typeof body.quotaDelta === 'number'
      ? body.quotaDelta
      : body.quotaDelta === undefined
        ? undefined
        : Number(body.quotaDelta);

  const legacyPlanGrantQuotaDelta =
    normalizedType === 'plan_purchase' &&
    !!requestedPlan &&
    !Number.isFinite(parsedQuotaDelta) &&
    Number.isFinite(parsedCreditsDelta) &&
    parsedCreditsDelta !== 0
      ? parsedCreditsDelta
      : undefined;

  const effectiveQuotaDelta =
    Number.isFinite(parsedQuotaDelta) && parsedQuotaDelta !== 0
      ? parsedQuotaDelta
      : legacyPlanGrantQuotaDelta;
  const hasQuotaUpdate = Number.isFinite(effectiveQuotaDelta) && effectiveQuotaDelta !== 0;

  const effectiveCreditsDelta =
    normalizedType === 'plan_purchase' && !!requestedPlan && hasQuotaUpdate
      ? undefined
      : parsedCreditsDelta;
  const hasCreditsUpdate = Number.isFinite(effectiveCreditsDelta) && effectiveCreditsDelta !== 0;
   
  const hasPlanUpdate = !!requestedPlan;
  const shouldTriggerPendingGeneration = body.triggerPendingGeneration === true;
  if (!hasCreditsUpdate && !hasQuotaUpdate && !hasPlanUpdate && !shouldTriggerPendingGeneration) {
    return json({ error: 'Missing update payload' }, 400);
  }

  if (hasCreditsUpdate && !Number.isInteger(effectiveCreditsDelta)) {
    return json({ error: 'Credits adjustment must be a whole number' }, 400);
  }

  if (hasQuotaUpdate && !Number.isInteger(effectiveQuotaDelta)) {
    return json({ error: 'Quota adjustment must be a whole number' }, 400);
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
    ? Math.max(0, currentCredits + (effectiveCreditsDelta as number))
    : currentCredits;
  const appliedCreditsDelta = nextCredits - currentCredits;
  const normalizedPlan = requestedPlan as AllowedPlan | undefined;
  const planChanged = !!normalizedPlan && normalizedPlan !== targetUser.plan;

  let updatedUser = targetUser;

  if (planChanged || hasCreditsUpdate) {
    const updates: Record<string, string | number> = {
      updated_at: new Date().toISOString(),
    };

    if (planChanged && normalizedPlan) {
      updates.plan = normalizedPlan;
    }

    if (hasCreditsUpdate) {
      updates.credits = nextCredits;
    }

    const { data: nextUser, error: updateError } = await adminClient
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select('id, email, full_name, credits, created_at, is_admin, plan')
      .single();

    if (updateError || !nextUser) {
      throw updateError ?? new Error('Failed to update user');
    }

    updatedUser = nextUser;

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

      if (transactionError) throw transactionError;
    }
  }

  // Handle project quota adjustment
  if (hasQuotaUpdate && effectiveQuotaDelta) {
    const { error: quotaError } = await adminClient.rpc('add_project_quota', {
      p_user_id: userId,
      p_amount: effectiveQuotaDelta,
      p_type: normalizedType,
      p_description: typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : `Admin adjusted project quota by ${effectiveQuotaDelta}`,
      p_performed_by: requester.id,
    });
    if (quotaError) throw quotaError;

    // Refresh user data
    const { data: refreshed } = await adminClient
      .from('profiles')
      .select('id, email, full_name, credits, created_at, is_admin, plan')
      .eq('id', userId)
      .single();
    if (refreshed) updatedUser = refreshed;
  }
  let pendingFailed = 0;
  let pendingTriggered = 0;

  if (shouldTriggerPendingGeneration) {
    const { data: pendingProjects, error: pendingError } = await adminClient
      .from('projects')
      .select('id, name, description, target_country, price, currency, language, style_seed, image_url, text_content')
      .eq('user_id', userId)
      .eq('status', 'pending_payment')
      .order('created_at', { ascending: true });

    if (pendingError) throw pendingError;

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Backend secrets are not configured');
    }

    for (let index = 0; index < (pendingProjects?.length ?? 0); index++) {
      const project: any = pendingProjects![index];
      try {
        const intakeInputs = project?.text_content?.intake_inputs || {};
        const lpType = intakeInputs.lpType || 'simple';
        const creditCost = lpType === 'advanced' ? 10 : lpType === 'detailed' ? 8 : 5;

        // First pending LP stays free
        if (index === 0) {
          const { error: bonusError } = await adminClient.rpc('add_credits', {
            p_user_id: userId,
            p_amount: creditCost,
            p_type: 'admin_gift',
            p_description: 'Free first landing page bonus',
          });
          if (bonusError) throw bonusError;
        }

        const { data: deducted, error: deductError } = await adminClient.rpc('deduct_credit', {
          p_user_id: userId,
          p_project_id: project.id,
          p_amount: creditCost,
        });
        if (deductError) throw deductError;
        if (!deducted) throw new Error('Not enough credits to start pending project generation');

        const { error: statusError } = await adminClient
          .from('projects')
          .update({ status: 'generating' })
          .eq('id', project.id);
        if (statusError) throw statusError;

        const generationResponse = await fetch(`${supabaseUrl}/functions/v1/generate-landing-images`, {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            apikey: supabaseAnonKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            projectId: project.id,
            productName: project.name,
            productDescription: project.description,
            targetCountry: project.target_country,
            price: project.price,
            currency: project.currency,
            language: project.language,
            styleSeed: project.style_seed,
            productImageUrl: project.image_url,
            lpType,
            offer: intakeInputs.offer || '',
            delivery: intakeInputs.delivery || '',
            variants: intakeInputs.variants || '',
            compareToPrice: intakeInputs.compareToPrice || '',
            specialRequest: intakeInputs.specialRequest || '',
          }),
        });

        let generationErrorMessage: string | null = null;
        try {
          const responseJson = await generationResponse.json();
          if (responseJson?.error) generationErrorMessage = responseJson.error;
        } catch {
          // no-op
        }

        if (!generationResponse.ok || generationErrorMessage) {
          await adminClient
            .from('projects')
            .update({ status: 'pending_payment' })
            .eq('id', project.id);
          throw new Error(generationErrorMessage || `Generation trigger failed (${generationResponse.status})`);
        }

        pendingTriggered++;
      } catch (projectError) {
        pendingFailed++;
        console.error('Failed to trigger pending project generation', {
          projectId: project?.id,
          error: projectError instanceof Error ? projectError.message : projectError,
        });
      }
    }
  }

  // ── Send email notification for credit/quota grants ──
  if (hasCreditsUpdate || hasQuotaUpdate) {
    try {
      const grantAmount = hasQuotaUpdate ? effectiveQuotaDelta : appliedCreditsDelta;
      const { data: freshProfile } = await adminClient
        .from('profiles')
        .select('email, quota_projects, credits')
        .eq('id', userId)
        .single();

      if (freshProfile?.email && grantAmount && grantAmount > 0) {
        const newBalance = hasQuotaUpdate
          ? (freshProfile.quota_projects ?? 0)
          : (freshProfile.credits ?? 0);

        const SB_URL = Deno.env.get('SUPABASE_URL');
        const SB_SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
        const SB_ANON = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');

        if (SB_URL && SB_SRK && SB_ANON) {
          const emailResponse = await fetch(`${SB_URL}/functions/v1/send-transactional-email`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${SB_SRK}`,
              apikey: SB_ANON,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              templateName: 'admin-credit-grant',
              recipientEmail: freshProfile.email,
              idempotencyKey: `admin-grant-${userId}-${Date.now()}`,
              templateData: {
                amount: grantAmount,
                newBalance,
                description: typeof body.description === 'string' ? body.description.trim() : '',
              },
            }),
          });

          if (!emailResponse.ok) {
            const errorText = await emailResponse.text().catch(() => '');
            console.error('Admin credit grant email request failed:', {
              status: emailResponse.status,
              body: errorText,
            });
          }
        }
      }
    } catch (emailErr) {
      console.error('Admin credit grant email failed:', emailErr);
    }
  }

  return json({ user: updatedUser, appliedCreditsDelta, pendingTriggered, pendingFailed });
}

async function handleListAuth(adminClient: ReturnType<typeof createClient>) {
  const { data, error } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;

  const authMap: Record<string, { provider: string; email_confirmed: boolean }> = {};
  for (const user of data.users) {
    const provider = user.app_metadata?.provider || 'email';
    const emailConfirmed = !!user.email_confirmed_at;
    authMap[user.id] = { provider, email_confirmed: emailConfirmed };
  }

  return json({ authMap });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const result = await verifyAdmin(req);
    if ('error' in result) return result.error;
    const { requester, adminClient } = result;

    const body = (await req.json()) as ManageUserPayload;

    if (body.action === 'list-auth') {
      return await handleListAuth(adminClient);
    }

    if (body.action === 'unblock') {
      const uid = typeof body.userId === 'string' ? body.userId : '';
      if (!uid) return json({ error: 'Missing userId' }, 400);
      const { error: unblockErr } = await adminClient
        .from('profiles')
        .update({ generation_blocked: false, generation_block_reason: null, updated_at: new Date().toISOString() })
        .eq('id', uid);
      if (unblockErr) throw unblockErr;
      // Clear failure history
      await adminClient.from('generation_failures').delete().eq('user_id', uid);
      return json({ success: true });
    }

    const userId = typeof body.userId === 'string' ? body.userId : '';

    if (!userId) {
      return json({ error: 'Missing userId' }, 400);
    }

    // Prevent admin from deleting themselves
    if (body.action === 'delete' && userId === requester.id) {
      return json({ error: 'Cannot delete your own account' }, 400);
    }

    if (body.action === 'delete') {
      return await handleDelete(adminClient, userId);
    }

    return await handleUpdate(adminClient, requester, body, userId, req.headers.get('Authorization') || '');
  } catch (error) {
    console.error('admin-manage-user error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      500,
    );
  }
});
