import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

function getVisitorId(): string {
  let id = sessionStorage.getItem('visitor_id');
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('visitor_id', id);
  }
  return id;
}

export function SiteVisitTracker() {
  const location = useLocation();
  const { user } = useAuth();
  const lastPath = useRef<string>('');

  useEffect(() => {
    const path = location.pathname;
    if (path === lastPath.current) return;
    lastPath.current = path;

    // Skip admin pages from tracking
    if (path.startsWith('/admin')) return;

    const visitorId = getVisitorId();
    supabase
      .from('site_visits' as any)
      .insert({ visitor_id: visitorId, user_id: user?.id || null, page_path: path } as any)
      .then(() => {});
  }, [location.pathname, user?.id]);

  return null;
}
