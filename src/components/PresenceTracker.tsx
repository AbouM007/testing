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

export function PresenceTracker() {
  const location = useLocation();
  const { user } = useAuth();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const isAdmin = location.pathname.startsWith('/admin');

  useEffect(() => {
    // Don't track on admin pages (admin has its own presence listener)
    if (isAdmin) {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      return;
    }

    const visitorId = getVisitorId();
    const channel = supabase.channel('site-presence', {
      config: { presence: { key: visitorId } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {})
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            page: location.pathname,
            visitor_id: visitorId,
            user_id: user?.id || null,
            online_at: new Date().toISOString(),
          });
        }
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [isAdmin]);

  // Update presence when page changes (only non-admin)
  useEffect(() => {
    if (isAdmin) return;
    const channel = channelRef.current;
    if (!channel) return;

    const visitorId = getVisitorId();
    channel.track({
      page: location.pathname,
      visitor_id: visitorId,
      user_id: user?.id || null,
      online_at: new Date().toISOString(),
    });
  }, [location.pathname, user?.id, isAdmin]);

  return null;
}
