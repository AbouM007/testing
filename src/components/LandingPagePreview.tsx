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
      {/* If AI images are available, show them as full-bleed sections */}
      {hasImages ? (
        <div className="w-full">
           {Array.from({ length: Math.max(generatedImages.length, sections.length) }).map((_, i) => {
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

             // Fallback placeholder if an image failed to generate
             const title = sections[i]?.content?.title || sections[i]?.content?.headline || '';
             const subtitle = sections[i]?.content?.subheadline || sections[i]?.content?.subtext || '';

             return (
               <div
                 key={i}
                 className="min-h-[40vh] flex flex-col items-center justify-center text-center px-6"
                 style={{ background: `linear-gradient(135deg, ${styleSeed.hex}22, ${styleSeed.hex}08)` }}
               >
                 <h2 className="text-2xl sm:text-3xl font-black text-foreground mb-3 tracking-tight">
                   {title || productName}
                 </h2>
                 {subtitle ? (
                   <p className="text-sm text-muted-foreground max-w-md">{subtitle}</p>
                 ) : null}
               </div>
             );
           })}
        </div>
      ) : (
        /* Fallback: simple placeholder sections when no images */
        <div className="w-full">
          {/* Hero placeholder */}
          <div
            className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6"
            style={{ background: `linear-gradient(135deg, ${styleSeed.hex}33, ${styleSeed.hex}11)` }}
          >
            <div
              className="inline-block px-3 py-1 rounded-full text-xs font-semibold mb-4"
              style={{ background: styleSeed.hex + 'cc', color: '#fff' }}
            >
              ✦ {productName}
            </div>
            <h1 className="text-3xl sm:text-5xl font-black text-foreground leading-tight mb-4 tracking-tight">
              {sections[0]?.content?.headline || productName}
            </h1>
            <p className="text-sm text-muted-foreground mb-4 max-w-md">
              {sections[0]?.content?.subheadline || ''}
            </p>
            {price && currency && (
              <p className="text-2xl font-black mb-6" style={{ color: styleSeed.hex }}>{price} {currency}</p>
            )}
            <button
              onClick={scrollToOrder}
              className="px-7 py-3 rounded-full text-sm font-bold transition-all hover:scale-105 shadow-2xl"
              style={{ background: styleSeed.hex, color: '#fff' }}
            >
              {sections[0]?.content?.cta || t.buyNow}
            </button>
          </div>

          {/* Features placeholder */}
          <div className="py-12 px-6 bg-card">
            <div className="max-w-md mx-auto text-center">
              <h2 className="text-xl font-bold text-foreground mb-6">
                {sections[1]?.content?.title || 'Features'}
              </h2>
              <div className="space-y-3">
                {(sections[1]?.content?.items || sections[1]?.content?.features || []).map((item: any, i: number) => (
                  <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-secondary/50">
                    <div
                      className="w-6 h-6 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                      style={{ background: styleSeed.hex }}
                    >
                      {i + 1}
                    </div>
                    <span className="text-sm text-foreground">{typeof item === 'string' ? item : item?.title || item?.desc || ''}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* CTA placeholder */}
          <div
            className="py-16 px-6 text-center"
            style={{ background: `linear-gradient(180deg, transparent, ${styleSeed.hex}20)` }}
          >
            <h2 className="text-2xl font-black text-foreground mb-3">
              {sections[3]?.content?.headline || sections[4]?.content?.headline || t.buyNow}
            </h2>
            <p className="text-muted-foreground text-sm mb-6">
              {sections[3]?.content?.subtext || sections[4]?.content?.subtext || ''}
            </p>
            <button
              onClick={scrollToOrder}
              className="px-8 py-3 rounded-full text-sm font-bold"
              style={{ background: styleSeed.hex, color: '#fff' }}
            >
              {sections[3]?.content?.buttonText || t.buyNow}
            </button>
          </div>
        </div>
      )}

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
