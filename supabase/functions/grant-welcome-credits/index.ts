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

/**
 * DEPRECATED: Welcome credits are now granted automatically by payment webhooks
 * (whop-webhook, stripe-webhook, paddle-webhook) on first plan purchase.
 * This function is kept for backward compatibility but no longer grants credits.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  return json({ error: 'Welcome credits are now granted automatically upon first plan purchase' }, 400);
});
