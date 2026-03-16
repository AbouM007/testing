import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Users, LayoutGrid, ShoppingCart, Eye, Crown, DollarSign } from 'lucide-react';

interface Stats {
  totalUsers: number;
  totalProjects: number;
  totalOrders: number;
  totalViews: number;
}

interface PlanStats {
  name: string;
  count: number;
  revenue: number;
}

// Revenue tracking start date — everything before this is considered legacy/zero
const REVENUE_START_DATE = '2026-03-16T00:00:00Z';

export default function AdminOverview() {
  const [stats, setStats] = useState<Stats>({ totalUsers: 0, totalProjects: 0, totalOrders: 0, totalViews: 0 });
  const [planStats, setPlanStats] = useState<PlanStats[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalPaidUsers, setTotalPaidUsers] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const [users, projects, orders, views, profiles, plans, adminRoles, revenueTransactions] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('projects').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('id', { count: 'exact', head: true }),
        supabase.from('analytics_events').select('id', { count: 'exact', head: true }).eq('event_type', 'view'),
        supabase.from('profiles').select('id, plan'),
        supabase.from('pricing_plans').select('name, price_mad').eq('is_active', true),
        supabase.from('user_roles').select('user_id').eq('role', 'admin'),
        // Fetch actual plan_purchase transactions from the start date
        supabase.from('credit_transactions')
          .select('user_id, amount, description, created_at')
          .eq('type', 'plan_purchase')
          .gte('created_at', REVENUE_START_DATE),
      ]);

      setStats({
        totalUsers: users.count || 0,
        totalProjects: projects.count || 0,
        totalOrders: orders.count || 0,
        totalViews: views.count || 0,
      });

      // Exclude admin user IDs from plan/revenue calculations
      const adminIds = new Set((adminRoles.data || []).map((r) => r.user_id));

      const planCounts: Record<string, number> = {};
      (profiles.data || []).forEach((p) => {
        if (adminIds.has(p.id)) return;
        const plan = (p.plan || 'free').toLowerCase();
        planCounts[plan] = (planCounts[plan] || 0) + 1;
      });

      const priceMap: Record<string, number> = {};
      (plans.data || []).forEach((p) => {
        priceMap[p.name.toLowerCase()] = p.price_mad;
      });

      // Calculate real revenue from actual transactions
      // Parse plan name from description like "Tester plan purchase (10 credits)"
      const planRevenues: Record<string, number> = {};
      let realRevenue = 0;
      (revenueTransactions.data || []).forEach((tx: any) => {
        const desc = (tx.description || '').toLowerCase();
        // Match plan name from description
        for (const planName of Object.keys(priceMap)) {
          if (desc.includes(planName)) {
            const price = priceMap[planName] || 0;
            planRevenues[planName] = (planRevenues[planName] || 0) + price;
            realRevenue += price;
            break;
          }
        }
      });

      const allPlans = Array.from(new Set([...Object.keys(planCounts), ...Object.keys(priceMap)]));
      const ordered = ['free', 'tester', 'starter', 'pro', 'expert', 'team', 'studio'].filter((p) => allPlans.includes(p));
      allPlans.forEach((p) => { if (!ordered.includes(p)) ordered.push(p); });

      // Count paid users only from real transactions since start date
      const paidUserIds = new Set<string>();
      (revenueTransactions.data || []).forEach((tx: any) => {
        if (tx.user_id) paidUserIds.add(tx.user_id);
      });

      let paid = paidUserIds.size;
      const result: PlanStats[] = ordered.map((name) => {
        const count = planCounts[name] || 0;
        const planRev = planRevenues[name] || 0;
        return { name, count, revenue: planRev };
      });

      setPlanStats(result);
      setTotalRevenue(realRevenue);
      setTotalPaidUsers(paid);
      setLoading(false);
    };
    load();
  }, []);

  const cards = [
    { label: 'Total Users', value: stats.totalUsers, icon: Users, color: 'text-blue-500' },
    { label: 'Total Projects', value: stats.totalProjects, icon: LayoutGrid, color: 'text-primary' },
    { label: 'Total Orders', value: stats.totalOrders, icon: ShoppingCart, color: 'text-green-500' },
    { label: 'Page Views', value: stats.totalViews, icon: Eye, color: 'text-orange-500' },
  ];

  const PLAN_COLORS: Record<string, string> = {
    free: 'bg-secondary text-secondary-foreground',
    tester: 'bg-muted text-muted-foreground',
    starter: 'bg-muted text-muted-foreground',
    pro: 'bg-primary/15 text-primary',
    expert: 'bg-accent/15 text-accent-foreground',
    team: 'bg-accent/15 text-accent-foreground',
    studio: 'bg-secondary text-secondary-foreground',
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-foreground mb-6">Dashboard Overview</h1>

      {/* Top stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-3 mb-2">
              <c.icon className={`w-5 h-5 ${c.color}`} />
              <span className="text-sm text-muted-foreground">{c.label}</span>
            </div>
            <p className="text-3xl font-bold text-foreground">
              {loading ? '...' : c.value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      {/* Plan distribution */}
      <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
        <Crown className="w-5 h-5 text-primary" />
        Plan Distribution & Revenue
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-3 mb-2">
            <Users className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Paid Subscribers</span>
          </div>
          <p className="text-3xl font-bold text-foreground">
            {loading ? '...' : totalPaidUsers.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-3 mb-2">
            <DollarSign className="w-5 h-5 text-green-500" />
            <span className="text-sm text-muted-foreground">Total Revenue</span>
          </div>
          <p className="text-3xl font-bold text-foreground">
            {loading ? '...' : `${totalRevenue.toLocaleString()} MAD`}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Based on actual payments</p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden mb-8">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-5 py-3 font-medium text-muted-foreground">Plan</th>
              <th className="text-right px-5 py-3 font-medium text-muted-foreground">Active Subscribers</th>
              <th className="text-right px-5 py-3 font-medium text-muted-foreground">Revenue (MAD)</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} className="text-center py-6 text-muted-foreground">Loading...</td></tr>
            ) : (
              planStats.map((p) => (
                <tr key={p.name} className="border-b border-border last:border-0">
                  <td className="px-5 py-3">
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${PLAN_COLORS[p.name] || PLAN_COLORS.free}`}>
                      {p.name.charAt(0).toUpperCase() + p.name.slice(1)}
                    </span>
                  </td>
                  <td className="text-right px-5 py-3 font-semibold text-foreground">{p.count}</td>
                  <td className="text-right px-5 py-3 font-semibold text-foreground">{p.revenue.toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}