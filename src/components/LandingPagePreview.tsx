import { LandingSection, StyleSeed } from '@/types/project';
import { AnimatedCounter } from './AnimatedCounter';
import { Zap, Target, Smartphone, BarChart3, Search, Code2, ArrowRight, Check, X } from 'lucide-react';

interface LandingPagePreviewProps {
  sections: LandingSection[];
  styleSeed: StyleSeed;
  productName: string;
}

const FEATURE_ICONS = [Zap, Target, Smartphone, BarChart3, Search, Code2];

export function LandingPagePreview({ sections, styleSeed, productName }: LandingPagePreviewProps) {
  return (
    <div className="w-full cinematic-scroll">
      {sections.map((section) => {
        switch (section.type) {
          case 'hero':
            return (
              <div
                key={section.id}
                className="section-seamless relative min-h-[70vh] flex flex-col items-center justify-center text-center px-6 py-20 overflow-hidden"
                style={{ background: `linear-gradient(180deg, ${styleSeed.hex}22, transparent)` }}
              >
                <div className="absolute inset-0 page-gradient" />
                <div className="relative z-10 max-w-3xl mx-auto">
                  <div
                    className="inline-block px-4 py-1.5 rounded-full text-xs font-medium mb-6 border"
                    style={{ borderColor: styleSeed.hex + '60', color: styleSeed.hex }}
                  >
                    ✦ Introducing {productName}
                  </div>
                  <h1 className="text-4xl sm:text-6xl font-black text-foreground leading-tight mb-5 tracking-tight">
                    {section.content.headline}
                  </h1>
                  <p className="text-lg text-muted-foreground max-w-xl mx-auto mb-8">
                    {section.content.subheadline}
                  </p>
                  <button
                    className="px-8 py-3.5 rounded-xl text-sm font-semibold transition-all hover:scale-105"
                    style={{ background: styleSeed.hex, color: '#fff' }}
                  >
                    {section.content.cta} <ArrowRight className="w-4 h-4 inline ml-1" />
                  </button>
                </div>
                {/* Decorative orb */}
                <div
                  className="absolute -bottom-20 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full blur-3xl opacity-20"
                  style={{ background: styleSeed.hex }}
                />
              </div>
            );

          case 'evidence':
            return (
              <div key={section.id} className="section-seamless py-20 px-6 bg-card">
                <div className="max-w-4xl mx-auto">
                  <h2 className="text-sm font-semibold uppercase tracking-widest text-center mb-2" style={{ color: styleSeed.hex }}>
                    Data Lab
                  </h2>
                  <p className="text-center text-muted-foreground mb-12 text-sm">Numbers that speak for themselves</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    {section.content.stats.map((stat: any, i: number) => (
                      <div key={i} className="text-center p-5 rounded-xl bg-secondary/50">
                        <div className="text-3xl sm:text-4xl font-black text-foreground">
                          <AnimatedCounter target={stat.value} suffix={stat.suffix} />
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">{stat.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );

          case 'comparison':
            return (
              <div key={section.id} className="section-seamless py-20 px-6" style={{ background: `${styleSeed.hex}08` }}>
                <div className="max-w-4xl mx-auto">
                  <h2 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-12">
                    {section.content.title}
                  </h2>
                  <div className="grid md:grid-cols-2 gap-6">
                    {/* Before */}
                    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
                      <h3 className="text-sm font-semibold text-destructive mb-4">{section.content.before.label}</h3>
                      <ul className="space-y-3">
                        {section.content.before.points.map((p: string, i: number) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                            <X className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                            {p}
                          </li>
                        ))}
                      </ul>
                    </div>
                    {/* After */}
                    <div className="rounded-xl border p-6" style={{ borderColor: styleSeed.hex + '40', background: styleSeed.hex + '08' }}>
                      <h3 className="text-sm font-semibold mb-4" style={{ color: styleSeed.hex }}>{section.content.after.label}</h3>
                      <ul className="space-y-3">
                        {section.content.after.points.map((p: string, i: number) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                            <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: styleSeed.hex }} />
                            {p}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            );

          case 'features':
            return (
              <div key={section.id} className="section-seamless py-20 px-6 bg-card">
                <div className="max-w-4xl mx-auto">
                  <h2 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-12">
                    {section.content.title}
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {section.content.features.map((f: any, i: number) => {
                      const Icon = FEATURE_ICONS[i % FEATURE_ICONS.length];
                      return (
                        <div key={i} className="p-5 rounded-xl bg-secondary/50 hover:bg-secondary transition-colors">
                          <Icon className="w-5 h-5 mb-3" style={{ color: styleSeed.hex }} />
                          <h4 className="text-sm font-semibold text-foreground mb-1">{f.title}</h4>
                          <p className="text-xs text-muted-foreground">{f.desc}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );

          case 'cta':
            return (
              <div
                key={section.id}
                className="section-seamless py-24 px-6 text-center"
                style={{ background: `linear-gradient(180deg, transparent, ${styleSeed.hex}15)` }}
              >
                <div className="max-w-2xl mx-auto">
                  <h2 className="text-3xl sm:text-4xl font-black text-foreground mb-4">
                    {section.content.headline}
                  </h2>
                  <p className="text-muted-foreground mb-8">{section.content.subtext}</p>
                  <button
                    className="px-10 py-4 rounded-xl text-sm font-semibold hover:scale-105 transition-transform"
                    style={{ background: styleSeed.hex, color: '#fff' }}
                  >
                    {section.content.buttonText}
                  </button>
                </div>
              </div>
            );

          default:
            return null;
        }
      })}
    </div>
  );
}
