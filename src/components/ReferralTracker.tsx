import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

/**
 * Captures ?ref= query param and stores referral code in localStorage.
 * Also records a click in affiliate_clicks via a secure DB function.
 */
export function ReferralTracker() {
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const ref = searchParams.get('ref');
    if (!ref) return;

    // Store referral code (first touch wins)
    const existing = localStorage.getItem('referral_code');
    if (!existing) {
      localStorage.setItem('referral_code', ref);
    }

    // Record click using security definer function to resolve the code
    (async () => {
      const { data: referrerId } = await supabase.rpc('resolve_referral_code', { p_code: ref });

      if (referrerId) {
        await supabase.from('affiliate_clicks').insert({
          referrer_id: referrerId,
          ip_hash: null,
          user_agent: navigator.userAgent?.slice(0, 200) || null,
        } as any);
      }
    })();
  }, [searchParams]);

  return null;
}
