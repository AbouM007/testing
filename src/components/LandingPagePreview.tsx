import { useState, useEffect, useRef, useCallback } from 'react';
import { StyleSeed } from '@/types/project';
import { OrderForm } from './OrderForm';
import { getTranslations } from '@/lib/translations';
import { Loader2, ShoppingBag, Pencil } from 'lucide-react';

/** Renders image on a <canvas> with baked-in watermarks so right-click save includes them */
function WatermarkedImage({ src, alt, isEditing, lazy }: { src: string; alt: string; isEditing: boolean; lazy: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [aspectRatio, setAspectRatio] = useState<number>(9 / 16);
  const [fallback, setFallback] = useState(false);

  const drawWatermark = useCallback((canvas: HTMLCanvasElement, img: HTMLImageElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;

    try {
      ctx.drawImage(img, 0, 0);
      // Test if canvas is tainted (CORS issue)
      ctx.getImageData(0, 0, 1, 1);
    } catch {
      // Canvas tainted — use fallback overlay approach
      setFallback(true);
      return;
    }

    // Draw repeating diagonal "PageZ" watermarks
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    const fontSize = Math.max(img.naturalWidth * 0.06, 28);
    ctx.font = `900 ${fontSize}px sans-serif`;
    ctx.rotate(-30 * Math.PI / 180);

    const diagonal = Math.sqrt(canvas.width ** 2 + canvas.height ** 2);
    const spacing = fontSize * 4;
    for (let y = -diagonal; y < diagonal * 2; y += spacing) {
      for (let x = -diagonal; x < diagonal * 2; x += fontSize * 5) {
        ctx.fillText('PageZ', x, y);
      }
    }
    ctx.restore();
  }, []);

  useEffect(() => {
    setFallback(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setAspectRatio(img.naturalWidth / img.naturalHeight);
      if (canvasRef.current) drawWatermark(canvasRef.current, img);
    };
    img.onerror = () => setFallback(true);
    img.src = src;
  }, [src, drawWatermark]);

  const blockAll = (e: React.SyntheticEvent) => e.preventDefault();

  // Fallback: CSS overlay watermark when canvas CORS fails
  if (fallback) {
    return (
      <div
        ref={containerRef}
        className="w-full relative select-none"
        style={{
          aspectRatio: String(aspectRatio),
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none',
          userSelect: 'none',
        }}
        onContextMenu={blockAll}
        onDragStart={blockAll}
      >
        <img
          src={src}
          alt={alt}
          className={`w-full h-full object-cover pointer-events-none ${isEditing ? 'opacity-50' : ''}`}
          style={{ display: 'block' }}
          loading={lazy ? 'lazy' : 'eager'}
          draggable={false}
        />
        {/* SVG watermark overlay that covers the entire image */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 10 }}>
          <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="wm" x="0" y="0" width="200" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
                <text x="10" y="60" fill="white" fillOpacity="0.18" fontWeight="900" fontSize="28" fontFamily="sans-serif">PageZ</text>
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#wm)" />
          </svg>
        </div>
        {/* Invisible overlay to block all touch/click interactions on the image */}
        <div
          className="absolute inset-0"
          style={{ zIndex: 20, background: 'transparent' }}
          onContextMenu={blockAll}
          onDragStart={blockAll}
          onTouchStart={blockAll}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full select-none"
      style={{
        aspectRatio: String(aspectRatio),
        WebkitTouchCallout: 'none',
        WebkitUserSelect: 'none',
        userSelect: 'none',
      }}
      onContextMenu={blockAll}
    >
      <canvas
        ref={canvasRef}
        className={`w-full h-full ${isEditing ? 'opacity-50' : ''}`}
        style={{ display: 'block', width: '100%', height: '100%' }}
        onDragStart={blockAll}
        onContextMenu={blockAll}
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
}: LandingPagePreviewProps) {
  const t = getTranslations(language);
  const isRTL = t.isRTL;

  const scrollToOrder = () => {
    document.getElementById('order-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const BLOCK_COUNT = 10;

  const BLOCK_LABELS = [
    'Hero', 'Feature Zoom', 'Features Grid', 'Before/After', 'Social Proof',
    'Guarantee', 'How to Use', 'Shipping', 'Offer Stack', 'Final CTA',
  ];

  return (
    <div className="w-full font-sans relative" dir={isRTL ? 'rtl' : 'ltr'} style={{ background: '#111113' }}>
      <div className="w-full" style={{ margin: 0, padding: 0, lineHeight: 0, fontSize: 0 }}>
        {Array.from({ length: BLOCK_COUNT }).map((_, i) => {
          const img = generatedImages[i];
          const isEditing = editingBlock === i;

          if (img) {
            return (
              <div
                key={i}
                className={`w-full relative ${editMode ? 'cursor-pointer' : 'cursor-pointer'} group/block`}
                style={{ marginTop: i > 0 ? '-2px' : 0, lineHeight: 0, fontSize: 0 }}
                onClick={editMode && onEditBlock ? () => onEditBlock(i, img) : scrollToOrder}
                onContextMenu={showWatermark ? (e) => e.preventDefault() : undefined}
              >
                {showWatermark ? (
                  <WatermarkedImage src={img} alt={`${productName} block ${i + 1}`} isEditing={isEditing} lazy={i > 0} />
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
                      <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: styleSeed.hex }}>
                        <Pencil className="w-5 h-5" />
                      </div>
                      <span className="font-medium text-sm">Edit {BLOCK_LABELS[i]}</span>
                    </div>
                  </div>
                )}
                {/* Loading overlay when editing */}
                {isEditing && (
                  <div className="absolute inset-0 flex items-center justify-center"
                    style={{ background: 'rgba(0,0,0,0.7)', lineHeight: 'normal', fontSize: '14px' }}
                  >
                    <div className="flex flex-col items-center gap-3 text-white">
                      <Loader2 className="w-8 h-8 animate-spin" style={{ color: styleSeed.hex }} />
                      <span className="font-medium text-sm">Applying edits…</span>
                    </div>
                  </div>
                )}
              </div>
            );
          }

          return (
            <div
              key={i}
              className="w-full animate-pulse"
              style={{
                aspectRatio: '9/16',
                background: `linear-gradient(180deg, #0a0a0a 0%, ${styleSeed.hex}15 50%, #0a0a0a 100%)`,
                margin: 0,
                padding: 0,
              }}
            />
          );
        })}
      </div>

      <OrderForm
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
          Generating V-Stitch visuals…
        </div>
      )}

      <div
        className="sticky bottom-0 z-50 p-3"
        style={{
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          background: 'linear-gradient(to top, #0a0a0a, #0a0a0aF0, transparent)',
        }}
      >
        <button
          onClick={scrollToOrder}
          className="w-full py-4 rounded-2xl text-base font-bold text-white flex items-center justify-center gap-2 shadow-2xl active:scale-[0.98] transition-transform touch-manipulation"
          style={{ background: styleSeed.hex }}
        >
          <ShoppingBag className="w-5 h-5" />
          {t.buyNow} {price && currency ? `— ${price} ${currency}` : ''}
        </button>
      </div>
    </div>
  );
}
