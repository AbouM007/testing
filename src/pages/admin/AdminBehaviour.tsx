import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  Activity, Users, Globe, UserPlus, Layers, ShoppingCart,
  AlertTriangle, Clock, Calendar, Radio
} from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';

type TimeRange = 'today' | 'yesterday' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'all';

const TIME_RANGE_LABELS: Record<TimeRange, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  this_week: 'This Week',
  last_week: 'Last Week',
  this_month: 'This Month',
  last_month: 'Last Month',
  all: 'All Time',
};

function getDateRange(range: TimeRange): { from: string | null; to: string | null } {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString();

  switch (range) {
    case 'today':
      return { from: startOfDay(now), to: null };
    case 'yesterday': {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      return { from: startOfDay(y), to: startOfDay(now) };
    }
    case 'this_week': {
      const dow = now.getDay();
      const monday = new Date(now);
      monday.setDate(now.getDate() - ((dow + 6) % 7));
      return { from: startOfDay(monday), to: null };
    }
    case 'last_week': {
      const dow = now.getDay();
      const thisMonday = new Date(now);
      thisMonday.setDate(now.getDate() - ((dow + 6) % 7));
      const lastMonday = new Date(thisMonday);
      lastMonday.setDate(thisMonday.getDate() - 7);
      return { from: startOfDay(lastMonday), to: startOfDay(thisMonday) };
    }
    case 'this_month':
      return { from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(), to: null };
    case 'last_month': {
      const firstThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const firstLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return { from: firstLastMonth.toISOString(), to: firstThisMonth.toISOString() };
    }
    case 'all':
      return { from: null, to: null };
  }
}

interface PresenceUser {
  page: string;
  visitor_id: string;
  user_id: string | null;
}

export default function AdminBehaviour() {
  const [timeRange, setTimeRange] = useState<TimeRange>('today');
  const [loading, setLoading] = useState(true);

  // Funnel metrics
  const [visitors, setVisitors] = useState(0);
  const [signups, setSignups] = useState(0);
  const [generators, setGenerators] = useState(0);
  const [purchasers, setPurchasers] = useState(0);
  const [pageUniqueVisitors, setPageUniqueVisitors] = useState<{page: string; count: number}[]>([]);

  // Project stats
  const [totalLPs, setTotalLPs] = useState(0);
  const [failedLPs, setFailedLPs] = useState(0);
  const [pendingLPs, setPendingLPs] = useState(0);

  // Realtime presence
  const [presenceUsers, setPresenceUsers] = useState<PresenceUser[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const { from, to } = getDateRange(timeRange);

    // Get admin IDs to exclude
    const { data: adminRoles } = await supabase
      .from('user_roles')
      .select('user_id')
      .eq('role', 'admin');
    const adminIds = new Set((adminRoles || []).map((r: any) => r.user_id));

    // Also get is_admin profiles
    const { data: adminProfiles } = await supabase
      .from('profiles')
      .select('id')
      .eq('is_admin', true);
    (adminProfiles || []).forEach((p: any) => adminIds.add(p.id));

    // 1. Unique visitors from site_visits
    let visitorsQ = supabase.from('site_visits' as any).select('visitor_id, user_id, page_path');
    if (from) visitorsQ = visitorsQ.gte('created_at', from);
    if (to) visitorsQ = visitorsQ.lt('created_at', to);
    const { data: visitorRows } = await visitorsQ;

    const uniqueVisitors = new Set<string>();
    const pageVisitorsMap: Record<string, Set<string>> = {};
    (visitorRows || []).forEach((r: any) => {
      if (r.user_id && adminIds.has(r.user_id)) return;
      uniqueVisitors.add(r.visitor_id);
      const page = r.page_path || '/';
      if (!pageVisitorsMap[page]) pageVisitorsMap[page] = new Set();
      pageVisitorsMap[page].add(r.visitor_id);
    });
    setVisitors(uniqueVisitors.size);
    setPageUniqueVisitors(
      Object.entries(pageVisitorsMap)
        .map(([page, set]) => ({ page, count: set.size }))
        .sort((a, b) => b.count - a.count)
    );

    // 2. Unique signups from profiles
    let signupsQ = supabase.from('profiles').select('id');
    if (from) signupsQ = signupsQ.gte('created_at', from);
    if (to) signupsQ = signupsQ.lt('created_at', to);
    const { data: signupRows } = await signupsQ;

    const uniqueSignups = new Set<string>();
    (signupRows || []).forEach((r: any) => {
      if (adminIds.has(r.id)) return;
      uniqueSignups.add(r.id);
    });
    setSignups(uniqueSignups.size);

    // 3. Unique users who generated LPs
    let genQ = supabase.from('projects').select('user_id').neq('status', 'draft');
    if (from) genQ = genQ.gte('created_at', from);
    if (to) genQ = genQ.lt('created_at', to);
    const { data: genRows } = await genQ;

    const uniqueGenerators = new Set<string>();
    (genRows || []).forEach((r: any) => {
      if (adminIds.has(r.user_id)) return;
      uniqueGenerators.add(r.user_id);
    });
    setGenerators(uniqueGenerators.size);

    // 4. Unique purchasers
    let purchaseQ = supabase.from('credit_transactions').select('user_id').eq('type', 'plan_purchase');
    if (from) purchaseQ = purchaseQ.gte('created_at', from);
    if (to) purchaseQ = purchaseQ.lt('created_at', to);
    const { data: purchaseRows } = await purchaseQ;

    const uniquePurchasers = new Set<string>();
    (purchaseRows || []).forEach((r: any) => {
      if (adminIds.has(r.user_id)) return;
      uniquePurchasers.add(r.user_id);
    });
    setPurchasers(uniquePurchasers.size);

    // 5. Total LPs generated (ready, published, generating)
    let totalLPsQ = supabase.from('projects').select('id', { count: 'exact', head: true })
      .in('status', ['ready', 'published', 'generating']);
    if (from) totalLPsQ = totalLPsQ.gte('created_at', from);
    if (to) totalLPsQ = totalLPsQ.lt('created_at', to);
    const { count: totalCount } = await totalLPsQ;
    setTotalLPs(totalCount || 0);

    // 6. Failed LPs
    let failQ = supabase.from('generation_failures').select('id', { count: 'exact', head: true });
    if (from) failQ = failQ.gte('created_at', from);
    if (to) failQ = failQ.lt('created_at', to);
    const { count: failCount } = await failQ;
    setFailedLPs(failCount || 0);

    // 7. Pending payment LPs
    let pendingQ = supabase.from('projects').select('id', { count: 'exact', head: true })
      .eq('status', 'pending_payment');
    if (from) pendingQ = pendingQ.gte('created_at', from);
    if (to) pendingQ = pendingQ.lt('created_at', to);
    const { count: pendingCount } = await pendingQ;
    setPendingLPs(pendingCount || 0);

    setLoading(false);
  }, [timeRange]);

  useEffect(() => { load(); }, [load]);

  // Realtime presence subscription
  useEffect(() => {
    const channel = supabase.channel('site-presence', {
      config: { presence: { key: 'admin-monitor' } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const users: PresenceUser[] = [];
        const seen = new Set<string>();

        Object.values(state).forEach((presences: any) => {
          presences.forEach((p: any) => {
            // Skip the admin monitor's own presence
            if (p.visitor_id === 'admin-monitor') return;
            if (!seen.has(p.visitor_id)) {
              seen.add(p.visitor_id);
              users.push({
                page: p.page || '/',
                visitor_id: p.visitor_id,
                user_id: p.user_id || null,
              });
            }
          });
        });

        setPresenceUsers(users);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Group presence by page
  const pageGroups = presenceUsers.reduce<Record<string, number>>((acc, u) => {
    acc[u.page] = (acc[u.page] || 0) + 1;
    return acc;
  }, {});

  const sortedPages = Object.entries(pageGroups).sort((a, b) => b[1] - a[1]);

  const funnelCards = [
    { label: 'Website Visitors', value: visitors, icon: Globe, gradient: 'from-blue-500/10 to-blue-500/5', iconColor: 'text-blue-500' },
    { label: 'Signed Up', value: signups, icon: UserPlus, gradient: 'from-emerald-500/10 to-emerald-500/5', iconColor: 'text-emerald-500' },
    { label: 'Generated LP', value: generators, icon: Layers, gradient: 'from-primary/10 to-primary/5', iconColor: 'text-primary' },
    { label: 'Made Purchase', value: purchasers, icon: ShoppingCart, gradient: 'from-orange-500/10 to-orange-500/5', iconColor: 'text-orange-500' },
  ];

  const projectCards = [
    { label: 'LPs Generated', value: totalLPs, icon: Layers, gradient: 'from-primary/10 to-primary/5', iconColor: 'text-primary' },
    { label: 'LP Failures', value: failedLPs, icon: AlertTriangle, gradient: 'from-destructive/10 to-destructive/5', iconColor: 'text-destructive' },
    { label: 'Pending Payment', value: pendingLPs, icon: Clock, gradient: 'from-yellow-500/10 to-yellow-500/5', iconColor: 'text-yellow-500' },
  ];

  return (
    <div>
      <AdminPageHeader
        title="User Behaviour"
        description="Detailed analytics on user journey and real-time activity"
        icon={<Activity className="w-5 h-5 text-primary" />}
        onRefresh={load}
        refreshing={loading}
      />

      {/* Time Range Filter */}
      <div className="flex items-center gap-1 mb-4 flex-wrap">
        <Calendar className="w-3.5 h-3.5 text-muted-foreground mr-1" />
        {(Object.keys(TIME_RANGE_LABELS) as TimeRange[]).map((key) => (
          <button
            key={key}
            onClick={() => setTimeRange(key)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
              timeRange === key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            {TIME_RANGE_LABELS[key]}
          </button>
        ))}
      </div>

      {/* User Funnel */}
      <div className="mb-2">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">User Funnel (Unique Users)</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          {funnelCards.map((c) => (
            <div key={c.label} className={`rounded-xl border border-border bg-gradient-to-br ${c.gradient} p-4`}>
              <div className="flex items-center gap-2 mb-3">
                <c.icon className={`w-4 h-4 ${c.iconColor}`} />
                <span className="text-xs font-medium text-muted-foreground">{c.label}</span>
              </div>
              <p className="text-2xl font-bold text-foreground">
                {loading ? '—' : c.value.toLocaleString()}
              </p>
            </div>
          ))}
        </div>

        {/* Funnel conversion rates */}
        {!loading && visitors > 0 && (
          <div className="flex flex-wrap gap-3 mb-6">
            {[
              { from: 'Visitors', to: 'Signups', rate: signups / visitors },
              { from: 'Signups', to: 'Generated', rate: signups > 0 ? generators / signups : 0 },
              { from: 'Generated', to: 'Purchased', rate: generators > 0 ? purchasers / generators : 0 },
            ].map((step) => (
              <div key={step.from} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/50 text-xs">
                <span className="text-muted-foreground">{step.from} → {step.to}</span>
                <span className="font-bold text-foreground">{(step.rate * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Project Stats */}
      <div className="mb-6">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Project Stats</h2>
        <div className="grid grid-cols-3 gap-3">
          {projectCards.map((c) => (
            <div key={c.label} className={`rounded-xl border border-border bg-gradient-to-br ${c.gradient} p-4`}>
              <div className="flex items-center gap-2 mb-3">
                <c.icon className={`w-4 h-4 ${c.iconColor}`} />
                <span className="text-xs font-medium text-muted-foreground">{c.label}</span>
              </div>
              <p className="text-2xl font-bold text-foreground">
                {loading ? '—' : c.value.toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Unique Visitors Per Page */}
      <div className="mb-6 rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">Unique Visitors Per Page</h2>
        </div>
        {pageUniqueVisitors.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-muted-foreground">
            No visit data for this period
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/30">
                <th className="text-left px-5 py-2.5 font-medium text-xs text-muted-foreground uppercase tracking-wider">Page</th>
                <th className="text-right px-5 py-2.5 font-medium text-xs text-muted-foreground uppercase tracking-wider">Unique Visitors</th>
              </tr>
            </thead>
            <tbody>
              {pageUniqueVisitors.map(({ page, count }) => (
                <tr key={page} className="border-t border-border">
                  <td className="px-5 py-3 text-foreground font-mono text-xs">{page}</td>
                  <td className="text-right px-5 py-3 font-semibold text-foreground">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
            <h2 className="text-sm font-semibold text-foreground">Live Users</h2>
          </div>
          <span className="text-2xl font-bold text-foreground">{presenceUsers.length}</span>
        </div>

        {presenceUsers.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-muted-foreground">
            No users currently online
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/30">
                <th className="text-left px-5 py-2.5 font-medium text-xs text-muted-foreground uppercase tracking-wider">Page</th>
                <th className="text-right px-5 py-2.5 font-medium text-xs text-muted-foreground uppercase tracking-wider">Users</th>
              </tr>
            </thead>
            <tbody>
              {sortedPages.map(([page, count]) => (
                <tr key={page} className="border-t border-border">
                  <td className="px-5 py-3 text-foreground font-mono text-xs">{page}</td>
                  <td className="text-right px-5 py-3 font-semibold text-foreground">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
