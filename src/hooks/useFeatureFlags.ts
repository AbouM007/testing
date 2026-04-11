import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface FeatureFlags {
  ugcV2Enabled: boolean;
  ugcV3Enabled: boolean;
  loading: boolean;
}

export function useFeatureFlags(): FeatureFlags {
  const [ugcV2Enabled, setUgcV2Enabled] = useState(import.meta.env.VITE_UGC_V2 !== 'false');
  const [ugcV3Enabled, setUgcV3Enabled] = useState(import.meta.env.VITE_UGC_V3 !== 'false');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase
        .from('app_settings')
        .select('key, value')
        .in('key', ['ugc_v2_enabled', 'ugc_v3_enabled']);

      if (data) {
        data.forEach((s: any) => {
          if (s.key === 'ugc_v2_enabled') setUgcV2Enabled(s.value === 'true');
          if (s.key === 'ugc_v3_enabled') setUgcV3Enabled(s.value === 'true');
        });
      }
      setLoading(false);
    };
    fetch();
  }, []);

  return { ugcV2Enabled, ugcV3Enabled, loading };
}
