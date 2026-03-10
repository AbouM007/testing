import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Sparkles, Zap, Globe, ArrowRight, LayoutGrid, Clock, MousePointer, ShoppingCart, Timer } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useRef, useState } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import exampleLp1 from '@/assets/example-lp-1.png';
import exampleLp2 from '@/assets/example-lp-2.png';
import exampleLp3 from '@/assets/example-lp-3.png';

const features = [
  { icon: Sparkles, title: 'AI-Powered Copy', desc: 'PAS framework copy auto-localized to your target market' },
  { icon: Zap, title: 'Style Seed System', desc: 'Every project gets a unique visual DNA for consistent images' },
  { icon: Globe, title: '12+ Languages', desc: 'Generate landing pages for any market, any language' },
  { icon: LayoutGrid, title: 'Export Ready', desc: 'Publish instantly or download high-res images' },
];

const stats = [
  { icon: Timer, value: '<60s', label: 'Generation time' },
  { icon: MousePointer, value: '10', label: 'Cinematic blocks' },
  { icon: Globe, value: '12+', label: 'Languages' },
  { icon: ShoppingCart, value: '∞', label: 'Products' },
];

const showcaseItems = [
  { url: 'https://pagez.lovable.app/p/high-power-telescopic-zoom-led-flashlight-with-cob-sidelight', name: 'LED Flashlight', color: '#3B82F6', image: exampleLp1 },
  { url: 'https://pagez.lovable.app/p/portable-multi-layer-fabric-shoe-rack-space-saving-wardrobe', name: 'Shoe Cabinet', color: '#F97316', image: exampleLp2 },
  { url: 'https://pagez.lovable.app/p/mini-digital-electronic-security-safe-box-with-key-access', name: 'Security Safe Box', color: '#7C3AED', image: exampleLp3 },
];

function IPhoneMockup({ url, name, color, delay = 0, image, isMobile, index = 0 }: { url: string; name: string; color: string; delay?: number; image: string; isMobile: boolean; index?: number }) {
  const [loaded, setLoaded] = useState(false);
  const [inView, setInView] = useState(false);
  const [hovered, setHovered] = useState(false);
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

  return (
    <div style={mobileWrapper}>
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      onViewportEnter={() => setInView(true)}
      viewport={{ once: true, margin: '200px' }}
      transition={{ duration: 0.7, delay }}
      className="flex flex-col items-center gap-2 sm:gap-4"
    >
      {/* iPhone frame */}
      <div
        className="relative rounded-[2rem] sm:rounded-[2.5rem] p-[4px] sm:p-[6px] shadow-2xl cursor-pointer"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          background: 'linear-gradient(145deg, #2a2a2e, #1a1a1e)',
          boxShadow: `0 25px 60px -15px ${color}30, 0 0 80px ${color}10`,
        }}
      >
        {/* Notch — hidden on mobile for space */}
        <div className="hidden sm:block absolute top-0 left-1/2 -translate-x-1/2 z-20 w-[120px] h-[28px] bg-[#1a1a1e] rounded-b-2xl" />
        {/* Screen */}
        <div className="relative rounded-[1.7rem] sm:rounded-[2.2rem] overflow-hidden bg-black w-[150px] h-[300px] sm:w-[280px] sm:h-[570px]">
          {isMobile ? (
            /* Static image on mobile — high quality, scrolling */
            <div
              className="absolute top-0 left-0"
              style={{
                width: '300px',
                animation: `mockup-scroll-img 20s ${delay * 2}s ease-in-out infinite alternate`,
              }}
            >
              <img src={image} alt={name} style={{ width: '300px', imageRendering: 'auto' }} />
            </div>
          ) : (
            <>
              {/* Status bar */}
              <div className="absolute top-0 left-0 right-0 z-10 h-10 flex items-center justify-between px-6 text-[9px] font-semibold text-white/80">
                <span>9:41</span>
                <div className="flex items-center gap-1">
                  <div className="w-3.5 h-2 border border-white/60 rounded-[2px] relative">
                    <div className="absolute inset-[1px] right-[2px] bg-white/60 rounded-[1px]" />
                  </div>
                </div>
              </div>
              {/* Loading skeleton */}
              {!loaded && (
                <div className="absolute inset-0 z-[5] flex flex-col items-center justify-center gap-3 bg-black/90">
                  <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span className="text-[10px] text-muted-foreground">Loading preview...</span>
                </div>
              )}
              {/* Live LP iframe */}
              {inView && (
                <div 
                  className="absolute top-0 left-0"
                  style={{
                    width: '430px',
                    height: '8000px',
                    transform: 'scale(0.6512)',
                    transformOrigin: 'top left',
                    animation: loaded ? 'mockup-scroll 80s ease-in-out infinite alternate' : 'none',
                    animationPlayState: hovered ? 'paused' : 'running',
                  }}
                >
                  <iframe
                    src={url}
                    title={name}
                    className="border-0 pointer-events-none"
                    onLoad={() => setLoaded(true)}
                    style={{
                      width: '430px',
                      height: '8000px',
                    }}
                  />
                </div>
              )}
            </>
          )}
        </div>
        {/* Home indicator */}
        <div className="absolute bottom-[4px] sm:bottom-[8px] left-1/2 -translate-x-1/2 w-[40px] sm:w-[100px] h-[3px] sm:h-[4px] bg-white/20 rounded-full" />
      </div>
      {/* Label */}
      <div className="text-center">
        <p className="text-[10px] sm:text-sm font-semibold text-foreground">{name}</p>
        <p className="text-[8px] sm:text-xs text-muted-foreground mt-0.5 hidden sm:block">Generated in &lt;60 seconds</p>
      </div>
    </motion.div>
    </div>
  );
}

export default function Landing() {
  const isMobile = useIsMobile();
  const showcaseRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: showcaseRef,
    offset: ['start end', 'end start'],
  });
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '30%']);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-16">
        {/* Hero */}
        <section className="relative min-h-screen flex flex-col items-center justify-center text-center px-6 overflow-hidden">
          <div className="absolute inset-0 page-gradient" />
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage: 'radial-gradient(circle at 20% 50%, hsl(var(--neon) / 0.15) 0%, transparent 50%), radial-gradient(circle at 80% 20%, hsl(var(--neon-cyan) / 0.1) 0%, transparent 50%)',
            }}
          />
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="relative z-10 max-w-4xl mx-auto"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-8">
              <Sparkles className="w-3.5 h-3.5" />
              AI-Driven Landing Page Factory
            </div>
            <h1 className="text-5xl sm:text-7xl font-black text-foreground leading-tight tracking-tighter mb-6">
              Cinematic landing pages,{' '}
              <span className="text-primary">generated in seconds</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
              Input 5 data points about your product. PageZ generates a high-converting,
              visually seamless vertical story — ready for TikTok, Instagram, and beyond.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <Link
                to="/new"
                className="flex items-center gap-2 px-7 py-3.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 hover:scale-105 transition-all"
              >
                <Sparkles className="w-4 h-4" /> Create Your First Page
              </Link>
              <Link
                to="/dashboard"
                className="flex items-center gap-2 px-7 py-3.5 rounded-xl bg-secondary text-secondary-foreground text-sm font-semibold hover:bg-secondary/80 transition-all"
              >
                View Projects <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>
          {/* Scrolling indicator */}
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="absolute bottom-10 left-1/2 -translate-x-1/2 w-5 h-8 rounded-full border-2 border-muted-foreground/30 flex items-start justify-center pt-1.5"
          >
            <div className="w-1 h-2 bg-muted-foreground/50 rounded-full" />
          </motion.div>
        </section>

        {/* Stats */}
        <section className="py-16 px-6 border-y border-border bg-card/50">
          <div className="max-w-4xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-8">
            {stats.map(({ icon: Icon, value, label }, i) => (
              <motion.div
                key={label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="text-center"
              >
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
                  <Icon className="w-5 h-5 text-primary" />
                </div>
                <p className="text-2xl font-black text-foreground tracking-tight">{value}</p>
                <p className="text-xs text-muted-foreground mt-1">{label}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Showcase — iPhone Mockups */}
        <section ref={showcaseRef} className="relative py-28 px-6 overflow-hidden">
          {/* Background glow */}
          <motion.div
            className="absolute inset-0 pointer-events-none"
            style={{ y: bgY }}
          >
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full opacity-20 blur-3xl"
              style={{ background: 'radial-gradient(circle, hsl(var(--primary)) 0%, transparent 70%)' }}
            />
          </motion.div>

          <div className="relative z-10 max-w-6xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-center mb-16"
            >
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-6">
                <Clock className="w-3.5 h-3.5" />
                Real Examples — Generated in Under 60 Seconds
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-foreground tracking-tighter mb-4">
                From product link to{' '}
                <span className="text-primary">cinematic story</span>
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                Each of these landing pages was created by PageZ in less than 60 seconds.
                No design skills. No templates. Just AI magic.
              </p>
            </motion.div>

            {/* iPhone Carousel */}
            <div className={`${isMobile ? 'relative h-[360px] w-full flex items-center justify-center' : 'flex flex-row items-center justify-center gap-10'}`}>
              {showcaseItems.map((item, i) => (
                <IPhoneMockup
                  key={item.name}
                  url={item.url}
                  name={item.name}
                  color={item.color}
                  image={item.image}
                  isMobile={!!isMobile}
                  delay={i * 0.15}
                  index={i}
                />
              ))}
            </div>

            {/* Floating badge */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: 0.5 }}
              className="flex items-center justify-center mt-12"
            >
              <div className="inline-flex items-center gap-3 px-6 py-3 rounded-2xl bg-card border border-border shadow-lg">
                <div className="flex -space-x-2">
                  {['#7C3AED', '#3B82F6', '#F97316'].map((c) => (
                    <div key={c} className="w-7 h-7 rounded-full border-2 border-card" style={{ background: c }} />
                  ))}
                </div>
                <div className="text-left">
                  <p className="text-sm font-semibold text-foreground">3 styles available</p>
                  <p className="text-xs text-muted-foreground">Basic · Detailed · Simple</p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Features */}
        <section className="py-24 px-6 bg-card">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-center text-3xl font-bold text-foreground mb-4 tracking-tight">
              Everything you need to dominate your market
            </h2>
            <p className="text-center text-muted-foreground mb-14 max-w-xl mx-auto">
              PageZ combines AI copywriting, image generation, and a cinematic design system into one seamless workflow.
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {features.map(({ icon: Icon, title, desc }, i) => (
                <motion.div
                  key={title}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className="glass rounded-xl p-6 hover:glow-primary transition-all duration-300"
                >
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">{title}</h3>
                  <p className="text-sm text-muted-foreground">{desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="py-24 px-6">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-center text-3xl font-bold text-foreground mb-14 tracking-tight">
              How it works
            </h2>
            <div className="grid sm:grid-cols-3 gap-8">
              {[
                { step: '01', title: 'Paste your product link', desc: 'We auto-fetch product name, description, and images.' },
                { step: '02', title: 'Choose style & language', desc: 'Pick a brand color, LP type, and target language.' },
                { step: '03', title: 'Get your landing page', desc: '10 cinematic blocks generated in under 60 seconds.' },
              ].map(({ step, title, desc }, i) => (
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.15 }}
                  className="text-center"
                >
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                    <span className="text-lg font-black text-primary">{step}</span>
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">{title}</h3>
                  <p className="text-sm text-muted-foreground">{desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-24 px-6 text-center">
          <div className="max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-black text-foreground mb-4 tracking-tight">
              Ready to build your first cinematic story?
            </h2>
            <p className="text-muted-foreground mb-8">No design skills required. No templates. Just results.</p>
            <Link
              to="/new"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 hover:scale-105 transition-all text-sm"
            >
              <Sparkles className="w-4 h-4" /> Start Building — It's Free
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
