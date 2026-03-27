import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useLocation, useSearchParams, Link } from 'react-router-dom';
import { isFree as isPlanFree, availableFormats, canPublish, isSoloSellerPlus } from '@/lib/plan-utils';
import { ArrowLeft, Globe, Download, Share2, Smartphone, Monitor, Pencil, Check, Loader2, X, History, ImageIcon, Video } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { BlockVersionPicker } from '@/components/BlockVersionPicker';
import { VideoAdPlayer } from '@/components/VideoAdPlayer';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useAdminCheck } from '@/hooks/useAdminCheck';
import { useOnboardingFlow } from '@/hooks/useOnboardingFlow';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';


export default function ProjectPreview() {
  const { id } = useParams();
  const { user, profile, refreshProfile } = useAuth();
  const { isAdmin } = useAdminCheck();
  const { flow } = useOnboardingFlow();
  const { t } = useLanguage();
  const canEdit = !!profile && profile.credits >= 1;
  const userPlan = profile?.plan || 'free';
  const userCredits = profile?.credits ?? 0;
  // Download should always be allowed if the project is already generated (user paid for it)
  // Only block if user has no plan AND no credits AND project isn't generated yet
  const planIsFree = false; // Never block downloads — user already paid credits to generate
  const userFormats = availableFormats(userPlan, userCredits);
  const canUserPublish = canPublish(userPlan, userCredits);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('mobile');
  const [showFormatMenu, setShowFormatMenu] = useState(false);
  const [published, setPublished] = useState(false);
  const [editMode, setEditMode] = useState(searchParams.get('edit') === 'true');
  const [downloading, setDownloading] = useState(false);
  const [dbProject, setDbProject] = useState<any>(null);
  const [publishing, setPublishing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingBlock, setEditingBlock] = useState<number | null>(null);
  const [editDialog, setEditDialog] = useState<{ open: boolean; blockIndex: number; imageUrl: string }>({ open: false, blockIndex: 0, imageUrl: '' });
  const [editInstruction, setEditInstruction] = useState('');
  const [localImages, setLocalImages] = useState<string[]>([]);
  const [blockHistory, setBlockHistory] = useState<Record<number, string[]>>({});
  const [versionPicker, setVersionPicker] = useState<{ open: boolean; blockIndex: number }>({ open: false, blockIndex: -1 });
  const previewRef = useRef<HTMLDivElement>(null);

  const BLOCK_LABELS = [
    t('block.hero'), t('block.featureZoom'), t('block.featuresGrid'), t('block.beforeAfter'), t('block.socialProof'),
    t('block.guarantee'), t('block.howToUse'), t('block.shipping'), t('block.offerStack'), t('block.finalCta'),
  ];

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
        setLocalImages((data.generated_images as string[]) || []);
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
      setLocalImages(stateData.generatedImages);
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
  const isVideoAd = dbProject?.generation_flow === 'video_ad';

  // Extract ad image URL and size info
  const adImageUrl = isAdImage
    ? (Array.isArray(dbProject?.generated_images) && dbProject.generated_images[0]?.url) || (Array.isArray(localImages) && typeof localImages[0] === 'string' ? localImages[0] : null)
    : null;
  const adImageSize = isAdImage
    ? (dbProject?.text_content as any)?.intake_inputs?.imageSize || '1:1'
    : '1:1';

  const videoScenes = useMemo(() => (
    isVideoAd && Array.isArray(dbProject?.generated_images)
      ? dbProject.generated_images.filter((img: any) => img?.url).map((img: any) => ({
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
    if (!profile || profile.credits < 1) { toast.error(t('preview.editImageNeedCredit')); return; }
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

      setBlockHistory(prev => {
        const existing = prev[blockIndex] || [imageUrl];
        return { ...prev, [blockIndex]: [...existing, freshUrl] };
      });

      const newImages = [...localImages];
      newImages[blockIndex] = freshUrl;
      setLocalImages(newImages);

      if (id) {
        await supabase.from('projects')
          .update({ generated_images: newImages.map((url) => url.split('?')[0]), updated_at: new Date().toISOString() })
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

  const handleVersionSelect = async (imageUrl: string) => {
    const { blockIndex } = versionPicker;
    setVersionPicker({ open: false, blockIndex: -1 });
    const newImages = [...localImages];
    newImages[blockIndex] = imageUrl;
    setLocalImages(newImages);
    if (id) {
      await supabase.from('projects')
        .update({ generated_images: newImages.map((url) => url.split('?')[0]), updated_at: new Date().toISOString() })
        .eq('id', id);
    }
    toast.success(t('preview.versionApplied', { index: String(blockIndex + 1) }));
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
    const MAX_CANVAS_EDGE = 16384;
    const MAX_CANVAS_AREA = 268_000_000;

    setDownloading(true);
    toast.loading(t('preview.preparingDownload') || 'Preparing download...', { id: toastId });

    const blobUrls: string[] = [];

    try {
      const loadImage = async (url: string): Promise<HTMLImageElement> => {
        const res = await fetch(url, { mode: 'cors', cache: 'no-store' });
        if (!res.ok) throw new Error(`Failed to fetch image: ${res.status}`);

        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        blobUrls.push(blobUrl);

        return new Promise((resolve, reject) => {
          const img = new window.Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Failed to load image'));
          img.src = blobUrl;
        });
      };

      const loadedImages = await Promise.all(imageUrls.map(loadImage));
      const sourceWidth = Math.max(...loadedImages.map((img) => img.naturalWidth || img.width));
      const sourceHeight = loadedImages.reduce((sum, img) => sum + ((img.naturalHeight || img.height) * (sourceWidth / (img.naturalWidth || img.width))), 0);

      const baseScale = Math.min(
        1,
        MAX_CANVAS_EDGE / sourceWidth,
        MAX_CANVAS_EDGE / sourceHeight,
        Math.sqrt(MAX_CANVAS_AREA / (sourceWidth * sourceHeight))
      );

      const exportAttempts = [baseScale, baseScale * 0.8, baseScale * 0.65].filter((value, index, arr) => value > 0 && arr.indexOf(value) === index);
      const mimeType = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';

      let exportedBlob: Blob | null = null;
      let exportedFormat = format;

      for (const scale of exportAttempts) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(sourceWidth * scale));
        canvas.height = Math.max(1, Math.floor(sourceHeight * scale));

        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        let y = 0;
        for (const img of loadedImages) {
          const imgWidth = img.naturalWidth || img.width;
          const imgHeight = img.naturalHeight || img.height;
          const scaledHeight = imgHeight * (canvas.width / imgWidth);
          ctx.drawImage(img, 0, y, canvas.width, scaledHeight);
          y += scaledHeight;
        }

        exportedBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), mimeType, 0.95));
        if (exportedBlob) break;

        exportedBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
        if (exportedBlob) {
          exportedFormat = 'png';
          break;
        }
      }

      if (!exportedBlob) {
        throw new Error('Canvas export failed');
      }

      const downloadUrl = URL.createObjectURL(exportedBlob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `${safeName}.${exportedFormat}`;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      requestAnimationFrame(() => {
        document.body.removeChild(link);
      });
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);

      toast.success(t('preview.downloadedAs', { format: exportedFormat.toUpperCase() }), { id: toastId });
    } catch (err) {
      console.error('Download failed:', err);
      toast.error(t('preview.downloadFailed') || 'Download failed. Please try again.', { id: toastId });
    } finally {
      blobUrls.forEach((url) => URL.revokeObjectURL(url));
      setDownloading(false);
    }
  }, [localImages, project?.name, t]);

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
                {editMode ? <><Check className="w-3.5 h-3.5" /> {t('preview.done')}</> : <><Pencil className="w-3.5 h-3.5" /> {t('preview.edit')}</>}
              </button>

              <div className="flex items-center bg-secondary rounded-lg p-0.5 gap-0.5">
                <button onClick={() => setViewMode('mobile')} className={`p-1.5 sm:p-2 rounded-md transition-colors ${viewMode === 'mobile' ? 'bg-background shadow-sm' : ''}`}>
                  <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-foreground" />
                </button>
                <button onClick={() => setViewMode('desktop')} className={`p-1.5 sm:p-2 rounded-md transition-colors ${viewMode === 'desktop' ? 'bg-background shadow-sm' : ''}`}>
                  <Monitor className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-foreground" />
                </button>
              </div>

              <div className="relative">
                <button
                  onClick={() => {
                    if (planIsFree) { toast.error(t('preview.downloadStarterToast')); return; }
                    setShowFormatMenu(!showFormatMenu);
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
                {showFormatMenu && (
                  <div className="absolute top-full right-0 mt-1 bg-popover border border-border rounded-lg shadow-lg z-50 overflow-hidden">
                    {userFormats.map(fmt => (
                      <button
                        key={fmt}
                        onClick={() => { setShowFormatMenu(false); handleDownload(fmt); }}
                        className="block w-full px-4 py-2 text-xs font-medium text-popover-foreground hover:bg-accent transition-colors text-left"
                      >
                        {fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={async () => {
                  if (!canUserPublish) { toast.error(t('preview.publishProToast')); return; }
                  if (published) return;
                  setPublishing(true);
                  try {
                    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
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
            </div>
          </div>

          {editMode && Object.keys(blockHistory).length > 0 && (
            <div className="flex items-center gap-1 mt-2 overflow-x-auto">
              {Object.entries(blockHistory).map(([idx, versions]) => (
                versions.length > 1 && (
                  <button
                    key={idx}
                    onClick={() => setVersionPicker({ open: true, blockIndex: Number(idx) })}
                    className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80 transition-colors shrink-0"
                    title={`${BLOCK_LABELS[Number(idx)]} — ${versions.length} versions`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{BLOCK_LABELS[Number(idx)]}</span>
                    <span className="text-[10px] bg-primary/20 text-primary px-1.5 rounded-full">{versions.length}</span>
                  </button>
                )
              ))}
            </div>
          )}
        </div>
        )}

        {!isAdImage && !isVideoAd && published && project.slug && (
          <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-6 py-2 text-center flex items-center justify-center gap-2">
            <span className="text-xs text-emerald-400">
              {t('preview.liveAt')}{' '}
              <a href={`https://pagez.lovable.app/p/${project.slug}`} target="_blank" rel="noopener noreferrer" className="font-mono bg-emerald-500/10 px-2 py-0.5 rounded underline hover:text-emerald-300">
                pagez.lovable.app/p/{project.slug}
              </a>
            </span>
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(`https://pagez.lovable.app/p/${project.slug}`);
                toast.success(t('preview.linkCopied'));
              }}
              className="text-emerald-400 hover:text-emerald-300 text-xs underline"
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
              <Pencil className="w-4 h-4 text-primary" />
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

      {versionPicker.blockIndex >= 0 && (
        <BlockVersionPicker
          open={versionPicker.open}
          onClose={() => setVersionPicker({ open: false, blockIndex: -1 })}
          versions={blockHistory[versionPicker.blockIndex] || []}
          blockLabel={BLOCK_LABELS[versionPicker.blockIndex] || `Block ${versionPicker.blockIndex + 1}`}
          onSelect={handleVersionSelect}
        />
      )}
    </div>
  );
}
