import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, ExternalLink, Eye, MousePointer, ShoppingCart, Info, DollarSign, LayoutGrid, Loader2, CalendarIcon, Filter, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { format, endOfDay } from 'date-fns';
import CostBreakdownDialog from '@/components/admin/CostBreakdownDialog';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminPagination from '@/components/admin/AdminPagination';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { VideoAdPlayer } from '@/components/VideoAdPlayer';
import { AdPreviewMockup } from '@/components/AdPreviewMockup';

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
  generation_flow: string | null;
  style_seed: any;
  generated_images: any;
  sections: any;
  slug: string | null;
  ownerEmail?: string;
  views: number;
  clicks: number;
  orders: number;
  cost: number;
  failureReason?: string;
  failureDate?: string;
}

function normalizeUrl(url: string) {
  if (!url) return '';
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function pickProductUrl(intake: any) {
  return intake?.productUrl || intake?.productURL || intake?.product_link || intake?.productLink || intake?.link || intake?.url || '';
}

function IntakeInfoRow({ label, value, alwaysShow = false, link }: { label: string; value?: string | null; alwaysShow?: boolean; link?: string }) {
  if (!value && !alwaysShow) return null;
  const resolvedLink = value && link ? normalizeUrl(link) : '';
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {value ? (
        resolvedLink ? (
          <a href={resolvedLink} target="_blank" rel="noopener noreferrer" className="text-sm break-all text-primary hover:underline inline-flex items-center gap-1">
            {value} <ExternalLink className="w-3 h-3 shrink-0" />
          </a>
        ) : (
          <span className="text-sm break-all text-foreground">{value}</span>
        )
      ) : (
        <span className="text-sm text-muted-foreground italic">Not provided</span>
      )}
    </div>
  );
}

function ProjectDetailsDialog({ project, open, onClose }: { project: ProjectRow | null; open: boolean; onClose: () => void }) {
  if (!project) return null;
  const intake = project.text_content?.intake_inputs || {};
  const productUrl = pickProductUrl(intake);
  const resolvedProductUrl = productUrl ? normalizeUrl(productUrl) : '';
  const isAd = project.generation_flow === 'ad_image';
  const isVideo = project.generation_flow === 'video_ad' || project.generation_flow === 'veo_video_ad' || project.generation_flow === 'hg_video_ad' || project.generation_flow === 'ugc_v2_ad' || project.generation_flow === 'ugc_v3_ad';
  const adSize = project.style_seed?.imageSize || intake?.imageSize;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isAd ? 'Ad Image Inputs' : 'Project Inputs'}</DialogTitle>
          <DialogDescription>{project.name}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div className="flex items-center gap-2">
            {isAd ? (
              <>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/10 text-purple-600">Ad Image</span>
                {adSize && <span className="text-xs text-muted-foreground">Size: {adSize}</span>}
                <span className="text-xs text-muted-foreground">• 3 credits</span>
              </>
            ) : isVideo ? (
              <>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-600">Video Ad</span>
                {intake?.videoType && <span className="text-xs text-muted-foreground">Type: {intake.videoType}</span>}
                {intake?.videoLength && <span className="text-xs text-muted-foreground">• {intake.videoLength}s</span>}
                {intake?.videoSize && <span className="text-xs text-muted-foreground">• {intake.videoSize}</span>}
                <span className="text-xs text-muted-foreground">• {intake?.videoLength >= 30 ? 20 : intake?.videoLength >= 20 ? 15 : 10} credits</span>
              </>
            ) : (
              <>
                {(() => {
                  const t = getProjectType(project.generation_flow);
                  return <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${t.style}`}>{t.label}</span>;
                })()}
                <span className="text-xs text-muted-foreground">• {getCreditCost(project.generation_flow, intake)} credits</span>
              </>
            )}
          </div>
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
          {project.status === 'failed' && (
            <div className="border-t border-border pt-3 space-y-1">
              <span className="text-xs font-semibold text-destructive uppercase tracking-wide">Failure Details</span>
              <p className="text-sm text-destructive">{project.failureReason || 'No failure details recorded'}</p>
              {project.failureDate && (
                <p className="text-xs text-muted-foreground">Failed at: {new Date(project.failureDate).toLocaleString()}</p>
              )}
            </div>
          )}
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
            {isAd && adSize && (
              <IntakeInfoRow label="Image Size" value={adSize} alwaysShow />
            )}
            {isVideo && (
              <>
                <IntakeInfoRow label="Video Type" value={intake.videoType} alwaysShow />
                <IntakeInfoRow label="Video Size" value={intake.videoSize} alwaysShow />
                <IntakeInfoRow label="Video Length" value={intake.videoLength ? `${intake.videoLength}s` : undefined} alwaysShow />
                <IntakeInfoRow label="Presenter" value={intake.presenterGender} alwaysShow />
                <IntakeInfoRow label="Age Range" value={intake.ageRange} alwaysShow />
                <IntakeInfoRow label="Dialect" value={intake.dialect} />
              </>
            )}
          </div>
          {resolvedProductUrl && (
            <a href={resolvedProductUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-primary text-sm font-medium hover:underline">
              <ExternalLink className="w-3.5 h-3.5" /> Open Product URL
            </a>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Project Preview Dialog ---------- */
function ProjectPreviewDialog({ project, open, onClose }: { project: ProjectRow | null; open: boolean; onClose: () => void }) {
  if (!project) return null;

  const isVideo = ['video_ad', 'veo_video_ad', 'hg_video_ad', 'ugc_v2_ad', 'ugc_v3_ad'].includes(project.generation_flow || '');
  const isAd = project.generation_flow === 'ad_image';
  const isLP = !isVideo && !isAd;

  const images: string[] = Array.isArray(project.generated_images) ? project.generated_images.map((img: any) => typeof img === 'string' ? img : img?.url || img?.imageUrl || '') .filter(Boolean) : [];

  // Video URL
  const videoUrl = isVideo ? (() => {
    if (project.text_content?.merged_video_url) return project.text_content.merged_video_url;
    if (project.text_content?.final_video_url) return project.text_content.final_video_url;
    if (Array.isArray(project.generated_images)) {
      const withVideo = project.generated_images.find((s: any) => s?.videoUrl);
      if (withVideo) return withVideo.videoUrl;
    }
    return '';
  })() : '';

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-0">
        <DialogHeader className="p-6 pb-2">
          <DialogTitle className="flex items-center gap-2">
            {project.name}
            {(() => {
              const t = getProjectType(project.generation_flow);
              return <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${t.style}`}>{t.label}</span>;
            })()}
          </DialogTitle>
          <DialogDescription>
            {project.ownerEmail} • {new Date(project.created_at).toLocaleDateString()}
          </DialogDescription>
        </DialogHeader>
        <div className="px-6 pb-6">
          {isLP && images.length > 0 && (
            <div className="flex flex-col items-center gap-0">
              {images.map((url, i) => (
                <img key={i} src={url} alt={`Block ${i + 1}`} className="w-full max-w-[400px] object-contain" />
              ))}
            </div>
          )}
          {isVideo && videoUrl && (
            <div className="flex justify-center">
              <video src={videoUrl} controls className="w-full max-w-[500px] rounded-lg" />
            </div>
          )}
          {isAd && images.length > 0 && (
            <div className="flex justify-center">
              <img src={images[0]} alt="Ad" className="max-w-full max-h-[60vh] rounded-lg object-contain" />
            </div>
          )}
          {!isLP && !isVideo && !isAd && images.length === 0 && !videoUrl && (
            <p className="text-center text-muted-foreground py-8">No preview available</p>
          )}
          {isLP && images.length === 0 && (
            <p className="text-center text-muted-foreground py-8">No images generated yet</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const STATUS_STYLES: Record<string, string> = {
  published: 'bg-emerald-500/10 text-emerald-600',
  done: 'bg-emerald-500/10 text-emerald-600',
  ready: 'bg-blue-500/10 text-blue-600',
  generating: 'bg-amber-500/10 text-amber-600',
  pending_payment: 'bg-orange-500/10 text-orange-600',
  failed: 'bg-destructive/10 text-destructive',
};

const TYPE_STYLES: Record<string, { label: string; style: string }> = {
  ad_image: { label: 'Ad Image', style: 'bg-purple-500/10 text-purple-600' },
  video_ad: { label: 'Video Ad', style: 'bg-rose-500/10 text-rose-600' },
  hg_video_ad: { label: 'HG Video Ad', style: 'bg-amber-500/10 text-amber-600' },
  veo_video_ad: { label: 'VEO', style: 'bg-teal-500/10 text-teal-600' },
  ugc_v2_ad: { label: 'UGC V2', style: 'bg-blue-500/10 text-blue-600' },
  ugc_v3_ad: { label: 'UGC V3', style: 'bg-violet-500/10 text-violet-600' },
  test_lp: { label: 'Landing Page', style: 'bg-emerald-500/10 text-emerald-600' },
  subscribe: { label: 'Landing Page', style: 'bg-emerald-500/10 text-emerald-600' },
  watermark: { label: 'Landing Page', style: 'bg-emerald-500/10 text-emerald-600' },
};

const TYPE_FILTER_OPTIONS = [
  { value: 'all', label: 'All Types' },
  { value: 'landing_page', label: 'Landing Page' },
  { value: 'ad_image', label: 'Ad Image' },
  { value: 'video_ad', label: 'Video Ad' },
  { value: 'hg_video_ad', label: 'HG Video Ad' },
  { value: 'veo_video_ad', label: 'VEO' },
  { value: 'ugc_v2_ad', label: 'UGC V2' },
  { value: 'ugc_v3_ad', label: 'UGC V3' },
];

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All Status' },
  { value: 'published', label: 'Published' },
  { value: 'ready', label: 'Ready' },
  { value: 'done', label: 'Done' },
  { value: 'generating', label: 'Generating' },
  { value: 'pending_payment', label: 'Pending Payment' },
  { value: 'failed', label: 'Failed' },
];

const LP_FLOWS = [null, '', 'test_lp', 'subscribe', 'watermark'];

function getProjectType(flow: string | null) {
  if (flow && TYPE_STYLES[flow]) return TYPE_STYLES[flow];
  return { label: 'Landing Page', style: 'bg-emerald-500/10 text-emerald-600' };
}

function getCreditCost(flow: string | null, intake?: any) {
  if (flow === 'ad_image') return 3;
  if (flow === 'video_ad' || flow === 'veo_video_ad' || flow === 'hg_video_ad') return intake?.videoLength >= 45 ? 40 : intake?.videoLength >= 30 ? 30 : 15;
  const lpType = intake?.lpType;
  if (lpType === 'detailed') return 8;
  if (lpType === 'advanced') return 10;
  return 5;
}

const PAGE_SIZE = 25;

export default function AdminProjects() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState<ProjectRow | null>(null);
  const [previewProject, setPreviewProject] = useState<ProjectRow | null>(null);
  const [costProject, setCostProject] = useState<{ id: string; name: string } | null>(null);

  // Filters
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState<Date | undefined>();
  const [dateTo, setDateTo] = useState<Date | undefined>();

  const hasFilters = typeFilter !== 'all' || statusFilter !== 'all' || !!dateFrom || !!dateTo;

  const buildQuery = useCallback((base: any, matchingUserIds?: string[]) => {
    // Search: if we have matching user IDs from email search, filter by those + name
    if (search && matchingUserIds && matchingUserIds.length > 0) {
      // Match by name OR by user_id in matching emails
      base = base.or(`name.ilike.%${search}%,user_id.in.(${matchingUserIds.join(',')})`);
    } else if (search) {
      base = base.ilike('name', `%${search}%`);
    }

    // Type filter
    if (typeFilter !== 'all') {
      if (typeFilter === 'landing_page') {
        base = base.or('generation_flow.is.null,generation_flow.eq.,generation_flow.eq.test_lp,generation_flow.eq.subscribe,generation_flow.eq.watermark');
      } else {
        base = base.eq('generation_flow', typeFilter);
      }
    }

    // Status filter
    if (statusFilter !== 'all') {
      base = base.eq('status', statusFilter);
    }

    // Date filters
    if (dateFrom) base = base.gte('created_at', dateFrom.toISOString());
    if (dateTo) base = base.lte('created_at', endOfDay(dateTo).toISOString());

    return base;
  }, [search, typeFilter, statusFilter, dateFrom, dateTo]);

  const load = useCallback(async () => {
    setLoading(true);

    // If searching, first find matching user IDs by email
    let matchingUserIds: string[] | undefined;
    if (search) {
      const { data: matchedProfiles } = await supabase
        .from('profiles')
        .select('id')
        .ilike('email', `%${search}%`);
      if (matchedProfiles && matchedProfiles.length > 0) {
        matchingUserIds = matchedProfiles.map(p => p.id);
      }
    }

    // Count
    let countQuery = supabase.from('projects').select('id', { count: 'exact', head: true });
    countQuery = buildQuery(countQuery, matchingUserIds);
    const { count } = await countQuery;
    setTotalCount(count || 0);

    // Paginated data
    const from = (page - 1) * PAGE_SIZE;
    let query = supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    query = buildQuery(query, matchingUserIds);

    const { data: projData } = await query;
    if (!projData) { setLoading(false); return; }

    // Fetch profiles for emails
    const userIds = [...new Set(projData.map((p: any) => p.user_id))];
    const { data: profiles } = await supabase.from('profiles').select('id, email').in('id', userIds);
    const emailMap = new Map((profiles || []).map((p: any) => [p.id, p.email]));

    // Fetch analytics, orders, costs, and failures for this page's projects
    const projectIds = projData.map((p: any) => p.id);
    const failedProjectIds = projData.filter((p: any) => p.status === 'failed').map((p: any) => p.id);

    const [{ data: analytics }, { data: orderData }, { data: costData }, { data: failureData }] = await Promise.all([
      supabase.from('analytics_events').select('project_id, event_type').in('project_id', projectIds),
      supabase.from('orders').select('project_id').in('project_id', projectIds),
      supabase.rpc('get_project_costs', { p_project_ids: projectIds }),
      failedProjectIds.length > 0
        ? supabase.from('generation_failures').select('project_id, error_summary, created_at').in('project_id', failedProjectIds).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    const countMap = new Map<string, { views: number; clicks: number; orders: number }>();
    (analytics || []).forEach((e: any) => {
      if (!countMap.has(e.project_id)) countMap.set(e.project_id, { views: 0, clicks: 0, orders: 0 });
      const c = countMap.get(e.project_id)!;
      if (e.event_type === 'view') c.views++;
      else if (e.event_type === 'click') c.clicks++;
      else if (e.event_type === 'order') c.orders++;
    });

    const orderCountMap = new Map<string, number>();
    (orderData || []).forEach((o: any) => {
      orderCountMap.set(o.project_id, (orderCountMap.get(o.project_id) || 0) + 1);
    });

    const costMap = new Map<string, number>();
    (costData || []).forEach((c: any) => { costMap.set(c.project_id, Number(c.total_cost) || 0); });

    const failureMap = new Map<string, { reason: string; date: string }>();
    (failureData || []).forEach((f: any) => {
      if (!failureMap.has(f.project_id)) {
        failureMap.set(f.project_id, { reason: f.error_summary, date: f.created_at });
      }
    });

    setProjects(projData.map((p: any) => {
      const failure = failureMap.get(p.id);
      return {
        ...p,
        ownerEmail: emailMap.get(p.user_id) || '—',
        views: countMap.get(p.id)?.views || 0,
        clicks: countMap.get(p.id)?.clicks || 0,
        orders: (countMap.get(p.id)?.orders || 0) + (orderCountMap.get(p.id) || 0),
        cost: costMap.get(p.id) || 0,
        failureReason: failure?.reason,
        failureDate: failure?.date,
      };
    }));
    setLoading(false);
  }, [page, search, buildQuery]);

  useEffect(() => { load(); }, [page]);

  useEffect(() => {
    setPage(1);
    const timeout = setTimeout(() => load(), 300);
    return () => clearTimeout(timeout);
  }, [search, typeFilter, statusFilter, dateFrom, dateTo]);

  const clearFilters = () => {
    setTypeFilter('all');
    setStatusFilter('all');
    setDateFrom(undefined);
    setDateTo(undefined);
  };

  return (
    <div>
      <AdminPageHeader
        title="Projects"
        description="All generated projects"
        icon={<LayoutGrid className="w-5 h-5 text-primary" />}
        onRefresh={load}
        refreshing={loading}
        count={totalCount}
      />

      {/* Search + Filters */}
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div className="relative max-w-sm flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPE_FILTER_OPTIONS.map(o => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTER_OPTIONS.map(o => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5 h-10 text-sm font-normal">
              <CalendarIcon className="w-3.5 h-3.5" />
              {dateFrom ? format(dateFrom, 'MMM d') : 'From'}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={dateFrom} onSelect={setDateFrom} initialFocus />
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5 h-10 text-sm font-normal">
              <CalendarIcon className="w-3.5 h-3.5" />
              {dateTo ? format(dateTo, 'MMM d') : 'To'}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={dateTo} onSelect={setDateTo} initialFocus />
          </PopoverContent>
        </Popover>

        {hasFilters && (
          <Button variant="ghost" size="sm" className="h-10 gap-1 text-muted-foreground" onClick={clearFilters}>
            <X className="w-3.5 h-3.5" /> Clear
          </Button>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="text-xs">Product</TableHead>
               <TableHead className="text-xs">Type</TableHead>
                <TableHead className="text-xs">Owner</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs"><span className="flex items-center gap-1"><Eye className="w-3 h-3" /> Views</span></TableHead>
                <TableHead className="text-xs"><span className="flex items-center gap-1"><MousePointer className="w-3 h-3" /> Clicks</span></TableHead>
                <TableHead className="text-xs"><span className="flex items-center gap-1"><ShoppingCart className="w-3 h-3" /> Orders</span></TableHead>
                <TableHead className="text-xs"><span className="flex items-center gap-1"><DollarSign className="w-3 h-3" /> Cost</span></TableHead>
               <TableHead className="text-xs">Credits</TableHead>
                <TableHead className="text-xs">Created</TableHead>
                <TableHead className="text-xs"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center py-12">
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground mx-auto" />
                  </TableCell>
                </TableRow>
              ) : projects.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center text-muted-foreground py-12 text-sm">No projects found</TableCell>
                </TableRow>
              ) : (
                projects.map((p) => (
                  <TableRow key={p.id} className="hover:bg-muted/20">
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        {p.image_url && (
                          <img src={p.image_url} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-sm text-foreground truncate max-w-[180px]">{p.name}</p>
                          <p className="text-xs text-muted-foreground truncate max-w-[180px]">{p.description}</p>
                        </div>
                      </div>
                    </TableCell>
                   <TableCell>
                     {(() => {
                       const t = getProjectType(p.generation_flow);
                       return (
                         <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${t.style}`}>
                           {t.label}
                         </span>
                       );
                     })()}
                   </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{p.ownerEmail}</TableCell>
                    <TableCell>
                      <div>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_STYLES[p.status] || 'bg-muted text-muted-foreground'}`}>
                          {p.status}
                        </span>
                        {p.status === 'failed' && p.failureReason && (
                          <p className="text-[11px] text-destructive mt-1 max-w-[200px] truncate" title={p.failureReason}>
                            {p.failureReason}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium text-sm">{p.views}</TableCell>
                    <TableCell className="font-medium text-sm">{p.clicks}</TableCell>
                    <TableCell className="font-medium text-sm">{p.orders}</TableCell>
                    <TableCell className="text-sm">
                      {p.cost > 0 ? (
                        <button
                          onClick={() => setCostProject({ id: p.id, name: p.name })}
                          className="text-primary hover:underline cursor-pointer font-medium"
                        >
                          ${p.cost.toFixed(3)}
                        </button>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                   <TableCell className="text-sm font-medium">
                     {getCreditCost(p.generation_flow, p.text_content?.intake_inputs)}
                   </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(p.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setSelectedProject(p)}
                          className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                          title="View inputs"
                        >
                          <Info className="w-3.5 h-3.5 text-muted-foreground" />
                        </button>
                        <button
                          onClick={() => setPreviewProject(p)}
                          className="p-1.5 rounded-lg hover:bg-primary/10 transition-colors"
                          title="View project"
                        >
                          <Eye className="w-3.5 h-3.5 text-primary" />
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <AdminPagination
          page={page}
          pageSize={PAGE_SIZE}
          total={totalCount}
          onPageChange={setPage}
        />
      </div>

      <ProjectDetailsDialog
        project={selectedProject}
        open={!!selectedProject}
        onClose={() => setSelectedProject(null)}
      />

      <ProjectPreviewDialog
        project={previewProject}
        open={!!previewProject}
        onClose={() => setPreviewProject(null)}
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
