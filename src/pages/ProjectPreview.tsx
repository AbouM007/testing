import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useLocation, useSearchParams, Link } from 'react-router-dom';
import { isFree as isPlanFree, availableFormats, canPublish, isSoloSellerPlus } from '@/lib/plan-utils';
import { ArrowLeft, Globe, Download, Share2, Smartphone, Monitor, Pencil, Check, Loader2, X, History, ImageIcon, Video, Film } from 'lucide-react';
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

const extractFunctionErrorMessage = async (error: any) => {
  const response = error?.context;
  if (response && typeof response.json === 'function') {
    const payload = await response.json().catch(() => null);
    if (payload?.error) {
      return { message: payload.error as string, code: payload.code as string | undefined };
    }
  }

  return { message: error?.message || 'Animation failed', code: undefined };
};

const getAnimationFailureMessage = (code?: string, fallbackMessage?: string) => {
  switch (code) {
    case 'quota_exceeded':
      return 'AI video quota is currently exhausted. Please try again later.';
    case 'unsupported_use_case':
      return 'This scene is too complex for the AI video model. The final video can still be exported using animated image motion.';
    case 'model_unavailable':
      return 'AI video models are temporarily unavailable. The final video can still be exported with motion from the generated frames.';
    case 'empty_result':
      return 'The AI video provider finished the request but returned no usable clip. This scene will use motion animation instead.';
    default:
      return fallbackMessage || 'Animation failed';
  }
};

export default function ProjectPreview() {
  const { id } = useParams();
  const { user, profile, refreshProfile } = useAuth();
  const { isAdmin } = useAdminCheck();
  const { flow } = useOnboardingFlow();
  const { t } = useLanguage();
  const canEdit = !!profile && profile.credits >= 1;
  const userPlan = profile?.plan || 'free';
  const userCredits = profile?.credits ?? 0;
  const planIsFree = !isAdmin && isPlanFree(userPlan) && userCredits < 5;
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
  const [animating, setAnimating] = useState(false);
  const [animatingScene, setAnimatingScene] = useState(-1);
  const [animatedCount, setAnimatedCount] = useState(0);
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

  // Extract video scenes as enriched objects for the player
  const videoScenes = isVideoAd && Array.isArray(dbProject?.generated_images)
    ? dbProject.generated_images.filter((img: any) => img?.url).map((img: any) => ({
        url: img.url,
        voiceoverUrl: img.voiceoverUrl || '',
        videoUrl: img.videoUrl || '',
        videoDurationSeconds: img.videoDurationSeconds || undefined,
        timestamp: img.timestamp || '',
        visual: img.visual || '',
        textOverlay: img.textOverlay || '',
        narration: img.narration || '',
        transition: img.transition || 'crossfade',
        durationMs: img.durationMs || 3000,
      }))
    : [];
  const videoSize = isVideoAd ? (dbProject?.text_content as any)?.intake_inputs?.videoSize || '9:16' : '9:16';

  const handleAnimateScenes = useCallback(async () => {
    if (!id || !videoScenes.length || animating) return;
    setAnimating(true);
    setAnimatedCount(0);

    const videoLength = (dbProject?.text_content as any)?.intake_inputs?.videoLength || 30;
    const sceneDuration = Math.round(videoLength / videoScenes.length);
    const clipSeconds = Math.min(Math.max(sceneDuration, 4), 8);
    let successCount = 0;
    let failureCount = 0;

    for (let i = 0; i < videoScenes.length; i++) {
      const scene = videoScenes[i];
      if (scene.videoUrl) {
        setAnimatedCount(prev => prev + 1);
        successCount += 1;
        continue;
      }

      setAnimatingScene(i);
      try {
        const videoType = (dbProject?.text_content as any)?.intake_inputs?.videoType || 'promotional';
        // Build a clean, safety-friendly animation prompt — no narration text, no violent language
        const cleanVisual = (scene.visual || '')
          .replace(/\b(steal|theft|thief|pickpocket|rob|attack|violence|weapon|knife|gun|blood|kill|murder|assault|fight)\b/gi, '')
          .trim();
        const prompt = `Animate this product scene: ${cleanVisual || 'product showcase'}. Smooth cinematic camera motion, ${videoType} style, professional video ad.`.trim();

        const { data, error } = await supabase.functions.invoke('generate-veo-video', {
          body: {
            projectId: id,
            sceneIndex: i,
            prompt,
            aspectRatio: videoSize,
            imageUrl: scene.url,
            durationSeconds: clipSeconds,
          },
        });

        if (error || !data?.videoUrl) {
          console.error(`Scene ${i} animation failed:`, error || data);
          failureCount += 1;
          const parsedError = error ? await extractFunctionErrorMessage(error) : null;
          const backendMessage = getAnimationFailureMessage(parsedError?.code, parsedError?.message || data?.error || 'Animation failed');
          toast.error(`Scene ${i + 1}: ${backendMessage}`);
          continue;
        }

        successCount += 1;
        videoScenes[i].videoUrl = data.videoUrl;
        setAnimatedCount(prev => prev + 1);
        toast.success(`Scene ${i + 1} animated!`);
      } catch (err: any) {
        console.error(`Scene ${i} error:`, err);
        failureCount += 1;
        toast.error(`Scene ${i + 1}: ${getAnimationFailureMessage(undefined, err.message || 'Failed')}`);
      }
    }

    const { data: refreshed } = await supabase.from('projects').select('*').eq('id', id).single();
    if (refreshed) setDbProject(refreshed);

    setAnimating(false);
    setAnimatingScene(-1);

    if (failureCount === 0 && successCount > 0) {
      toast.success('Video animation complete!');
      return;
    }

    if (successCount > 0) {
      toast.warning(`Animated ${successCount} scene(s). ${failureCount} scene(s) will use motion fallback in the final export.`);
      return;
    }

    toast.error('AI scene animation failed, but you can still export the final video with motion fallback.');
  }, [id, videoScenes, animating, videoSize, dbProject]);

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
    const images = localImages.filter(Boolean);
    if (!images.length) { toast.error(t('preview.noImages')); return; }
    setDownloading(true);
    try {
      const loadImage = async (url: string): Promise<HTMLImageElement> => {
        const res = await fetch(url);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        return new Promise((resolve, reject) => {
          const img = new window.Image();
          img.onload = () => { URL.revokeObjectURL(blobUrl); resolve(img); };
          img.onerror = () => { URL.revokeObjectURL(blobUrl); reject(new Error('Failed to load image')); };
          img.src = blobUrl;
        });
      };

      const loadedImages = await Promise.all(images.map(loadImage));
      const width = Math.max(...loadedImages.map(img => img.width));
      const totalHeight = loadedImages.reduce((sum, img) => sum + (img.height * (width / img.width)), 0);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = totalHeight;
      const ctx = canvas.getContext('2d')!;

      let y = 0;
      for (const img of loadedImages) {
        const scaledHeight = img.height * (width / img.width);
        ctx.drawImage(img, 0, y, width, scaledHeight);
        y += scaledHeight;
      }

      const mimeType = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), mimeType, 0.95));

      const link = document.createElement('a');
      link.download = `${project?.name || 'landing-page'}.${format}`;
      link.href = URL.createObjectURL(blob);
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success(t('preview.downloadedAs', { format: format.toUpperCase() }));
    } catch (err) {
      console.error(err);
      toast.error(t('preview.downloadFailed'));
    } finally {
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
            {videoScenes.length > 0 ? (
              <>
                <VideoAdPlayer scenes={videoScenes} projectName={project.name} videoSize={videoSize} />
                {/* Animate with Veo 3 button */}
                {!videoScenes.every((s: any) => !!s.videoUrl) && (
                  <button
                    onClick={handleAnimateScenes}
                    disabled={animating}
                    className="flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 shadow-lg"
                  >
                    {animating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Animating scene {animatingScene + 1}/{videoScenes.length}...
                        ({animatedCount} done)
                      </>
                    ) : (
                      <>
                        <Film className="w-4 h-4" />
                        🎬 Animate with AI Video (Veo 3)
                      </>
                    )}
                  </button>
                )}
                {videoScenes.every((s: any) => !!s.videoUrl) && (
                  <div className="flex items-center gap-2 text-sm text-green-600">
                    <Check className="w-4 h-4" />
                    All scenes animated with real video!
                  </div>
                )}
              </>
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
