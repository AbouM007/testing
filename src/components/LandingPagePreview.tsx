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

  const hasImages = generatedImages.some(img => img && img.length > 0);

  return (
    <div className="w-full font-sans relative" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Images only (no text sections) */}
      <div className="w-full">
        {Array.from({ length: Math.max(6, generatedImages.length) }).map((_, i) => {
          const img = generatedImages[i];
          if (img) {
            return (
              <div key={i} className="w-full">
                <img
                  src={img}
                  alt={`${productName} section ${i + 1}`}
                  className="w-full h-auto block"
                  loading={i > 0 ? 'lazy' : 'eager'}
                />
              </div>
            );
          }

          // Skeleton placeholder (image failed or still generating)
          return (
            <div key={i} className="w-full">
              <div className="w-full aspect-[16/9] bg-secondary/60 animate-pulse" />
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
        <div className="py-8 flex items-center justify-center gap-2 text-muted-foreground text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          Generating visuals with AI…
        </div>
      )}

      {/* Sticky Buy Now button — safe area for notched phones */}
      <div className="sticky bottom-0 z-50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/95 to-transparent">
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
