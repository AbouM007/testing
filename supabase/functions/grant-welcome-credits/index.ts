import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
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
    const { data: userData, error: authError } = await authClient.auth.getUser(token);
    const requester = userData.user;

    if (authError || !requester) {
      return json({ error: 'Unauthorized' }, 401);
    }

    // Check onboarding flow — only grant in watermark mode
    const { data: flowSetting } = await adminClient
      .from('app_settings')
      .select('value')
      .eq('key', 'onboarding_flow')
      .maybeSingle();

    if (flowSetting?.value !== 'watermark') {
      return json({ error: 'Welcome credits not available in this flow' }, 400);
    }

    // Check if user already received welcome credits
    const { data: existing } = await adminClient
      .from('credit_transactions')
      .select('id')
      .eq('user_id', requester.id)
      .eq('type', 'admin_gift')
      .eq('description', 'Welcome credits (first generation)')
      .limit(1);

    if ((existing?.length ?? 0) > 0) {
      return json({ already_granted: true });
    }

    // Grant 5 welcome credits
    const { error: grantError } = await adminClient.rpc('add_credits', {
      p_user_id: requester.id,
      p_amount: 5,
      p_type: 'admin_gift',
      p_description: 'Welcome credits (first generation)',
      p_performed_by: requester.id,
    });

    if (grantError) throw grantError;

    return json({ success: true, credits_granted: 5 });
  } catch (error) {
    console.error('grant-welcome-credits error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      500,
    );
  }
});
