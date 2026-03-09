import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Users, LayoutGrid, ShoppingCart, Eye } from 'lucide-react';

interface Stats {
  totalUsers: number;
  totalProjects: number;
  totalOrders: number;
  totalViews: number;
}

export default function AdminOverview() {
  const [stats, setStats] = useState<Stats>({ totalUsers: 0, totalProjects: 0, totalOrders: 0, totalViews: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const [users, projects, orders, views] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('projects').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('id', { count: 'exact', head: true }),
        supabase.from('analytics_events').select('id', { count: 'exact', head: true }).eq('event_type', 'view'),
      ]);
      setStats({
        totalUsers: users.count || 0,
        totalProjects: projects.count || 0,
        totalOrders: orders.count || 0,
        totalViews: views.count || 0,
      });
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

  return (
    <div>
      <h1 className="text-2xl font-bold text-foreground mb-6">Dashboard Overview</h1>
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
    </div>
  );
}
