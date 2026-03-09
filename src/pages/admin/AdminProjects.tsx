import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, ExternalLink, Eye, MousePointer, ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';

interface ProjectRow {
  id: string;
  name: string;
  description: string;
  status: string;
  created_at: string;
  user_id: string;
  image_url: string | null;
  target_country: string;
  language: string;
  ownerEmail?: string;
  views: number;
  clicks: number;
  orders: number;
}

export default function AdminProjects() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      // Fetch projects
      const { data: projData } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false });

      if (!projData) { setLoading(false); return; }

      // Fetch profiles for emails
      const userIds = [...new Set(projData.map((p: any) => p.user_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, email')
        .in('id', userIds);

      const emailMap = new Map((profiles || []).map((p: any) => [p.id, p.email]));

      // Fetch analytics counts
      const projectIds = projData.map((p: any) => p.id);
      const { data: analytics } = await supabase
        .from('analytics_events')
        .select('project_id, event_type')
        .in('project_id', projectIds);

      const countMap = new Map<string, { views: number; clicks: number; orders: number }>();
      (analytics || []).forEach((e: any) => {
        if (!countMap.has(e.project_id)) countMap.set(e.project_id, { views: 0, clicks: 0, orders: 0 });
        const c = countMap.get(e.project_id)!;
        if (e.event_type === 'view') c.views++;
        else if (e.event_type === 'click') c.clicks++;
        else if (e.event_type === 'order') c.orders++;
      });

      // Fetch order counts from orders table too
      const { data: orderData } = await supabase
        .from('orders')
        .select('project_id')
        .in('project_id', projectIds);

      const orderCountMap = new Map<string, number>();
      (orderData || []).forEach((o: any) => {
        orderCountMap.set(o.project_id, (orderCountMap.get(o.project_id) || 0) + 1);
      });

      setProjects(projData.map((p: any) => ({
        ...p,
        ownerEmail: emailMap.get(p.user_id) || '—',
        views: countMap.get(p.id)?.views || 0,
        clicks: countMap.get(p.id)?.clicks || 0,
        orders: (countMap.get(p.id)?.orders || 0) + (orderCountMap.get(p.id) || 0),
      })));
      setLoading(false);
    };
    load();
  }, []);

  const filtered = projects.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.ownerEmail || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <h1 className="text-2xl font-bold text-foreground mb-6">Projects</h1>

      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search by name or owner..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> Views</span>
              </TableHead>
              <TableHead>
                <span className="flex items-center gap-1"><MousePointer className="w-3.5 h-3.5" /> Clicks</span>
              </TableHead>
              <TableHead>
                <span className="flex items-center gap-1"><ShoppingCart className="w-3.5 h-3.5" /> Orders</span>
              </TableHead>
              <TableHead>Created</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">No projects found</TableCell></TableRow>
            ) : (
              filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {p.image_url && (
                        <img src={p.image_url} alt="" className="w-10 h-10 rounded-lg object-cover" />
                      )}
                      <div>
                        <p className="font-medium text-foreground">{p.name}</p>
                        <p className="text-xs text-muted-foreground truncate max-w-[200px]">{p.description}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{p.ownerEmail}</TableCell>
                  <TableCell>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      p.status === 'published'
                        ? 'bg-green-500/10 text-green-600'
                        : 'bg-muted text-muted-foreground'
                    }`}>
                      {p.status}
                    </span>
                  </TableCell>
                  <TableCell className="font-medium">{p.views}</TableCell>
                  <TableCell className="font-medium">{p.clicks}</TableCell>
                  <TableCell className="font-medium">{p.orders}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(p.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <Link
                      to={`/project/${p.id}`}
                      className="inline-flex items-center gap-1 text-primary text-xs font-medium hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" /> View
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
