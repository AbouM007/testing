import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  Sparkles, Zap, Globe, ArrowRight, LayoutTemplate, Clock,
  MousePointer, ShoppingCart, Timer, Video, ImageIcon, Layers,
  Target, Languages, Palette, Download, Play, CheckCircle2,
  Star, Rocket, ChevronRight
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useRef, useState } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useLanguage } from '@/contexts/LanguageContext';
import showcaseNailGun from '@/assets/showcase-nail-gun.webp';
import showcasePowerWasher from '@/assets/showcase-power-washer.webp';
import showcaseHairOil from '@/assets/showcase-hair-oil.webp';

const showcaseItemsData = [
  { name: 'Nail Gun Kit', nameAr: 'مسدس مسامير', color: '#E53E3E', image: showcaseNailGun },
  { name: 'Power Washer', nameAr: 'غسالة ضغط', color: '#E53E3E', image: showcasePowerWasher },
  { name: 'Hair Oil', nameAr: 'زيت الشعر', color: '#C53030', image: showcaseHairOil },
];

function IPhoneMockup({ name, color, delay = 0, image, isMobile, index = 0, generatedIn }: { name: string; color: string; delay?: number; image: string; isMobile: boolean; index?: number; generatedIn: string }) {
  const [hovered, setHovered] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollDistance, setScrollDistance] = useState('-70%');
  const [isScrollable, setIsScrollable] = useState(true);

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

  const updateScrollDistance = () => {
    const img = imgRef.current;
    const container = containerRef.current;

    if (!img || !container || img.naturalHeight <= 0 || img.naturalWidth <= 0) return;

    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;
    const renderedImgHeight = (img.naturalHeight / img.naturalWidth) * containerWidth;
    const needsScroll = renderedImgHeight > containerHeight + 8;

    setIsScrollable(needsScroll);
    setScrollDistance(needsScroll ? `-${renderedImgHeight - containerHeight}px` : '0px');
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
          className="relative rounded-[2rem] sm:rounded-[2.5rem] p-[4px] sm:p-[6px] shadow-2xl cursor-pointer group"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          style={{
            background: 'linear-gradient(145deg, #2a2a2e, #1a1a1e)',
            boxShadow: `0 25px 60px -15px ${color}30, 0 0 80px ${color}10`,
          }}
        >
          <div className="hidden sm:block absolute top-0 left-1/2 -translate-x-1/2 z-20 w-[120px] h-[28px] bg-[#1a1a1e] rounded-b-2xl" />
          <div ref={containerRef} className="relative rounded-[1.7rem] sm:rounded-[2.2rem] overflow-hidden w-[150px] h-[300px] sm:w-[280px] sm:h-[560px] bg-muted">
            <div
              className={`absolute top-0 left-0 ${isScrollable ? 'w-full' : 'w-full h-full'}`}
              style={isScrollable ? {
                animation: `mockup-scroll-img ${scrollDuration} ${scrollDelay} ease-in-out infinite alternate`,
                animationPlayState: hovered ? 'paused' : 'running',
                ['--scroll-distance' as string]: scrollDistance,
              } : undefined}
            >
              <img
                ref={imgRef}
                src={image}
                alt={name}
                loading="eager"
                onLoad={updateScrollDistance}
                className={isScrollable ? 'w-full' : 'w-full h-full object-contain object-top'}
              />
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

function VideoMockup({ src, delay, isActive = true }: { src: string; delay: number; isActive?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.6 }}
      className="flex flex-col items-center"
    >
      <div
        className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl group cursor-pointer"
        style={{ boxShadow: isActive ? '0 25px 60px -15px hsl(var(--primary) / 0.15)' : 'none' }}
        onClick={() => {
          const v = videoRef.current;
          if (!v) return;
          if (v.paused) { v.play(); setPlaying(true); }
          else { v.pause(); setPlaying(false); }
        }}
      >
        <video
          ref={videoRef}
          src={src}
          muted
          loop
          playsInline
          autoPlay
          className="w-full h-auto max-h-[480px] object-cover rounded-2xl sm:rounded-3xl"
        />
        <div className={`absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent ${playing ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'} transition-opacity duration-300 rounded-2xl sm:rounded-3xl flex items-center justify-center`}>
          <Play className="w-12 h-12 text-white/90 drop-shadow-lg" />
        </div>
      </div>
    </motion.div>
  );
}

function MobileVideoCarousel({ videos }: { videos: string[] }) {
  const [activeIndex, setActiveIndex] = useState(1);
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef(0);

  const handleTouchStart = (e: React.TouchEvent) => { touchStart.current = e.touches[0].clientX; };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const diff = touchStart.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      setActiveIndex(prev => diff > 0 ? Math.min(prev + 1, videos.length - 1) : Math.max(prev - 1, 0));
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        ref={containerRef}
        className="relative w-full overflow-visible"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{
            transform: `translateX(calc(50% - ${activeIndex * 55}% - 27.5%))`,
            alignItems: 'center',
          }}
        >
          {videos.map((src, i) => (
            <div
              key={i}
              className="flex-shrink-0 px-1.5 transition-all duration-500"
              style={{
                width: '55%',
                transform: i === activeIndex ? 'scale(1.15)' : 'scale(0.75)',
                opacity: i === activeIndex ? 1 : 0.45,
                zIndex: i === activeIndex ? 10 : 1,
              }}
              onClick={() => setActiveIndex(i)}
            >
              <VideoMockup src={src} delay={0} isActive={i === activeIndex} />
            </div>
          ))}
        </div>
      </div>
      {/* Dots */}
      <div className="flex gap-2">
        {videos.map((_, i) => (
          <button
            key={i}
            onClick={() => setActiveIndex(i)}
            className={`w-2 h-2 rounded-full transition-all duration-300 ${i === activeIndex ? 'bg-primary w-5' : 'bg-muted-foreground/30'}`}
          />
        ))}
      </div>
    </div>
  );
}

export default function Landing() {
  const isMobile = useIsMobile();
  const { t, lang } = useLanguage();
  const showcaseRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: showcaseRef, offset: ['start end', 'end start'] });
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '30%']);

  const trackCTA = () => {
    window.fbq?.('track', 'ViewContent');
    (window as any).ttq?.track('ViewContent');
  };

  const services = [
    {
      icon: LayoutTemplate,
      title: t('landing.serviceLpTitle'),
      description: t('landing.serviceLpDesc'),
      color: 'hsl(var(--primary))',
      bgColor: 'hsl(var(--primary) / 0.08)',
    },
    {
      icon: Video,
      title: t('landing.serviceVideoTitle'),
      description: t('landing.serviceVideoDesc'),
      color: 'hsl(var(--neon-cyan))',
      bgColor: 'hsl(var(--neon-cyan) / 0.08)',
    },
    {
      icon: ImageIcon,
      title: t('landing.serviceAdTitle'),
      description: t('landing.serviceAdDesc'),
      color: 'hsl(var(--neon-pink))',
      bgColor: 'hsl(var(--neon-pink) / 0.08)',
    },
  ];

  const steps = [
    { step: '1', icon: MousePointer, title: t('landing.step1Title'), desc: t('landing.step1Desc') },
    { step: '2', icon: Sparkles, title: t('landing.step2Title'), desc: t('landing.step2Desc') },
    { step: '3', icon: Rocket, title: t('landing.step3Title'), desc: t('landing.step3Desc') },
  ];

  const stats = [
    { value: lang === 'ar' ? 'أقل من 60 ثانية' : '<60s', label: t('landing.generationTime'), icon: Timer },
    { value: '10K+', label: lang === 'ar' ? 'مشروع تم إنشاؤه' : 'Projects Generated', icon: Layers },
    { value: '40+', label: t('landing.languages'), icon: Languages },
    { value: '98%', label: lang === 'ar' ? 'نسبة الرضا' : 'Satisfaction Rate', icon: Star },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-0">

        {/* ─── HERO ─── */}
        <section className="relative overflow-hidden px-5 pt-16 pb-8 sm:pt-20 sm:pb-14">
          {/* Soft gradient blobs */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute -top-32 -left-32 w-[500px] h-[500px] rounded-full opacity-[0.12] blur-[100px]" style={{ background: 'hsl(var(--primary))' }} />
            <div className="absolute -bottom-24 -right-24 w-[400px] h-[400px] rounded-full opacity-[0.08] blur-[100px]" style={{ background: 'hsl(var(--neon-cyan))' }} />
          </div>

          <div className="relative z-10 max-w-4xl mx-auto text-center">
            {/* Friendly badge */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold mb-8"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t('landing.badge')}
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.1 }}
              className="text-4xl sm:text-6xl lg:text-7xl font-black text-foreground leading-[1.08] tracking-tighter mb-6"
            >
              {t('landing.heroTitle1')}
              <span className="text-primary">{t('landing.heroTitle2')}</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.2 }}
              className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto mb-8 leading-relaxed"
            >
              {t('landing.heroDesc')}
            </motion.p>

            {/* CTA Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.35 }}
              className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4"
            >
              <Link
                to="/new"
                onClick={trackCTA}
                className="group flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-primary text-primary-foreground text-sm font-bold hover:shadow-lg hover:shadow-primary/25 hover:scale-[1.03] transition-all duration-300 w-full sm:w-auto justify-center"
              >
                <Sparkles className="w-4 h-4" />
                {t('landing.createFirst')}
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
              <Link
                to="/dashboard"
                className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-secondary text-secondary-foreground text-sm font-semibold hover:bg-secondary/80 transition-all w-full sm:w-auto justify-center"
              >
                {t('landing.viewProjects')}
              </Link>
            </motion.div>

            {/* Service pills */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6, duration: 0.6 }}
              className="flex flex-wrap items-center justify-center gap-2.5 mt-10"
            >
              {[
                { icon: LayoutTemplate, label: t('landing.pillLp'), color: 'hsl(var(--primary))' },
                { icon: Video, label: t('landing.pillVideo'), color: 'hsl(var(--neon-cyan))' },
                { icon: ImageIcon, label: t('landing.pillAd'), color: 'hsl(var(--neon-pink))' },
              ].map(({ icon: PIcon, label, color }) => (
                <div key={label} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-card/60 backdrop-blur-sm text-xs font-medium text-muted-foreground">
                  <PIcon className="w-3.5 h-3.5" style={{ color }} />
                  {label}
                </div>
              ))}
            </motion.div>
          </div>
        </section>

        {/* ─── SOCIAL PROOF STATS ─── */}
        <section className="py-6 sm:py-10 px-5">
          <div className="max-w-4xl mx-auto">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {stats.map(({ icon: Icon, value, label }, i) => (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1, duration: 0.5 }}
                  className="flex flex-col items-center text-center p-5 rounded-2xl bg-card border border-border/50"
                >
                  <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center mb-3">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <p className="text-3xl font-black text-foreground tracking-tight">{value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{label}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── SERVICES ─── */}
        <section className="py-10 sm:py-16 px-5">
          <div className="max-w-5xl mx-auto">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-10">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold mb-5">
                <Layers className="w-3.5 h-3.5" />
                {t('landing.servicesBadge')}
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-foreground tracking-tighter mb-4">
                {t('landing.servicesTitle1')}<span className="text-primary">{t('landing.servicesTitle2')}</span>
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto text-sm sm:text-base leading-relaxed">{t('landing.servicesDesc')}</p>
            </motion.div>

            <div className="grid sm:grid-cols-3 gap-5">
              {services.map(({ icon: Icon, title, description, color, bgColor }, i) => (
                <motion.div
                  key={title}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.12, duration: 0.6 }}
                  className="group relative rounded-2xl p-7 bg-card border border-border/50 hover:border-primary/30 hover:shadow-xl hover:shadow-primary/5 transition-all duration-500"
                >
                  <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5" style={{ background: bgColor }}>
                    <Icon className="w-7 h-7" style={{ color }} />
                  </div>
                  <h3 className="text-lg font-bold text-foreground mb-2">{title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── SHOWCASE ─── */}
        <section ref={showcaseRef} className="relative py-10 sm:py-16 px-5 overflow-hidden">
          <motion.div className="absolute inset-0 pointer-events-none" style={{ y: bgY }}>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full opacity-[0.12] blur-[120px]" style={{ background: 'hsl(var(--primary))' }} />
          </motion.div>

          <div className="relative z-10 max-w-6xl mx-auto">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-8 sm:mb-12">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold mb-5">
                <Clock className="w-3.5 h-3.5" />
                {t('landing.showcaseBadge')}
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-foreground tracking-tighter mb-4">
                {t('landing.showcaseTitle1')}<span className="text-primary">{t('landing.showcaseTitle2')}</span>
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto text-sm sm:text-base leading-relaxed">{t('landing.showcaseDesc')}</p>
            </motion.div>

            <div className={`${isMobile ? 'relative h-[360px] w-full flex items-center justify-center' : 'flex flex-row items-center justify-center gap-10'}`}>
              {showcaseItemsData.map((item, i) => (
                <IPhoneMockup key={item.name} name={lang === 'ar' ? item.nameAr : item.name} color={item.color} image={item.image} isMobile={!!isMobile} delay={i * 0.15} index={i} generatedIn={t('landing.generatedIn')} />
              ))}
            </div>
          </div>
        </section>

        {/* ─── VIDEO SHOWCASE ─── */}
        <section className="py-10 sm:py-16 px-5">
          <div className="max-w-6xl mx-auto">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-8 sm:mb-12">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold mb-5">
                <Video className="w-3.5 h-3.5" />
                {lang === 'ar' ? 'إعلانات فيديو' : 'Video Ads'}
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-foreground tracking-tighter mb-4">
                {lang === 'ar' ? 'إعلانات فيديو ' : 'Scroll-Stopping '}<span className="text-primary">{lang === 'ar' ? 'تجذب الانتباه' : 'Video Ads'}</span>
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto text-sm sm:text-base leading-relaxed">{lang === 'ar' ? 'أنشئ إعلانات فيديو عالية التحويل لـ TikTok و Reels و Facebook — في أقل من دقيقة.' : 'Generate high-converting video creatives for TikTok, Reels & Facebook — in under a minute.'}</p>
            </motion.div>

            {isMobile ? (
              <MobileVideoCarousel videos={['/videos/showcase-vid1.mp4', '/videos/showcase-vid2.mp4', '/videos/showcase-vid3.mp4']} />
            ) : (
              <div className="grid grid-cols-3 gap-8">
                {['/videos/showcase-vid1.mp4', '/videos/showcase-vid2.mp4', '/videos/showcase-vid3.mp4'].map((src, i) => (
                  <VideoMockup key={i} src={src} delay={i * 0.15} />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ─── HOW IT WORKS ─── */}
        <section className="py-10 sm:py-16 px-5">
          <div className="max-w-4xl mx-auto">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-10">
              <h2 className="text-3xl sm:text-4xl font-black text-foreground tracking-tighter mb-3">{t('landing.howItWorks')}</h2>
              <p className="text-muted-foreground text-sm sm:text-base">{t('landing.featuresDesc')}</p>
            </motion.div>

            <div className="grid sm:grid-cols-3 gap-6 sm:gap-8">
              {steps.map(({ step, icon: Icon, title, desc }, i) => (
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.15, duration: 0.6 }}
                  className="relative text-center"
                >
                  {/* Connector line for desktop */}
                  {i < 2 && (
                    <div className="hidden sm:block absolute top-8 left-[60%] w-[calc(100%-20%)] h-px border-t-2 border-dashed border-border" />
                  )}
                  <div className="relative z-10 w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-5">
                    <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-primary text-primary-foreground text-xs font-black flex items-center justify-center shadow-lg">{step}</span>
                    <Icon className="w-7 h-7 text-primary" />
                  </div>
                  <h3 className="font-bold text-foreground mb-2">{title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed max-w-[260px] mx-auto">{desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── FEATURES GRID ─── */}
        <section className="py-10 sm:py-14 px-5 bg-card/40">
          <div className="max-w-5xl mx-auto">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-12">
              <h2 className="text-2xl sm:text-4xl font-black text-foreground tracking-tighter mb-3">{t('landing.featuresTitle')}</h2>
              <p className="text-muted-foreground max-w-lg mx-auto text-sm">{t('landing.featuresDesc')}</p>
            </motion.div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { icon: Sparkles, title: t('landing.feat1Title'), desc: t('landing.feat1Desc') },
                { icon: Target, title: t('landing.feat2Title'), desc: t('landing.feat2Desc') },
                { icon: Globe, title: t('landing.feat3Title'), desc: t('landing.feat3Desc') },
                { icon: Palette, title: t('landing.feat4Title'), desc: t('landing.feat4Desc') },
                { icon: Languages, title: t('landing.feat5Title'), desc: t('landing.feat5Desc') },
                { icon: Download, title: t('landing.feat6Title'), desc: t('landing.feat6Desc') },
              ].map(({ icon: Icon, title, desc }, i) => (
                <motion.div
                  key={title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.06, duration: 0.5 }}
                  className="flex gap-4 p-5 rounded-2xl bg-background border border-border/50 hover:border-primary/20 transition-all duration-300"
                >
                  <div className="shrink-0 w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground mb-1 text-sm">{title}</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── CTA ─── */}
        <section className="py-12 sm:py-18 px-5">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="max-w-3xl mx-auto text-center relative"
          >
            {/* Glow behind CTA */}
            <div className="absolute inset-0 rounded-3xl opacity-20 blur-3xl pointer-events-none" style={{ background: 'hsl(var(--primary))' }} />
            <div className="relative z-10 p-10 sm:p-14 rounded-3xl bg-card border border-border/50">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-6">
                <Rocket className="w-8 h-8 text-primary" />
              </div>
              <h2 className="text-2xl sm:text-4xl font-black text-foreground mb-4 tracking-tighter">{t('landing.ctaTitle')}</h2>
              <p className="text-muted-foreground mb-8 text-sm sm:text-base max-w-lg mx-auto leading-relaxed">{t('landing.ctaDesc')}</p>
              <Link
                to="/new"
                onClick={trackCTA}
                className="group inline-flex items-center gap-2.5 px-10 py-4 rounded-2xl bg-primary text-primary-foreground font-bold hover:shadow-lg hover:shadow-primary/25 hover:scale-[1.03] transition-all duration-300 text-sm"
              >
                <Sparkles className="w-4 h-4" />
                {t('landing.ctaButton')}
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
          </motion.div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
