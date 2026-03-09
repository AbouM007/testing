import { StyleSeed } from '@/types/project';
import { OrderForm } from './OrderForm';
import { getTranslations } from '@/lib/translations';
import { Loader2, ShoppingBag } from 'lucide-react';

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
}: LandingPagePreviewProps) {
  const t = getTranslations(language);
  const isRTL = t.isRTL;

  const scrollToOrder = () => {
    document.getElementById('order-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const BLOCK_COUNT = 10;

  return (
    <div className="w-full font-sans relative" dir={isRTL ? 'rtl' : 'ltr'} style={{ background: '#0a0a0a' }}>
      {/* V-Stitch: Zero-gap seamless image blocks — all text is baked into images by AI */}
      <div className="w-full" style={{ margin: 0, padding: 0, lineHeight: 0, fontSize: 0 }}>
        {Array.from({ length: BLOCK_COUNT }).map((_, i) => {
          const img = generatedImages[i];

          if (img) {
            return (
              <div
                key={i}
                className="w-full relative cursor-pointer"
                style={{ marginTop: i > 0 ? '-4px' : 0, lineHeight: 0, fontSize: 0 }}
                onClick={scrollToOrder}
              >
                <img
                  src={img}
                  alt={`${productName} block ${i + 1}`}
                  className="w-full h-auto"
                  style={{ display: 'block', verticalAlign: 'top' }}
                  loading={i > 0 ? 'lazy' : 'eager'}
                />
              </div>
            );
          }

          // Skeleton placeholder — 9:16 aspect ratio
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
