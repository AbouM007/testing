import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

/**
 * Captures ?ref= query param and stores referral code in localStorage.
 * Also records a click in affiliate_clicks.
 */
export function ReferralTracker() {
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const ref = searchParams.get('ref');
    if (!ref) return;

    // Store referral code
    const existing = localStorage.getItem('referral_code');
    if (!existing) {
      localStorage.setItem('referral_code', ref);
    }

    // Record click - look up referrer by code
    (async () => {
      const { data: referrer } = await supabase
        .from('profiles')
        .select('id')
        .eq('referral_code', ref)
        .single();

      if (referrer) {
        await supabase.from('affiliate_clicks').insert({
          referrer_id: referrer.id,
          ip_hash: null,
          user_agent: navigator.userAgent?.slice(0, 200) || null,
        } as any);
      }
    })();
  }, [searchParams]);

  return null;
}
