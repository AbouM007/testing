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

const getLpCreditCost = (lpType: string) => {
  if (lpType === 'advanced') return 10;
  if (lpType === 'detailed') return 8;
  return 5;
};

const getVideoCreditCost = (videoLength: number) => {
  if (videoLength >= 30) return 20;
  if (videoLength >= 20) return 15;
  return 10;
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
      .select('plan, credits')
      .eq('id', requester.id)
      .single();

    if (profileError || !profile) {
      throw profileError ?? new Error('Profile not found');
    }

    // ── Welcome credits: grant 5 credits on first generation for paid users ──
    const isFreeUser = (profile.plan || 'free') === 'free';
    if (!isFreeUser) {
      const { data: existingWelcome } = await adminClient
        .from('credit_transactions')
        .select('id')
        .eq('user_id', requester.id)
        .eq('type', 'admin_gift')
        .eq('description', 'Welcome credits (first generation)')
        .limit(1);

      if ((existingWelcome?.length ?? 0) === 0) {
        await adminClient.rpc('add_credits', {
          p_user_id: requester.id,
          p_amount: 5,
          p_type: 'admin_gift',
          p_description: 'Welcome credits (first generation)',
          p_performed_by: requester.id,
        });
      }
    }

    // ── Fetch project ──
    const { data: project, error: projectError } = await adminClient
      .from('projects')
      .select('id, user_id, status, name, description, target_country, price, currency, language, style_seed, image_url, text_content, generation_flow, brand_color')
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
    const flow = project.generation_flow || 'subscribe';

    // ── Determine credit cost based on flow ──
    let creditCost: number;
    if (flow === 'video_ad' || flow === 'veo_video_ad') {
      creditCost = getVideoCreditCost(intakeInputs.videoLength || 15);
    } else if (flow === 'ad_image') {
      creditCost = 3;
    } else {
      creditCost = getLpCreditCost(intakeInputs.lpType || 'simple');
    }

    // Re-fetch credits after potential bonus
    const { data: currentProfile } = await adminClient
      .from('profiles')
      .select('credits')
      .eq('id', requester.id)
      .single();

    if (!currentProfile || currentProfile.credits < creditCost) {
      return json({ error: `Insufficient credits. You need ${creditCost} credits but have ${currentProfile?.credits ?? 0}.` }, 403);
    }

    const { data: deducted, error: deductError } = await adminClient.rpc('deduct_credit', {
      p_user_id: requester.id,
      p_project_id: project.id,
      p_amount: creditCost,
    });

    if (deductError) throw deductError;
    if (!deducted) throw new Error('Could not deduct credits');

    const { error: statusError } = await adminClient
      .from('projects')
      .update({ status: 'generating' })
      .eq('id', project.id)
      .eq('status', 'pending_payment');

    if (statusError) throw statusError;

    // ── Dispatch correct generation based on flow ──
    if (flow === 'veo_video_ad') {
      // VEO flow — dispatch to generate-video-ad with pipelineModel=veo
      const brandColorRaw = project.brand_color || '#7C3AED';
      const brandColors = brandColorRaw.includes(',') ? brandColorRaw.split(',') : [brandColorRaw];

      fetch(`${SUPABASE_URL}/functions/v1/generate-video-ad`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: project.id,
          productName: project.name,
          productDescription: project.description,
          targetCountry: project.target_country,
          language: project.language,
          dialect: intakeInputs.dialect,
          videoType: intakeInputs.videoType,
          videoSize: intakeInputs.videoSize,
          videoLength: intakeInputs.videoLength,
          presenterGender: intakeInputs.presenterGender,
          ageRange: intakeInputs.ageRange,
          script: intakeInputs.selectedScript,
          timeline: intakeInputs.timeline,
          productImageUrl: project.image_url,
          brandColor: brandColors,
          pipelineModel: 'veo',
        }),
      }).catch((err) => {
        console.error('Fire-and-forget VEO video generation trigger error:', err);
      });
    } else if (flow === 'video_ad') {
      // Parse brand colors
      const brandColorRaw = project.brand_color || '#7C3AED';
      const brandColors = brandColorRaw.includes(',') ? brandColorRaw.split(',') : [brandColorRaw];

      fetch(`${SUPABASE_URL}/functions/v1/generate-video-ad`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          projectId: project.id,
          productName: project.name,
          productDescription: project.description,
          targetCountry: project.target_country,
          language: project.language,
          dialect: intakeInputs.dialect,
          videoType: intakeInputs.videoType,
          videoSize: intakeInputs.videoSize,
          videoLength: intakeInputs.videoLength,
          presenterGender: intakeInputs.presenterGender,
          ageRange: intakeInputs.ageRange,
          script: intakeInputs.selectedScript,
          timeline: intakeInputs.timeline,
          productImageUrl: project.image_url,
          brandColor: brandColors,
          pipelineModel: flow === 'seedance_video_ad' ? 'seedance' : undefined,
        }),
      }).catch((err) => {
        console.error('Fire-and-forget video generation trigger error:', err);
      });
    } else if (flow === 'ad_image') {
      fetch(`${SUPABASE_URL}/functions/v1/generate-ad-image`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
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
          productImageUrl: project.image_url,
          imageSize: intakeInputs.imageSize || '1:1',
          brandColor: project.brand_color,
          offer: intakeInputs.offer || '',
          delivery: intakeInputs.delivery || '',
          variants: intakeInputs.variants || '',
          compareToPrice: intakeInputs.compareToPrice || '',
          specialRequest: intakeInputs.specialRequest || '',
        }),
      }).catch((err) => {
        console.error('Fire-and-forget ad image generation trigger error:', err);
      });
    } else {
      // Landing page generation (subscribe, test_lp, etc.)
      const lpType = intakeInputs.lpType || 'simple';
      fetch(`${SUPABASE_URL}/functions/v1/generate-landing-images`, {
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
          generationFlow: project.generation_flow || 'subscribe',
        }),
      }).catch((err) => {
        console.error('Fire-and-forget generation trigger error:', err);
      });
    }

    return json({ success: true, status: 'generating', projectId: project.id, flow });
  } catch (error) {
    console.error('activate-free-lp error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      500,
    );
  }
});
