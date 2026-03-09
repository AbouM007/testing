import { LandingSection, StyleSeed } from '@/types/project';
import { AnimatedCounter } from './AnimatedCounter';
import { OrderForm } from './OrderForm';
import { getTranslations } from '@/lib/translations';
import { ArrowRight, Check, X, Loader2, ShoppingBag } from 'lucide-react';

interface LandingPagePreviewProps {
  sections: LandingSection[];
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

  return (
    <div className="w-full cinematic-scroll font-sans relative" dir={isRTL ? 'rtl' : 'ltr'}>
      {sections.map((section) => {
        switch (section.type) {
          case 'hero': {
            const heroImg = generatedImages[0];
            return (
              <div key={section.id} className="relative min-h-[75vh] flex flex-col items-center justify-end text-center overflow-hidden">
                {heroImg ? (
                  <img src={heroImg} alt={`${productName} hero`} className="absolute inset-0 w-full h-full object-cover" />
                ) : (
                  <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${styleSeed.hex}44, ${styleSeed.hex}11)` }} />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="relative z-10 px-6 pb-12 max-w-xl mx-auto">
                  <div className="inline-block px-3 py-1 rounded-full text-xs font-semibold mb-4 backdrop-blur-sm" style={{ background: styleSeed.hex + 'cc', color: '#fff' }}>
                    ✦ {productName}
                  </div>
                  <h1 className="text-3xl sm:text-5xl font-black text-white leading-tight mb-4 tracking-tight drop-shadow-lg">
                    {section.content.headline}
                  </h1>
                  <p className="text-sm text-white/80 mb-6 leading-relaxed">{section.content.subheadline}</p>
                  {price && currency && (
                    <p className="text-2xl font-black text-white mb-4 drop-shadow-lg">{price} {currency}</p>
                  )}
                  <button
                    onClick={scrollToOrder}
                    className="px-7 py-3 rounded-full text-sm font-bold transition-all hover:scale-105 shadow-2xl"
                    style={{ background: styleSeed.hex, color: '#fff' }}
                  >
                    {section.content.cta} <ArrowRight className="w-4 h-4 inline ml-1" />
                  </button>
                </div>
              </div>
            );
          }

          case 'evidence':
            return (
              <div key={section.id} className="py-16 px-6 bg-card">
                <div className="max-w-4xl mx-auto">
                  <p className="text-center text-xs font-semibold uppercase tracking-widest mb-8" style={{ color: styleSeed.hex }}>
                    {section.content.sectionLabel || 'The Numbers'}
                  </p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {section.content.stats.map((stat: any, i: number) => (
                      <div key={i} className="text-center p-5 rounded-2xl bg-secondary/60 backdrop-blur">
                        <div className="text-3xl font-black text-foreground">
                          <AnimatedCounter target={stat.value} suffix={stat.suffix} />
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );

          case 'comparison': {
            const lifestyleImg = generatedImages[1];
            return (
              <div key={section.id} className="relative py-0 overflow-hidden">
                {lifestyleImg && (
                  <div className="relative w-full h-64 overflow-hidden">
                    <img src={lifestyleImg} alt="Lifestyle" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-b from-transparent to-background/90" />
                  </div>
                )}
                <div className="px-6 py-12" style={{ background: `${styleSeed.hex}08` }}>
                  <div className="max-w-3xl mx-auto">
                    <h2 className="text-xl sm:text-2xl font-bold text-foreground text-center mb-8">{section.content.title}</h2>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
                        <h3 className="text-xs font-bold text-destructive mb-3 uppercase tracking-wide">{section.content.before.label}</h3>
                        <ul className="space-y-2">
                          {section.content.before.points.map((p: string, i: number) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                              <X className="w-4 h-4 text-destructive shrink-0 mt-0.5" /> {p}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-2xl border p-5" style={{ borderColor: styleSeed.hex + '50', background: styleSeed.hex + '0a' }}>
                        <h3 className="text-xs font-bold mb-3 uppercase tracking-wide" style={{ color: styleSeed.hex }}>{section.content.after.label}</h3>
                        <ul className="space-y-2">
                          {section.content.after.points.map((p: string, i: number) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                              <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: styleSeed.hex }} /> {p}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          case 'features': {
            const featuresImg = generatedImages[2];
            return (
              <div key={section.id} className="py-12 px-6 bg-card">
                <div className="max-w-4xl mx-auto">
                  <h2 className="text-xl sm:text-2xl font-bold text-foreground text-center mb-8">{section.content.title}</h2>
                  {featuresImg && (
                    <div className="w-full h-56 rounded-2xl overflow-hidden mb-8 shadow-lg">
                      <img src={featuresImg} alt="Product features" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {section.content.features.map((f: any, i: number) => (
                      <div key={i} className="p-4 rounded-xl bg-secondary/50 hover:bg-secondary transition-colors">
                        <div className="w-7 h-7 rounded-lg mb-2 flex items-center justify-center text-white text-xs font-bold" style={{ background: styleSeed.hex }}>
                          {i + 1}
                        </div>
                        <h4 className="text-sm font-semibold text-foreground mb-1">{f.title}</h4>
                        <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          }

          case 'cta': {
            const ctaImg = generatedImages[3];
            return (
              <div key={section.id} className="relative overflow-hidden">
                {ctaImg ? (
                  <div className="relative w-full h-72 overflow-hidden">
                    <img src={ctaImg} alt="CTA background" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/20" />
                    <div className="absolute inset-0 flex flex-col items-center justify-end pb-10 px-6 text-center">
                      <h2 className="text-2xl sm:text-3xl font-black text-white mb-3 drop-shadow-lg">{section.content.headline}</h2>
                      <p className="text-white/80 text-sm mb-6">{section.content.subtext}</p>
                      <button
                        onClick={scrollToOrder}
                        className="px-8 py-3.5 rounded-full text-sm font-bold hover:scale-105 transition-transform shadow-2xl"
                        style={{ background: styleSeed.hex, color: '#fff' }}
                      >
                        {section.content.buttonText}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-20 px-6 text-center" style={{ background: `linear-gradient(180deg, transparent, ${styleSeed.hex}20)` }}>
                    <h2 className="text-2xl font-black text-foreground mb-3">{section.content.headline}</h2>
                    <p className="text-muted-foreground text-sm mb-6">{section.content.subtext}</p>
                    <button
                      onClick={scrollToOrder}
                      className="px-8 py-3 rounded-full text-sm font-bold"
                      style={{ background: styleSeed.hex, color: '#fff' }}
                    >
                      {section.content.buttonText}
                    </button>
                  </div>
                )}
              </div>
            );
          }

          default:
            return null;
        }
      })}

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

      {/* Sticky Buy Now button */}
      <div className="sticky bottom-0 z-50 p-3 bg-gradient-to-t from-background via-background/95 to-transparent">
        <button
          onClick={scrollToOrder}
          className="w-full py-3.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 shadow-2xl hover:scale-[1.02] transition-transform"
          style={{ background: styleSeed.hex }}
        >
          <ShoppingBag className="w-4 h-4" />
          {t.buyNow} {price && currency ? `— ${price} ${currency}` : ''}
        </button>
      </div>
    </div>
  );
}
