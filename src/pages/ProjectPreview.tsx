import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useLocation, useSearchParams, Link } from 'react-router-dom';
import { isFree as isPlanFree, availableFormats, canPublish, isSoloSellerPlus } from '@/lib/plan-utils';
import { ArrowLeft, Globe, Download, Share2, Smartphone, Monitor, RefreshCw, Check, Loader2, X, ImageIcon, Video } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { type LpVersion } from '@/components/LpVersionPicker';
import { VideoAdPlayer } from '@/components/VideoAdPlayer';
import { supabase } from '@/integrations/supabase/client';
import { generateUniqueSlug } from '@/lib/generate-slug';
import { useAuth } from '@/hooks/useAuth';
import { useAdminCheck } from '@/hooks/useAdminCheck';
import { useOnboardingFlow } from '@/hooks/useOnboardingFlow';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';
import { exportLandingPageImage, estimateFormatSizes, prepareDownloadWindow, triggerBlobDownload, type DownloadFormat } from '@/lib/lp-download';
import { buildPublishedProjectUrl, getPublishedProjectPath } from '@/lib/published-url';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';


export default function ProjectPreview() {
  const { id } = useParams();
  const { user, profile, refreshProfile } = useAuth();
  const { isAdmin } = useAdminCheck();
  const { flow } = useOnboardingFlow();
  const { t, lang } = useLanguage();
  const canEdit = !!profile && (profile.quota_projects ?? 0) >= 1;
  const userPlan = profile?.plan || 'free';
  const userCredits = profile?.credits ?? 0;
  // Download should always be allowed if the project is already generated (user paid for it)
  // Only block if user has no plan AND no credits AND project isn't generated yet
  const planIsFree = false; // Never block downloads — user already paid credits to generate
  const userFormats: ('png' | 'jpeg' | 'webp')[] = ['webp', 'png', 'jpeg']; // Always allow all formats — user already paid to generate
  const canUserPublish = canPublish(userPlan, userCredits);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('mobile');
  const [showFormatMenu, setShowFormatMenu] = useState(false);
  const [published, setPublished] = useState(false);
  const [publishedVersions, setPublishedVersions] = useState<Set<number>>(new Set());
  const [editMode, setEditMode] = useState(searchParams.get('edit') === 'true');
  const [downloading, setDownloading] = useState(false);
  const [dbProject, setDbProject] = useState<any>(null);
  const [publishing, setPublishing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingBlock, setEditingBlock] = useState<number | null>(null);
  const [editDialog, setEditDialog] = useState<{ open: boolean; blockIndex: number; imageUrl: string }>({ open: false, blockIndex: 0, imageUrl: '' });
  const [editInstruction, setEditInstruction] = useState('');
  const [localImages, setLocalImages] = useState<string[]>([]);
  // LP Version system
  const [lpVersions, setLpVersions] = useState<LpVersion[]>([]);
  const [currentVersionIndex, setCurrentVersionIndex] = useState(0);
  const [downloadVersionIndex, setDownloadVersionIndex] = useState<number | null>(null);
  const [formatSizes, setFormatSizes] = useState<Record<string, number> | null>(null);
  const [computingSizes, setComputingSizes] = useState(false);
  
  const previewRef = useRef<HTMLDivElement>(null);

  const BLOCK_LABELS = [
    t('block.hero'), t('block.featureZoom'), t('block.featuresGrid'), t('block.beforeAfter'), t('block.socialProof'),
    t('block.guarantee'), t('block.howToUse'), t('block.shipping'), t('block.offerStack'), t('block.finalCta'),
  ];

  const FORMAT_INFO: Record<string, { label: string; desc: string; descAr: string }> = {
    webp: { label: 'WEBP', desc: 'Best quality / size ratio', descAr: 'أفضل نسبة جودة / حجم' },
    jpeg: { label: 'JPEG', desc: 'Good quality, smaller file', descAr: 'جودة جيدة، حجم أصغر' },
    png: { label: 'PNG', desc: 'Lossless, largest file', descAr: 'بدون ضغط، أكبر حجم' },
  };

  const formatBytes = (bytes: number) => {
    if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
    if (bytes > 0) return `${Math.round(bytes / 1000)} KB`;
    return '';
  };

  const computeFormatSizes = useCallback(async (images: string[]) => {
    const urls = images.filter(Boolean).map((img) => (typeof img === 'string' ? img : (img as any)?.url)).filter(Boolean) as string[];
    if (!urls.length) return;
    setComputingSizes(true);
    setFormatSizes(null);
    try {
      const sizes = await estimateFormatSizes(urls, id);
      setFormatSizes(sizes);
    } catch (err) {
      console.error('Size estimation failed:', err);
    } finally {
      setComputingSizes(false);
    }
  }, [id]);

  // Refresh profile on mount and when window regains focus (e.g. returning from Stripe)
  useEffect(() => {
    refreshProfile();
    const onFocus = () => refreshProfile();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      const { data } = await supabase.from('projects').select('*').eq('id', id).single();
      if (data) {
        setDbProject(data);
        setPublished(data.status === 'published');
        // Restore which versions were published
        const storedPublished = (data.text_content as any)?.published_versions;
        if (Array.isArray(storedPublished)) {
          setPublishedVersions(new Set(storedPublished));
        } else if (data.status === 'published') {
          // Legacy: if project is published but no per-version data, mark version 0
          setPublishedVersions(new Set([0]));
        }
        const imgs = (data.generated_images as string[]) || [];
        setLocalImages(imgs);
        // Initialize LP versions from stored data or create Version 0
        const storedVersions = (data.text_content as any)?.lp_versions;
        if (Array.isArray(storedVersions) && storedVersions.length > 0) {
          setLpVersions(storedVersions);
          setCurrentVersionIndex(storedVersions.length - 1);
          // Show the latest version's images
          setLocalImages(storedVersions[storedVersions.length - 1].images || imgs);
        } else if (imgs.length > 0) {
          const v0: LpVersion = { images: [...imgs], label: 'Version 0', createdAt: data.created_at };
          setLpVersions([v0]);
          setCurrentVersionIndex(0);
        }
      }
      setLoading(false);
    };
    load();
  }, [id]);

  useEffect(() => {
    if (!canEdit && editMode) setEditMode(false);
  }, [canEdit, editMode]);

  const stateData = location.state as any;

  useEffect(() => {
    if (stateData?.generatedImages?.length && localImages.length === 0) {
      const imgs = stateData.generatedImages;
      setLocalImages(imgs);
      if (lpVersions.length === 0) {
        const v0: LpVersion = { images: [...imgs], label: 'Version 0', createdAt: new Date().toISOString() };
        setLpVersions([v0]);
        setCurrentVersionIndex(0);
      }
    }
  }, [stateData]);

  const project = stateData?.formData ? {
    id: id || 'new', name: stateData.formData.productName, description: stateData.formData.productDescription,
    styleSeed: stateData.styleSeed, sections: stateData.sections, status: 'ready' as const,
    slug: stateData.formData.productName.toLowerCase().replace(/\s+/g, '-'),
    targetCountry: stateData.formData.targetCountry, price: stateData.formData.price,
    currency: stateData.formData.currency, language: stateData.formData.language,
  } : dbProject ? {
    id: dbProject.id, name: dbProject.name, description: dbProject.description,
    styleSeed: dbProject.style_seed || { hex: dbProject.brand_color || '#7C3AED', lightingStyle: 'studio', cameraAngle: 'hero', mood: 'premium' },
    sections: dbProject.sections || [], status: dbProject.status, slug: dbProject.slug,
    targetCountry: dbProject.target_country, price: dbProject.price,
    currency: dbProject.currency, language: dbProject.language,
  } : null;

  const projectGenerationFlow = dbProject?.generation_flow ?? flow;
  const shouldShowWatermarkUi = projectGenerationFlow === 'watermark' && planIsFree;
  const isAdImage = dbProject?.generation_flow === 'ad_image';
  const isVideoAd = dbProject?.generation_flow === 'video_ad' || dbProject?.generation_flow === 'hg_video_ad' || dbProject?.generation_flow === 'veo_video_ad' || dbProject?.generation_flow === 'ugc_v2_ad' || dbProject?.generation_flow === 'ugc_v3_ad';

  // Extract ad image URL and size info
  const adImageUrl = isAdImage
    ? (Array.isArray(dbProject?.generated_images) && dbProject.generated_images[0]?.url) || (Array.isArray(localImages) && typeof localImages[0] === 'string' ? localImages[0] : null)
    : null;
  const adImageSize = isAdImage
    ? (dbProject?.text_content as any)?.intake_inputs?.imageSize || '1:1'
    : '1:1';

  const videoScenes = useMemo(() => (
    isVideoAd && Array.isArray(dbProject?.generated_images)
      ? dbProject.generated_images.filter((img: any) => img?.url || img?.videoUrl).map((img: any) => ({
          url: img.url,
          voiceoverUrl: img.voiceoverUrl || '',
          videoUrl: img.videoUrl || '',
          rawVideoUrl: img.rawVideoUrl || '',
          lipSyncStatus: img.lipSyncStatus || '',
          videoDurationSeconds: img.videoDurationSeconds || undefined,
          sceneType: img.sceneType || 'aroll',
          timestamp: img.timestamp || '',
          visual: img.visual || '',
          textOverlay: img.textOverlay || '',
          narration: img.narration || '',
          transition: img.transition || 'crossfade',
          durationMs: img.durationMs || 3000,
        }))
      : []
  ), [isVideoAd, dbProject?.generated_images]);
  const videoSize = isVideoAd ? (dbProject?.text_content as any)?.intake_inputs?.videoSize || '9:16' : '9:16';
  const serverMergedVideoUrl = isVideoAd ? (dbProject?.text_content as any)?.mergedVideoUrl || null : null;


  // Realtime subscription for project updates (LP + video ad progress)
  const [videoStatus, setVideoStatus] = useState<string>('');
  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(`project-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'projects', filter: `id=eq.${id}` }, (payload: any) => {
        const newData = payload.new;
        setDbProject(newData);
        setLocalImages((newData.generated_images as string[]) || []);
        if (newData.status === 'published') setPublished(true);

        // Video ad specific status tracking
        if (isVideoAd) {
          const images = (newData.generated_images as any[]) || [];
          const completedScenes = images.filter((img: any) => img?.videoUrl).length;
          const totalScenes = images.length;
          const merged = (newData.text_content as any)?.mergedVideoUrl;
          if (merged) {
            setVideoStatus('');
          } else if (newData.status === 'failed') {
            setVideoStatus('Generation failed');
          } else if (completedScenes > 0 && completedScenes === totalScenes) {
            setVideoStatus('Merging scenes…');
          } else if (completedScenes > 0) {
            setVideoStatus(`Rendering scene ${completedScenes + 1}/${totalScenes}…`);
          } else if (totalScenes > 0) {
            setVideoStatus('Generating video scenes…');
          }
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, isVideoAd]);

  // Video scenes arrive pre-animated from Veo — no manual animation step needed

  const handleEditBlock = (blockIndex: number, imageUrl: string) => {
    if (!canEdit) { toast.error(t('preview.editNeedCredit')); return; }
    setEditDialog({ open: true, blockIndex, imageUrl });
    setEditInstruction('');
  };

  const handleSubmitEdit = async () => {
    if (!editInstruction.trim()) return;
    if (!profile || (profile.quota_projects ?? 0) < 1) { toast.error(t('preview.editImageNeedCredit')); return; }
    const { blockIndex, imageUrl } = editDialog;
    setEditDialog(prev => ({ ...prev, open: false }));
    setEditingBlock(blockIndex);

    try {
      const sectionContent = project.sections?.[blockIndex]?.content || null;
      const productImg = dbProject?.image_url || stateData?.formData?.productImageUrl || '';

      const body: Record<string, any> = {
        imageUrl, editInstruction: editInstruction.trim(), blockIndex, projectId: id,
        sectionContent, language: project.language || 'English',
      };
      if (productImg) body.productImageUrl = productImg;

      const { data, error } = await supabase.functions.invoke('edit-landing-image', { body });

      if (error) {
        const response = (error as any)?.context;
        if (response && typeof response.json === 'function') {
          const payload = await response.json().catch(() => null);
          if (payload?.error) throw new Error(payload.error);
        }
        throw new Error(error.message || t('preview.editFailed'));
      }
      if (data?.error) throw new Error(data.error);
      if (!data?.imageUrl) throw new Error('No image returned');

      await refreshProfile();
      const freshUrl = `${data.imageUrl}${data.imageUrl.includes('?') ? '&' : '?'}v=${Date.now()}`;

      // Create new LP version — snapshot from current version's stored images, not localImages
      const currentVersionImages = lpVersions[currentVersionIndex]?.images || localImages;
      const newImages = [...currentVersionImages];
      newImages[blockIndex] = freshUrl;

      const newVersion: LpVersion = {
        images: newImages.map(url => url.split('?')[0]),
        label: `Version ${lpVersions.length}`,
        createdAt: new Date().toISOString(),
      };

      const updatedVersions = [...lpVersions, newVersion];
      setLpVersions(updatedVersions);
      setCurrentVersionIndex(updatedVersions.length - 1);
      setLocalImages(newImages);

      if (id) {
        await supabase.from('projects')
          .update({
            generated_images: newImages.map((url) => url.split('?')[0]),
            text_content: {
              ...(dbProject?.text_content || {}),
              lp_versions: updatedVersions.map(v => ({ ...v, images: v.images.map(u => u.split('?')[0]) })),
            },
            updated_at: new Date().toISOString(),
          })
          .eq('id', id);
      }

      toast.success(t('preview.blockUpdated', { index: String(blockIndex + 1) }));
    } catch (err: any) {
      console.error('Edit failed:', err);
      toast.error(err?.message || t('preview.editFailed'));
    } finally {
      setEditingBlock(null);
    }
  };

  const handleVersionSelect = async (versionIndex: number) => {
    const version = lpVersions[versionIndex];
    if (!version) return;
    setCurrentVersionIndex(versionIndex);
    setLocalImages(version.images);
    if (id) {
      await supabase.from('projects')
        .update({ generated_images: version.images.map((url) => url.split('?')[0]), updated_at: new Date().toISOString() })
        .eq('id', id);
    }
    toast.success(lang === 'ar' ? `تم التبديل إلى ${version.label}` : `Switched to ${version.label}`);
  };

  const handleDownload = useCallback(async (format: 'png' | 'jpeg' | 'webp') => {
    const imageUrls = localImages
      .filter(Boolean)
      .map((img) => (typeof img === 'string' ? img : (img as any)?.url))
      .filter(Boolean) as string[];

    if (!imageUrls.length) {
      toast.error(t('preview.noImages'));
      return;
    }

    const toastId = 'lp-download';
    const safeName = (project?.name || 'landing-page').replace(/[^a-z0-9-_]+/gi, '-').replace(/-+/g, '-').replace(/(^-|-$)/g, '');

    setDownloading(true);
    toast.loading(lang === 'ar' ? 'جارٍ تحميل الصور 0/' + imageUrls.length + '…' : `Loading images 0/${imageUrls.length}…`, { id: toastId });

    try {
      const pendingWindow = prepareDownloadWindow();

      const { blob, format: exportedFormat } = await exportLandingPageImage({
        imageUrls,
        projectId: id,
        format: format as DownloadFormat,
        onProgress: (loaded, total) => {
          if (loaded < total) {
            toast.loading(lang === 'ar' ? `جارٍ تحميل الصور ${loaded}/${total}…` : `Loading images ${loaded}/${total}…`, { id: toastId });
          } else {
            toast.loading(lang === 'ar' ? 'جارٍ تجهيز الملف…' : 'Preparing file…', { id: toastId });
          }
        },
      });

      const delivery = await triggerBlobDownload(blob, `${safeName}.${exportedFormat}`, { pendingWindow });

      toast.success(t('preview.downloadedAs', { format: exportedFormat.toUpperCase() }), { id: toastId });
    } catch (err) {
      console.error('Download failed:', err);
      toast.error(t('preview.downloadFailed') || 'Download failed. Please try again.', { id: toastId });
    } finally {
      setDownloading(false);
    }
  }, [id, localImages, project?.name, t]);

  const downloadFormat = searchParams.get('download') as 'png' | 'jpeg' | 'webp' | null;
  useEffect(() => {
    if (downloadFormat && !loading && previewRef.current) {
      setTimeout(() => handleDownload(downloadFormat), 3000);
    }
  }, [downloadFormat, loading, handleDownload]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">{t('preview.notFound')}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-14">
        {/* Toolbar — simplified for ad images */}
        {(isAdImage || isVideoAd) ? (
          <div className="sticky top-14 z-40 glass border-b border-border px-3 sm:px-6 py-2 sm:py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Link to="/dashboard" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors shrink-0">
                  <ArrowLeft className="w-4 h-4" />
                </Link>
                <ImageIcon className="w-4 h-4 text-primary shrink-0" />
                <h1 className="text-sm font-semibold text-foreground truncate">{project.name}</h1>
                <span className="text-xs text-muted-foreground shrink-0">
                  {isVideoAd ? 'Video Ad' : `Ad Image · ${adImageSize}`}
                </span>
              </div>
              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                {isAdImage && adImageUrl && (
                  <a href={adImageUrl} download={`${project.name || 'ad-image'}.png`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors">
                    <Download className="w-3.5 h-3.5" /> Download
                  </a>
                )}
              </div>
            </div>
          </div>
        ) : (
        <div className="sticky top-14 z-40 glass border-b border-border px-3 sm:px-6 py-2 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Link to="/dashboard" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors shrink-0">
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <h1 className="text-sm font-semibold text-foreground truncate">{project.name}</h1>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                onClick={() => {
                  if (!editMode && !canEdit) { toast.error(t('preview.editNeedCredit')); return; }
                  setEditMode(!editMode);
                }}
                disabled={!editMode && !canEdit}
                className={`flex items-center gap-1 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs font-medium transition-colors ${
                  editMode ? 'bg-primary text-primary-foreground'
                    : !canEdit ? 'bg-secondary/50 text-muted-foreground cursor-not-allowed opacity-50'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}
              >
                {editMode ? <><Check className="w-3.5 h-3.5" /> {t('preview.done')}</> : <><RefreshCw className="w-3.5 h-3.5" /> {t('preview.edit')}</>}
              </button>

              <div className="flex items-center bg-secondary rounded-lg p-0.5 gap-0.5">
                <button onClick={() => setViewMode('mobile')} className={`p-1.5 sm:p-2 rounded-md transition-colors ${viewMode === 'mobile' ? 'bg-background shadow-sm' : ''}`}>
                  <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-foreground" />
                </button>
                <button onClick={() => setViewMode('desktop')} className={`p-1.5 sm:p-2 rounded-md transition-colors ${viewMode === 'desktop' ? 'bg-background shadow-sm' : ''}`}>
                  <Monitor className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-foreground" />
                </button>
              </div>

              {lpVersions.length <= 1 && (
                <>
                  <div className="relative">
                    <button
                      onClick={() => {
                        if (planIsFree) { toast.error(t('preview.downloadStarterToast')); return; }
                        setDownloadVersionIndex(null);
                        const opening = !showFormatMenu;
                        setShowFormatMenu(opening);
                        if (opening) computeFormatSizes(localImages);
                      }}
                      disabled={downloading || planIsFree}
                      className={`flex items-center gap-1 p-1.5 sm:px-3 sm:py-2 rounded-lg text-xs font-medium transition-colors ${
                        planIsFree ? 'bg-secondary/50 text-muted-foreground cursor-not-allowed opacity-50'
                          : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                      }`}
                    >
                      {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      {t('preview.download')}
                    </button>
                    {showFormatMenu && downloadVersionIndex === null && (
                      <div className="absolute top-full right-0 mt-1.5 bg-popover border border-border rounded-xl shadow-xl z-50 overflow-hidden min-w-[200px]">
                        {userFormats.map(fmt => {
                          const info = FORMAT_INFO[fmt];
                          const size = formatSizes?.[fmt];
                          return (
                            <button
                              key={fmt}
                              onClick={() => { setShowFormatMenu(false); handleDownload(fmt); }}
                              className="flex items-center justify-between w-full px-4 py-2.5 text-sm text-popover-foreground hover:bg-accent transition-colors"
                            >
                              <div className="flex flex-col items-start">
                                <span className="font-semibold">{info?.label || fmt.toUpperCase()}</span>
                                <span className="text-[11px] text-muted-foreground">{lang === 'ar' ? info?.descAr : info?.desc}</span>
                              </div>
                              <span className="text-[11px] text-muted-foreground ml-3 tabular-nums">
                                {computingSizes ? '…' : size ? formatBytes(size) : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={async () => {
                      if (!canUserPublish) { toast.error(t('preview.publishProToast')); return; }
                      if (published) return;
                      setPublishing(true);
                      try {
                        const slug = project.slug || await generateUniqueSlug();
                        const { error } = await supabase.from('projects').update({ status: 'published', slug }).eq('id', id);
                        if (error) throw error;
                        setPublished(true);
                        setDbProject((prev: any) => prev ? { ...prev, status: 'published', slug } : prev);
                        toast.success(t('preview.publishSuccess'));
                      } catch {
                        toast.error(t('preview.publishFailed'));
                      } finally {
                        setPublishing(false);
                      }
                    }}
                    disabled={publishing}
                    className={`flex items-center gap-1 px-2 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-medium transition-all ${
                      !canUserPublish ? 'bg-secondary/60 text-muted-foreground hover:bg-secondary/80'
                        : published ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                        : 'bg-primary text-primary-foreground hover:bg-primary/90'
                    }`}
                  >
                    {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : published ? <><Globe className="w-3.5 h-3.5" /> {t('preview.published')}</>
                      : <><Share2 className="w-3.5 h-3.5" /> {t('preview.publish')}</>}
                  </button>
                </>
              )}
            </div>
          </div>

        </div>
        )}

         {!isAdImage && !isVideoAd && published && project.slug && lpVersions.length <= 1 && (
           <div className="bg-background border-b-2 border-primary/30 px-6 py-3 flex items-center justify-center gap-3">
             <div className="flex items-center gap-2">
               <span className="inline-block w-2 h-2 rounded-full bg-primary animate-pulse" />
               <span className="text-sm font-semibold text-foreground">{t('preview.liveAt')}</span>
             </div>
             <a
                href={buildPublishedProjectUrl(project.slug)}
               target="_blank"
               rel="noopener noreferrer"
               className="font-mono text-sm bg-primary/10 px-3 py-1 rounded-md text-primary font-semibold hover:bg-primary/20 transition-colors truncate max-w-[300px]"
             >
                {getPublishedProjectPath(project.slug)}
             </a>
             <button
               onClick={async () => {
                  await navigator.clipboard.writeText(buildPublishedProjectUrl(project.slug));
                 toast.success(t('preview.linkCopied'));
               }}
               className="bg-primary text-primary-foreground text-sm font-medium px-3 py-1 rounded-md hover:bg-primary/90 transition-colors"
             >
               {t('preview.copy')}
             </button>
           </div>
         )}

        {!isAdImage && !isVideoAd && editMode && (
          <div className="bg-primary/10 border-b border-primary/20 px-6 py-2 text-center">
            <span className="text-xs text-primary">{t('preview.clickToEdit')}</span>
          </div>
        )}

        {isVideoAd ? (
          <div className="flex flex-col items-center py-10 px-4 gap-6">
            {videoStatus && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{videoStatus}</span>
              </div>
            )}
            {videoScenes.length > 0 ? (
              <VideoAdPlayer scenes={videoScenes} projectName={project.name} videoSize={videoSize} serverMergedVideoUrl={serverMergedVideoUrl} />
            ) : (
              <div className="flex flex-col items-center gap-3 py-20 text-muted-foreground">
                <Video className="w-12 h-12" />
                <p className="text-sm">Video is being generated…</p>
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            )}
          </div>
        ) : isAdImage ? (
          <div className="flex flex-col items-center justify-center py-10 px-4 gap-6">
            {adImageUrl ? (
              <div className="rounded-xl border border-border shadow-2xl overflow-hidden bg-card">
                <img
                  src={adImageUrl}
                  alt={project.name}
                  className="block max-w-full"
                  style={{
                    maxHeight: '75vh',
                    width: 'auto',
                  }}
                />
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 py-20 text-muted-foreground">
                <ImageIcon className="w-12 h-12" />
                <p className="text-sm">Ad image is being generated…</p>
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            )}
          </div>
        ) : lpVersions.length > 1 ? (
        <div className="py-6 px-2">
          {/* Horizontal scroll of all LP versions side by side */}
          <div className="flex gap-6 overflow-x-auto snap-x snap-mandatory pb-4 px-2" style={{ scrollbarWidth: 'thin' }}>
            {lpVersions.map((v, vIdx) => (
              <div key={vIdx} className="snap-center shrink-0 flex flex-col items-center gap-2">
                {/* Version label */}
                <div className={`text-sm font-semibold px-4 py-1.5 rounded-full ${
                  vIdx === currentVersionIndex ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'
                }`}>
                  {v.label} {vIdx === 0 ? `(${lang === 'ar' ? 'الأصلي' : 'Original'})` : ''}
                </div>

                {/* Action buttons row: Download | Publish | Select */}
                <div className="flex items-center gap-2">
                  {/* Download */}
                  <div className="relative">
                    <button
                      onClick={() => {
                        setLocalImages(v.images);
                        const opening = !(showFormatMenu && downloadVersionIndex === vIdx);
                        setShowFormatMenu(opening);
                        setDownloadVersionIndex(vIdx);
                        if (opening) computeFormatSizes(v.images);
                      }}
                      disabled={downloading}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold hover:bg-secondary/80 transition-all border border-border"
                    >
                      {downloading && downloadVersionIndex === vIdx ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      {lang === 'ar' ? 'تحميل' : 'Download'}
                    </button>
                    {showFormatMenu && downloadVersionIndex === vIdx && (
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 bg-popover border border-border rounded-xl shadow-xl z-50 overflow-hidden min-w-[200px]">
                        {userFormats.map(fmt => {
                          const info = FORMAT_INFO[fmt];
                          const size = formatSizes?.[fmt];
                          return (
                            <button
                              key={fmt}
                              onClick={() => {
                                setShowFormatMenu(false);
                                setLocalImages(v.images);
                                handleDownload(fmt).finally(() => {
                                  if (lpVersions[currentVersionIndex]) {
                                    setLocalImages(lpVersions[currentVersionIndex].images);
                                  }
                                });
                              }}
                              className="flex items-center justify-between w-full px-4 py-2.5 text-sm text-popover-foreground hover:bg-accent transition-colors"
                            >
                              <div className="flex flex-col items-start">
                                <span className="font-semibold">{info?.label || fmt.toUpperCase()}</span>
                                <span className="text-[11px] text-muted-foreground">{lang === 'ar' ? info?.descAr : info?.desc}</span>
                              </div>
                              <span className="text-[11px] text-muted-foreground ml-3 tabular-nums">
                                {computingSizes ? '…' : size ? formatBytes(size) : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Publish */}
                  <button
                    onClick={async () => {
                      if (!canUserPublish) { toast.error(t('preview.publishProToast')); return; }
                      if (publishedVersions.has(vIdx)) return;
                      setPublishing(true);
                      try {
                        const baseSlug = project.name.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF\u4e00-\u9fff]+/g, '-').replace(/(^-|-$)/g, '');
                        const slug = baseSlug || id!.slice(0, 8);
                        const newPublishedSet = new Set(publishedVersions);
                        newPublishedSet.add(vIdx);
                        const existingTextContent = (dbProject?.text_content as any) || {};
                        const { error } = await supabase.from('projects')
                          .update({
                            status: 'published',
                            slug,
                            generated_images: v.images.map(u => u.split('?')[0]),
                            text_content: { ...existingTextContent, published_versions: Array.from(newPublishedSet) },
                            updated_at: new Date().toISOString(),
                          })
                          .eq('id', id);
                        if (error) throw error;
                        setPublished(true);
                        setPublishedVersions(newPublishedSet);
                        setDbProject((prev: any) => prev ? { ...prev, status: 'published', slug, text_content: { ...(prev.text_content || {}), published_versions: Array.from(newPublishedSet) } } : prev);
                        toast.success(lang === 'ar' ? `تم نشر ${v.label}` : `${v.label} published!`);
                      } catch {
                        toast.error(t('preview.publishFailed'));
                      } finally {
                        setPublishing(false);
                      }
                    }}
                    disabled={publishing}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      !canUserPublish ? 'bg-secondary/60 text-muted-foreground border border-border'
                        : publishedVersions.has(vIdx) ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-primary text-primary-foreground hover:bg-primary/90 border border-primary/20'
                    }`}
                  >
                    {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : publishedVersions.has(vIdx) ? <><Globe className="w-3.5 h-3.5" /> {lang === 'ar' ? 'منشور' : 'Published'}</>
                      : <><Share2 className="w-3.5 h-3.5" /> {lang === 'ar' ? 'نشر' : 'Publish'}</>}
                  </button>

                  {/* Select / Active */}
                  {vIdx !== currentVersionIndex ? (
                    <button
                      onClick={async () => {
                        setCurrentVersionIndex(vIdx);
                        setLocalImages(v.images);
                        if (id) {
                          await supabase.from('projects')
                            .update({ generated_images: v.images.map(u => u.split('?')[0]), updated_at: new Date().toISOString() })
                            .eq('id', id);
                        }
                        toast.success(lang === 'ar' ? `تم التبديل إلى ${v.label}` : `Switched to ${v.label}`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-accent/50 text-accent-foreground text-xs font-medium hover:bg-accent transition-colors border border-border"
                    >
                      {lang === 'ar' ? 'اختر' : 'Select'}
                    </button>
                  ) : (
                    <span className="flex items-center gap-1 text-xs text-primary font-semibold">
                      <Check className="w-3.5 h-3.5" /> {lang === 'ar' ? 'محدد' : 'Active'}
                    </span>
                  )}
                </div>

                {/* Published link bar */}
                {publishedVersions.has(vIdx) && project.slug && (
                  <div className="flex items-center gap-1.5 bg-primary/5 border border-primary/20 rounded-lg px-3 py-1">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <a
                      href={buildPublishedProjectUrl(project.slug, {
                        version: vIdx,
                        cacheBuster: dbProject?.updated_at ? new Date(dbProject.updated_at).getTime() : Date.now(),
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[10px] text-primary hover:underline truncate max-w-[180px]"
                    >
                      {getPublishedProjectPath(project.slug, vIdx)}
                    </a>
                    <button
                      onClick={async () => {
                        await navigator.clipboard.writeText(buildPublishedProjectUrl(project.slug, {
                          version: vIdx,
                          cacheBuster: dbProject?.updated_at ? new Date(dbProject.updated_at).getTime() : Date.now(),
                        }));
                        toast.success(lang === 'ar' ? 'تم نسخ الرابط' : 'Link copied!');
                      }}
                      className="text-[10px] font-medium text-primary/70 hover:text-primary transition-colors"
                    >
                      {lang === 'ar' ? 'نسخ' : 'Copy'}
                    </button>
                  </div>
                )}

                {/* Full LP preview */}
                <div
                  className={`bg-card shadow-2xl overflow-x-hidden overflow-y-auto transition-all duration-300 ${
                    viewMode === 'mobile'
                      ? 'w-[300px] sm:w-[360px] rounded-[2rem] border-4'
                      : 'w-[500px] sm:w-[600px] rounded-xl border'
                  } ${vIdx === currentVersionIndex ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/50'}`}
                  style={{ maxHeight: '85vh' }}
                >
                  <LandingPagePreview
                    sections={project.sections} styleSeed={project.styleSeed} productName={project.name}
                    generatedImages={v.images} language={project.language || 'English'}
                    price={project.price} currency={project.currency} projectId={project.id}
                    editMode={vIdx === currentVersionIndex && editMode}
                    onEditBlock={vIdx === currentVersionIndex ? handleEditBlock : undefined}
                    editingBlock={vIdx === currentVersionIndex ? editingBlock : null}
                    showWatermark={shouldShowWatermarkUi}
                    versionIndex={vIdx}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        ) : (
        <div className="flex justify-center py-10 px-4">
          <div
            ref={previewRef}
            className={`bg-card shadow-2xl overflow-x-hidden overflow-y-auto transition-all duration-500 ${
              viewMode === 'mobile' ? 'w-full max-w-md rounded-[2rem] border-4 border-border' : 'w-full max-w-5xl rounded-xl border border-border'
            }`}
          >
            <LandingPagePreview
              sections={project.sections} styleSeed={project.styleSeed} productName={project.name}
              generatedImages={localImages} language={project.language || 'English'}
              price={project.price} currency={project.currency} projectId={project.id}
              editMode={editMode} onEditBlock={handleEditBlock} editingBlock={editingBlock} showWatermark={shouldShowWatermarkUi}
              versionIndex={currentVersionIndex}
            />
          </div>
        </div>
        )}
      </main>

      {/* Edit instruction dialog */}
      <Dialog open={editDialog.open} onOpenChange={(open) => setEditDialog(prev => ({ ...prev, open }))}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-primary" />
              {t('preview.editBlock', { label: BLOCK_LABELS[editDialog.blockIndex] || '' })}
            </DialogTitle>
            <DialogDescription>{t('preview.editDesc')}</DialogDescription>
          </DialogHeader>

          {editDialog.imageUrl && (
            <div className="rounded-lg overflow-hidden border border-border max-h-40">
              <img src={editDialog.imageUrl} alt="Current block" className="w-full h-full object-cover object-top" />
            </div>
          )}

          <textarea
            value={editInstruction}
            onChange={e => setEditInstruction(e.target.value)}
            placeholder={t('preview.editPlaceholder')}
            rows={3}
            className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none placeholder:text-muted-foreground"
            autoFocus
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmitEdit(); } }}
          />

          <div className="flex justify-end gap-2">
            <button onClick={() => setEditDialog(prev => ({ ...prev, open: false }))} className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80 transition-colors">
              {t('preview.cancel')}
            </button>
            <button onClick={handleSubmitEdit} disabled={!editInstruction.trim()} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
              {t('preview.applyEdit')}
            </button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
