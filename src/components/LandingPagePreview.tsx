import { StyleSeed } from '@/types/project';
import { OrderForm } from './OrderForm';
import { getTranslations } from '@/lib/translations';
import { Loader2, ShoppingBag } from 'lucide-react';

interface TextContent {
  hero?: { headline?: string; subtitle?: string };
  featureZoom?: { headline?: string; subtitle?: string };
  beforeAfter?: { beforeLabel?: string; afterLabel?: string; problemLine?: string; solutionLine?: string };
  socialProof?: { quote1?: string; name1?: string; quote2?: string; name2?: string };
  cta?: { headline?: string; price?: string; buttonText?: string };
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
  textContent?: TextContent;
  isNonLatin?: boolean;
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
  textContent,
  isNonLatin = false,
}: LandingPagePreviewProps) {
  const t = getTranslations(language);
  const isRTL = t.isRTL;

  const scrollToOrder = () => {
    document.getElementById('order-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const BLOCK_COUNT = 5;

  // Block-specific text overlays for non-Latin languages
  const overlays: Array<{ lines: Array<{ text: string; size: string; color: string; weight: string }> }> = isNonLatin && textContent ? [
    // Block 1: Hero
    {
      lines: [
        { text: textContent.hero?.headline || productName, size: 'text-3xl', color: 'white', weight: 'font-black' },
        { text: textContent.hero?.subtitle || '', size: 'text-base', color: 'rgba(255,255,255,0.7)', weight: 'font-normal' },
        { text: price && currency ? `${price} ${currency}` : '', size: 'text-xl', color: styleSeed.hex, weight: 'font-bold' },
      ].filter(l => l.text),
    },
    // Block 2: Feature Zoom
    {
      lines: [
        { text: textContent.featureZoom?.headline || '', size: 'text-2xl', color: styleSeed.hex, weight: 'font-bold' },
        { text: textContent.featureZoom?.subtitle || '', size: 'text-sm', color: 'white', weight: 'font-normal' },
      ].filter(l => l.text),
    },
    // Block 3: Before/After
    {
      lines: [
        { text: textContent.beforeAfter?.beforeLabel || '', size: 'text-xl', color: '#ef4444', weight: 'font-bold' },
        { text: textContent.beforeAfter?.problemLine || '', size: 'text-sm', color: 'rgba(255,255,255,0.6)', weight: 'font-normal' },
        { text: textContent.beforeAfter?.afterLabel || '', size: 'text-xl', color: styleSeed.hex, weight: 'font-bold' },
        { text: textContent.beforeAfter?.solutionLine || '', size: 'text-sm', color: 'white', weight: 'font-normal' },
      ].filter(l => l.text),
    },
    // Block 4: Social Proof
    {
      lines: [
        { text: `"${textContent.socialProof?.quote1 || ''}"`, size: 'text-base', color: 'white', weight: 'font-medium' },
        { text: `— ${textContent.socialProof?.name1 || ''}`, size: 'text-sm', color: styleSeed.hex, weight: 'font-bold' },
        { text: `"${textContent.socialProof?.quote2 || ''}"`, size: 'text-base', color: 'white', weight: 'font-medium' },
        { text: `— ${textContent.socialProof?.name2 || ''}`, size: 'text-sm', color: styleSeed.hex, weight: 'font-bold' },
      ].filter(l => l.text && l.text !== '""' && l.text !== '— '),
    },
    // Block 5: CTA
    {
      lines: [
        { text: textContent.cta?.headline || '', size: 'text-3xl', color: 'white', weight: 'font-black' },
        { text: price && currency ? `${price} ${currency}` : '', size: 'text-2xl', color: styleSeed.hex, weight: 'font-bold' },
        { text: textContent.cta?.buttonText || '', size: 'text-lg', color: 'white', weight: 'font-bold' },
      ].filter(l => l.text),
    },
  ] : [];

  return (
    <div className="w-full font-sans relative" dir={isRTL ? 'rtl' : 'ltr'} style={{ background: '#0a0a0a' }}>
      {/* V-Stitch: Zero-gap seamless image blocks */}
      <div className="w-full" style={{ margin: 0, padding: 0, lineHeight: 0 }}>
        {Array.from({ length: BLOCK_COUNT }).map((_, i) => {
          const img = generatedImages[i];
          const overlay = overlays[i];

          return (
            <div key={i} className="relative w-full" style={{ margin: 0, padding: 0 }}>
              {img ? (
                <img
                  src={img}
                  alt={`${productName} block ${i + 1}`}
                  className="w-full h-auto block"
                  style={{ margin: 0, padding: 0, display: 'block' }}
                  loading={i > 0 ? 'lazy' : 'eager'}
                />
              ) : (
                <div
                  className="w-full animate-pulse"
                  style={{
                    aspectRatio: '9/16',
                    background: `linear-gradient(180deg, #0a0a0a 0%, ${styleSeed.hex}15 50%, #0a0a0a 100%)`,
                    margin: 0,
                    padding: 0,
                  }}
                />
              )}

              {/* Text overlay for non-Latin scripts */}
              {isNonLatin && overlay && overlay.lines.length > 0 && img && (
                <div
                  className="absolute inset-0 flex flex-col justify-end p-6 gap-2"
                  style={{
                    background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.3) 40%, transparent 70%)',
                    lineHeight: 'normal',
                  }}
                  dir={isRTL ? 'rtl' : 'ltr'}
                >
                  {overlay.lines.map((line, li) => (
                    <span
                      key={li}
                      className={`${line.size} ${line.weight} leading-tight`}
                      style={{ color: line.color, textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}
                    >
                      {line.text}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Order Form */}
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

      {/* Sticky Buy Now */}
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
