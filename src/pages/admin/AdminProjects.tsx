import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, ExternalLink, Eye, MousePointer, ShoppingCart, Info, DollarSign } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import CostBreakdownDialog from '@/components/admin/CostBreakdownDialog';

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
  price: string;
  currency: string;
  brand_color: string | null;
  text_content: any;
  ownerEmail?: string;
  views: number;
  clicks: number;
  orders: number;
  cost: number;
}

function normalizeUrl(url: string) {
  if (!url) return '';
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function pickProductUrl(intake: any) {
  return (
    intake?.productUrl ||
    intake?.productURL ||
    intake?.product_link ||
    intake?.productLink ||
    intake?.link ||
    intake?.url ||
    ''
  );
}

function IntakeInfoRow({
  label,
  value,
  alwaysShow = false,
  link,
}: {
  label: string;
  value?: string | null;
  alwaysShow?: boolean;
  link?: string;
}) {
  if (!value && !alwaysShow) return null;

  const resolvedLink = value && link ? normalizeUrl(link) : '';

  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {value ? (
        resolvedLink ? (
          <a
            href={resolvedLink}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm break-all text-primary hover:underline inline-flex items-center gap-1"
          >
            {value}
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>
        ) : (
          <span className="text-sm break-all text-foreground">{value}</span>
        )
      ) : (
        <span className="text-sm break-all text-muted-foreground italic">Not provided</span>
      )}
    </div>
  );
}

function ProjectDetailsDialog({ project, open, onClose }: { project: ProjectRow | null; open: boolean; onClose: () => void }) {
  if (!project) return null;

  const intake = project.text_content?.intake_inputs || {};
  const productUrl = pickProductUrl(intake);
  const resolvedProductUrl = productUrl ? normalizeUrl(productUrl) : '';

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Project Inputs</DialogTitle>
          <DialogDescription>{project.name}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {/* Product image */}
          {project.image_url && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Product Image</span>
              <img src={project.image_url} alt="" className="w-full max-w-[200px] rounded-lg object-cover border border-border" />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <IntakeInfoRow label="Product Name" value={project.name} alwaysShow />
            <IntakeInfoRow label="Owner" value={project.ownerEmail} alwaysShow />
            <IntakeInfoRow label="Price" value={project.price ? `${project.price} ${project.currency}` : undefined} alwaysShow />
            <IntakeInfoRow label="Target Country" value={project.target_country} alwaysShow />
            <IntakeInfoRow label="Language" value={project.language} alwaysShow />
            <IntakeInfoRow label="Brand Color" value={project.brand_color || undefined} alwaysShow />
          </div>

          {project.brand_color && (
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md border border-border" style={{ backgroundColor: project.brand_color }} />
              <span className="text-xs text-muted-foreground">{project.brand_color}</span>
            </div>
          )}

          <IntakeInfoRow label="Description" value={project.description} alwaysShow />
          <IntakeInfoRow label="Product URL" value={productUrl || undefined} link={productUrl || undefined} alwaysShow />

          {/* Advanced fields */}
          <div className="border-t border-border pt-3 space-y-3">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Advanced Inputs</span>
            <div className="grid grid-cols-2 gap-3">
              <IntakeInfoRow label="LP Type" value={intake.lpType} alwaysShow />
              <IntakeInfoRow label="Compare-to Price" value={intake.compareToPrice} alwaysShow />
            </div>
            <IntakeInfoRow label="Offer" value={intake.offer} alwaysShow />
            <IntakeInfoRow label="Delivery" value={intake.delivery} alwaysShow />
            <IntakeInfoRow label="Variants" value={intake.variants} alwaysShow />
            <IntakeInfoRow label="Special Request" value={intake.specialRequest} alwaysShow />
          </div>

          {/* Product URL as link */}
          {resolvedProductUrl && (
            <a
              href={resolvedProductUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-primary text-sm font-medium hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Open Product URL
            </a>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminProjects() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState<ProjectRow | null>(null);
  const [costProject, setCostProject] = useState<{ id: string; name: string } | null>(null);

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

      // Fetch generation costs
      const { data: costData } = await supabase
        .from('generation_costs')
        .select('project_id, input_tokens, output_tokens, model, call_type, cost_usd')
        .in('project_id', projectIds);

      // Per-image pricing for image generation models
      const costMap = new Map<string, number>();
      (costData || []).forEach((c: any) => {
        let callCost: number;
        if (c.cost_usd !== null && c.cost_usd !== undefined) {
          // Exact cost recorded at generation time
          callCost = c.cost_usd;
        } else if (c.model === 'google/gemini-3.1-flash-image-preview') {
          const tokenCost = ((c.input_tokens || 0) / 1_000_000) * 0.10 + ((c.output_tokens || 0) / 1_000_000) * 0.40;
          callCost = tokenCost + 0.0315;
        } else if (c.model === 'google/gemini-3-pro-image-preview') {
          const tokenCost = ((c.input_tokens || 0) / 1_000_000) * 1.25 + ((c.output_tokens || 0) / 1_000_000) * 5.00;
          callCost = tokenCost + 0.0315;
        } else if (c.model === 'firecrawl/v1-scrape') {
          callCost = 0.0063;
        } else {
          // Text models
          callCost = ((c.input_tokens || 0) / 1_000_000) * 0.15 + ((c.output_tokens || 0) / 1_000_000) * 0.60;
        }
        costMap.set(c.project_id, (costMap.get(c.project_id) || 0) + callCost);
      });

      setProjects(projData.map((p: any) => ({
        ...p,
        ownerEmail: emailMap.get(p.user_id) || '—',
        views: countMap.get(p.id)?.views || 0,
        clicks: countMap.get(p.id)?.clicks || 0,
        orders: (countMap.get(p.id)?.orders || 0) + (orderCountMap.get(p.id) || 0),
        cost: costMap.get(p.id) || 0,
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
              <TableHead>
                <span className="flex items-center gap-1"><DollarSign className="w-3.5 h-3.5" /> Cost</span>
              </TableHead>
              <TableHead>Created</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">No projects found</TableCell></TableRow>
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
                  <TableCell className="text-sm font-medium">
                    {p.cost > 0 ? (
                      <button
                        onClick={() => setCostProject({ id: p.id, name: p.name })}
                        className="text-primary hover:underline cursor-pointer"
                        title="View cost breakdown"
                      >
                        ${p.cost.toFixed(3)}
                      </button>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(p.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setSelectedProject(p)}
                        className="inline-flex items-center gap-1 text-muted-foreground text-xs font-medium hover:text-foreground transition-colors"
                        title="View inputs"
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        to={`/project/${p.id}`}
                        className="inline-flex items-center gap-1 text-primary text-xs font-medium hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" /> View
                      </Link>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ProjectDetailsDialog
        project={selectedProject}
        open={!!selectedProject}
        onClose={() => setSelectedProject(null)}
      />

      <CostBreakdownDialog
        projectId={costProject?.id || null}
        projectName={costProject?.name || ''}
        open={!!costProject}
        onClose={() => setCostProject(null)}
      />
    </div>
  );
}
