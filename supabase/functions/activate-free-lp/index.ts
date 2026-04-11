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

const getLpProjectCost = (lpType: string) => {
  if (lpType === 'advanced') return 10;
  if (lpType === 'detailed') return 8;
  return 5;
};

const getVideoCreditCost = (videoLength: number) => {
  if (videoLength >= 45) return 40;
  if (videoLength >= 30) return 30;
  return 15;
};

const getVideoProjectCost = (videoLength: number) => {
  if (videoLength >= 45) return 40;
  if (videoLength >= 30) return 30;
  return 15;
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
      .select('plan, credits, pricing_model, quota_projects')
      .eq('id', requester.id)
      .single();

    if (profileError || !profile) {
      throw profileError ?? new Error('Profile not found');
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

    if (project.status !== 'pending_payment' && project.status !== 'failed') {
      return json({ error: 'Project is not waiting for activation' }, 409);
    }

    const intakeInputs = (project.text_content as any)?.intake_inputs || {};
    const flow = project.generation_flow || 'subscribe';

    const isProjectsModel = profile.pricing_model === 'projects';
    const isVideo = flow === 'video_ad' || flow === 'hg_video_ad' || flow === 'ugc_video_ad' || flow === 'veo_video_ad';

    // ── Determine cost based on pricing model and flow ──
    let creditCost: number;
    let projectCost: number;

    if (isVideo) {
      creditCost = getVideoCreditCost(intakeInputs.videoLength || 15);
      projectCost = getVideoProjectCost(intakeInputs.videoLength || 15);
    } else if (flow === 'ad_image') {
      creditCost = 3;
      projectCost = 3;
    } else {
      creditCost = getLpCreditCost(intakeInputs.lpType || 'simple');
      projectCost = getLpProjectCost(intakeInputs.lpType || 'simple');
    }

    if (isProjectsModel) {
      // ── Projects model: check quota and deduct ──
      const currentQuota = profile.quota_projects ?? 0;
      if (currentQuota < projectCost) {
        return json({ error: `Insufficient AI credits. You need ${projectCost} but have ${currentQuota}.` }, 403);
      }

      const { data: deducted, error: deductError } = await adminClient.rpc('deduct_project_quota', {
        p_user_id: requester.id,
        p_project_id: project.id,
        p_amount: projectCost,
      });

      if (deductError) throw deductError;
      if (!deducted) throw new Error('Could not deduct project quota');
    } else {
      // ── Credits model: check balance and deduct ──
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
    }

    // ── Low balance email trigger ──
    try {
      const { data: afterProfile } = await adminClient
        .from('profiles')
        .select('quota_projects, credits, email, pricing_model')
        .eq('id', requester.id)
        .single();

      if (afterProfile?.email) {
        const remaining = afterProfile.pricing_model === 'projects'
          ? (afterProfile.quota_projects ?? 0)
          : (afterProfile.credits ?? 0);

        if (remaining <= 10 && remaining >= 0) {
          const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || '';
          const emailRes = await fetch(`${SUPABASE_URL}/functions/v1/send-transactional-email`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
              apikey: ANON_KEY,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              templateName: 'low-balance',
              recipientEmail: afterProfile.email,
              idempotencyKey: `low-balance-${requester.id}-${project.id}`,
              templateData: { remainingCredits: remaining },
            }),
          });
          if (!emailRes.ok) { const t = await emailRes.text().catch(() => ''); console.error('Low balance email error:', emailRes.status, t); }
        }
      }
    } catch (emailErr) {
      console.error('Low balance email check failed:', emailErr);
    }

    const { error: statusError } = await adminClient
      .from('projects')
      .update({ status: 'generating' })
      .eq('id', project.id);

    if (statusError) throw statusError;

    // ── Dispatch correct generation based on flow ──
    if (flow === 'video_ad' || flow === 'hg_video_ad' || flow === 'ugc_video_ad' || flow === 'veo_video_ad') {
      // Parse brand colors
      const brandColorRaw = project.brand_color || '#7C3AED';
      const brandColors = brandColorRaw.includes(',') ? brandColorRaw.split(',') : [brandColorRaw];

      const videoFunctionName = (flow === 'hg_video_ad' || flow === 'ugc_video_ad') ? 'generate-hg-video-ad' : 'generate-video-ad';

      fetch(`${SUPABASE_URL}/functions/v1/${videoFunctionName}`, {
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
