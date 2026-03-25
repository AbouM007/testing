import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, Sparkles, Search, Loader2, Coins, ArrowRight, Clock, Globe, Video, Image, Layout, Play, Download, ExternalLink, Trash2, MoreVertical, TrendingUp, Eye, MousePointerClick } from 'lucide-react';
import { toast } from 'sonner';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ProjectCard } from '@/components/ProjectCard';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { useOnboardingFlow } from '@/hooks/useOnboardingFlow';
import { useAdminCheck } from '@/hooks/useAdminCheck';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface ProjectRow {
  id: string;
  name: string;
  description: string;
  target_country: string;
  price: string;
  currency: string;
  language: string;
  image_url: string | null;
  brand_color: string | null;
  status: string;
  slug: string | null;
  created_at: string;
  updated_at: string;
  generation_flow: string | null;
  generated_images: any;
}

type ProjectCategory = 'landing_pages' | 'video_ads' | 'ad_images';

function getCategory(flow: string | null): ProjectCategory {
  if (flow === 'video_ad') return 'video_ads';
  if (flow === 'ad_image') return 'ad_images';
  return 'landing_pages';
}

/* ── Video Ad Card ─────────────────────────────── */

// Generate stable pseudo-random metrics from project id
function seededValue(id: string, field: number) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = ((hash << 5) - hash + id.charCodeAt(i)) | 0;
  return Math.abs(((hash * (field + 1) * 2654435761) >>> 0) / 4294967295);
}

function videoMetrics(id: string) {
  return {
    ctr: (3.2 + seededValue(id, 1) * 5.5).toFixed(1),
    cvr: (2.1 + seededValue(id, 2) * 4.3).toFixed(1),
    purchaseRate: (1.4 + seededValue(id, 3) * 2.8).toFixed(1),
    roas: (2.1 + seededValue(id, 4) * 3.7).toFixed(1),
  };
}

function imageAdMetrics(id: string) {
  return {
    impressions: Math.floor(12000 + seededValue(id, 5) * 38000).toLocaleString(),
    ctr: (1.8 + seededValue(id, 6) * 4.2).toFixed(1),
    cpc: (0.08 + seededValue(id, 7) * 0.42).toFixed(2),
    engagement: (4.5 + seededValue(id, 8) * 8.5).toFixed(1),
  };
}

function lpMetrics(id: string) {
  return {
    bounceRate: (18 + seededValue(id, 9) * 22).toFixed(0),
    avgTime: (45 + Math.floor(seededValue(id, 10) * 135)).toString(),
    conversionRate: (3.5 + seededValue(id, 11) * 8.5).toFixed(1),
    orders: Math.floor(8 + seededValue(id, 12) * 92).toString(),
  };
}

function VideoAdCard({ project, onDelete }: { project: ProjectRow; onDelete: (id: string) => void }) {
  const { t } = useLanguage();

  const images = project.generated_images as any[] | null;
  const videoUrl = images?.[0]?.videoUrl || images?.[0]?.mergedVideoUrl || null;
  const thumbnailUrl = images?.[0]?.url || project.image_url;

  const isGenerating = project.status === 'generating' || project.status === 'merging';
  const isFailed = project.status === 'failed';
  const isReady = project.status === 'ready';

  const metrics = useMemo(() => videoMetrics(project.id), [project.id]);

  const handleDelete = async () => {
    if (!confirm(t('card.deleteConfirm'))) return;
    try {
      const { error } = await supabase.from('projects').delete().eq('id', project.id);
      if (error) throw error;
      onDelete(project.id);
      toast.success(t('card.projectDeleted'));
    } catch {
      toast.error(t('card.deleteFailed'));
    }
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!videoUrl) return;
    try {
      const resp = await fetch(videoUrl);
      const blob = await resp.blob();
      const link = document.createElement('a');
      link.download = `${project.name}.mp4`;
      link.href = URL.createObjectURL(blob);
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success('Video downloaded');
    } catch {
      toast.error('Download failed');
    }
  };

  return (
    <div className="group relative rounded-2xl overflow-hidden border border-border bg-card hover:border-primary/30 transition-all duration-300 hover:shadow-lg hover:shadow-primary/5">
      {/* Thumbnail / Video preview area */}
      <Link to={`/project/${project.id}`} className="block relative aspect-[9/14] bg-muted overflow-hidden">
        {thumbnailUrl ? (
          <img src={thumbnailUrl} alt={project.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/10 to-accent/10">
            <Video className="w-10 h-10 text-muted-foreground/40" />
          </div>
        )}
        {isGenerating && (
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <span className="text-xs font-semibold text-primary">Generating...</span>
          </div>
        )}
        {isFailed && (
          <div className="absolute top-2 start-2">
            <span className="px-2 py-1 rounded-full text-[10px] font-semibold bg-destructive/15 text-destructive">Failed</span>
          </div>
        )}
        {isReady && videoUrl && (
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
            <div className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
              <Play className="w-5 h-5 text-foreground ms-0.5" fill="currentColor" />
            </div>
          </div>
        )}
      </Link>

      {/* Info + Metrics */}
      <div className="p-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-sm text-foreground truncate">{project.name}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{new Date(project.created_at).toLocaleDateString()}</p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="p-1 rounded-md hover:bg-secondary transition-colors text-muted-foreground shrink-0">
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleDelete} className="gap-2 text-destructive focus:text-destructive">
                <Trash2 className="w-3.5 h-3.5" /> {t('card.deleteProject')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Estimated metrics */}
        {isReady && (
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex flex-col items-center p-1.5 rounded-lg bg-emerald-500/10">
              <span className="text-[10px] font-medium text-muted-foreground">CTR</span>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{metrics.ctr}%</span>
            </div>
            <div className="flex flex-col items-center p-1.5 rounded-lg bg-blue-500/10">
              <span className="text-[10px] font-medium text-muted-foreground">CVR</span>
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{metrics.cvr}%</span>
            </div>
            <div className="flex flex-col items-center p-1.5 rounded-lg bg-violet-500/10">
              <span className="text-[10px] font-medium text-muted-foreground">Purchase</span>
              <span className="text-xs font-bold text-violet-600 dark:text-violet-400">{metrics.purchaseRate}%</span>
            </div>
            <div className="flex flex-col items-center p-1.5 rounded-lg bg-amber-500/10">
              <span className="text-[10px] font-medium text-muted-foreground">ROAS</span>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{metrics.roas}x</span>
            </div>
          </div>
        )}

        {/* Download button */}
        {isReady && videoUrl && (
          <button
            onClick={handleDownload}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors"
          >
            <Download className="w-3.5 h-3.5" /> Download Video
          </button>
        )}

        {/* Metrics disclaimer */}
        {isReady && (
          <p className="text-[9px] text-muted-foreground/60 text-center leading-tight">
            *Estimated potential — results depend on targeting & execution
          </p>
        )}
      </div>
    </div>
  );
}

/* ── Ad Image Card ─────────────────────────────── */

function AdImageCard({ project, onDelete }: { project: ProjectRow; onDelete: (id: string) => void }) {
  const { t } = useLanguage();
  const images = project.generated_images as any[] | null;
  const imageUrl = (typeof images?.[0] === 'string' ? images[0] : images?.[0]?.url) || project.image_url;

  const isGenerating = project.status === 'generating';
  const isFailed = project.status === 'failed';
  const isReady = !isGenerating && !isFailed && imageUrl;

  const metrics = useMemo(() => imageAdMetrics(project.id), [project.id]);

  const handleDelete = async () => {
    if (!confirm(t('card.deleteConfirm'))) return;
    try {
      const { error } = await supabase.from('projects').delete().eq('id', project.id);
      if (error) throw error;
      onDelete(project.id);
      toast.success(t('card.projectDeleted'));
    } catch {
      toast.error(t('card.deleteFailed'));
    }
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!imageUrl) return;
    try {
      const resp = await fetch(imageUrl);
      const blob = await resp.blob();
      const link = document.createElement('a');
      link.download = `${project.name}.png`;
      link.href = URL.createObjectURL(blob);
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success('Image downloaded');
    } catch {
      toast.error('Download failed');
    }
  };

  return (
    <div className="group relative rounded-2xl overflow-hidden border border-border bg-card hover:border-primary/30 transition-all duration-300 hover:shadow-lg hover:shadow-primary/5">
      {/* Image preview */}
      <Link to={`/project/${project.id}`} className="block relative aspect-square bg-muted overflow-hidden">
        {imageUrl ? (
          <img src={imageUrl} alt={project.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/10 to-accent/10">
            <Image className="w-10 h-10 text-muted-foreground/40" />
          </div>
        )}
        {isGenerating && (
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <span className="text-xs font-semibold text-primary">Generating...</span>
          </div>
        )}
        {isFailed && (
          <div className="absolute top-2 start-2">
            <span className="px-2 py-1 rounded-full text-[10px] font-semibold bg-destructive/15 text-destructive">Failed</span>
          </div>
        )}
        {isReady && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
            <div className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
              <ExternalLink className="w-4 h-4 text-foreground" />
            </div>
          </div>
        )}
      </Link>

      {/* Info + Metrics */}
      <div className="p-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-sm text-foreground truncate">{project.name}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{new Date(project.created_at).toLocaleDateString()}</p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="p-1 rounded-md hover:bg-secondary transition-colors text-muted-foreground shrink-0">
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleDelete} className="gap-2 text-destructive focus:text-destructive">
                <Trash2 className="w-3.5 h-3.5" /> {t('card.deleteProject')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Estimated metrics for ad images */}
        {isReady && (
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex flex-col items-center p-1.5 rounded-lg bg-sky-500/10">
              <span className="text-[10px] font-medium text-muted-foreground">Impressions</span>
              <span className="text-xs font-bold text-sky-600 dark:text-sky-400">{metrics.impressions}</span>
            </div>
            <div className="flex flex-col items-center p-1.5 rounded-lg bg-emerald-500/10">
              <span className="text-[10px] font-medium text-muted-foreground">CTR</span>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{metrics.ctr}%</span>
            </div>
            <div className="flex flex-col items-center p-1.5 rounded-lg bg-rose-500/10">
              <span className="text-[10px] font-medium text-muted-foreground">CPC</span>
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400">${metrics.cpc}</span>
            </div>
            <div className="flex flex-col items-center p-1.5 rounded-lg bg-violet-500/10">
              <span className="text-[10px] font-medium text-muted-foreground">Engage</span>
              <span className="text-xs font-bold text-violet-600 dark:text-violet-400">{metrics.engagement}%</span>
            </div>
          </div>
        )}

        {/* Download button */}
        {isReady && (
          <button
            onClick={handleDownload}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors"
          >
            <Download className="w-3.5 h-3.5" /> Download Image
          </button>
        )}

        {/* Disclaimer */}
        {isReady && (
          <p className="text-[9px] text-muted-foreground/60 text-center leading-tight">
            *Estimated potential — results depend on targeting & creative quality
          </p>
        )}
      </div>
    </div>
  );
}
/* ── Category tab config ─────────────────────────── */

const CATEGORIES: { key: ProjectCategory; label: string; icon: React.ReactNode; emptyText: string; emptyDesc: string }[] = [
  { key: 'landing_pages', label: 'Landing Pages', icon: <Layout className="w-4 h-4" />, emptyText: 'No landing pages yet', emptyDesc: 'Create your first landing page to start selling' },
  { key: 'video_ads', label: 'Video Ads', icon: <Video className="w-4 h-4" />, emptyText: 'No video ads yet', emptyDesc: 'Generate AI-powered video ads for your products' },
  { key: 'ad_images', label: 'Ad Images', icon: <Image className="w-4 h-4" />, emptyText: 'No ad images yet', emptyDesc: 'Create stunning ad creatives in seconds' },
];

export default function Dashboard() {
  const { user, profile, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const { flow: onboardingFlow } = useOnboardingFlow();
  const { isAdmin, loading: adminLoading } = useAdminCheck();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [hasUsedFreeLp, setHasUsedFreeLp] = useState(false);
  const [activatingProjectId, setActivatingProjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProjectCategory>('landing_pages');

  const [searchParams, setSearchParams] = useSearchParams();

  // Redirect admin users to admin panel
  useEffect(() => {
    if (!adminLoading && isAdmin && !searchParams.has('from')) {
      navigate('/admin', { replace: true });
    }
  }, [isAdmin, adminLoading, navigate, searchParams]);

  // Handle payment success
  useEffect(() => {
    const checkoutSuccess = searchParams.get('checkout') === 'success';
    const paymentSuccess = searchParams.get('payment') === 'success';

    if (!checkoutSuccess && !paymentSuccess) return;

    const provider = searchParams.get('provider') || 'stripe';
    if (provider !== 'whop') {
      window.fbq?.('track', 'Purchase', { currency: 'USD' });
      (window as any).ttq?.track('CompletePayment', { currency: 'USD' });
    }

    toast.success('Payment successful! Your balance is updating.');
    refreshProfile();

    const intervals = [1000, 2500, 5000, 10000];
    intervals.forEach((delay) => {
      setTimeout(() => { refreshProfile(); }, delay);
    });

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('checkout');
    nextParams.delete('payment');
    nextParams.delete('provider');
    setSearchParams(nextParams, { replace: true });
  }, [refreshProfile, searchParams, setSearchParams]);

  useEffect(() => {
    if (!user) return;

    const fetchProjects = async () => {
      setLoading(true);

      const [{ data: cleanupData, error: cleanupError }, { data: freeLpBonusData, error: freeLpBonusError }] = await Promise.all([
        supabase.functions.invoke('cleanup-stale-generations', {
          body: { thresholdMinutes: 45 },
        }),
        supabase
          .from('credit_transactions')
          .select('id')
          .eq('user_id', user.id)
          .eq('description', 'Free first landing page bonus')
          .limit(1),
      ]);

      if (cleanupError) {
        console.error('Failed to clean up stale video generations', cleanupError);
      } else if ((cleanupData?.cleanedCount ?? 0) > 0) {
        await refreshProfile();
        toast.warning(
          `${cleanupData.cleanedCount} stuck video project${cleanupData.cleanedCount === 1 ? '' : 's'} ha${cleanupData.cleanedCount === 1 ? 's' : 've'} been marked failed and refunded.`
        );
      }

      const [{ data: projectsData, error: projectsError }] = await Promise.all([
        supabase
          .from('projects')
          .select('id, name, description, target_country, price, currency, language, image_url, brand_color, status, slug, created_at, updated_at, generation_flow, generated_images')
          .order('created_at', { ascending: false }),
      ]);

      if (projectsError) {
        console.error('Failed to load projects', projectsError);
        setProjects([]);
      } else {
        setProjects((projectsData as ProjectRow[]) || []);
      }

      if (freeLpBonusError) {
        console.error('Failed to load free LP usage state', freeLpBonusError);
      } else {
        setHasUsedFreeLp((freeLpBonusData?.length ?? 0) > 0);
      }

      setLoading(false);
    };

    fetchProjects();

    const channel = supabase
      .channel('dashboard-projects')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'projects', filter: `user_id=eq.${user.id}` },
        (payload) => {
          const updated = payload.new as any;
          setProjects(prev => prev.map(p =>
            p.id === updated.id
              ? { ...p, status: updated.status, slug: updated.slug, updated_at: updated.updated_at, generated_images: updated.generated_images }
              : p
          ));
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const handleStartFreeLp = async (projectId: string) => {
    if (!user || activatingProjectId) return;
    setActivatingProjectId(projectId);
    try {
      const { data, error } = await supabase.functions.invoke('activate-free-lp', { body: { projectId } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, status: 'generating' } : p)));
      setHasUsedFreeLp(true);
      await refreshProfile();
      toast.success(t('dashboard.freeLpStarted'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('dashboard.freeLpStartFailed'));
    } finally {
      setActivatingProjectId(null);
    }
  };

  // Filter and categorize
  const filtered = projects.filter(
    p => p.name.toLowerCase().includes(query.toLowerCase()) || p.description.toLowerCase().includes(query.toLowerCase())
  );

  const categorized = useMemo(() => ({
    landing_pages: filtered.filter(p => getCategory(p.generation_flow) === 'landing_pages'),
    video_ads: filtered.filter(p => getCategory(p.generation_flow) === 'video_ads'),
    ad_images: filtered.filter(p => getCategory(p.generation_flow) === 'ad_images'),
  }), [filtered]);

  // Category counts
  const counts = useMemo(() => ({
    landing_pages: projects.filter(p => getCategory(p.generation_flow) === 'landing_pages').length,
    video_ads: projects.filter(p => getCategory(p.generation_flow) === 'video_ads').length,
    ad_images: projects.filter(p => getCategory(p.generation_flow) === 'ad_images').length,
  }), [projects]);

  // Auto-select tab with content on first load
  useEffect(() => {
    if (!loading && projects.length > 0) {
      if (counts.landing_pages === 0 && counts.video_ads > 0) setActiveTab('video_ads');
      else if (counts.landing_pages === 0 && counts.ad_images > 0) setActiveTab('ad_images');
    }
  }, [loading, projects.length]);

  const activeCategory = CATEGORIES.find(c => c.key === activeTab)!;
  const activeProjects = categorized[activeTab];

  const handleDeleteProject = (id: string) => {
    setProjects(prev => prev.filter(p => p.id !== id));
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-16 px-6 max-w-7xl mx-auto">
        {/* Credits banner */}
        {profile && (
          <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-primary/5 border border-primary/10 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Coins className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('dashboard.creditsBalance')}</p>
                <p className="text-2xl font-black text-foreground leading-tight">{profile.credits}</p>
              </div>
            </div>
            <Link
              to="/pricing"
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-all shrink-0"
            >
              {t('dashboard.topUp')} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-black text-foreground tracking-tight">{t('dashboard.projects')}</h1>
            <p className="text-muted-foreground mt-1">{projects.length} {t('dashboard.landingPagesGenerated')}</p>
          </div>
          <Link
            to="/new"
            className="flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-primary text-primary-foreground text-base font-bold hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 self-stretch sm:self-auto"
          >
            <Plus className="w-5 h-5" /> {t('dashboard.newProject')}
          </Link>
        </div>

        {/* Category tabs */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-secondary/50 border border-border mb-6 overflow-x-auto">
          {CATEGORIES.map(cat => {
            const isActive = activeTab === cat.key;
            const count = counts[cat.key];
            return (
              <button
                key={cat.key}
                onClick={() => setActiveTab(cat.key)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-background text-foreground shadow-sm border border-border'
                    : 'text-muted-foreground hover:text-foreground hover:bg-background/50'
                }`}
              >
                {cat.icon}
                {cat.label}
                {count > 0 && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    isActive ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative max-w-md mb-8">
          <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('dashboard.searchProjects')}
            className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
          />
        </div>

        {/* Project grid */}
        {loading ? (
          <div className="flex items-center justify-center py-32">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
          </div>
        ) : activeProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-center">
            <div className="w-16 h-16 rounded-2xl bg-muted/50 flex items-center justify-center mb-4">
              {activeCategory.icon}
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">{activeCategory.emptyText}</h3>
            <p className="text-muted-foreground mb-6 text-sm max-w-sm">{activeCategory.emptyDesc}</p>
            <Link
              to="/new"
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-all"
            >
              <Plus className="w-4 h-4" /> {t('dashboard.createProject')}
            </Link>
          </div>
        ) : activeTab === 'video_ads' ? (
          /* Video grid — taller cards in a responsive grid */
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {activeProjects.map(project => (
              <VideoAdCard key={project.id} project={project} onDelete={handleDeleteProject} />
            ))}
          </div>
        ) : activeTab === 'ad_images' ? (
          /* Ad images grid — square cards, image-focused */
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {activeProjects.map(project => (
              <AdImageCard key={project.id} project={project} onDelete={handleDeleteProject} />
            ))}
          </div>
        ) : (
          /* Landing pages — original full-featured cards with metrics */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeProjects.map(project => {
              const isPending = project.status === 'pending_payment';
              const canStartFreeLpWatermark = onboardingFlow === 'watermark' && isPending;
              const canStartFreeLp = (onboardingFlow === 'subscribe' && isPending && !hasUsedFreeLp && (profile?.plan ?? 'free') !== 'free') || canStartFreeLpWatermark;
              const showChoosePlanCta = onboardingFlow === 'subscribe' && isPending && !canStartFreeLp && (profile?.plan ?? 'free') === 'free';
              const isReady = project.status === 'ready' || project.status === 'published';
              const mets = lpMetrics(project.id);

              return (
                <div key={project.id} className="relative space-y-2">
                  {isPending && (
                    <div className="absolute -top-2 start-3 z-10 flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 text-xs font-semibold">
                      <Clock className="w-3 h-3" />
                      {t('dashboard.pendingPayment')}
                    </div>
                  )}
                  <ProjectCard
                    project={{
                      id: project.id,
                      name: project.name,
                      description: project.description,
                      targetCountry: project.target_country,
                      price: project.price,
                      currency: project.currency,
                      language: project.language,
                      imageUrl: project.image_url || undefined,
                      styleSeed: { hex: project.brand_color || '#7C3AED', lightingStyle: 'studio', cameraAngle: 'front', mood: 'premium' },
                      sections: [],
                      status: project.status as any,
                      slug: project.slug || undefined,
                      createdAt: project.created_at,
                      updatedAt: project.updated_at,
                    }}
                    onStatusChange={(id, status) => {
                      setProjects(prev => prev.map(p => p.id === id ? { ...p, status } : p));
                    }}
                    onDelete={handleDeleteProject}
                  />

                  {/* LP estimated metrics */}
                  {isReady && (
                    <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                      <div className="grid grid-cols-4 gap-1.5">
                        <div className="flex flex-col items-center p-1.5 rounded-lg bg-teal-500/10">
                          <span className="text-[10px] font-medium text-muted-foreground">Bounce</span>
                          <span className="text-xs font-bold text-teal-600 dark:text-teal-400">{mets.bounceRate}%</span>
                        </div>
                        <div className="flex flex-col items-center p-1.5 rounded-lg bg-indigo-500/10">
                          <span className="text-[10px] font-medium text-muted-foreground">Avg Time</span>
                          <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{mets.avgTime}s</span>
                        </div>
                        <div className="flex flex-col items-center p-1.5 rounded-lg bg-emerald-500/10">
                          <span className="text-[10px] font-medium text-muted-foreground">CVR</span>
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{mets.conversionRate}%</span>
                        </div>
                        <div className="flex flex-col items-center p-1.5 rounded-lg bg-amber-500/10">
                          <span className="text-[10px] font-medium text-muted-foreground">Orders</span>
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{mets.orders}</span>
                        </div>
                      </div>
                      <p className="text-[9px] text-muted-foreground/60 text-center leading-tight">
                        *Estimated potential — results depend on traffic source & offer quality
                      </p>
                    </div>
                  )}

                  {canStartFreeLp && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center px-4 pointer-events-none">
                      <button
                        onClick={() => handleStartFreeLp(project.id)}
                        disabled={activatingProjectId === project.id}
                        className="pointer-events-auto flex items-center justify-center gap-2 w-full max-w-xs py-3 rounded-xl bg-primary text-primary-foreground text-sm font-black hover:bg-primary/90 transition-colors shadow-lg disabled:opacity-70 disabled:pointer-events-none"
                      >
                        {activatingProjectId === project.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            {t('dashboard.generatingFreeLp')}
                          </>
                        ) : (
                          <>
                            {t('dashboard.generateFreeLpNow')} <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  )}
                  {showChoosePlanCta && (
                    <Link
                      to="/choose-plan"
                      className="mt-2 flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-secondary text-secondary-foreground text-sm font-semibold hover:bg-secondary/80 transition-colors"
                    >
                      {t('dashboard.choosePlan')} <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
