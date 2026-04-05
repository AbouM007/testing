import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, Sparkles, Search, Loader2, Coins, ArrowRight, Clock, Globe, Video, Image, Layout, Play, Download, ExternalLink, Trash2, MoreVertical, TrendingUp, Eye, MousePointerClick, CreditCard, ChevronLeft, ChevronRight, RefreshCw, FolderKanban } from 'lucide-react';
import { getProjectCostForFlow } from '@/lib/project-costs';
import { toast } from 'sonner';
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
  text_content: any;
}

type ProjectCategory = 'landing_pages' | 'video_ads' | 'ad_images';

function getCategory(flow: string | null): ProjectCategory {
  if (flow === 'video_ad' || flow === 'hg_video_ad' || flow === 'ugc_video_ad' || flow === 'veo_video_ad' || flow === 'ugc_v2_ad') return 'video_ads';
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
    // Stop rate: 35% - 72% (thumb-stop)
    stopRate: (35 + seededValue(id, 5) * 37).toFixed(0),
    ctr: (1.8 + seededValue(id, 6) * 4.2).toFixed(1),
    cpc: (0.08 + seededValue(id, 7) * 0.42).toFixed(2),
    engagement: (4.5 + seededValue(id, 8) * 8.5).toFixed(1),
  };
}

function lpMetrics(id: string, lpType?: string) {
  // Tier multipliers: advanced > detailed > simple
  const tier = lpType === 'advanced' ? 2 : lpType === 'detailed' ? 1 : 0;
  const tiers = [
    // Simple:   CVR 3.5-7%, session 1:20-2:30, addToCart 8-16%, trust 82-89
    { cvrBase: 3.5, cvrRange: 3.5, sessMinBase: 1, sessMinRange: 1, sessSecBase: 20, sessSecRange: 30, cartBase: 8, cartRange: 8, trustBase: 82, trustRange: 7 },
    // Detailed: CVR 7-10%, session 2:30-3:40, addToCart 16-22%, trust 89-94
    { cvrBase: 7, cvrRange: 3, sessMinBase: 2, sessMinRange: 1, sessSecBase: 30, sessSecRange: 30, cartBase: 16, cartRange: 6, trustBase: 89, trustRange: 5 },
    // Advanced: CVR 10-15%, session 3:30-5:00, addToCart 22-32%, trust 94-99
    { cvrBase: 10, cvrRange: 5, sessMinBase: 3, sessMinRange: 1, sessSecBase: 30, sessSecRange: 30, cartBase: 22, cartRange: 10, trustBase: 94, trustRange: 5 },
  ];
  const t = tiers[tier];
  return {
    cvr: (t.cvrBase + seededValue(id, 11) * t.cvrRange).toFixed(1),
    sessionMin: Math.floor(t.sessMinBase + seededValue(id, 9) * t.sessMinRange),
    sessionSec: Math.floor(t.sessSecBase + seededValue(id, 10) * t.sessSecRange),
    addToCart: (t.cartBase + seededValue(id, 12) * t.cartRange).toFixed(1),
    trustScore: Math.floor(t.trustBase + seededValue(id, 13) * t.trustRange),
  };
}

function VideoAdCard({ project, onDelete }: { project: ProjectRow; onDelete: (id: string) => void }) {
  const { t, lang } = useLanguage();
  const [showPlayer, setShowPlayer] = useState(false);

  const images = project.generated_images as any[] | null;
  const textContent = project.text_content as any;
  // Prefer the server-merged full video; fall back to the first clip only when no merge exists
  const videoUrl = textContent?.mergedVideoUrl || images?.[0]?.videoUrl || images?.[0]?.mergedVideoUrl || null;
  const thumbnailUrl = images?.[0]?.url || project.image_url;

  const isGenerating = project.status === 'generating' || project.status === 'merging';
  const isFailed = project.status === 'failed';
  const isReady = project.status === 'ready' || project.status === 'done';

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

  const handleThumbnailClick = (e: React.MouseEvent) => {
    if (isReady && videoUrl) {
      e.preventDefault();
      setShowPlayer(true);
    }
  };

  const wrapperClass = isGenerating
    ? 'ring-2 ring-primary/50 animate-pulse-border scale-[1.03] z-10'
    : isFailed
    ? 'ring-2 ring-destructive/40'
    : isReady
    ? 'ring-2 ring-emerald-500/50'
    : '';

  return (
    <>
      <div className={`group relative rounded-2xl overflow-hidden border border-border bg-card hover:border-primary/40 transition-all duration-300 hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-0.5 ${wrapperClass}`}>
        {/* Thumbnail */}
        <div
          onClick={handleThumbnailClick}
          className={`block relative aspect-[9/14] bg-muted overflow-hidden ${isReady && videoUrl ? 'cursor-pointer' : ''}`}
        >
          {!isReady || !videoUrl ? (
            <Link to={`/project/${project.id}`} className="block w-full h-full">
              {thumbnailUrl ? (
                <img src={thumbnailUrl} alt={project.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/10 to-accent/10">
                  <Video className="w-10 h-10 text-muted-foreground/40" />
                </div>
              )}
            </Link>
          ) : (
            <>
              {thumbnailUrl ? (
                <img src={thumbnailUrl} alt={project.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/10 to-accent/10">
                  <Video className="w-10 h-10 text-muted-foreground/40" />
                </div>
              )}
            </>
          )}
          {isGenerating && (
            <div className="absolute inset-0 bg-primary/5 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3">
              <div className="w-14 h-14 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
              <span className="text-xs font-bold text-primary px-3 py-1 rounded-full bg-primary/10">{lang === 'ar' ? 'جارٍ الإنشاء...' : 'Generating...'}</span>
            </div>
          )}
          {isFailed && (
            <div className="absolute inset-0 bg-destructive/15 flex flex-col items-center justify-center gap-2">
              <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-destructive/90 text-white">{lang === 'ar' ? 'فشل' : 'Failed'}</span>
              <span className="text-[10px] font-semibold text-destructive bg-background/80 px-2 py-0.5 rounded-full">{lang === 'ar' ? 'تم استرداد الرصيد' : 'Credits Refunded'}</span>
            </div>
          )}
          {isReady && videoUrl && (
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
              <div className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
                <Play className="w-5 h-5 text-foreground ms-0.5" fill="currentColor" />
              </div>
            </div>
          )}
          {/* Top-right status pill */}
          {isReady && (
            <div className="absolute top-2 end-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/90 text-white flex items-center gap-1">
                ✅ {lang === 'ar' ? 'جاهز' : 'Ready'}
              </span>
            </div>
          )}
        </div>

        {/* Info + Metrics */}
        <div className="p-3 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="font-bold text-sm text-foreground truncate">{project.name}</h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">{new Date(project.created_at).toLocaleDateString()}</p>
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

          {/* Metrics */}
          <div className="grid grid-cols-2 gap-1">
            {(isReady ? [
              { label: 'CTR', value: `${metrics.ctr}%`, color: 'text-emerald-600 dark:text-emerald-400' },
              { label: lang === 'ar' ? 'معدل التحويل' : 'CVR', value: `${metrics.cvr}%`, color: 'text-blue-600 dark:text-blue-400' },
              { label: lang === 'ar' ? 'الشراء' : 'Purchase', value: `${metrics.purchaseRate}%`, color: 'text-violet-600 dark:text-violet-400' },
              { label: 'ROAS', value: `${metrics.roas}x`, color: 'text-amber-600 dark:text-amber-400' },
            ] : [
              { label: 'CTR', value: '0%', color: 'text-muted-foreground' },
              { label: lang === 'ar' ? 'معدل التحويل' : 'CVR', value: '0%', color: 'text-muted-foreground' },
              { label: lang === 'ar' ? 'الشراء' : 'Purchase', value: '0%', color: 'text-muted-foreground' },
              { label: 'ROAS', value: '0x', color: 'text-muted-foreground' },
            ]).map(m => (
              <div key={m.label} className="flex items-center justify-between px-2 py-1 rounded-md bg-secondary/60">
                <span className="text-[10px] text-muted-foreground">{m.label}</span>
                <span className={`text-[11px] font-bold ${m.color}`}>{m.value}</span>
              </div>
            ))}
          </div>

          {/* Download button */}
          {isReady && videoUrl && (
            <button
              onClick={handleDownload}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-[0.98]"
            >
               <Download className="w-4 h-4" /> {lang === 'ar' ? 'تحميل الفيديو' : 'Download Video'}
            </button>
          )}

          <p className="text-[8px] text-muted-foreground/50 text-center leading-tight">
            {lang === 'ar' ? '*أرقام تقديرية — النتائج الفعلية قد تختلف' : '*Estimated potential — actual results vary'}
          </p>
        </div>
      </div>

      {/* Inline Video Player Dialog */}
      {showPlayer && videoUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm" onClick={() => setShowPlayer(false)}>
          <div className="relative w-full max-w-lg mx-4" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setShowPlayer(false)}
              className="absolute -top-10 end-0 text-white/80 hover:text-white text-sm font-medium flex items-center gap-1"
            >
              ✕ {lang === 'ar' ? 'إغلاق' : 'Close'}
            </button>
            <video
              src={videoUrl}
              controls
              autoPlay
              className="w-full rounded-xl shadow-2xl"
              style={{ maxHeight: '80vh' }}
            />
            <div className="flex items-center justify-center gap-3 mt-3">
              <button
                onClick={handleDownload}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all"
              >
                <Download className="w-4 h-4" /> {lang === 'ar' ? 'تحميل' : 'Download'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ── Ad Image Card ─────────────────────────────── */

function AdImageCard({ project, onDelete }: { project: ProjectRow; onDelete: (id: string) => void }) {
  const { t, lang } = useLanguage();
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

  const wrapperClass = isGenerating
    ? 'ring-2 ring-primary/50 animate-pulse-border scale-[1.03] z-10'
    : isFailed
    ? 'ring-2 ring-destructive/40'
    : isReady
    ? 'ring-2 ring-emerald-500/50'
    : '';

  return (
    <div className={`group relative rounded-2xl overflow-hidden border border-border bg-card hover:border-primary/40 transition-all duration-300 hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-0.5 ${wrapperClass}`}>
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
          <div className="absolute inset-0 bg-primary/5 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3">
            <div className="w-14 h-14 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
            <span className="text-xs font-bold text-primary px-3 py-1 rounded-full bg-primary/10">{lang === 'ar' ? 'جارٍ الإنشاء...' : 'Generating...'}</span>
          </div>
        )}
        {isFailed && (
          <div className="absolute inset-0 bg-destructive/15 flex flex-col items-center justify-center gap-2">
            <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-destructive/90 text-white">{lang === 'ar' ? 'فشل' : 'Failed'}</span>
            <span className="text-[10px] font-semibold text-destructive bg-background/80 px-2 py-0.5 rounded-full">{lang === 'ar' ? 'تم استرداد الرصيد' : 'Credits Refunded'}</span>
          </div>
        )}
        {isReady && (
          <>
            <div className="absolute inset-0 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
              <div className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
                <Eye className="w-4 h-4 text-foreground" />
              </div>
            </div>
            <div className="absolute top-2 end-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/90 text-white flex items-center gap-1">
                ✅ {lang === 'ar' ? 'جاهز' : 'Ready'}
              </span>
            </div>
          </>
        )}
      </Link>

      {/* Info + Metrics */}
      <div className="p-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-sm text-foreground truncate">{project.name}</h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">{new Date(project.created_at).toLocaleDateString()}</p>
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

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-1">
          {(isReady ? [
            { label: lang === 'ar' ? 'معدل التوقف' : 'Stop Rate', value: `${metrics.stopRate}%`, color: 'text-sky-600 dark:text-sky-400' },
            { label: 'CTR', value: `${metrics.ctr}%`, color: 'text-emerald-600 dark:text-emerald-400' },
            { label: 'CPC', value: `$${metrics.cpc}`, color: 'text-rose-600 dark:text-rose-400' },
            { label: lang === 'ar' ? 'التفاعل' : 'Engage', value: `${metrics.engagement}%`, color: 'text-violet-600 dark:text-violet-400' },
          ] : [
            { label: lang === 'ar' ? 'معدل التوقف' : 'Stop Rate', value: '0%', color: 'text-muted-foreground' },
            { label: 'CTR', value: '0%', color: 'text-muted-foreground' },
            { label: 'CPC', value: '$0', color: 'text-muted-foreground' },
            { label: lang === 'ar' ? 'التفاعل' : 'Engage', value: '0%', color: 'text-muted-foreground' },
          ]).map(m => (
            <div key={m.label} className="flex items-center justify-between px-2 py-1 rounded-md bg-secondary/60">
              <span className="text-[10px] text-muted-foreground">{m.label}</span>
              <span className={`text-[11px] font-bold ${m.color}`}>{m.value}</span>
            </div>
          ))}
        </div>

        {/* Download button */}
        {isReady && (
          <button
            onClick={handleDownload}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-[0.98]"
          >
            <Download className="w-4 h-4" /> {lang === 'ar' ? 'تحميل الصورة' : 'Download Image'}
          </button>
        )}

        <p className="text-[8px] text-muted-foreground/50 text-center leading-tight">
          {lang === 'ar' ? '*أرقام تقديرية — النتائج الفعلية قد تختلف' : '*Estimated potential — actual results vary'}
        </p>
      </div>
    </div>
  );
}

/* ── Draft Generate Button with welcome credits check ─── */

function DraftGenerateButton({ projectId, flow, creditCost, activatingId, onGenerate, userId, pricingModel, projectCost }: {
  projectId: string; flow: string | null; creditCost: number; activatingId: string | null;
  onGenerate: (id: string) => void; userId?: string; pricingModel?: string; projectCost?: number;
}) {
  const { lang } = useLanguage();
  const isActivating = activatingId === projectId;
  const isProjects = pricingModel === 'projects';
  const cost = isProjects ? (projectCost ?? 1) : creditCost;
  const unit = isProjects
    ? (lang === 'ar' ? 'مشروع' : (cost === 1 ? 'project' : 'projects'))
    : (lang === 'ar' ? 'رصيد' : 'credits');
  const label = lang === 'ar' ? `إنشاء الآن (${cost} ${unit})` : `Generate Now (${cost} ${unit})`;

  return (
    <div className="space-y-1.5">
      <button
        onClick={() => onGenerate(projectId)}
        disabled={isActivating}
        className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-primary text-primary-foreground text-sm font-black hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20 disabled:opacity-70 disabled:pointer-events-none"
      >
        {isActivating ? (
          <><Loader2 className="w-3.5 h-3.5 animate-spin" /> {lang === 'ar' ? 'جارٍ الإنشاء...' : 'Generating...'}</>
        ) : (
          <><Sparkles className="w-3.5 h-3.5" /> {label}</>
        )}
      </button>
    </div>
  );
}

/* ── Category tab config ─────────────────────────── */

const getCATEGORIES = (lang: string): { key: ProjectCategory; label: string; icon: React.ReactNode; emptyText: string; emptyDesc: string }[] => [
  { key: 'landing_pages', label: lang === 'ar' ? 'صفحات الهبوط' : 'Landing Pages', icon: <Layout className="w-4 h-4" />, emptyText: lang === 'ar' ? 'لا توجد صفحات هبوط بعد' : 'No landing pages yet', emptyDesc: lang === 'ar' ? 'أنشئ أول صفحة هبوط لبدء البيع' : 'Create your first landing page to start selling' },
  { key: 'video_ads', label: lang === 'ar' ? 'إعلانات الفيديو' : 'Video Ads', icon: <Video className="w-4 h-4" />, emptyText: lang === 'ar' ? 'لا توجد إعلانات فيديو بعد' : 'No video ads yet', emptyDesc: lang === 'ar' ? 'أنشئ إعلانات فيديو بالذكاء الاصطناعي' : 'Generate AI-powered video ads for your products' },
  { key: 'ad_images', label: lang === 'ar' ? 'صور إعلانية' : 'Ad Images', icon: <Image className="w-4 h-4" />, emptyText: lang === 'ar' ? 'لا توجد صور إعلانية بعد' : 'No ad images yet', emptyDesc: lang === 'ar' ? 'أنشئ تصاميم إعلانية احترافية في ثوانٍ' : 'Create stunning ad creatives in seconds' },
];

export default function Dashboard() {
  const { user, profile, refreshProfile } = useAuth();
  const { t, lang } = useLanguage();
  const CATEGORIES = getCATEGORIES(lang);
  const { flow: onboardingFlow } = useOnboardingFlow();
  const { isAdmin, loading: adminLoading } = useAdminCheck();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [totalProjectCount, setTotalProjectCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [activatingProjectId, setActivatingProjectId] = useState<string | null>(null);
  const [retryingProjectIds, setRetryingProjectIds] = useState<Set<string>>(new Set());
  const [failedHistoryProjectIds, setFailedHistoryProjectIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<ProjectCategory>('landing_pages');
  
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(8);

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
    const userId = user?.id;
    if (!userId) return;

    const fetchProjects = async () => {
      setLoading(true);

      const [{ data: cleanupData, error: cleanupError }] = await Promise.all([
        supabase.functions.invoke('cleanup-stale-generations', {
          body: { thresholdMinutes: 45 },
        }),
      ]);

      if (cleanupError) {
        console.error('Failed to clean up stale video generations', cleanupError);
      } else if ((cleanupData?.cleanedCount ?? 0) > 0) {
        await refreshProfile();
        toast.warning(
          `${cleanupData.cleanedCount} stuck video project${cleanupData.cleanedCount === 1 ? '' : 's'} ha${cleanupData.cleanedCount === 1 ? 's' : 've'} been marked failed and refunded.`
        );
      }

      const [projectsResult, failuresResult] = await Promise.all([
        supabase
          .from('projects')
          .select('id, name, description, target_country, price, currency, language, image_url, brand_color, status, slug, created_at, updated_at, generation_flow, generated_images, text_content', { count: 'exact' })
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .range(0, 2999),
        supabase
          .from('generation_failures')
          .select('project_id')
          .eq('user_id', userId)
          .not('project_id', 'is', null),
      ]);

      const { data: projectsData, error: projectsError, count: projectsCount } = projectsResult;
      const { data: failuresData } = failuresResult;

      if (projectsError) {
        console.error('Failed to load projects', projectsError);
        setProjects([]);
      } else {
        setProjects((projectsData as ProjectRow[]) || []);
        setTotalProjectCount(projectsCount ?? projectsData?.length ?? 0);
        setFailedHistoryProjectIds(
          new Set((failuresData || []).map((f: { project_id: string | null }) => f.project_id).filter(Boolean) as string[])
        );
      }

      setLoading(false);
    };

    fetchProjects();

    const channel = supabase
      .channel('dashboard-projects')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'projects', filter: `user_id=eq.${userId}` },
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
  }, [user?.id]);


  const getProjectCreditCost = (project: ProjectRow): number => {
    const flow = project.generation_flow;
    const lpType = project.text_content?.intake_inputs?.lpType || 'simple';

    if (flow === 'video_ad' || flow === 'veo_video_ad' || flow === 'hg_video_ad' || flow === 'ugc_video_ad' || flow === 'ugc_v2_ad') {
      const videoLength = Number(project.text_content?.intake_inputs?.videoLength || 15);
      if (videoLength >= 45) return 40;
      if (videoLength >= 30) return 30;
      return 15;
    }

    if (flow === 'ad_image') return 3;
    if (lpType === 'advanced') return 10;
    if (lpType === 'detailed') return 8;
    return 5;
  };

  /** Get project-model cost (for new users) */
  const getProjectModelCost = (project: ProjectRow): number => {
    return getProjectCostForFlow(project.generation_flow, project.text_content?.intake_inputs);
  };

  const handleGenerateDraft = async (projectId: string) => {
    if (!user || activatingProjectId) return;

    const project = projects.find(p => p.id === projectId);
    if (!project) return;

    const isProjectsModel = (profile as any)?.pricing_model === 'projects';

    if (isProjectsModel) {
      const projectCost = getProjectModelCost(project);
      const userQuota = (profile as any)?.quota_projects ?? 0;
      if (userQuota < projectCost) {
        toast.error(lang === 'ar'
          ? `تحتاج ${projectCost} مشاريع ولديك ${userQuota} فقط.`
          : `You need ${projectCost} projects but have ${userQuota}.`);
        navigate('/choose-plan');
        return;
      }
    } else {
      const creditCost = getProjectCreditCost(project);
      const userCredits = profile?.credits ?? 0;
      if (userCredits < creditCost) {
        toast.error(t('gen.insufficientCredits', { needed: String(creditCost), have: String(userCredits) }) || `You need ${creditCost} credits but have ${userCredits}.`);
        navigate('/choose-plan');
        return;
      }
    }

    setActivatingProjectId(projectId);
    try {
      const { data, error } = await supabase.functions.invoke('activate-free-lp', { body: { projectId } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, status: 'generating' } : p)));
      await refreshProfile();
      toast.success(t('dashboard.freeLpStarted'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('dashboard.freeLpStartFailed'));
    } finally {
      setActivatingProjectId(null);
    }
  };

  const handleRetryFailed = async (projectId: string) => {
    if (!user || activatingProjectId) return;

    const project = projects.find(p => p.id === projectId);
    if (!project) return;

    const isProjectsModel = (profile as any)?.pricing_model === 'projects';

    if (isProjectsModel) {
      const projectCost = getProjectModelCost(project);
      const userQuota = (profile as any)?.quota_projects ?? 0;
      if (userQuota < projectCost) {
        toast.error(lang === 'ar'
          ? `تحتاج ${projectCost} مشاريع ولديك ${userQuota} فقط.`
          : `You need ${projectCost} projects but have ${userQuota}.`);
        navigate('/choose-plan');
        return;
      }
    } else {
      const creditCost = getProjectCreditCost(project);
      const userCredits = profile?.credits ?? 0;
      if (userCredits < creditCost) {
        toast.error(t('gen.insufficientCredits', { needed: String(creditCost), have: String(userCredits) }) || `You need ${creditCost} credits but have ${userCredits}.`);
        navigate('/choose-plan');
        return;
      }
    }

    setActivatingProjectId(projectId);
    setRetryingProjectIds(prev => new Set(prev).add(projectId));
    try {
      // Trigger generation directly — edge function now accepts 'failed' status
      const { data, error } = await supabase.functions.invoke('activate-free-lp', { body: { projectId } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, status: 'generating' } : p)));
      setRetryingProjectIds(prev => { const n = new Set(prev); n.delete(projectId); return n; });
      await refreshProfile();
      toast.success(t('dashboard.freeLpStarted'));
    } catch (error) {
      setRetryingProjectIds(prev => { const n = new Set(prev); n.delete(projectId); return n; });
      toast.error(error instanceof Error ? error.message : (lang === 'ar' ? 'فشل إعادة المحاولة' : 'Retry failed'));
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

  // Auto-select tab: prefer URL param, then fallback to first tab with content
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['landing_pages', 'video_ads', 'ad_images'].includes(tabParam)) {
      setActiveTab(tabParam as any);
      return;
    }
    if (!loading && projects.length > 0) {
      if (counts.landing_pages === 0 && counts.video_ads > 0) setActiveTab('video_ads');
      else if (counts.landing_pages === 0 && counts.ad_images > 0) setActiveTab('ad_images');
    }
  }, [loading, projects.length, searchParams]);

  const activeCategory = CATEGORIES.find(c => c.key === activeTab)!;
  const activeProjects = categorized[activeTab];

  // Reset page when tab or query changes
  useEffect(() => { setCurrentPage(1); }, [activeTab, query]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(activeProjects.length / perPage));
  const paginatedProjects = activeProjects.slice((currentPage - 1) * perPage, currentPage * perPage);

  const handleDeleteProject = (id: string) => {
    setProjects(prev => prev.filter(p => p.id !== id));
  };

  return (
    <div>
      <div className="max-w-7xl mx-auto">
        {/* Credits banner */}
        {profile && (
          <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-primary/5 border border-primary/10 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                {(profile as any).pricing_model === 'credits'
                  ? <Coins className="w-5 h-5 text-primary" />
                  : <FolderKanban className="w-5 h-5 text-primary" />
                }
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {(profile as any).pricing_model === 'credits'
                    ? t('dashboard.creditsBalance')
                    : (lang === 'ar' ? 'رصيد المشاريع' : 'Projects Balance')
                  }
                </p>
                <p className="text-2xl font-black text-foreground leading-tight">
                  {(profile as any).pricing_model === 'credits'
                    ? profile.credits
                    : (profile as any).quota_projects ?? 0
                  }
                </p>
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
            <p className="text-muted-foreground mt-1">{totalProjectCount.toLocaleString()} {t('dashboard.landingPagesGenerated')}</p>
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
            {paginatedProjects.map(project => {
              const isPending = project.status === 'pending_payment' || project.status === 'draft';
              const creditCost = getProjectCreditCost(project);
              const canGenerateDraft = (profile?.credits ?? 0) >= creditCost;
              const isFailed = project.status === 'failed';
              const isRetrying = retryingProjectIds.has(project.id);
              const hasFailureHistory = failedHistoryProjectIds.has(project.id);
              const showRetryButton = isFailed || isRetrying || (isPending && hasFailureHistory);
              return (
                <div key={project.id} className="space-y-2">
                  <VideoAdCard project={project} onDelete={handleDeleteProject} />
                  {isPending && !showRetryButton && !canGenerateDraft && (
                    <Link to="/choose-plan" className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-colors shadow-md shadow-primary/20">
                      <CreditCard className="w-3.5 h-3.5" /> Choose Plan
                    </Link>
                  )}
                  {isPending && !showRetryButton && canGenerateDraft && (
                    <DraftGenerateButton projectId={project.id} flow={project.generation_flow || "video_ad"} creditCost={creditCost} activatingId={activatingProjectId} onGenerate={handleGenerateDraft} userId={user?.id} />
                  )}
                  {showRetryButton && (
                    <button
                      onClick={() => handleRetryFailed(project.id)}
                      disabled={isRetrying}
                      className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-destructive text-destructive-foreground text-xs font-bold hover:bg-destructive/90 transition-colors shadow-md active:scale-[0.98] disabled:opacity-70"
                    >
                      {activatingProjectId === project.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      {lang === 'ar' ? `إعادة المحاولة (${creditCost} رصيد)` : `Retry (${creditCost} credits)`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : activeTab === 'ad_images' ? (
          /* Ad images grid — square cards, image-focused */
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {paginatedProjects.map(project => {
              const isPending = project.status === 'pending_payment' || project.status === 'draft';
              const creditCost = getProjectCreditCost(project);
              const canGenerateDraft = (profile?.credits ?? 0) >= creditCost;
              const isFailed = project.status === 'failed';
              const isRetrying = retryingProjectIds.has(project.id);
              const hasFailureHistory = failedHistoryProjectIds.has(project.id);
              const showRetryButton = isFailed || isRetrying || (isPending && hasFailureHistory);
              return (
                <div key={project.id} className="space-y-2">
                  <AdImageCard project={project} onDelete={handleDeleteProject} />
                  {isPending && !showRetryButton && !canGenerateDraft && (
                    <Link to="/choose-plan" className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-colors shadow-md shadow-primary/20">
                      <CreditCard className="w-3.5 h-3.5" /> {lang === 'ar' ? 'اختر باقة' : 'Choose Plan'}
                    </Link>
                  )}
                  {isPending && !showRetryButton && canGenerateDraft && (
                    <DraftGenerateButton projectId={project.id} flow="ad_image" creditCost={creditCost} activatingId={activatingProjectId} onGenerate={handleGenerateDraft} userId={user?.id} />
                  )}
                  {showRetryButton && (
                    <button
                      onClick={() => handleRetryFailed(project.id)}
                      disabled={isRetrying}
                      className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-destructive text-destructive-foreground text-xs font-bold hover:bg-destructive/90 transition-colors shadow-md active:scale-[0.98] disabled:opacity-70"
                    >
                      {activatingProjectId === project.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      {lang === 'ar' ? 'إعادة المحاولة (3 رصيد)' : 'Retry (3 credits)'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* Landing pages — original full-featured cards with metrics */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {paginatedProjects.map(project => {
              const isPending = project.status === 'pending_payment';
              const isDraft = project.status === 'draft';
              const showDraftButton = isPending || isDraft;
              const isReady = project.status === 'ready' || project.status === 'published';
              const mets = lpMetrics(project.id, project.text_content?.intake_inputs?.lpType);
               const creditCost = getProjectCreditCost(project);
               const canGenerateDraft = (profile?.credits ?? 0) >= creditCost;
               const isRetrying = retryingProjectIds.has(project.id);
               const hasFailureHistory = failedHistoryProjectIds.has(project.id);
               const showRetryButton = (project.status as string) === 'failed' || isRetrying || (showDraftButton && hasFailureHistory);

              return (
                <div key={project.id} className="relative space-y-2">
                  {showDraftButton && (
                    <div className="absolute -top-2 start-3 z-10 flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 text-xs font-semibold">
                      <Clock className="w-3 h-3" />
                      Draft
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
                      imageUrl: (() => {
                        const imgs = project.generated_images as any;
                        if (Array.isArray(imgs) && imgs.length > 0) {
                          return typeof imgs[0] === 'string' ? imgs[0] : imgs[0]?.url || project.image_url || undefined;
                        }
                        return project.image_url || undefined;
                      })(),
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
                    onRename={(id, newName) => {
                      setProjects(prev => prev.map(p => p.id === id ? { ...p, name: newName } : p));
                    }}
                  />

                  <div className="rounded-xl border border-primary/15 bg-gradient-to-br from-primary/5 to-accent/5 p-3 space-y-2.5">
                    <div className="grid grid-cols-4 gap-2">
                      {(isReady ? [
                        { label: 'CVR', value: `${mets.cvr}%`, bg: 'bg-emerald-500/15', color: 'text-emerald-500', icon: '📈' },
                        { label: 'Session', value: `${mets.sessionMin}:${String(mets.sessionSec).padStart(2, '0')}`, bg: 'bg-indigo-500/15', color: 'text-indigo-500', icon: '⏱' },
                        { label: 'Add to Cart', value: `${mets.addToCart}%`, bg: 'bg-blue-500/15', color: 'text-blue-500', icon: '🛒' },
                        { label: 'Trust', value: `${mets.trustScore}%`, bg: 'bg-amber-500/15', color: 'text-amber-500', icon: '⭐' },
                      ] : [
                        { label: 'CVR', value: '0%', bg: 'bg-secondary', color: 'text-muted-foreground', icon: '📈' },
                        { label: 'Session', value: '0:00', bg: 'bg-secondary', color: 'text-muted-foreground', icon: '⏱' },
                        { label: 'Add to Cart', value: '0%', bg: 'bg-secondary', color: 'text-muted-foreground', icon: '🛒' },
                        { label: 'Trust', value: '0%', bg: 'bg-secondary', color: 'text-muted-foreground', icon: '⭐' },
                      ]).map(m => (
                        <div key={m.label} className={`flex flex-col items-center py-2 px-1 rounded-xl ${m.bg}`}>
                          <span className="text-sm leading-none mb-1">{m.icon}</span>
                          <span className={`text-sm font-black ${m.color}`}>{m.value}</span>
                          <span className="text-[9px] font-medium text-muted-foreground mt-0.5">{m.label}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[8px] text-muted-foreground/50 text-center leading-tight">
                      *Estimated potential — actual results vary by traffic & offer
                    </p>
                  </div>

                  {showDraftButton && !showRetryButton && !canGenerateDraft && (
                    <Link
                      to="/choose-plan"
                      className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-primary text-primary-foreground text-sm font-black hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20"
                    >
                      <CreditCard className="w-3.5 h-3.5" /> Choose Plan
                    </Link>
                  )}
                  {showDraftButton && !showRetryButton && canGenerateDraft && (
                    <DraftGenerateButton
                      projectId={project.id}
                      flow={project.generation_flow}
                      creditCost={creditCost}
                      activatingId={activatingProjectId}
                      onGenerate={handleGenerateDraft}
                      userId={user?.id}
                     
                    />
                  )}
                  {showRetryButton && (
                    <button
                      onClick={() => handleRetryFailed(project.id)}
                      disabled={isRetrying}
                      className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-destructive text-destructive-foreground text-sm font-black hover:bg-destructive/90 transition-colors shadow-lg active:scale-[0.98] disabled:opacity-70"
                    >
                      {activatingProjectId === project.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      {lang === 'ar' ? `إعادة المحاولة (${creditCost} رصيد)` : `Retry (${creditCost} credits)`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination controls */}
        {activeProjects.length > perPage && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-8 pt-6 border-t border-border">
            {/* Per-page selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{lang === 'ar' ? 'عرض' : 'Show'}</span>
              {[8, 16, 24].map(n => (
                <button
                  key={n}
                  onClick={() => { setPerPage(n); setCurrentPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    perPage === n
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/80'
                  }`}
                >
                  {n}
                </button>
              ))}
              <span className="text-xs text-muted-foreground">{lang === 'ar' ? 'لكل صفحة' : 'per page'}</span>
            </div>

            {/* Page navigation */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded-lg border border-border bg-background text-foreground hover:bg-secondary disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`w-9 h-9 rounded-lg text-sm font-semibold transition-all ${
                    currentPage === page
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-background border border-border text-muted-foreground hover:text-foreground hover:bg-secondary'
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg border border-border bg-background text-foreground hover:bg-secondary disabled:opacity-30 disabled:pointer-events-none transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Info text */}
            <span className="text-xs text-muted-foreground">
              {(currentPage - 1) * perPage + 1}–{Math.min(currentPage * perPage, activeProjects.length)} {lang === 'ar' ? 'من' : 'of'} {activeProjects.length}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
