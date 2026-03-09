import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Sparkles, Zap, Globe, ArrowRight, LayoutGrid } from 'lucide-react';
import { Navbar } from '@/components/Navbar';

const features = [
  { icon: Sparkles, title: 'AI-Powered Copy', desc: 'PAS framework copy auto-localized to your target market' },
  { icon: Zap, title: 'Style Seed System', desc: 'Every project gets a unique visual DNA for consistent images' },
  { icon: Globe, title: '12+ Languages', desc: 'Generate landing pages for any market, any language' },
  { icon: LayoutGrid, title: 'Export Ready', desc: 'Publish to a slug or export clean React/Tailwind code' },
];

export default function Landing() {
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
              Input 5 data points about your product. Pagez generates a high-converting,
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

        {/* Features */}
        <section className="py-24 px-6 bg-card">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-center text-3xl font-bold text-foreground mb-4 tracking-tight">
              Everything you need to dominate your market
            </h2>
            <p className="text-center text-muted-foreground mb-14 max-w-xl mx-auto">
              Pagez combines AI copywriting, image generation, and a cinematic design system into one seamless workflow.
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
