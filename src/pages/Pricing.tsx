import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Check, MessageCircle, Loader2, Gift, Crown, Star, ShieldCheck, Zap, Sparkles, ChevronDown } from 'lucide-react';
import { CardPaymentIcon } from '@/components/CardPaymentIcon';
import { useLanguage } from '@/contexts/LanguageContext';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { usePaddleCheckout } from '@/hooks/usePaddleCheckout';

/* ── Constants ── */
const MAD_PRICES: Record<string, number> = { tester: 25, starter: 100, pro: 200, expert: 500 };
const MOBILE_VISIBLE_FEATURES = 3;

const TIER_COLORS: Record<string, { border: string; glow: string; text: string; badge: string; btn: string }> = {
  tester: { border: 'border-sky-500/30', glow: 'shadow-sky-500/20', text: 'text-sky-400', badge: 'bg-sky-500/15 text-sky-400', btn: 'from-sky-500 to-sky-600' },
  starter: { border: 'border-emerald-500/40', glow: 'shadow-emerald-500/25', text: 'text-emerald-400', badge: 'bg-emerald-500/15 text-emerald-400', btn: 'from-emerald-500 to-emerald-600' },
  pro: { border: 'border-violet-500/30', glow: 'shadow-violet-500/20', text: 'text-violet-400', badge: 'bg-violet-500/15 text-violet-400', btn: 'from-violet-500 to-violet-600' },
  expert: { border: 'border-amber-500/30', glow: 'shadow-amber-500/20', text: 'text-amber-400', badge: 'bg-amber-500/15 text-amber-400', btn: 'from-amber-500 to-amber-600' },
};

function getTierColor(name: string) {
  return TIER_COLORS[name.toLowerCase()] || TIER_COLORS.tester;
}

function buildWhatsAppUrl(number: string, planName: string, totalPrice: number, credits: number, email?: string) {
  const madPrice = MAD_PRICES[planName.toLowerCase()] ?? totalPrice;
  const emailPart = email ? ` My email: ${email}` : '';
  const message = encodeURIComponent(
    `Hi! I'd like to purchase the *${planName}* plan (${credits} credits for ${madPrice} MAD/month). Please send me payment details.${emailPart}`
  );
  return `https://wa.me/${number}?text=${message}`;
}

interface Plan {
  id: string; name: string; credits: number; price_mad: number; price_per_lp: number;
  features: string[]; is_popular: boolean; stripe_price_id: string | null;
  paddle_price_id: string | null; whop_plan_id: string | null; billing_period: string;
}

/* ════════════════════════════════════════════════════════════════ */
export default function Pricing() {
  const { user, profile } = useAuth();
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [whatsappNumber, setWhatsappNumber] = useState('212657426296');
  const [stripeKey, setStripeKey] = useState('');
  const [stripeEnabled, setStripeEnabled] = useState(true);
  const [paddleEnabled, setPaddleEnabled] = useState(false);
  const [paddleClientToken, setPaddleClientToken] = useState('');
  const [paddleEnvironment, setPaddleEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [whopEnabled, setWhopEnabled] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [expandedFeatures, setExpandedFeatures] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  const { ready: paddleReady, openCheckout: openPaddleCheckout } = usePaddleCheckout({
    clientToken: paddleClientToken, environment: paddleEnvironment,
    enabled: paddleEnabled && !!paddleClientToken,
  });

  useEffect(() => {
    supabase.from('pricing_plans').select('*').eq('is_active', true).order('sort_order')
      .then(({ data }) => { if (data) setPlans(data.map((p: any) => ({ ...p, features: Array.isArray(p.features) ? p.features : [] }))); });
    supabase.from('app_settings').select('key, value')
      .in('key', ['whatsapp_number', 'stripe_publishable_key', 'stripe_enabled', 'paddle_enabled', 'paddle_client_token', 'paddle_environment', 'whop_enabled'])
      .then(({ data }) => {
        if (data) data.forEach((s: any) => {
          if (s.key === 'whatsapp_number') setWhatsappNumber(s.value);
          if (s.key === 'stripe_publishable_key') setStripeKey(s.value);
          if (s.key === 'stripe_enabled') setStripeEnabled(s.value !== 'false');
          if (s.key === 'paddle_enabled') setPaddleEnabled(s.value === 'true');
          if (s.key === 'paddle_client_token') setPaddleClientToken(s.value);
          if (s.key === 'paddle_environment') setPaddleEnvironment(s.value as 'sandbox' | 'production');
          if (s.key === 'whop_enabled') setWhopEnabled(s.value === 'true');
        });
      });
  }, []);

  /* Scroll to popular card on mobile once plans load */
  useEffect(() => {
    if (plans.length === 0) return;
    const popularIdx = plans.findIndex(p => p.is_popular);
    if (popularIdx < 0 || !scrollRef.current) return;
    const container = scrollRef.current;
    const card = container.children[popularIdx] as HTMLElement | undefined;
    if (card) {
      requestAnimationFrame(() => {
        container.scrollTo({ left: card.offsetLeft - (container.offsetWidth - card.offsetWidth) / 2, behavior: 'smooth' });
      });
    }
  }, [plans]);

  const isCurrentPlan = (plan: Plan) => profile?.plan?.toLowerCase() === plan.name.toLowerCase();
  const hasAnyPlan = () => { if (!profile?.plan) return false; const p = profile.plan.toLowerCase(); return p !== 'starter' && p !== 'free' && p !== ''; };

  const handleStripeCheckout = async (plan: Plan) => {
    if (!user) { toast.error('Please sign in to subscribe'); return; }
    setCheckoutLoading(plan.id);
    try {
      const res = await supabase.functions.invoke('create-checkout', { body: { planId: plan.id } });
      if (res.error) throw new Error(res.error.message);
      if (res.data?.url) window.location.href = res.data.url;
    } catch (err: any) { toast.error(err.message || 'Failed to start checkout'); }
    finally { setCheckoutLoading(null); }
  };

  const handlePaddleCheckout = (plan: Plan) => {
    if (!user) { toast.error('Please sign in to subscribe'); return; }
    if (!plan.paddle_price_id) return;
    openPaddleCheckout(plan.paddle_price_id, profile?.email || user.email || '', user.id);
  };

  const isLastPlan = (index: number) => index === plans.length - 1;

  const getPlanDescription = (plan: Plan) => {
    const lps = Math.floor(plan.credits / 5);
    const key = plan.name.toLowerCase();
    if (key === 'tester') return lang === 'ar' ? `أنشئ ${lps} صفحات هبوط + 1 مجانية.` : `Generate ${lps} landing pages + 1 FREE. Perfect for testing.`;
    if (key === 'starter') return lang === 'ar' ? `أنشئ ${lps} صفحات هبوط + 1 مجانية.` : `Generate ${lps} landing pages + 1 FREE. Built for growing sellers.`;
    if (key === 'pro') return lang === 'ar' ? `أنشئ ${lps} صفحات هبوط + 1 مجانية.` : `Generate ${lps} landing pages + 1 FREE. For professional sellers.`;
    return lang === 'ar' ? `أنشئ ${lps} صفحات هبوط + 1 مجانية.` : `Generate ${lps} landing pages + 1 FREE. For agencies & high-volume.`;
  };

  const toggleFeatures = (id: string) => setExpandedFeatures(prev => ({ ...prev, [id]: !prev[id] }));

  /* ── Render a single pricing card ── */
  const renderCard = (plan: Plan, i: number) => {
    const tier = getTierColor(plan.name);
    const hasStripe = !!plan.stripe_price_id && !!stripeKey && stripeEnabled;
    const hasPaddle = !!plan.paddle_price_id && paddleEnabled && !!paddleClientToken;
    const hasWhop = !!plan.whop_plan_id && whopEnabled;
    const hasAnyPayment = hasStripe || hasPaddle || hasWhop;
    const isBestValue = isLastPlan(i);
    const current = isCurrentPlan(plan);
    const isPopular = plan.is_popular;
    const featuresExpanded = expandedFeatures[plan.id];
    const visibleFeatures = featuresExpanded ? plan.features : plan.features.slice(0, MOBILE_VISIBLE_FEATURES);
    const hasHiddenFeatures = plan.features.length > MOBILE_VISIBLE_FEATURES;

    return (
      <motion.div
        key={plan.id}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: i * 0.1, type: 'spring', stiffness: 180 }}
        className={`relative rounded-2xl p-px flex flex-col min-w-0
          md:min-w-0
          ${isPopular ? 'lg:-mt-4 lg:mb-4 lg:scale-[1.03] z-10' : ''}
        `}
      >
        {/* Glow border */}
        <div className={`absolute inset-0 rounded-2xl ${isPopular ? 'animate-glow-border' : ''} ${tier.glow}`}
          style={isPopular ? { boxShadow: '0 0 25px hsl(var(--neon) / 0.3)' } : {}} />

        {/* Glass card */}
        <div className={`relative rounded-2xl border ${tier.border} backdrop-blur-xl bg-card/80 dark:bg-card/60 p-6 flex flex-col flex-1 shadow-lg ${tier.glow}`}>

          {/* Badges */}
          {isPopular && (
            <div className="absolute -top-3.5 inset-x-0 flex justify-center">
              <span className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 text-white text-[11px] font-bold uppercase tracking-widest shadow-lg shadow-emerald-500/30">
                <Crown className="w-3 h-3" /> {t('pricing.mostPopular')}
              </span>
            </div>
          )}
          {isBestValue && !isPopular && (
            <div className="absolute -top-3.5 inset-x-0 flex justify-center">
              <span className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[11px] font-bold uppercase tracking-widest shadow-lg shadow-amber-500/30">
                <Star className="w-3 h-3" /> {lang === 'ar' ? 'أفضل قيمة' : 'BEST VALUE'}
              </span>
            </div>
          )}

          {/* Plan name */}
          <h3 className={`text-lg font-extrabold text-center mt-2 uppercase tracking-wide ${tier.text}`}>{plan.name}</h3>

          {/* Price */}
          <div className="text-center mt-4 mb-1">
            <span className={`text-5xl font-black tracking-tighter ${tier.text}`}>${String(plan.price_mad).split('.')[0]}</span>
            {String(plan.price_mad).includes('.') && (
              <span className={`text-xl font-bold align-top ${tier.text}`}>.{String(plan.price_mad).split('.')[1]}</span>
            )}
            <span className="text-sm text-muted-foreground ms-1 font-medium">/mo</span>
          </div>

          {/* Credits */}
          <div className="flex justify-center mt-3 mb-2">
            <span className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-bold ${tier.badge}`}>
              🎯 {plan.credits} {lang === 'ar' ? 'رصيد' : 'Credits'}
            </span>
          </div>

          {/* Description */}
          <p className="text-xs text-muted-foreground text-center leading-relaxed mt-1 mb-5 min-h-[32px]">{getPlanDescription(plan)}</p>

          <div className="h-px bg-border/50 mb-5" />

          {/* Features — condensed on mobile */}
          <ul className="space-y-3 mb-4 flex-1">
            {visibleFeatures.map((f, fi) => (
              <li key={fi} className="flex items-start gap-3 text-sm text-foreground/90">
                <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${tier.badge}`}>
                  <Check className="w-3 h-3" />
                </div>
                <span>{f}</span>
              </li>
            ))}
          </ul>

          {/* View more / less — mobile only */}
          {hasHiddenFeatures && (
            <button
              onClick={() => toggleFeatures(plan.id)}
              className="md:hidden flex items-center justify-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground mb-4 mx-auto transition-colors"
            >
              {featuresExpanded
                ? (lang === 'ar' ? 'عرض أقل' : 'Show less')
                : (lang === 'ar' ? 'عرض الكل' : `View all ${plan.features.length} features`)}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${featuresExpanded ? 'rotate-180' : ''}`} />
            </button>
          )}

          {/* Desktop: always show all features */}
          <AnimatePresence>
            {!featuresExpanded && hasHiddenFeatures && (
              <ul className="hidden md:block space-y-3 mb-4">
                {plan.features.slice(MOBILE_VISIBLE_FEATURES).map((f, fi) => (
                  <li key={fi + MOBILE_VISIBLE_FEATURES} className="flex items-start gap-3 text-sm text-foreground/90">
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${tier.badge}`}>
                      <Check className="w-3 h-3" />
                    </div>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            )}
          </AnimatePresence>

          {/* Cancel note */}
          {current && (
            <p className="text-[11px] text-muted-foreground mb-3 text-center">
              {t('pricing.cancelNote')} <a href="mailto:Customer@Pagez.live" className="text-primary hover:underline">Customer@Pagez.live</a>
            </p>
          )}

          {/* Actions — touch-friendly on mobile */}
          <div className="flex items-center gap-2 mt-auto">
            {hasStripe && (
              <PricingButton onClick={() => handleStripeCheckout(plan)} disabled={checkoutLoading === plan.id}
                loading={checkoutLoading === plan.id} current={current} gradient={tier.btn}
                icon={<CardPaymentIcon className="w-4 h-4" />}
                label={current ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')} />
            )}
            {hasPaddle && (
              <PricingButton onClick={() => handlePaddleCheckout(plan)} disabled={!paddleReady}
                loading={!paddleReady} current={current} gradient={tier.btn}
                icon={<ShieldCheck className="w-4 h-4" />}
                label={!paddleReady ? 'Loading...' : current ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')} />
            )}
            {hasWhop && (
              <PricingButton onClick={() => navigate(`/checkout/whop/${plan.id}`)} current={current}
                gradient={tier.btn} icon={<Zap className="w-4 h-4" />}
                label={current ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')} />
            )}
            {!hasAnyPayment && (
              <a href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, profile?.email || '')}
                target="_blank" rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-2 py-3.5 md:py-3 rounded-xl bg-[#25D366] text-white text-sm font-bold hover:bg-[#20bd5a] transition-all active:scale-[0.97]">
                <MessageCircle className="w-4 h-4" />
                {current ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')}
              </a>
            )}
            {hasAnyPayment && (
              <a href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, profile?.email || '')}
                target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center w-12 h-12 md:w-11 md:h-11 rounded-xl bg-[#25D366] text-white hover:bg-[#20bd5a] transition-all active:scale-95 shrink-0"
                title={t('pricing.buyWhatsApp')}>
                <MessageCircle className="w-5 h-5" />
              </a>
            )}
          </div>
        </div>
      </motion.div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20 px-4 sm:px-6 max-w-7xl mx-auto">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-8">
          {profile && (
            <p className="text-sm text-muted-foreground mb-3">
              {t('choosePlan.currentPlan')}: <span className="font-bold text-foreground capitalize">{profile?.plan || 'Free'}</span>
              <span className="mx-2">·</span>
              {profile.credits} {t('pricing.credits')}
            </p>
          )}

          {/* Promo banner — inline on desktop, hidden here on mobile (sticky version below) */}
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="hidden md:inline-flex relative items-center gap-2.5 px-6 py-2.5 rounded-full mb-6 overflow-hidden">
            <div className="absolute inset-0 rounded-full bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-violet-500/20 animate-banner-glow" />
            <div className="absolute inset-[1px] rounded-full bg-background/90 backdrop-blur-sm" />
            <div className="absolute inset-0 overflow-hidden rounded-full">
              <div className="absolute top-0 h-full w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shine" />
            </div>
            <Gift className="w-4 h-4 text-amber-400 relative z-10" />
            <span className="text-sm font-bold text-foreground relative z-10">{t('choosePlan.freeBanner')}</span>
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 relative z-10" />
          </motion.div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-foreground tracking-tight mb-2">{t('pricing.title')}</h1>
          <p className="text-muted-foreground text-sm sm:text-base max-w-xl mx-auto">{t('pricing.desc')}</p>
        </motion.div>

        {/* ── Desktop grid ── */}
        <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6 items-start">
          {plans.map((plan, i) => renderCard(plan, i))}
        </div>

        {/* ── Mobile snap carousel ── */}
        <div
          ref={scrollRef}
          className="md:hidden flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-4 -mx-4 px-[calc(50vw-140px)]"
          style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
        >
          {plans.map((plan, i) => (
            <div key={plan.id} className="snap-center shrink-0 w-[280px]">
              {renderCard(plan, i)}
            </div>
          ))}
        </div>

        {/* Dot indicators — mobile */}
        <MobileCarouselDots plans={plans} scrollRef={scrollRef} />

        <p className="text-center text-xs text-muted-foreground mt-10 max-w-lg mx-auto">{t('pricing.footer')}</p>
      </main>

      {/* ── Sticky mobile banner ── */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-50 pointer-events-none">
        <div className="pointer-events-auto mx-4 mb-4 relative overflow-hidden rounded-2xl">
          <div className="absolute inset-0 bg-gradient-to-r from-amber-500/25 via-emerald-500/25 to-violet-500/25 animate-banner-glow" />
          <div className="absolute inset-[1px] rounded-2xl bg-background/95 backdrop-blur-md" />
          <div className="relative z-10 flex items-center justify-center gap-2.5 px-5 py-3">
            <Gift className="w-4 h-4 text-amber-400 animate-pulse" />
            <span className="text-sm font-bold text-foreground">{t('choosePlan.freeBanner')}</span>
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}

/* ── Mobile dot indicators ── */
function MobileCarouselDots({ plans, scrollRef }: { plans: Plan[]; scrollRef: React.RefObject<HTMLDivElement | null> }) {
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const children = Array.from(el.children) as HTMLElement[];
      const center = el.scrollLeft + el.offsetWidth / 2;
      let closest = 0;
      let minDist = Infinity;
      children.forEach((child, idx) => {
        const childCenter = child.offsetLeft + child.offsetWidth / 2;
        const dist = Math.abs(center - childCenter);
        if (dist < minDist) { minDist = dist; closest = idx; }
      });
      setActiveIdx(closest);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollRef, plans.length]);

  if (plans.length === 0) return null;

  return (
    <div className="md:hidden flex justify-center gap-2 mt-3">
      {plans.map((_, i) => (
        <button key={i} aria-label={`Go to plan ${i + 1}`}
          onClick={() => {
            const el = scrollRef.current;
            if (!el) return;
            const card = el.children[i] as HTMLElement;
            if (card) el.scrollTo({ left: card.offsetLeft - (el.offsetWidth - card.offsetWidth) / 2, behavior: 'smooth' });
          }}
          className={`h-2 rounded-full transition-all duration-300 ${
            i === activeIdx ? 'w-6 bg-primary' : 'w-2 bg-muted-foreground/30'
          }`}
        />
      ))}
    </div>
  );
}

/* ── Gradient button with shine effect ── */
function PricingButton({
  onClick, disabled, loading, current, gradient, icon, label,
}: {
  onClick: () => void; disabled?: boolean; loading?: boolean;
  current: boolean; gradient: string; icon: React.ReactNode; label: string;
}) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={`relative flex-1 flex items-center justify-center gap-2 py-3.5 md:py-3 rounded-xl text-sm font-bold text-white transition-all active:scale-[0.97] overflow-hidden ${
        current
          ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 ring-2 ring-emerald-400/30'
          : `bg-gradient-to-r ${gradient} shadow-lg hover:shadow-xl hover:brightness-110`
      }`}>
      {!current && (
        <span className="absolute inset-0 overflow-hidden rounded-xl">
          <span className="absolute top-0 h-full w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shine" />
        </span>
      )}
      <span className="relative z-10 flex items-center gap-2">
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
        {label}
      </span>
    </button>
  );
}
