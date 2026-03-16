import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

type ActivatePayload = {
  projectId?: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const getCreditCost = (lpType: string) => {
  if (lpType === 'advanced') return 10;
  if (lpType === 'detailed') return 8;
  return 5;
};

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
    const { data: userData, error: authError } = await authClient.auth.getUser(token);
    const requester = userData.user;

    if (authError || !requester) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const body = (await req.json()) as ActivatePayload;
    const projectId = typeof body.projectId === 'string' ? body.projectId : '';

    if (!projectId) {
      return json({ error: 'Missing projectId' }, 400);
    }

    // Check onboarding flow setting
    const { data: flowSetting } = await adminClient
      .from('app_settings')
      .select('value')
      .eq('key', 'onboarding_flow')
      .maybeSingle();
    const isWatermarkFlow = flowSetting?.value === 'watermark';

    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('plan')
      .eq('id', requester.id)
      .single();

    if (profileError || !profile) {
      throw profileError ?? new Error('Profile not found');
    }

    // In subscribe flow, require a plan; in watermark flow, allow free users
    if (!isWatermarkFlow && (profile.plan || 'free') === 'free') {
      return json({ error: 'Please activate a plan first' }, 403);
    }

    // In watermark flow, grant welcome credits if user hasn't received them yet
    if (isWatermarkFlow) {
      const { data: existingWelcome } = await adminClient
        .from('credit_transactions')
        .select('id')
        .eq('user_id', requester.id)
        .eq('type', 'admin_gift')
        .eq('description', 'Welcome credits (watermark flow)')
        .limit(1);

      if ((existingWelcome?.length ?? 0) === 0) {
        await adminClient.rpc('add_credits', {
          p_user_id: requester.id,
          p_amount: 5,
          p_type: 'admin_gift',
          p_description: 'Welcome credits (watermark flow)',
          p_performed_by: requester.id,
        });
      }
    }

    const { data: project, error: projectError } = await adminClient
      .from('projects')
      .select('id, user_id, status, name, description, target_country, price, currency, language, style_seed, image_url, text_content')
      .eq('id', projectId)
      .single();

    if (projectError || !project) {
      return json({ error: 'Project not found' }, 404);
    }

    if (project.user_id !== requester.id) {
      return json({ error: 'Forbidden' }, 403);
    }

    if (project.status !== 'pending_payment') {
      return json({ error: 'Project is not waiting for activation' }, 409);
    }

    const intakeInputs = (project.text_content as any)?.intake_inputs || {};
    const lpType = intakeInputs.lpType || 'simple';
    const creditCost = getCreditCost(lpType);

    if (!isWatermarkFlow) {
      // Subscribe flow: grant a one-time free LP bonus
      const { data: existingFreeBonus, error: existingBonusError } = await adminClient
        .from('credit_transactions')
        .select('id')
        .eq('user_id', requester.id)
        .eq('type', 'admin_gift')
        .eq('description', 'Free first landing page bonus')
        .limit(1);

      if (existingBonusError) throw existingBonusError;
      if ((existingFreeBonus?.length ?? 0) > 0) {
        return json({ error: 'Your free LP was already used' }, 409);
      }

      const { error: bonusError } = await adminClient.rpc('add_credits', {
        p_user_id: requester.id,
        p_amount: creditCost,
        p_type: 'admin_gift',
        p_description: 'Free first landing page bonus',
        p_performed_by: requester.id,
      });
      if (bonusError) throw bonusError;
    }

    // Check user has enough credits (from welcome credits in watermark flow, or from bonus/plan in subscribe flow)
    const { data: currentProfile } = await adminClient
      .from('profiles')
      .select('credits')
      .eq('id', requester.id)
      .single();

    if (!currentProfile || currentProfile.credits < creditCost) {
      return json({ error: 'Insufficient credits' }, 403);
    }

    const { data: deducted, error: deductError } = await adminClient.rpc('deduct_credit', {
      p_user_id: requester.id,
      p_project_id: project.id,
      p_amount: creditCost,
    });

    if (deductError) throw deductError;
    if (!deducted) throw new Error('Could not apply free LP credits');

    const { error: statusError } = await adminClient
      .from('projects')
      .update({ status: 'generating' })
      .eq('id', project.id)
      .eq('status', 'pending_payment');

    if (statusError) throw statusError;

    const generationResponse = await fetch(`${SUPABASE_URL}/functions/v1/generate-landing-images`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        apikey: SUPABASE_ANON_KEY,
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
      const generationJson = await generationResponse.json();
      if (generationJson?.error) generationErrorMessage = generationJson.error;
    } catch {
      // no-op
    }

    if (!generationResponse.ok || generationErrorMessage) {
      await adminClient
        .from('projects')
        .update({ status: 'failed' })
        .eq('id', project.id);

      return json(
        { error: generationErrorMessage || `Generation trigger failed (${generationResponse.status})` },
        500,
      );
    }

    return json({ success: true, status: 'generating', projectId: project.id });
  } catch (error) {
    console.error('activate-free-lp error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      500,
    );
  }
});