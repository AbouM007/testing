import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Users, LayoutGrid, ShoppingCart, Eye, Crown, DollarSign, ChevronDown, ChevronUp } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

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

// Revenue tracking start date — everything before this is considered legacy/zero
const REVENUE_START_DATE = '2026-03-16T00:00:00Z';

export default function AdminOverview() {
  const [stats, setStats] = useState<Stats>({ totalUsers: 0, totalProjects: 0, totalOrders: 0, totalViews: 0 });
  const [planStats, setPlanStats] = useState<PlanStats[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalPaidUsers, setTotalPaidUsers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<PlanStats | null>(null);

  useEffect(() => {
    const load = async () => {
      const [users, projects, orders, views, plans, revenueTransactions, profiles] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('projects').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('id', { count: 'exact', head: true }),
        supabase.from('analytics_events').select('id', { count: 'exact', head: true }).eq('event_type', 'view'),
        supabase.from('pricing_plans').select('name, price_mad').eq('is_active', true),
        supabase.from('credit_transactions')
          .select('user_id, amount, description, created_at')
          .eq('type', 'plan_purchase')
          .gte('created_at', REVENUE_START_DATE),
        supabase.from('profiles').select('id, email'),
      ]);

      setStats({
        totalUsers: users.count || 0,
        totalProjects: projects.count || 0,
        totalOrders: orders.count || 0,
        totalViews: views.count || 0,
      });

      const priceMap: Record<string, number> = {};
      (plans.data || []).forEach((p) => {
        priceMap[p.name.toLowerCase()] = p.price_mad;
      });

      const emailMap = new Map<string, string>();
      (profiles.data || []).forEach((p: any) => {
        emailMap.set(p.id, p.email || '—');
      });

      // Group transactions by plan — track unique users + revenue + emails per plan
      const planData: Record<string, { userIds: Set<string>; revenue: number }> = {};
      const allPaidUserIds = new Set<string>();

      (revenueTransactions.data || []).forEach((tx: any) => {
        const desc = (tx.description || '').toLowerCase();
        for (const planName of Object.keys(priceMap)) {
          if (desc.includes(planName)) {
            if (!planData[planName]) planData[planName] = { userIds: new Set(), revenue: 0 };
            planData[planName].userIds.add(tx.user_id);
            planData[planName].revenue += priceMap[planName] || 0;
            allPaidUserIds.add(tx.user_id);
            break;
          }
        }
      });

      let realRevenue = 0;
      const planOrder = ['tester', 'starter', 'pro', 'expert'];
      const result: PlanStats[] = planOrder
        .filter((name) => priceMap[name] !== undefined)
        .map((name) => {
          const data = planData[name];
          const subscribers = data ? data.userIds.size : 0;
          const revenue = data ? data.revenue : 0;
          const userEmails = data
            ? Array.from(data.userIds).map((uid) => emailMap.get(uid) || '—')
            : [];
          realRevenue += revenue;
          return { name, subscribers, revenue, userEmails };
        });

      setPlanStats(result);
      setTotalRevenue(realRevenue);
      setTotalPaidUsers(allPaidUserIds.size);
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
    tester: 'bg-muted text-muted-foreground',
    starter: 'bg-muted text-muted-foreground',
    pro: 'bg-primary/15 text-primary',
    expert: 'bg-accent/15 text-accent-foreground',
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

      {/* Revenue & Subscribers */}
      <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
        <Crown className="w-5 h-5 text-primary" />
        Revenue & Subscribers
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
          <p className="text-xs text-muted-foreground mt-1">Since launch</p>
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
              <th className="text-right px-5 py-3 font-medium text-muted-foreground">Subscribers</th>
              <th className="text-right px-5 py-3 font-medium text-muted-foreground">Revenue (MAD)</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} className="text-center py-6 text-muted-foreground">Loading...</td></tr>
            ) : planStats.length === 0 ? (
              <tr><td colSpan={3} className="text-center py-6 text-muted-foreground">No plan data yet</td></tr>
            ) : (
              planStats.map((p) => (
                <tr
                  key={p.name}
                  className="border-b border-border last:border-0 cursor-pointer hover:bg-muted/30 transition-colors"
                  onClick={() => p.subscribers > 0 && setSelectedPlan(p)}
                >
                  <td className="px-5 py-3">
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${PLAN_COLORS[p.name] || 'bg-muted text-muted-foreground'}`}>
                      {p.name.charAt(0).toUpperCase() + p.name.slice(1)}
                    </span>
                  </td>
                  <td className="text-right px-5 py-3 font-semibold text-foreground">
                    <span className="inline-flex items-center gap-1">
                      {p.subscribers}
                      {p.subscribers > 0 && <ChevronDown className="w-3 h-3 text-muted-foreground" />}
                    </span>
                  </td>
                  <td className="text-right px-5 py-3 font-semibold text-foreground">{p.revenue.toLocaleString()}</td>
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
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {selectedPlan?.userEmails.map((email, i) => (
              <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50">
                <Users className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="text-sm text-foreground truncate">{email}</span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
