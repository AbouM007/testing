import { useState, useEffect, useRef, useCallback } from 'react';
import { StyleSeed, getPrimaryHex } from '@/types/project';
import { OrderForm } from './OrderForm';
import { getTranslations } from '@/lib/translations';
import { Loader2, ShoppingBag, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';

/**
 * Fetches an image through the server-side watermark proxy.
 * The original URL is never exposed to the browser — only the edge function knows it.
 */
const BLOCK_LABELS_LOADING_EN = [
  'Hero section', 'Feature zoom', 'Features grid', 'Before & After', 'Social proof',
  'Guarantee', 'How to use', 'Shipping info', 'Offer stack', 'Final CTA',
];
const BLOCK_LABELS_LOADING_AR = [
  'القسم الرئيسي', 'تكبير الميزة', 'شبكة المميزات', 'قبل وبعد', 'إثبات اجتماعي',
  'الضمان', 'طريقة الاستخدام', 'معلومات الشحن', 'حزمة العرض', 'الدعوة النهائية',
];

function ImageLoadingSkeleton({ blockIndex, brandHex }: { blockIndex: number; brandHex?: string }) {
  const { lang } = useLanguage();
  const labels = lang === 'ar' ? BLOCK_LABELS_LOADING_AR : BLOCK_LABELS_LOADING_EN;
  const color = brandHex || '#7C3AED';
  return (
    <div
      className="w-full relative overflow-hidden bg-muted/50"
      style={{ aspectRatio: '9/16' }}
    >
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, transparent 0%, ${color}08 30%, ${color}12 50%, ${color}08 70%, transparent 100%)` }} />
      <div className="absolute inset-0 animate-shimmer" style={{ background: `linear-gradient(90deg, transparent 0%, ${color}15 50%, transparent 100%)`, backgroundSize: '200% 100%', animation: 'shimmer 2s infinite linear' }} />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${color}20` }}>
          <Loader2 className="w-5 h-5 animate-spin" style={{ color }} />
        </div>
        <div className="space-y-1 text-center">
          <p className="text-xs font-medium" style={{ color: `${color}CC` }}>
            {lang === 'ar' ? 'جارٍ تحضير' : 'Preparing'} {labels[blockIndex] || (lang === 'ar' ? `بلوك ${blockIndex + 1}` : `Block ${blockIndex + 1}`)}
          </p>
          <p className="text-[10px] text-white/30">{lang === 'ar' ? 'جارٍ الإنهاء خلال ثوانٍ…' : 'Finalizing in a few seconds…'}</p>
        </div>
        <div className="flex gap-1.5 mt-1">
          {[0, 1, 2].map(i => (
            <div key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: color, animation: `pulse 1.5s ${i * 0.3}s infinite`, opacity: 0.4 }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ServerWatermarkedImage({ projectId, blockIndex, imageUrl, alt, isEditing, lazy, brandHex, cacheKey, versionIndex }: {
  projectId: string;
  blockIndex: number;
  imageUrl: string;
  alt: string;
  isEditing: boolean;
  lazy: boolean;
  brandHex?: string;
  cacheKey?: string;
  versionIndex?: number;
}) {
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [shouldLoad, setShouldLoad] = useState(!lazy);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!lazy || shouldLoad) return;

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '800px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [lazy, shouldLoad]);

  useEffect(() => {
    if (!shouldLoad) return;

    let revoke = '';
    const fetchImage = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const baseUrl = import.meta.env.VITE_SUPABASE_URL || `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co`;
        const cacheBust = `${cacheKey || 'default'}_${Date.now()}`;
        const params = new URLSearchParams({
          project_id: projectId,
          block: String(blockIndex),
          v: cacheBust,
        });

        if (typeof versionIndex === 'number') {
          params.set('version', String(versionIndex));
        }

        const res = await fetch(
          `${baseUrl}/functions/v1/serve-image?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${session?.access_token || ''}`,
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '',
            },
          }
        );
        if (!res.ok) throw new Error('Failed to fetch');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        revoke = url;
        setBlobUrl(url);
      } catch (e) {
        console.error('Watermark proxy error:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchImage();
    return () => { if (revoke) URL.revokeObjectURL(revoke); };
  }, [projectId, blockIndex, shouldLoad, imageUrl, cacheKey, versionIndex]);

  const blockAll = (e: React.SyntheticEvent) => e.preventDefault();

  if (!shouldLoad || loading || !blobUrl) {
    return (
      <div ref={containerRef}>
        <ImageLoadingSkeleton blockIndex={blockIndex} brandHex={brandHex} />
      </div>
    );
  }

  return (
    <div
      className="w-full select-none"
      style={{
        WebkitTouchCallout: 'none',
        WebkitUserSelect: 'none',
        userSelect: 'none',
      }}
      onContextMenu={blockAll}
      onDragStart={blockAll}
    >
      <img
        src={blobUrl}
        alt={alt}
        className={`w-full ${isEditing ? 'opacity-50' : ''}`}
        style={{ display: 'block', width: '100%', verticalAlign: 'top' }}
        loading={lazy ? 'lazy' : 'eager'}
        draggable={false}
        onContextMenu={blockAll}
        onDragStart={blockAll}
      />
    </div>
  );
}

interface LandingPagePreviewProps {
  sections: any[];
  styleSeed: StyleSeed;
  productName: string;
  generatedImages?: string[];
  isGenerating?: boolean;
  language?: string;
  price?: string;
  currency?: string;
  projectId?: string;
  editMode?: boolean;
  onEditBlock?: (blockIndex: number, currentImageUrl: string) => void;
  editingBlock?: number | null;
  showWatermark?: boolean;
  versionIndex?: number;
}

export function LandingPagePreview({
  sections,
  styleSeed,
  productName,
  generatedImages = [],
  isGenerating,
  language = 'English',
  price,
  currency,
  projectId = 'preview',
  editMode = false,
  onEditBlock,
  editingBlock,
  showWatermark = false,
  versionIndex,
}: LandingPagePreviewProps) {
  const hex = getPrimaryHex(styleSeed.hex);
  const pageT = getTranslations(language);
  const { lang } = useLanguage();
  const isRTL = pageT.isRTL;
  const orderFormId = `order-form-${projectId}-${versionIndex ?? 'current'}`;

  const scrollToOrder = () => {
    document.getElementById(orderFormId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const BLOCK_COUNT = generatedImages.length || 10;

  const BLOCK_LABELS = lang === 'ar' ? BLOCK_LABELS_LOADING_AR : BLOCK_LABELS_LOADING_EN;

  return (
    <div className={`w-full font-sans relative ${generatedImages.length > 0 ? '' : 'bg-background'}`} dir={isRTL ? 'rtl' : 'ltr'} style={generatedImages.length > 0 ? { background: '#111113' } : undefined}>
      {showWatermark && generatedImages[0] && (
        <div
          className="fixed left-0 right-0 z-[999]"
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          style={{
            top: '3.5rem',
            lineHeight: 'normal',
            fontSize: '16px',
            background: `linear-gradient(135deg, ${hex} 0%, #b91c1c 40%, #dc2626 100%)`,
            borderBottom: `3px solid #fbbf24`,
            padding: '16px 20px',
            backdropFilter: 'blur(16px)',
            boxShadow: '0 8px 32px rgba(220, 38, 38, 0.5), 0 2px 8px rgba(0,0,0,0.4)',
          }}
        >
          <div className={`flex items-center justify-between gap-4 max-w-lg mx-auto ${lang === 'ar' ? 'flex-row-reverse' : ''}`}>
            <div className={`flex-1 min-w-0 ${lang === 'ar' ? 'text-right' : 'text-left'}`}>
              <p className="text-white font-extrabold text-base sm:text-lg tracking-wide" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.4)' }}>
                {lang === 'ar' ? '⚡ تريد جودة كاملة بدون علامات مائية؟' : '⚡ Want full-quality, no watermarks?'}
              </p>
              <p className="text-white/80 text-sm sm:text-base mt-1 font-medium">
                {lang === 'ar' ? 'أزل العلامات المائية وافتح تحميلات HD' : 'Remove watermarks & unlock HD downloads'}
              </p>
            </div>
            <a
              href="/pricing"
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 px-6 py-3 rounded-xl text-sm sm:text-base font-extrabold text-red-700 transition-all active:scale-95 hover:scale-105"
              style={{ background: '#fbbf24', boxShadow: '0 4px 16px rgba(251,191,36,0.4)' }}
            >
              {lang === 'ar' ? 'ترقية الآن ←' : 'Upgrade Now →'}
            </a>
          </div>
        </div>
      )}
      <div className="w-full" style={{ margin: 0, padding: 0, lineHeight: 0, fontSize: 0 }}>
        {Array.from({ length: BLOCK_COUNT }).map((_, i) => {
          const img = generatedImages[i];
          const isEditing = editingBlock === i;

          if (img) {
            // Use direct public URL for non-watermark images (much faster loading)
            const useDirectUrl = !showWatermark && img.startsWith('http');
            return (
              <div key={i}>
              <div
                className={`w-full relative ${editMode ? 'cursor-pointer' : 'cursor-pointer'} group/block`}
                style={{ marginTop: i > 0 ? '-2px' : 0, lineHeight: 0, fontSize: 0 }}
                onClick={editMode && onEditBlock ? () => onEditBlock(i, img) : scrollToOrder}
                onContextMenu={showWatermark ? (e) => e.preventDefault() : undefined}
              >
                {showWatermark ? (
                  <ServerWatermarkedImage
                    projectId={projectId}
                    blockIndex={i}
                    imageUrl={img}
                    alt={`${productName} block ${i + 1}`}
                    isEditing={isEditing}
                    lazy={i > 2}
                    brandHex={hex}
                    cacheKey="free"
                    versionIndex={versionIndex}
                  />
                ) : useDirectUrl ? (
                  <img
                    src={img}
                    alt={`${productName} block ${i + 1}`}
                    className={`w-full ${isEditing ? 'opacity-50' : ''}`}
                    style={{ display: 'block', width: '100%', verticalAlign: 'top' }}
                    loading={i > 2 ? 'lazy' : 'eager'}
                    decoding="async"
                  />
                ) : (
                  <img
                    src={img}
                    alt={`${productName} block ${i + 1}`}
                    className={`w-full ${isEditing ? 'opacity-50' : ''}`}
                    style={{ display: 'block', width: '100%', verticalAlign: 'top' }}
                    loading={i > 0 ? 'lazy' : 'eager'}
                  />
                )}
                {/* Blend overlays — top and bottom gradient fades to mask seams between images */}
                {i > 0 && (
                  <div
                    className="absolute top-0 left-0 right-0 pointer-events-none"
                    style={{
                      height: '80px',
                      background: 'linear-gradient(to bottom, #111113 0%, #11111300 100%)',
                    }}
                  />
                )}
                {i < BLOCK_COUNT - 1 && (
                  <div
                    className="absolute bottom-0 left-0 right-0 pointer-events-none"
                    style={{
                      height: '80px',
                      background: 'linear-gradient(to top, #111113 0%, #11111300 100%)',
                    }}
                  />
                )}
                {/* Edit overlay */}
                {editMode && (
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/block:opacity-100 transition-opacity"
                    style={{ background: 'rgba(0,0,0,0.5)', lineHeight: 'normal', fontSize: '14px' }}
                  >
                    <div className="flex flex-col items-center gap-2 text-white">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: hex }}>
                        <RefreshCw className="w-5 h-5" />
                      </div>
                      <span className="font-medium text-sm">{lang === 'ar' ? `إعادة إنشاء ${BLOCK_LABELS[i]}` : `Regenerate ${BLOCK_LABELS[i]}`}</span>
                    </div>
                  </div>
                )}
                {/* Loading overlay when editing */}
                {isEditing && (
                  <div className="absolute inset-0 flex items-center justify-center"
                    style={{ background: 'rgba(0,0,0,0.7)', lineHeight: 'normal', fontSize: '14px' }}
                  >
                    <div className="flex flex-col items-center gap-3 text-white">
                      <Loader2 className="w-8 h-8 animate-spin" style={{ color: hex }} />
                      <span className="font-medium text-sm">{lang === 'ar' ? 'جارٍ إعادة الإنشاء…' : 'Regenerating…'}</span>
                    </div>
                  </div>
                )}
              </div>
              </div>
            );
          }

          return (
            <div
              key={i}
              className="w-full animate-pulse"
              style={{
                aspectRatio: '9/16',
                background: `linear-gradient(180deg, hsl(var(--muted)) 0%, ${hex}15 50%, hsl(var(--muted)) 100%)`,
                margin: 0,
                padding: 0,
              }}
            />
          );
        })}
      </div>

      <OrderForm
        anchorId={orderFormId}
        language={language}
        productName={productName}
        projectId={projectId}
        price={price}
        currency={currency}
        styleSeed={styleSeed}
      />

      {isGenerating && (
        <div className="py-8 flex items-center justify-center gap-2 text-sm" style={{ color: '#999' }}>
          <Loader2 className="w-4 h-4 animate-spin" />
          {lang === 'ar' ? 'جارٍ إنشاء الصور…' : 'Generating V-Stitch visuals…'}
        </div>
      )}

      <div
        className={`sticky bottom-0 z-50 p-3 ${generatedImages.length > 0 ? '' : 'bg-background'}`}
        style={{
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          ...(generatedImages.length > 0 ? { background: 'linear-gradient(to top, #0a0a0a, #0a0a0aF0, transparent)' } : {}),
        }}
      >
        <button
          onClick={scrollToOrder}
          className="w-full py-4 rounded-2xl text-base font-bold text-white flex items-center justify-center gap-2 shadow-2xl active:scale-[0.98] transition-transform touch-manipulation"
          style={{ background: hex }}
        >
          <ShoppingBag className="w-5 h-5" />
          {pageT.buyNow} {price && currency ? `— ${price} ${currency}` : ''}
        </button>
      </div>
    </div>
  );
}
