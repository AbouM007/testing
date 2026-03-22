import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Users, LayoutGrid, ShoppingCart, Eye, Crown, DollarSign, ChevronDown, BarChart3, Calendar } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import AdminPageHeader from '@/components/admin/AdminPageHeader';

interface Stats {
  totalUsers: number;
  totalProjects: number;
  totalOrders: number;
  totalViews: number;
}

interface PlanStats {
  name: string;
  subscribers: number;
  revenue: number;
  userEmails: string[];
}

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
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).toISOString();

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

const PLAN_SLUG_TO_CANONICAL: Record<string, string> = {
  tester: 'Starter', quick_start: 'Starter', starter: 'Starter',
  solo_seller: 'Seller', seller: 'Seller',
  growth_master: 'Growth', pro: 'Growth', growth: 'Growth',
  agency_elite: 'Agency', expert: 'Agency', 'agency elite': 'Agency',
};

export default function AdminOverview() {
  const [stats, setStats] = useState<Stats>({ totalUsers: 0, totalProjects: 0, totalOrders: 0, totalViews: 0 });
  const [planStats, setPlanStats] = useState<PlanStats[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalPaidUsers, setTotalPaidUsers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<PlanStats | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRange>('today');

  const load = useCallback(async () => {
    setLoading(true);
    const { from, to } = getDateRange(timeRange);

    // Stats cards: filtered by time range
    let usersQ = supabase.from('profiles').select('id', { count: 'exact', head: true });
    let projectsQ = supabase.from('projects').select('id', { count: 'exact', head: true });
    let ordersQ = supabase.from('orders').select('id', { count: 'exact', head: true });
    let viewsQ = supabase.from('analytics_events').select('id', { count: 'exact', head: true }).eq('event_type', 'view');

    if (from) {
      usersQ = usersQ.gte('created_at', from);
      projectsQ = projectsQ.gte('created_at', from);
      ordersQ = ordersQ.gte('created_at', from);
      viewsQ = viewsQ.gte('created_at', from);
    }
    if (to) {
      usersQ = usersQ.lt('created_at', to);
      projectsQ = projectsQ.lt('created_at', to);
      ordersQ = ordersQ.lt('created_at', to);
      viewsQ = viewsQ.lt('created_at', to);
    }

    const [users, projects, orders, views] = await Promise.all([usersQ, projectsQ, ordersQ, viewsQ]);

    setStats({
      totalUsers: users.count || 0,
      totalProjects: projects.count || 0,
      totalOrders: orders.count || 0,
      totalViews: views.count || 0,
    });

    // Revenue section: filtered by time range
    let txQuery = supabase
      .from('credit_transactions')
      .select('user_id, amount, description, created_at')
      .eq('type', 'plan_purchase');
    if (from) txQuery = txQuery.gte('created_at', from);
    if (to) txQuery = txQuery.lt('created_at', to);

    // Fetch all profiles in batches to bypass the 1000-row limit
    const fetchAllProfiles = async () => {
      const allData: any[] = [];
      let from = 0;
      const batchSize = 1000;
      while (true) {
        const { data } = await supabase
          .from('profiles')
          .select('id, email, full_name, plan')
          .range(from, from + batchSize - 1);
        if (!data || data.length === 0) break;
        allData.push(...data);
        if (data.length < batchSize) break;
        from += batchSize;
      }
      return allData;
    };

    const [plans, revenueTransactions, adminRoles, allProfilesData] = await Promise.all([
      supabase.from('pricing_plans').select('name, price_mad').eq('is_active', true),
      txQuery,
      supabase.from('user_roles').select('user_id').eq('role', 'admin'),
      fetchAllProfiles(),
    ]);

    const adminIds = new Set((adminRoles.data || []).map((r: any) => r.user_id));

    const priceMap: Record<string, number> = {};
    (plans.data || []).forEach((p) => {
      const canonical = PLAN_SLUG_TO_CANONICAL[p.name.toLowerCase()] || p.name;
      priceMap[canonical] = p.price_mad;
    });

    const profileMap = new Map(
      allProfilesData.map((profile: any) => [profile.id, profile])
    );

    const sortedSlugs = Object.entries(PLAN_SLUG_TO_CANONICAL)
      .sort(([a], [b]) => b.length - a.length);

    const getCanonicalPlanFromText = (value: string) => {
      const normalized = (value || '').toLowerCase();
      for (const [slug, canonical] of sortedSlugs) {
        if (normalized.includes(slug) || normalized.includes(slug.replace(/_/g, ' '))) {
          return canonical;
        }
      }
      return null;
    };

    const planData: Record<string, { userIds: Set<string>; emails: string[] }> = {};
    let topupRevenue = 0;
    const topupUsers = new Set<string>();
    const topupEmails: string[] = [];

    // Extract top-up revenue from transactions (all time ranges)
    const extractTopupAmount = (desc: string): number => {
      const match = desc.match(/\(\$(\d+(?:\.\d+)?)\)/);
      return match ? parseFloat(match[1]) : 0;
    };

    (revenueTransactions.data || []).forEach((tx: any) => {
      if (adminIds.has(tx.user_id)) return;
      const desc = tx.description || '';
      if (desc.toLowerCase().includes('whop top-up') || desc.toLowerCase().includes('top-up')) {
        const amount = extractTopupAmount(desc);
        topupRevenue += amount;
        if (!topupUsers.has(tx.user_id)) {
          topupUsers.add(tx.user_id);
          topupEmails.push(
            profileMap.get(tx.user_id)?.email || profileMap.get(tx.user_id)?.full_name || `user-${tx.user_id.slice(0, 8)}`
          );
        }
      }
    });

    if (timeRange === 'all') {
      allProfilesData.forEach((p: any) => {
        if (adminIds.has(p.id)) return;
        const slug = (p.plan || 'free').toLowerCase();
        if (slug === 'free' || slug === '') return;
        const canonical = PLAN_SLUG_TO_CANONICAL[slug] || slug;
        if (!planData[canonical]) planData[canonical] = { userIds: new Set(), emails: [] };
        planData[canonical].userIds.add(p.id);
        planData[canonical].emails.push(p.email || p.full_name || `user-${p.id.slice(0, 8)}`);
      });
    } else {
      const latestPurchaseByUser = new Map<string, { canonical: string; email: string; createdAt: string }>();

      (revenueTransactions.data || []).forEach((tx: any) => {
        if (adminIds.has(tx.user_id)) return;
        const desc = tx.description || '';
        // Skip top-up transactions for plan breakdown
        if (desc.toLowerCase().includes('whop top-up') || desc.toLowerCase().includes('top-up')) return;

        const canonical = getCanonicalPlanFromText(desc)
          || PLAN_SLUG_TO_CANONICAL[(profileMap.get(tx.user_id)?.plan || '').toLowerCase()];

        if (!canonical) return;

        const existing = latestPurchaseByUser.get(tx.user_id);
        if (!existing || new Date(tx.created_at).getTime() > new Date(existing.createdAt).getTime()) {
          latestPurchaseByUser.set(tx.user_id, {
            canonical,
            email: profileMap.get(tx.user_id)?.email || profileMap.get(tx.user_id)?.full_name || `user-${tx.user_id.slice(0, 8)}`,
            createdAt: tx.created_at,
          });
        }
      });

      latestPurchaseByUser.forEach(({ canonical, email }, userId) => {
        if (!planData[canonical]) planData[canonical] = { userIds: new Set(), emails: [] };
        planData[canonical].userIds.add(userId);
        planData[canonical].emails.push(email);
      });
    }

    let realRevenue = 0;
    const planOrder = ['Starter', 'Seller', 'Growth', 'Agency'];
    const result: PlanStats[] = planOrder.map((canonical) => {
      const data = planData[canonical];
      const subscribers = data ? data.userIds.size : 0;
      const revenue = subscribers * (priceMap[canonical] || 0);
      const userEmails = data ? data.emails : [];
      realRevenue += revenue;
      return { name: canonical, subscribers, revenue, userEmails };
    });

    // Add top-up row
    if (topupUsers.size > 0 || topupRevenue > 0) {
      result.push({ name: 'Top-up', subscribers: topupUsers.size, revenue: topupRevenue, userEmails: topupEmails });
    }
    realRevenue += topupRevenue;

    const totalPaid = Object.values(planData).reduce((sum, d) => sum + d.userIds.size, 0);

    setPlanStats(result);
    setTotalRevenue(realRevenue);
    setTotalPaidUsers(totalPaid);
    setLoading(false);
  }, [timeRange]);

  useEffect(() => { load(); }, [load]);

  const cards = [
    { label: 'Total Users', value: stats.totalUsers, icon: Users, gradient: 'from-blue-500/10 to-blue-500/5', iconColor: 'text-blue-500' },
    { label: 'Total Projects', value: stats.totalProjects, icon: LayoutGrid, gradient: 'from-primary/10 to-primary/5', iconColor: 'text-primary' },
    { label: 'Total Orders', value: stats.totalOrders, icon: ShoppingCart, gradient: 'from-emerald-500/10 to-emerald-500/5', iconColor: 'text-emerald-500' },
    { label: 'Page Views', value: stats.totalViews, icon: Eye, gradient: 'from-orange-500/10 to-orange-500/5', iconColor: 'text-orange-500' },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Dashboard"
        description="Overview of your platform metrics"
        icon={<BarChart3 className="w-5 h-5 text-primary" />}
        onRefresh={load}
        refreshing={loading}
      />

      {/* Global Time Range Filter */}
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

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {cards.map((c) => (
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

      {/* Revenue Section */}
      <div className="rounded-xl border border-border bg-card overflow-hidden mb-6">
        <div className="px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Revenue & Subscribers</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border">
          <div className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <Users className="w-4 h-4 text-primary" />
              <span className="text-xs text-muted-foreground">Paid Subscribers</span>
            </div>
            <p className="text-2xl font-bold text-foreground">
              {loading ? '—' : totalPaidUsers.toLocaleString()}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">{TIME_RANGE_LABELS[timeRange]}</p>
          </div>
          <div className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <DollarSign className="w-4 h-4 text-emerald-500" />
              <span className="text-xs text-muted-foreground">Total Revenue</span>
            </div>
            <p className="text-2xl font-bold text-foreground">
              {loading ? '—' : `$${totalRevenue.toLocaleString()}`}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">{TIME_RANGE_LABELS[timeRange]}</p>
          </div>
        </div>

        {/* Plan breakdown */}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-t border-border bg-muted/30">
              <th className="text-left px-5 py-2.5 font-medium text-xs text-muted-foreground uppercase tracking-wider">Plan</th>
              <th className="text-right px-5 py-2.5 font-medium text-xs text-muted-foreground uppercase tracking-wider">Subscribers</th>
              <th className="text-right px-5 py-2.5 font-medium text-xs text-muted-foreground uppercase tracking-wider">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} className="text-center py-6 text-muted-foreground text-sm">Loading...</td></tr>
            ) : planStats.length === 0 ? (
              <tr><td colSpan={3} className="text-center py-6 text-muted-foreground text-sm">No plan data yet</td></tr>
            ) : (
              planStats.map((p) => (
                <tr
                  key={p.name}
                  className="border-t border-border cursor-pointer hover:bg-muted/30 transition-colors"
                  onClick={() => p.subscribers > 0 && setSelectedPlan(p)}
                >
                  <td className="px-5 py-3">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                      p.name === 'Top-up' ? 'bg-accent text-accent-foreground' : 'bg-primary/10 text-primary'
                    }`}>
                      {p.name}
                    </span>
                  </td>
                  <td className="text-right px-5 py-3 font-semibold text-foreground">
                    <span className="inline-flex items-center gap-1">
                      {p.subscribers}
                      {p.subscribers > 0 && <ChevronDown className="w-3 h-3 text-muted-foreground" />}
                    </span>
                  </td>
                  <td className="text-right px-5 py-3 font-semibold text-foreground">${p.revenue.toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Plan subscribers dialog */}
      <Dialog open={!!selectedPlan} onOpenChange={() => setSelectedPlan(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {selectedPlan?.name} Subscribers
            </DialogTitle>
            <DialogDescription>
              {selectedPlan?.subscribers || 0} subscriber{(selectedPlan?.subscribers || 0) !== 1 ? 's' : ''} on this plan
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {selectedPlan?.userEmails.map((email, i) => (
              <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50 text-sm text-foreground">
                <Users className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="truncate">{email}</span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}