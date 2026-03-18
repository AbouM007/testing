import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Check, MessageCircle, Loader2, Gift, Crown, Star, ShieldCheck, Zap, ChevronDown, ArrowRight } from 'lucide-react';
import { CardPaymentIcon } from '@/components/CardPaymentIcon';
import { useLanguage } from '@/contexts/LanguageContext';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { usePaddleCheckout } from '@/hooks/usePaddleCheckout';

/* ═══ Config ═══ */
const MAD_PRICES: Record<string, number> = { tester: 25, starter: 100, pro: 200, expert: 500 };
const COLLAPSED_FEATURES = 3;

interface Plan {
  id: string; name: string; credits: number; price_mad: number; price_per_lp: number;
  features: string[]; is_popular: boolean; stripe_price_id: string | null;
  paddle_price_id: string | null; whop_plan_id: string | null; billing_period: string;
}

function buildWhatsAppUrl(number: string, planName: string, totalPrice: number, credits: number, email?: string) {
  const madPrice = MAD_PRICES[planName.toLowerCase()] ?? totalPrice;
  const emailPart = email ? ` My email: ${email}` : '';
  return `https://wa.me/${number}?text=${encodeURIComponent(
    `Hi! I'd like to purchase the *${planName}* plan (${credits} credits for ${madPrice} MAD/month). Please send me payment details.${emailPart}`
  )}`;
}

/* ═══ Main Component ═══ */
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
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { ready: paddleReady, openCheckout: openPaddleCheckout } = usePaddleCheckout({
    clientToken: paddleClientToken, environment: paddleEnvironment,
    enabled: paddleEnabled && !!paddleClientToken,
  });

  /* ── Data fetch ── */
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

  /* Auto-scroll to popular on mobile */
  useEffect(() => {
    if (!plans.length || !scrollRef.current) return;
    const idx = plans.findIndex(p => p.is_popular);
    if (idx < 0) return;
    const el = scrollRef.current;
    const card = el.children[idx] as HTMLElement | undefined;
    if (card) requestAnimationFrame(() =>
      el.scrollTo({ left: card.offsetLeft - (el.offsetWidth - card.offsetWidth) / 2, behavior: 'smooth' })
    );
  }, [plans]);

  /* ── Helpers ── */
  const isCurrentPlan = (plan: Plan) => profile?.plan?.toLowerCase() === plan.name.toLowerCase();
  const hasAnyPlan = () => {
    if (!profile?.plan) return false;
    const p = profile.plan.toLowerCase();
    return p !== 'starter' && p !== 'free' && p !== '';
  };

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

  const isLastPlan = (idx: number) => idx === plans.length - 1;

  const getSubtitle = (name: string) => {
    const k = name.toLowerCase();
    if (k === 'tester') return lang === 'ar' ? 'لاختبار المنتجات' : 'Try it out';
    if (k === 'starter') return lang === 'ar' ? 'للبائعين النشطين' : 'For growing sellers';
    if (k === 'pro') return lang === 'ar' ? 'للمحترفين' : 'Scale your business';
    return lang === 'ar' ? 'للوكالات' : 'For agencies';
  };

  /* ═══ Card Renderer ═══ */
  const renderCard = (plan: Plan, i: number, isMobile = false) => {
    const isActive = isMobile && i === activeCardIndex;
    const hasStripe = !!plan.stripe_price_id && !!stripeKey && stripeEnabled;
    const hasPaddle = !!plan.paddle_price_id && paddleEnabled && !!paddleClientToken;
    const hasWhop = !!plan.whop_plan_id && whopEnabled;
    const hasAnyPayment = hasStripe || hasPaddle || hasWhop;
    const isBestValue = isLastPlan(i);
    const current = isCurrentPlan(plan);
    const isPopular = plan.is_popular;
    const expanded = expandedCards[plan.id];
    const visibleFeatures = expanded ? plan.features : plan.features.slice(0, COLLAPSED_FEATURES);
    const hasMore = plan.features.length > COLLAPSED_FEATURES;
    const lps = Math.floor(plan.credits / 5);

    const btnLabel = current ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe');

    /* Button style per tier */
    const btnStyle = current
      ? 'bg-primary/10 text-primary border border-primary/20'
      : isPopular
        ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-md shadow-primary/20'
        : 'bg-secondary text-secondary-foreground hover:bg-secondary/80';

    return (
      <motion.div
        key={plan.id}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0, scale: isMobile ? (isActive ? 1.03 : 0.97) : 1 }}
        transition={{ delay: i * 0.07, duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
        className="relative flex flex-col h-full"
      >
        {/* Popular badge */}
        {isPopular && (
          <div className="absolute -top-3 inset-x-0 flex justify-center z-20">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold uppercase tracking-wider shadow-sm">
              <Crown className="w-2.5 h-2.5" /> {t('pricing.mostPopular')}
            </span>
          </div>
        )}

        {/* Best Value badge */}
        {isBestValue && !isPopular && (
          <div className="absolute -top-3 inset-x-0 flex justify-center z-20">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-semibold uppercase tracking-wider shadow-sm">
              <Star className="w-2.5 h-2.5" /> {lang === 'ar' ? 'أفضل قيمة' : 'Best value'}
            </span>
          </div>
        )}

        {/* Card */}
        <div className={`relative rounded-2xl flex flex-col flex-1 p-7 sm:p-8 transition-all duration-300 ${
          isPopular
            ? 'bg-card border-2 border-primary/40 shadow-lg shadow-primary/10'
            : isBestValue
              ? 'bg-card border border-amber-500/30 shadow-lg shadow-amber-500/5'
              : 'bg-card border border-border/60 shadow-md shadow-black/5 dark:shadow-black/20'
        } ${isMobile && isActive ? 'shadow-xl' : ''}`}>

          {/* Header */}
          <div className="mb-6">
            <p className={`text-sm font-semibold ${isPopular ? 'text-primary' : 'text-foreground'}`}>{plan.name}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{getSubtitle(plan.name)}</p>
          </div>

          {/* Price block */}
          <div className="mb-6">
            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-semibold tracking-tight text-foreground">
                ${String(plan.price_mad).split('.')[0]}
              </span>
              {String(plan.price_mad).includes('.') && (
                <span className="text-lg font-medium text-foreground">
                  .{String(plan.price_mad).split('.')[1]}
                </span>
              )}
              <span className="text-sm text-muted-foreground ml-0.5">/ {lang === 'ar' ? 'شهر' : 'mo'}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              {plan.credits} {lang === 'ar' ? 'رصيد' : 'credits'} · {lps} {lang === 'ar' ? 'صفحات' : 'pages'} + 1 {lang === 'ar' ? 'مجانية' : 'free'}
            </p>
          </div>

          {/* CTA */}
          <div className="mb-6 space-y-2">
            {hasStripe && (
              <button onClick={() => handleStripeCheckout(plan)} disabled={checkoutLoading === plan.id}
                className={`w-full flex items-center justify-center gap-2 h-11 rounded-lg text-sm font-medium transition-all active:scale-[0.98] ${btnStyle}`}>
                {checkoutLoading === plan.id ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {btnLabel}
                {!current && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            )}
            {hasPaddle && (
              <button onClick={() => handlePaddleCheckout(plan)} disabled={!paddleReady}
                className={`w-full flex items-center justify-center gap-2 h-11 rounded-lg text-sm font-medium transition-all active:scale-[0.98] ${btnStyle}`}>
                {!paddleReady ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {!paddleReady ? 'Loading...' : btnLabel}
                {paddleReady && !current && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            )}
            {hasWhop && (
              <button onClick={() => navigate(`/checkout/whop/${plan.id}`)}
                className={`w-full flex items-center justify-center gap-2 h-11 rounded-lg text-sm font-medium transition-all active:scale-[0.98] ${btnStyle}`}>
                {btnLabel}
                {!current && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            )}
            {!hasAnyPayment && (
              <a href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, profile?.email || '')}
                target="_blank" rel="noopener noreferrer"
                className={`w-full flex items-center justify-center gap-2 h-11 rounded-lg text-sm font-medium transition-all active:scale-[0.98] ${btnStyle}`}>
                <MessageCircle className="w-4 h-4" /> {btnLabel}
              </a>
            )}
          </div>

          {/* Divider */}
          <div className="h-px bg-border mb-5" />

          {/* Features */}
          <div className="flex-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
              {lang === 'ar' ? 'يشمل' : 'Includes'}
            </p>
            <ul className="space-y-2.5">
              {visibleFeatures.map((f, fi) => (
                <li key={fi} className="flex items-start gap-2.5 text-[13px] text-foreground/80">
                  <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            {hasMore && (
              <button
                onClick={() => setExpandedCards(p => ({ ...p, [plan.id]: !p[plan.id] }))}
                className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground mt-3 transition-colors"
              >
                {expanded
                  ? (lang === 'ar' ? 'عرض أقل' : 'Show less')
                  : (lang === 'ar' ? `+ ${plan.features.length - COLLAPSED_FEATURES} مزايا أخرى` : `+ ${plan.features.length - COLLAPSED_FEATURES} more`)}
                <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>

          {/* Cancel note */}
          {current && (
            <p className="text-[11px] text-muted-foreground mt-4 text-center">
              {t('pricing.cancelNote')} <a href="mailto:Customer@Pagez.live" className="text-primary hover:underline">Customer@Pagez.live</a>
            </p>
          )}

          {/* WhatsApp inline link when payment provider exists */}
          {hasAnyPayment && (
            <a href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, profile?.email || '')}
              target="_blank" rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mt-4 transition-colors">
              <MessageCircle className="w-3 h-3" />
              {lang === 'ar' ? 'أو عبر واتساب' : 'Or pay via WhatsApp'}
            </a>
          )}
        </div>
      </motion.div>
    );
  };

  /* ═══ Page Layout ═══ */
  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="pt-20 pb-20">
        {/* Free banner */}
        <div className="border-b border-border bg-muted/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-center gap-2 py-2.5">
            <Gift className="w-3.5 h-3.5 text-amber-500" />
            <span className="text-xs font-medium text-muted-foreground">
              {t('choosePlan.freeBanner')}
            </span>
          </div>
        </div>

        {/* Header */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-10 sm:pt-16 sm:pb-14">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-center">
            {profile && (
              <p className="text-sm text-muted-foreground mb-4">
                {t('choosePlan.currentPlan')}: <span className="font-medium text-foreground capitalize">{profile?.plan || 'Free'}</span>
                <span className="mx-1.5 text-border">·</span>
                <span className="font-medium text-foreground">{profile.credits}</span> {t('pricing.credits')}
              </p>
            )}
            <h1 className="text-3xl sm:text-4xl font-semibold text-foreground tracking-tight">
              {t('pricing.title')}
            </h1>
            <p className="text-muted-foreground text-sm sm:text-base mt-3 max-w-lg mx-auto">
              {t('pricing.desc')}
            </p>
          </motion.div>
        </div>

        {/* ── Desktop grid ── */}
        <div className="hidden md:block max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {plans.map((plan, i) => renderCard(plan, i))}
          </div>
        </div>

        {/* ── Mobile carousel ── */}
        <div
          ref={scrollRef}
          className="md:hidden flex gap-4 overflow-x-auto overflow-y-visible snap-x snap-mandatory scroll-smooth px-[10vw] pt-5 pb-2"
          style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
        >
          {plans.map((plan, i) => (
            <div key={plan.id} className="snap-center shrink-0 overflow-visible" style={{ width: 'calc(80vw)' }}>
              {renderCard(plan, i, true)}
            </div>
          ))}
        </div>

        {/* Dots */}
        <CarouselDots plans={plans} scrollRef={scrollRef} onActiveChange={setActiveCardIndex} />

        <p className="text-center text-xs text-muted-foreground mt-12 max-w-md mx-auto px-4">
          {t('pricing.footer')}
        </p>
      </main>

      <Footer />
    </div>
  );
}

/* ═══ Carousel Dots ═══ */
function CarouselDots({ plans, scrollRef, onActiveChange }: { plans: Plan[]; scrollRef: React.RefObject<HTMLDivElement | null>; onActiveChange?: (i: number) => void }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const children = Array.from(el.children) as HTMLElement[];
      const center = el.scrollLeft + el.offsetWidth / 2;
      let closest = 0, minDist = Infinity;
      children.forEach((child, idx) => {
        const d = Math.abs(child.offsetLeft + child.offsetWidth / 2 - center);
        if (d < minDist) { minDist = d; closest = idx; }
      });
      setActive(closest);
      onActiveChange?.(closest);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollRef, plans.length, onActiveChange]);

  if (!plans.length) return null;

  return (
    <div className="md:hidden flex justify-center gap-2.5 mt-5">
      {plans.map((_, i) => (
        <button key={i} aria-label={`Plan ${i + 1}`}
          onClick={() => {
            const el = scrollRef.current;
            if (!el) return;
            const card = el.children[i] as HTMLElement;
            el.scrollTo({ left: card.offsetLeft - (el.offsetWidth - card.offsetWidth) / 2, behavior: 'smooth' });
          }}
          className={`rounded-full transition-all duration-300 ${
            i === active ? 'w-7 h-2 bg-primary' : 'w-2 h-2 bg-muted-foreground/30'
          }`}
        />
      ))}
    </div>
  );
}
