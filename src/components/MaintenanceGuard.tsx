import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAdminCheck } from '@/hooks/useAdminCheck';
import { Loader2 } from 'lucide-react';
import Maintenance from '@/pages/Maintenance';

export function MaintenanceGuard({ children }: { children: React.ReactNode }) {
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const { isAdmin, loading: adminLoading } = useAdminCheck();

  useEffect(() => {
    const check = async () => {
      const { data } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'construction_mode')
        .maybeSingle();

      setMaintenanceMode(data?.value === 'true');
      setLoading(false);
    };
    check();
  }, []);

  if (loading || adminLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (maintenanceMode && !isAdmin) {
    return <Maintenance />;
  }

  return <>{children}</>;
}
