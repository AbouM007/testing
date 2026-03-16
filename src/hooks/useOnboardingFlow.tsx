import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export type OnboardingFlow = 'subscribe' | 'watermark';

export function useOnboardingFlow() {
  const [flow, setFlow] = useState<OnboardingFlow>('subscribe');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'onboarding_flow')
      .maybeSingle()
      .then(({ data }) => {
        if (data?.value === 'watermark') setFlow('watermark');
        setLoading(false);
      });
  }, []);

  return { flow, loading };
}
