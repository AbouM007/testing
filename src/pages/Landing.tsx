import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  Sparkles, Zap, Globe, ArrowRight, LayoutTemplate, Clock,
  MousePointer, ShoppingCart, Timer, Video, ImageIcon, Layers,
  Target, Languages, Palette, Download, Play
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useRef, useState } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useLanguage } from '@/contexts/LanguageContext';
import exampleLp1 from '@/assets/example-lp-1.webp';
import exampleLp2 from '@/assets/example-lp-2.webp';
import exampleLp3 from '@/assets/example-lp-3.webp';

const showcaseItems = [
  { name: 'LED Flashlight', color: '#3B82F6', image: exampleLp1 },
  { name: 'Shoe Cabinet', color: '#F97316', image: exampleLp2 },
  { name: 'Security Safe Box', color: '#7C3AED', image: exampleLp3 },
];

function IPhoneMockup({ name, color, delay = 0, image, isMobile, index = 0, generatedIn }: { name: string; color: string; delay?: number; image: string; isMobile: boolean; index?: number; generatedIn: string }) {
  const [hovered, setHovered] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollDistance, setScrollDistance] = useState('-70%');

  const mobileWrapper = isMobile ? {
    position: 'absolute' as const,
    left: '50%',
    top: '50%',
    transform: index === 0
      ? 'translate(-130%, -50%) rotate(-6deg) scale(0.78)'
      : index === 2
        ? 'translate(30%, -50%) rotate(6deg) scale(0.78)'
        : 'translate(-50%, -50%) scale(1)',
    zIndex: index === 1 ? 3 : 1,
  } : undefined;

  const scrollDuration = isMobile ? '20s' : '40s';
  const scrollDelay = `${delay * 2}s`;

  // Calculate proper scroll distance once the image loads
  const updateScrollDistance = () => {
    const img = imgRef.current;
    const container = containerRef.current;
    if (img && container && img.naturalHeight > 0 && img.naturalWidth > 0) {
      // The image is rendered at container width; compute its rendered height
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      const renderedImgHeight = (img.naturalHeight / img.naturalWidth) * containerWidth;
      if (renderedImgHeight > containerHeight) {
        const distance = renderedImgHeight - containerHeight;
        setScrollDistance(`-${distance}px`);
      }
    }
  };

  return (
    <div style={mobileWrapper}>
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '200px' }}
        transition={{ duration: 0.7, delay }}
        className="flex flex-col items-center gap-2 sm:gap-3"
      >
        <div
          className="relative rounded-[2rem] sm:rounded-[2.5rem] p-[4px] sm:p-[6px] shadow-2xl cursor-pointer"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          style={{
            background: 'linear-gradient(145deg, #2a2a2e, #1a1a1e)',
            boxShadow: `0 25px 60px -15px ${color}30, 0 0 80px ${color}10`,
          }}
        >
          <div className="hidden sm:block absolute top-0 left-1/2 -translate-x-1/2 z-20 w-[120px] h-[28px] bg-[#1a1a1e] rounded-b-2xl" />
          <div ref={containerRef} className="relative rounded-[1.7rem] sm:rounded-[2.2rem] overflow-hidden w-[150px] h-[300px] sm:w-[280px] sm:h-[560px]" style={{ backgroundColor: '#111' }}>
            <div
              className="absolute top-0 left-0 w-full"
              style={{
                animation: `mockup-scroll-img ${scrollDuration} ${scrollDelay} ease-in-out infinite alternate`,
                animationPlayState: hovered ? 'paused' : 'running',
                ['--scroll-distance' as string]: scrollDistance,
              }}
            >
              <img ref={imgRef} src={image} alt={name} className="w-full" loading="lazy" onLoad={updateScrollDistance} />
            </div>
          </div>
          <div className="absolute bottom-[4px] sm:bottom-[8px] left-1/2 -translate-x-1/2 w-[40px] sm:w-[100px] h-[3px] sm:h-[4px] bg-white/20 rounded-full" />
        </div>
        <div className="text-center">
          <p className="text-[10px] sm:text-sm font-semibold text-foreground">{name}</p>
          <p className="text-[8px] sm:text-xs text-muted-foreground mt-0.5 hidden sm:block">{generatedIn}</p>
        </div>
      </motion.div>
    </div>
  );
}

function ServiceCard({ icon: Icon, title, description, color, delay = 0 }: { icon: any; title: string; description: string; color: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.6 }}
      className="group relative glass rounded-2xl p-6 sm:p-8 hover:glow-primary transition-all duration-500 overflow-hidden"
    >
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500" style={{ background: `radial-gradient(circle at 50% 0%, ${color}15 0%, transparent 70%)` }} />
      <div className="relative z-10">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5" style={{ background: `${color}15` }}>
          <Icon className="w-7 h-7" style={{ color }} />
        </div>
        <h3 className="text-lg font-bold text-foreground mb-2">{title}</h3>
        <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
      </div>
    </motion.div>
  );
}

export default function Landing() {
  const isMobile = useIsMobile();
  const { t } = useLanguage();
  const showcaseRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: showcaseRef, offset: ['start end', 'end start'] });
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '30%']);

  const trackCTA = () => {
    window.fbq?.('track', 'ViewContent');
    (window as any).ttq?.track('ViewContent');
  };

  const stats = [
    { icon: Timer, value: '<60s', label: t('landing.generationTime') },
    { icon: Layers, value: '3', label: t('landing.servicesCount') },
    { icon: Globe, value: '150+', label: t('landing.countries') },
    { icon: Languages, value: '40+', label: t('landing.languages') },
  ];

  const services = [
    {
      icon: LayoutTemplate,
      title: t('landing.serviceLpTitle'),
      description: t('landing.serviceLpDesc'),
      color: '#22996E',
    },
    {
      icon: Video,
      title: t('landing.serviceVideoTitle'),
      description: t('landing.serviceVideoDesc'),
      color: '#3B82F6',
    },
    {
      icon: ImageIcon,
      title: t('landing.serviceAdTitle'),
      description: t('landing.serviceAdDesc'),
      color: '#F59E0B',
    },
  ];

  const features = [
    { icon: Sparkles, title: t('landing.feat1Title'), desc: t('landing.feat1Desc') },
    { icon: Target, title: t('landing.feat2Title'), desc: t('landing.feat2Desc') },
    { icon: Globe, title: t('landing.feat3Title'), desc: t('landing.feat3Desc') },
    { icon: Palette, title: t('landing.feat4Title'), desc: t('landing.feat4Desc') },
    { icon: Languages, title: t('landing.feat5Title'), desc: t('landing.feat5Desc') },
    { icon: Download, title: t('landing.feat6Title'), desc: t('landing.feat6Desc') },
  ];

  const steps = [
    { step: '01', title: t('landing.step1Title'), desc: t('landing.step1Desc') },
    { step: '02', title: t('landing.step2Title'), desc: t('landing.step2Desc') },
    { step: '03', title: t('landing.step3Title'), desc: t('landing.step3Desc') },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-16">
        {/* Hero */}
        <section className="relative flex flex-col items-center justify-center text-center px-6 pt-16 pb-14 sm:pt-24 sm:pb-20 overflow-hidden">
          <div className="absolute inset-0 page-gradient" />
          <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, hsl(var(--neon) / 0.15) 0%, transparent 50%), radial-gradient(circle at 80% 20%, hsl(var(--neon-cyan) / 0.1) 0%, transparent 50%)' }} />
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="relative z-10 max-w-4xl mx-auto">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              {t('landing.badge')}
            </div>
            <h1 className="text-4xl sm:text-6xl font-black text-foreground leading-tight tracking-tighter mb-5">
              {t('landing.heroTitle1')}
              <br className="hidden sm:block" />
              <span className="text-primary">{t('landing.heroTitle2')}</span>
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto mb-8 leading-relaxed">{t('landing.heroDesc')}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link to="/new" onClick={trackCTA} className="flex items-center gap-2 px-7 py-3.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 hover:scale-105 transition-all">
                <Sparkles className="w-4 h-4" /> {t('landing.createFirst')}
              </Link>
              <Link to="/dashboard" className="flex items-center gap-2 px-7 py-3.5 rounded-xl bg-secondary text-secondary-foreground text-sm font-semibold hover:bg-secondary/80 transition-all">
                {t('landing.viewProjects')} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Mini service pills */}
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.6 }} className="flex flex-wrap items-center justify-center gap-2 mt-8">
              {[
                { icon: LayoutTemplate, label: t('landing.pillLp'), color: '#22996E' },
                { icon: Video, label: t('landing.pillVideo'), color: '#3B82F6' },
                { icon: ImageIcon, label: t('landing.pillAd'), color: '#F59E0B' },
              ].map(({ icon: PIcon, label, color }) => (
                <div key={label} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-card/50 text-xs font-medium text-muted-foreground">
                  <PIcon className="w-3.5 h-3.5" style={{ color }} />
                  {label}
                </div>
              ))}
            </motion.div>
          </motion.div>
        </section>

        {/* Stats */}
        <section className="py-10 sm:py-12 px-6 border-y border-border bg-card/50">
          <div className="max-w-4xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-6">
            {stats.map(({ icon: Icon, value, label }, i) => (
              <motion.div key={label} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }} className="text-center">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-2"><Icon className="w-5 h-5 text-primary" /></div>
                <p className="text-2xl font-black text-foreground tracking-tight">{value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Services — the 3 pillars */}
        <section className="py-16 sm:py-20 px-6">
          <div className="max-w-5xl mx-auto">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-12">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-4">
                <Layers className="w-3.5 h-3.5" />
                {t('landing.servicesBadge')}
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-foreground tracking-tighter mb-3">
                {t('landing.servicesTitle1')}<span className="text-primary">{t('landing.servicesTitle2')}</span>
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto text-sm sm:text-base">{t('landing.servicesDesc')}</p>
            </motion.div>
            <div className="grid sm:grid-cols-3 gap-5">
              {services.map((service, i) => (
                <ServiceCard key={service.title} {...service} delay={i * 0.15} />
              ))}
            </div>
          </div>
        </section>

        {/* Showcase — LP examples */}
        <section ref={showcaseRef} className="relative py-16 sm:py-20 px-6 overflow-hidden bg-card/30">
          <motion.div className="absolute inset-0 pointer-events-none" style={{ y: bgY }}>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full opacity-20 blur-3xl" style={{ background: 'radial-gradient(circle, hsl(var(--primary)) 0%, transparent 70%)' }} />
          </motion.div>
          <div className="relative z-10 max-w-6xl mx-auto">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-10 sm:mb-14">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-4">
                <Clock className="w-3.5 h-3.5" />
                {t('landing.showcaseBadge')}
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-foreground tracking-tighter mb-3">
                {t('landing.showcaseTitle1')}<span className="text-primary">{t('landing.showcaseTitle2')}</span>
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto text-sm sm:text-base">{t('landing.showcaseDesc')}</p>
            </motion.div>
            <div className={`${isMobile ? 'relative h-[360px] w-full flex items-center justify-center' : 'flex flex-row items-center justify-center gap-10'}`}>
              {showcaseItems.map((item, i) => (
                <IPhoneMockup key={item.name} name={item.name} color={item.color} image={item.image} isMobile={!!isMobile} delay={i * 0.15} index={i} generatedIn={t('landing.generatedIn')} />
              ))}
            </div>
          </div>
        </section>

        {/* Features grid */}
        <section className="py-14 sm:py-18 px-6">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-center text-2xl sm:text-3xl font-bold text-foreground mb-3 tracking-tight">{t('landing.featuresTitle')}</h2>
            <p className="text-center text-muted-foreground mb-10 max-w-xl mx-auto text-sm">{t('landing.featuresDesc')}</p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {features.map(({ icon: Icon, title, desc }, i) => (
                <motion.div key={title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="glass rounded-xl p-5 hover:glow-primary transition-all duration-300">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-3"><Icon className="w-5 h-5 text-primary" /></div>
                  <h3 className="font-semibold text-foreground mb-1.5 text-sm">{title}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="py-14 sm:py-18 px-6 bg-card/50">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-center text-2xl sm:text-3xl font-bold text-foreground mb-10 tracking-tight">{t('landing.howItWorks')}</h2>
            <div className="grid sm:grid-cols-3 gap-6">
              {steps.map(({ step, title, desc }, i) => (
                <motion.div key={step} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.15 }} className="text-center">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
                    <span className="text-base font-black text-primary">{step}</span>
                  </div>
                  <h3 className="font-semibold text-foreground mb-1.5 text-sm">{title}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-14 sm:py-18 px-6 text-center">
          <div className="max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-black text-foreground mb-3 tracking-tight">{t('landing.ctaTitle')}</h2>
            <p className="text-muted-foreground mb-6 text-sm sm:text-base">{t('landing.ctaDesc')}</p>
            <Link to="/new" onClick={trackCTA} className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 hover:scale-105 transition-all text-sm">
              <Sparkles className="w-4 h-4" /> {t('landing.ctaButton')}
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
