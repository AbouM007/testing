import { useState } from 'react';
import { Project, getPrimaryHex } from '@/types/project';
import { Link } from 'react-router-dom';
import { ExternalLink, Download, Pencil, Globe, Copy, Check, Loader2, MoreVertical, Crosshair, Sheet, Trash2, ClipboardList } from 'lucide-react';
import { canDownloadFormat, canPublish, canAccessCRM, availableFormats, planTierLabel } from '@/lib/plan-utils';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { exportLandingPageImage, prepareDownloadWindow, triggerBlobDownload, type DownloadFormat } from '@/lib/lp-download';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';

interface ProjectCardProps {
  project: Project;
  onStatusChange?: (id: string, status: string) => void;
  onDelete?: (id: string) => void;
  onRename?: (id: string, newName: string) => void;
}

const STATUS_STYLES: Record<Project['status'], string> = {
  draft: 'bg-muted text-muted-foreground',
  generating: 'bg-accent/20 text-accent',
  ready: 'bg-primary/15 text-primary',
  published: 'bg-emerald-500/15 text-emerald-400',
  pending_payment: 'bg-amber-500/15 text-amber-500',
};

interface PixelData {
  pixel_facebook: string;
  pixel_tiktok: string;
  pixel_snapchat: string;
  pixel_google: string;
}

export function ProjectCard({ project, onStatusChange, onDelete, onRename }: ProjectCardProps) {
  const { profile } = useAuth();
  const { t, lang } = useLanguage();
  const userPlan = profile?.plan || 'free';
  const userCredits = profile?.credits ?? 0;
  const canEdit = userCredits >= 1;
  const dlFormats = availableFormats(userPlan, userCredits);
  const canDl = dlFormats.length > 0;
  const canPub = canPublish(userPlan, userCredits);
  const canCRM = canAccessCRM(userPlan, userCredits);

  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(
    project.status === 'published' && project.slug ? `https://pagez.lovable.app/p/${project.slug}` : null
  );
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState(false);

  const [showPixelDialog, setShowPixelDialog] = useState(false);
  const [pixelData, setPixelData] = useState<PixelData>({ pixel_facebook: '', pixel_tiktok: '', pixel_snapchat: '', pixel_google: '' });
  const [pixelLoading, setPixelLoading] = useState(false);
  const [pixelSaving, setPixelSaving] = useState(false);
  const [showOrdersDialog, setShowOrdersDialog] = useState(false);
  const [ordersData, setOrdersData] = useState<{ product_name: string; full_name: string; phone: string; address: string; created_at: string }[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(project.name);
  const [renameSaving, setRenameSaving] = useState(false);

  const statusLabel = t(`status.${project.status}`) || project.status;

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const baseSlug = project.name.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF\u4e00-\u9fff]+/g, '-').replace(/(^-|-$)/g, '');
      const slug = baseSlug || project.id.slice(0, 8);
      const { error } = await supabase.from('projects').update({ status: 'published', slug }).eq('id', project.id);
      if (error) throw error;
      const url = `https://pagez.lovable.app/p/${slug}`;
      setPublishedUrl(url);
      setShowPublishDialog(true);
      onStatusChange?.(project.id, 'published');
      toast.success(t('preview.publishSuccess'));
    } catch {
      toast.error(t('preview.publishFailed'));
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!publishedUrl) return;
    await navigator.clipboard.writeText(publishedUrl);
    setCopied(true);
    toast.success(t('preview.linkCopied'));
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async (format: 'png' | 'jpeg' | 'webp') => {
    const pendingWindow = prepareDownloadWindow();
    setDownloadingFormat(true);
    try {
      const { data } = await supabase.from('projects').select('generated_images').eq('id', project.id).single();
      const images = (data?.generated_images as string[]) || [];
      if (!images.length) { toast.error(t('preview.noImages')); return; }

      const { blob, format: exportedFormat } = await exportLandingPageImage({
        imageUrls: images,
        projectId: project.id,
        format: format as DownloadFormat,
      });

      const delivery = await triggerBlobDownload(blob, `${project.name}.${exportedFormat}`, { pendingWindow });
      if (delivery === 'opened') {
        toast.success('Opened in a new tab — save it from there on your phone.');
      } else if (delivery === 'shared') {
        toast.success('Share sheet opened — save the file to your device.');
      } else {
        toast.success(t('preview.downloadedAs', { format: exportedFormat.toUpperCase() }));
      }
    } catch (err) {
      console.error('Download failed:', err);
      if (pendingWindow && !pendingWindow.closed) pendingWindow.close();
      toast.error(t('preview.downloadFailed'));
    } finally {
      setDownloadingFormat(false);
    }
  };

  const handleOpenPixels = async () => {
    setShowPixelDialog(true);
    setPixelLoading(true);
    try {
      const { data } = await supabase.from('projects').select('pixel_facebook, pixel_tiktok, pixel_snapchat, pixel_google').eq('id', project.id).single();
      if (data) {
        setPixelData({
          pixel_facebook: (data as any).pixel_facebook || '', pixel_tiktok: (data as any).pixel_tiktok || '',
          pixel_snapchat: (data as any).pixel_snapchat || '', pixel_google: (data as any).pixel_google || '',
        });
      }
    } catch {} finally { setPixelLoading(false); }
  };

  const handleSavePixels = async () => {
    setPixelSaving(true);
    try {
      const { error } = await supabase.from('projects').update({
        pixel_facebook: pixelData.pixel_facebook, pixel_tiktok: pixelData.pixel_tiktok,
        pixel_snapchat: pixelData.pixel_snapchat, pixel_google: pixelData.pixel_google,
      } as any).eq('id', project.id);
      if (error) throw error;
      toast.success(t('card.pixelsSaved'));
      setShowPixelDialog(false);
    } catch {
      toast.error(t('card.pixelsFailed'));
    } finally { setPixelSaving(false); }
  };

  const buildOrderRows = async () => {
    const { data, error } = await supabase.from('orders')
      .select('full_name, phone, address, product_name, created_at')
      .eq('project_id', project.id).order('created_at', { ascending: false });
    if (error) throw error;
    if (!data || data.length === 0) return null;
    const headers = ['Product Name', 'Date', 'Time', 'Full Name', 'Phone', 'Address', 'Price', 'Currency'];
    const rows = data.map(o => {
      const d = new Date(o.created_at);
      return [o.product_name, d.toLocaleDateString('en-GB'), d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), o.full_name, o.phone, o.address, project.price || '', project.currency || ''];
    });
    return { headers, rows, count: data.length };
  };

  const handleViewOrders = async () => {
    try {
      const result = await buildOrderRows();
      if (!result) { toast.info(t('card.noOrdersForLP')); return; }
      const { headers, rows, count } = result;
      const tsv = [headers, ...rows].map(r => r.map(c => `${(c || '').replace(/\t/g, ' ')}`).join('\t')).join('\r\n');
      const blob = new Blob(['\uFEFF' + 'sep=\t\r\n' + tsv], { type: 'text/tab-separated-values;charset=utf-8;' });
      const link = document.createElement('a');
      link.download = `orders-${project.name.replace(/\s+/g, '-')}.xls`;
      link.href = URL.createObjectURL(blob);
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success(t('card.ordersExported', { count: String(count) }));
    } catch {
      toast.error(t('card.exportFailed'));
    }
  };

  const handleRename = async () => {
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === project.name) { setIsRenaming(false); return; }
    setRenameSaving(true);
    const { error } = await supabase.from('projects').update({ name: trimmed }).eq('id', project.id);
    if (error) { toast.error('Failed to rename'); }
    else { toast.success('Project renamed'); onRename?.(project.id, trimmed); }
    setRenameSaving(false);
    setIsRenaming(false);
  };

  const handleCheckOrders = async () => {
    setShowOrdersDialog(true);
    setOrdersLoading(true);
    try {
      const { data, error } = await supabase.from('orders')
        .select('full_name, phone, address, product_name, created_at')
        .eq('project_id', project.id).order('created_at', { ascending: false });
      if (error) throw error;
      setOrdersData(data || []);
    } catch {
      toast.error(t('card.ordersFailed'));
    } finally { setOrdersLoading(false); }
  };

  const handleDelete = async () => {
    if (!confirm(t('card.deleteConfirm'))) return;
    try {
      const { error } = await supabase.from('projects').delete().eq('id', project.id);
      if (error) throw error;
      onDelete?.(project.id);
      toast.success(t('card.projectDeleted'));
    } catch {
      toast.error(t('card.deleteFailed'));
    }
  };

  const PIXEL_FIELDS = [
    { key: 'pixel_facebook' as const, label: 'Facebook Pixel', placeholder: 'e.g. 123456789012345', icon: '📘' },
    { key: 'pixel_tiktok' as const, label: 'TikTok Pixel', placeholder: 'e.g. CXXXXXXXXXXXXXX', icon: '🎵' },
    { key: 'pixel_snapchat' as const, label: 'Snapchat Pixel', placeholder: 'e.g. abc123-def456', icon: '👻' },
    { key: 'pixel_google' as const, label: 'Google Pixel (GA4)', placeholder: 'e.g. G-XXXXXXXXXX', icon: '🔍' },
  ];

  const isGenerating = project.status === 'generating';
  const isFailed = (project.status as string) === 'failed';
  const isReady = project.status === 'ready' || project.status === 'published';

  const wrapperClass = isGenerating
    ? 'ring-2 ring-primary/50 animate-pulse-border scale-[1.02] z-10'
    : isFailed
    ? 'ring-2 ring-destructive/40'
    : isReady
    ? 'ring-2 ring-emerald-500/50'
    : '';

  return (
    <>
      <div className={`group relative rounded-2xl overflow-hidden border border-border bg-card hover:border-primary/40 transition-all duration-300 hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-0.5 ${wrapperClass}`}>
        {/* LP Preview thumbnail */}
        <Link to={`/project/${project.id}`} className="block relative aspect-[16/10] bg-muted overflow-hidden">
          {project.imageUrl ? (
            <div className="w-full h-full relative">
              <img
                src={project.imageUrl}
                alt={project.name}
                className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
              />
              {/* Gradient fade at bottom */}
              <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-card to-transparent" />
            </div>
          ) : (
            <div className="w-full h-full flex items-center justify-center" style={{ background: `linear-gradient(135deg, ${getPrimaryHex(project.styleSeed.hex)}22, ${getPrimaryHex(project.styleSeed.hex)}08)` }}>
              <div className="text-center space-y-2">
                <div className="w-12 h-12 rounded-xl mx-auto flex items-center justify-center" style={{ background: `${getPrimaryHex(project.styleSeed.hex)}20` }}>
                  <Globe className="w-6 h-6" style={{ color: getPrimaryHex(project.styleSeed.hex) }} />
                </div>
                <span className="text-xs text-muted-foreground">Landing Page</span>
              </div>
            </div>
          )}

          {/* Status badge */}
          <div className="absolute top-3 start-3">
            <span className={`text-[10px] px-2.5 py-1 rounded-full font-semibold backdrop-blur-sm ${STATUS_STYLES[project.status]}`}>
              {statusLabel}
            </span>
          </div>

          {/* Ready badge */}
          {isReady && (
            <div className="absolute top-3 end-3">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/90 text-white">
                ✅ Ready
              </span>
            </div>
          )}

          {/* Hover overlay */}
          {isReady && (
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
              <div className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
                <ExternalLink className="w-5 h-5 text-foreground" />
              </div>
            </div>
          )}

          {/* Generating overlay */}
          {isGenerating && (
            <div className="absolute inset-0 bg-primary/5 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3">
              <div className="w-14 h-14 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
              <span className="text-xs font-bold text-primary px-3 py-1 rounded-full bg-primary/10">Generating...</span>
            </div>
          )}

          {/* Failed overlay */}
          {isFailed && (
            <div className="absolute inset-0 bg-destructive/15 flex flex-col items-center justify-center gap-2">
              <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-destructive/90 text-white">Failed</span>
              <span className="text-[10px] font-semibold text-destructive bg-background/80 px-2 py-0.5 rounded-full">Credits Refunded</span>
            </div>
          )}
        </Link>

        {/* Card body */}
        <div className="p-4 space-y-3">
          {/* Title row */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              {isRenaming ? (
                <div className="flex items-center gap-1">
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') setIsRenaming(false); }}
                    onBlur={handleRename}
                    disabled={renameSaving}
                    className="font-bold text-sm text-foreground bg-transparent border-b border-primary outline-none w-full"
                  />
                </div>
              ) : (
                <h3
                  className="font-bold text-sm text-foreground truncate cursor-pointer hover:text-primary transition-colors"
                  onDoubleClick={() => { setRenameValue(project.name); setIsRenaming(true); }}
                  title={t('card.doubleClickRename') || 'Double-click to rename'}
                >
                  {project.name}
                </h3>
              )}
              <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">{project.description}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="p-1.5 rounded-lg hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground shrink-0">
                  <MoreVertical className="w-4 h-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => { setRenameValue(project.name); setIsRenaming(true); }} className="gap-2">
                  <Pencil className="w-4 h-4" /> {lang === 'ar' ? 'إعادة تسمية' : 'Rename'}
                </DropdownMenuItem>
                {canCRM ? (
                  <>
                    <DropdownMenuItem onClick={handleOpenPixels} className="gap-2">
                      <Crosshair className="w-4 h-4" /> {t('card.trackingPixels')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleCheckOrders} className="gap-2">
                      <ClipboardList className="w-4 h-4" /> {t('card.checkOrders')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleViewOrders} className="gap-2">
                      <Sheet className="w-4 h-4" /> {t('card.exportOrders')}
                    </DropdownMenuItem>
                  </>
                ) : (
                  <>
                    <DropdownMenuItem disabled className="gap-2 opacity-50">
                      <Crosshair className="w-4 h-4" /> {t('card.trackingPixels')} — {planTierLabel('solo_seller')}+
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled className="gap-2 opacity-50">
                      <ClipboardList className="w-4 h-4" /> {t('card.checkOrders')} — {planTierLabel('solo_seller')}+
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleDelete} className="gap-2 text-destructive focus:text-destructive">
                  <Trash2 className="w-4 h-4" /> {t('card.deleteProject')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Meta info chips */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-secondary/60 text-[10px] text-muted-foreground">
              <div className="w-2 h-2 rounded-full" style={{ background: getPrimaryHex(project.styleSeed.hex) }} />
              {getPrimaryHex(project.styleSeed.hex)}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-secondary/60 text-[10px] text-muted-foreground">{project.targetCountry}</span>
            <span className="px-2 py-0.5 rounded-md bg-secondary/60 text-[10px] text-muted-foreground">{project.price} {project.currency}</span>
          </div>

          {/* Published URL */}
          {publishedUrl && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <code className="text-[10px] text-emerald-400 truncate flex-1">{publishedUrl}</code>
              <button onClick={handleCopyUrl} className="shrink-0">
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground" />}
              </button>
            </div>
          )}

          {/* Action buttons */}
          <div className="grid grid-cols-2 gap-2">
            <Link
              to={`/project/${project.id}`}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-border bg-secondary/40 text-foreground text-xs font-bold hover:bg-secondary/70 transition-all active:scale-[0.98]"
            >
              <ExternalLink className="w-4 h-4" /> {t('card.view')}
            </Link>

            {canDl ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild disabled={downloadingFormat}>
                  <button className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-[0.98]">
                    {downloadingFormat ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    {t('card.save')}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="center">
                  {dlFormats.map(fmt => (
                    <DropdownMenuItem key={fmt} onClick={() => handleDownload(fmt)}>{fmt.toUpperCase()}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <button
                onClick={() => toast.error(t('card.downloadStarterToast'))}
                className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary/40 text-primary-foreground/60 text-xs font-bold cursor-not-allowed"
              >
                <Download className="w-4 h-4" /> {t('card.save')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Publish success dialog */}
      <Dialog open={showPublishDialog} onOpenChange={setShowPublishDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('card.publishedDialog')}</DialogTitle>
            <DialogDescription>{t('card.shareLink')}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 mt-4">
            <div className="flex-1 px-3 py-2.5 rounded-lg bg-secondary border border-border">
              <code className="text-sm text-foreground break-all">{publishedUrl}</code>
            </div>
            <button onClick={handleCopyUrl} className="shrink-0 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors">
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Pixel tracking dialog */}
      <Dialog open={showPixelDialog} onOpenChange={setShowPixelDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crosshair className="w-5 h-5 text-primary" /> {t('card.trackingPixels')}
            </DialogTitle>
            <DialogDescription>{t('card.trackingDesc')}</DialogDescription>
          </DialogHeader>

          {pixelLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>
          ) : (
            <div className="space-y-4 mt-2">
              {PIXEL_FIELDS.map(({ key, label, placeholder, icon }) => (
                <div key={key}>
                  <label className="text-sm font-medium text-foreground flex items-center gap-2 mb-1.5">
                    <span>{icon}</span> {label}
                  </label>
                  <input
                    value={pixelData[key]}
                    onChange={e => setPixelData(prev => ({ ...prev, [key]: e.target.value }))}
                    placeholder={placeholder}
                    className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowPixelDialog(false)} className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80 transition-colors">
                  {t('preview.cancel')}
                </button>
                <button onClick={handleSavePixels} disabled={pixelSaving} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors flex items-center gap-2">
                  {pixelSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t('card.savePixels')}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Orders dialog */}
      <Dialog open={showOrdersDialog} onOpenChange={setShowOrdersDialog}>
        <DialogContent className="sm:max-w-3xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-primary" /> {t('card.orders')} ({ordersData.length})
            </DialogTitle>
            <DialogDescription>{t('card.allOrdersFor', { name: project.name })}</DialogDescription>
          </DialogHeader>

          {ordersLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 text-primary animate-spin" /></div>
          ) : ordersData.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">{t('card.noOrdersYet')}</div>
          ) : (
            <div className="overflow-auto flex-1 -mx-6 px-6">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b border-border text-start text-muted-foreground">
                    <th className="pb-2 pe-3 font-medium">#</th>
                    <th className="pb-2 pe-3 font-medium">{t('card.date')}</th>
                    <th className="pb-2 pe-3 font-medium">{t('card.name')}</th>
                    <th className="pb-2 pe-3 font-medium">{t('card.phone')}</th>
                    <th className="pb-2 pe-3 font-medium">{t('card.address')}</th>
                  </tr>
                </thead>
                <tbody>
                  {ordersData.map((order, i) => {
                    const d = new Date(order.created_at);
                    return (
                      <tr key={i} className="border-b border-border/50 hover:bg-secondary/50">
                        <td className="py-2.5 pe-3 text-muted-foreground">{i + 1}</td>
                        <td className="py-2.5 pe-3 whitespace-nowrap">{d.toLocaleDateString('en-GB')} {d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</td>
                        <td className="py-2.5 pe-3 font-medium">{order.full_name}</td>
                        <td className="py-2.5 pe-3">{order.phone}</td>
                        <td className="py-2.5 pe-3 max-w-[200px] truncate">{order.address}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-between items-center pt-3 border-t border-border">
            <button onClick={handleViewOrders} className="px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80 transition-colors flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> {t('card.exportCsv')}
            </button>
            <button onClick={() => setShowOrdersDialog(false)} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors">
              {t('card.close')}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
