import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Users, LayoutGrid, ShoppingCart, Eye, Crown, DollarSign, ChevronDown } from 'lucide-react';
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

const REVENUE_START_DATE = '2026-03-19T00:00:00Z';

export default function AdminOverview() {
  const [stats, setStats] = useState<Stats>({ totalUsers: 0, totalProjects: 0, totalOrders: 0, totalViews: 0 });
  const [planStats, setPlanStats] = useState<PlanStats[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalPaidUsers, setTotalPaidUsers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<PlanStats | null>(null);

  // Map DB plan slugs to canonical display names
  const PLAN_SLUG_TO_CANONICAL: Record<string, string> = {
    tester: 'Starter', quick_start: 'Starter', starter: 'Starter',
    solo_seller: 'Seller', seller: 'Seller',
    growth_master: 'Growth', pro: 'Growth', growth: 'Growth',
    agency_elite: 'Agency', expert: 'Agency', 'agency elite': 'Agency',
  };

  const load = useCallback(async () => {
    setLoading(true);
    const [users, projects, orders, views, plans, revenueTransactions, allProfiles, adminRoles] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', REVENUE_START_DATE),
      supabase.from('projects').select('id', { count: 'exact', head: true }).gte('created_at', REVENUE_START_DATE),
      supabase.from('orders').select('id', { count: 'exact', head: true }).gte('created_at', REVENUE_START_DATE),
      supabase.from('analytics_events').select('id', { count: 'exact', head: true }).eq('event_type', 'view').gte('created_at', REVENUE_START_DATE),
      supabase.from('pricing_plans').select('name, price_mad').eq('is_active', true),
      supabase.from('credit_transactions')
        .select('user_id, amount, description, created_at')
        .eq('type', 'plan_purchase')
        .gte('created_at', REVENUE_START_DATE),
      supabase.from('profiles').select('id, email, plan'),
      supabase.from('user_roles').select('user_id').eq('role', 'admin'),
    ]);

    const adminIds = new Set((adminRoles.data || []).map((r: any) => r.user_id));

    setStats({
      totalUsers: users.count || 0,
      totalProjects: projects.count || 0,
      totalOrders: orders.count || 0,
      totalViews: views.count || 0,
    });

    // Build price map from pricing_plans (canonical name -> price)
    const priceMap: Record<string, number> = {};
    (plans.data || []).forEach((p) => {
      const canonical = PLAN_SLUG_TO_CANONICAL[p.name.toLowerCase()] || p.name;
      priceMap[canonical] = p.price_mad;
    });

    // Count real subscribers from profiles table (excluding admins & free users)
    const planData: Record<string, { userIds: Set<string>; emails: string[] }> = {};
    const allPaidUserIds = new Set<string>();

    (allProfiles.data || []).forEach((p: any) => {
      if (adminIds.has(p.id)) return;
      const slug = (p.plan || 'free').toLowerCase();
      if (slug === 'free' || slug === '') return;
      const canonical = PLAN_SLUG_TO_CANONICAL[slug] || slug;
      if (!planData[canonical]) planData[canonical] = { userIds: new Set(), emails: [] };
      planData[canonical].userIds.add(p.id);
      planData[canonical].emails.push(p.email || '—');
      allPaidUserIds.add(p.id);
    });

    // Calculate revenue from credit_transactions (kept separate from subscriber count)
    const revenueByPlan: Record<string, number> = {};
    (revenueTransactions.data || []).forEach((tx: any) => {
      if (adminIds.has(tx.user_id)) return;
      const desc = (tx.description || '').toLowerCase();
      for (const [slug, canonical] of Object.entries(PLAN_SLUG_TO_CANONICAL)) {
        if (desc.includes(slug)) {
          revenueByPlan[canonical] = (revenueByPlan[canonical] || 0) + (priceMap[canonical] || 0);
          break;
        }
      }
    });

    let realRevenue = 0;
    const planOrder = ['Starter', 'Seller', 'Growth', 'Agency'];
    const result: PlanStats[] = planOrder.map((canonical) => {
      const data = planData[canonical];
      const subscribers = data ? data.userIds.size : 0;
      const revenue = revenueByPlan[canonical] || 0;
      const userEmails = data ? data.emails : [];
      realRevenue += revenue;
      return { name: canonical, subscribers, revenue, userEmails };
    });

    setPlanStats(result);
    setTotalRevenue(realRevenue);
    setTotalPaidUsers(allPaidUserIds.size);
    setLoading(false);
  }, []);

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
        <div className="px-5 py-4 border-b border-border flex items-center gap-2">
          <Crown className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">Revenue & Subscribers</h2>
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
            <p className="text-[11px] text-muted-foreground mt-1">Since launch</p>
          </div>
          <div className="p-5">
            <div className="flex items-center gap-2 mb-1">
              <DollarSign className="w-4 h-4 text-emerald-500" />
              <span className="text-xs text-muted-foreground">Total Revenue</span>
            </div>
            <p className="text-2xl font-bold text-foreground">
              {loading ? '—' : `$${totalRevenue.toLocaleString()}`}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">Based on actual payments</p>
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
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/10 text-primary">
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
              {selectedPlan?.name && selectedPlan.name.charAt(0).toUpperCase() + selectedPlan.name.slice(1)} Subscribers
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

// Need this import for the icon in AdminPageHeader
import { BarChart3 } from 'lucide-react';
