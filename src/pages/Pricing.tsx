import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Check, MessageCircle, Loader2, Gift, Crown, Star, ShieldCheck, Zap, ChevronDown } from 'lucide-react';
import { CardPaymentIcon } from '@/components/CardPaymentIcon';
import { useLanguage } from '@/contexts/LanguageContext';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { usePaddleCheckout } from '@/hooks/usePaddleCheckout';

const MAD_PRICES: Record<string, number> = { tester: 25, starter: 100, pro: 200, expert: 500 };
const COLLAPSED_FEATURES = 3;

interface TierStyle {
  border: string;
  text: string;
  badge: string;
  btnClass: string;
}

const TIER_STYLES: Record<string, TierStyle> = {
  tester: {
    border: 'border-border',
    text: 'text-foreground',
    badge: 'bg-muted text-muted-foreground',
    btnClass: 'border border-border bg-transparent text-foreground hover:bg-muted',
  },
  starter: {
    border: 'border-emerald-500/40',
    text: 'text-emerald-500 dark:text-emerald-400',
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    btnClass: 'bg-emerald-500 text-white hover:bg-emerald-600',
  },
  pro: {
    border: 'border-border',
    text: 'text-violet-500 dark:text-violet-400',
    badge: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    btnClass: 'bg-secondary text-foreground hover:bg-secondary/80 dark:bg-secondary dark:text-foreground',
  },
  expert: {
    border: 'border-border',
    text: 'text-amber-500 dark:text-amber-400',
    badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    btnClass: 'bg-foreground text-background hover:opacity-90',
  },
};

function getTier(name: string): TierStyle {
  return TIER_STYLES[name.toLowerCase()] || TIER_STYLES.tester;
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

  useEffect(() => {
    if (plans.length === 0 || !scrollRef.current) return;
    const popularIdx = plans.findIndex(p => p.is_popular);
    if (popularIdx < 0) return;
    const el = scrollRef.current;
    const card = el.children[popularIdx] as HTMLElement | undefined;
    if (card) requestAnimationFrame(() => {
      el.scrollTo({ left: card.offsetLeft - (el.offsetWidth - card.offsetWidth) / 2, behavior: 'smooth' });
    });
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

  const isLastPlan = (idx: number) => idx === plans.length - 1;
  const toggleFeatures = (id: string) => setExpandedFeatures(p => ({ ...p, [id]: !p[id] }));

  const getPlanDescription = (plan: Plan) => {
    const lps = Math.floor(plan.credits / 5);
    const k = plan.name.toLowerCase();
    if (k === 'tester') return lang === 'ar' ? `${lps} صفحات هبوط + 1 مجانية` : `${lps} landing pages + 1 FREE`;
    if (k === 'starter') return lang === 'ar' ? `${lps} صفحات هبوط + 1 مجانية` : `${lps} landing pages + 1 FREE`;
    if (k === 'pro') return lang === 'ar' ? `${lps} صفحات هبوط + 1 مجانية` : `${lps} landing pages + 1 FREE`;
    return lang === 'ar' ? `${lps} صفحات هبوط + 1 مجانية` : `${lps} landing pages + 1 FREE`;
  };

  const renderCard = (plan: Plan, i: number) => {
    const tier = getTier(plan.name);
    const hasStripe = !!plan.stripe_price_id && !!stripeKey && stripeEnabled;
    const hasPaddle = !!plan.paddle_price_id && paddleEnabled && !!paddleClientToken;
    const hasWhop = !!plan.whop_plan_id && whopEnabled;
    const hasAnyPayment = hasStripe || hasPaddle || hasWhop;
    const isBestValue = isLastPlan(i);
    const current = isCurrentPlan(plan);
    const isPopular = plan.is_popular;
    const expanded = expandedFeatures[plan.id];
    const visibleFeatures = expanded ? plan.features : plan.features.slice(0, COLLAPSED_FEATURES);
    const hasMore = plan.features.length > COLLAPSED_FEATURES;

    const btnLabel = current ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe');

    return (
      <motion.div
        key={plan.id}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: i * 0.08, type: 'spring', stiffness: 200, damping: 22 }}
        className={`relative rounded-2xl flex flex-col ${isPopular ? 'lg:-mt-3 lg:mb-3 z-10' : ''}`}
      >
        <div className={`relative rounded-2xl border ${tier.border} bg-card p-8 sm:p-10 flex flex-col flex-1`}>

          {/* Badges */}
          {isPopular && (
            <div className="absolute -top-3 inset-x-0 flex justify-center">
              <span className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-semibold uppercase tracking-widest">
                <Crown className="w-3 h-3" /> {t('pricing.mostPopular')}
              </span>
            </div>
          )}
          {isBestValue && !isPopular && (
            <div className="absolute -top-3 inset-x-0 flex justify-center">
              <span className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-amber-500 text-white text-[11px] font-semibold uppercase tracking-widest">
                <Star className="w-3 h-3" /> {lang === 'ar' ? 'أفضل قيمة' : 'BEST VALUE'}
              </span>
            </div>
          )}

          {/* Plan name */}
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground text-center mt-1">{plan.name}</p>

          {/* Price */}
          <div className="text-center mt-5 mb-1">
            <span className={`text-5xl font-bold tracking-tight ${tier.text}`}>
              ${String(plan.price_mad).split('.')[0]}
            </span>
            {String(plan.price_mad).includes('.') && (
              <span className={`text-lg font-semibold align-top ${tier.text}`}>
                .{String(plan.price_mad).split('.')[1]}
              </span>
            )}
            <span className="text-sm text-muted-foreground/60 ms-1">/mo</span>
          </div>

          {/* Credits */}
          <div className="flex justify-center mt-3">
            <span className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold ${tier.badge}`}>
              {plan.credits} {lang === 'ar' ? 'رصيد' : 'credits'}
            </span>
          </div>

          {/* Description */}
          <p className="text-xs text-muted-foreground/60 text-center mt-3 mb-6">{getPlanDescription(plan)}</p>

          {/* Divider */}
          <div className="h-px bg-border/60 mb-6" />

          {/* Features */}
          <ul className="space-y-3 flex-1">
            {visibleFeatures.map((f, fi) => (
              <li key={fi} className="flex items-start gap-2.5 text-sm text-foreground/80">
                <Check className={`w-4 h-4 shrink-0 mt-0.5 ${tier.text}`} />
                <span>{f}</span>
              </li>
            ))}
          </ul>

          {/* Toggle */}
          {hasMore && (
            <button onClick={() => toggleFeatures(plan.id)}
              className="flex items-center justify-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground mt-3 mb-2 mx-auto transition-colors">
              {expanded ? (lang === 'ar' ? 'عرض أقل' : 'Show less') : (lang === 'ar' ? 'عرض الكل' : `View all ${plan.features.length} features`)}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
            </button>
          )}

          {/* Spacer */}
          <div className="mt-6" />

          {/* Cancel note */}
          {current && (
            <p className="text-[11px] text-muted-foreground/60 mb-3 text-center">
              {t('pricing.cancelNote')} <a href="mailto:Customer@Pagez.live" className="text-primary hover:underline">Customer@Pagez.live</a>
            </p>
          )}

          {/* Action buttons — full width, stacked */}
          <div className="space-y-2 mt-auto">
            {hasStripe && (
              <button onClick={() => handleStripeCheckout(plan)} disabled={checkoutLoading === plan.id}
                className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] ${
                  current ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/30' : tier.btnClass
                }`}>
                {checkoutLoading === plan.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CardPaymentIcon className="w-4 h-4" />}
                {btnLabel}
              </button>
            )}
            {hasPaddle && (
              <button onClick={() => handlePaddleCheckout(plan)} disabled={!paddleReady}
                className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] ${
                  current ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/30' : tier.btnClass
                }`}>
                {!paddleReady ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {!paddleReady ? 'Loading...' : btnLabel}
              </button>
            )}
            {hasWhop && (
              <button onClick={() => navigate(`/checkout/whop/${plan.id}`)}
                className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] ${
                  current ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/30' : tier.btnClass
                }`}>
                <Zap className="w-4 h-4" /> {btnLabel}
              </button>
            )}
            {!hasAnyPayment && (
              <a href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, profile?.email || '')}
                target="_blank" rel="noopener noreferrer"
                className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] ${
                  current ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/30' : tier.btnClass
                }`}>
                <MessageCircle className="w-4 h-4" /> {btnLabel}
              </a>
            )}
          </div>
        </div>
      </motion.div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Sticky FREE banner — top bar */}
      <div className="fixed top-0 inset-x-0 z-[60] bg-amber-500/10 dark:bg-amber-500/5 border-b border-amber-500/20 backdrop-blur-md">
        <div className="flex items-center justify-center gap-2 py-2 px-4">
          <Gift className="w-3.5 h-3.5 text-amber-500" />
          <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">{t('choosePlan.freeBanner')}</span>
        </div>
      </div>

      <Navbar />

      <main className="pt-32 pb-20 px-4 sm:px-6 max-w-7xl mx-auto">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-10">
          {profile && (
            <p className="text-sm text-muted-foreground mb-2">
              {t('choosePlan.currentPlan')}: <span className="font-semibold text-foreground capitalize">{profile?.plan || 'Free'}</span>
              <span className="mx-2 text-border">·</span>
              {profile.credits} {t('pricing.credits')}
            </p>
          )}
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground tracking-tight mb-2">{t('pricing.title')}</h1>
          <p className="text-muted-foreground/70 text-sm sm:text-base max-w-md mx-auto">{t('pricing.desc')}</p>
        </motion.div>

        {/* Desktop grid */}
        <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-5 items-start">
          {plans.map((plan, i) => renderCard(plan, i))}
        </div>

        {/* Mobile carousel */}
        <div
          ref={scrollRef}
          className="md:hidden flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth -mx-4 px-4"
          style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
        >
          {plans.map((plan, i) => (
            <div key={plan.id} className="snap-center shrink-0" style={{ width: 'calc(100vw - 64px)' }}>
              {renderCard(plan, i)}
            </div>
          ))}
          {/* Spacer so last card can center */}
          <div className="shrink-0 w-4" />
        </div>

        <CarouselDots plans={plans} scrollRef={scrollRef} />

        <p className="text-center text-xs text-muted-foreground/50 mt-12 max-w-lg mx-auto">{t('pricing.footer')}</p>
      </main>

      {/* Fixed WhatsApp FAB — mobile only, above fold, never overlaps card buttons */}
      <a
        href={buildWhatsAppUrl(whatsappNumber, 'General', 0, 0, profile?.email || '')}
        target="_blank" rel="noopener noreferrer"
        className="md:hidden fixed bottom-5 right-5 z-50 flex items-center justify-center w-14 h-14 rounded-full bg-[#25D366] text-white shadow-lg shadow-black/20 active:scale-95 transition-transform"
        aria-label="WhatsApp"
      >
        <MessageCircle className="w-6 h-6" />
      </a>

      <Footer />
    </div>
  );
}

/* ── Carousel dots ── */
function CarouselDots({ plans, scrollRef }: { plans: Plan[]; scrollRef: React.RefObject<HTMLDivElement | null> }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const children = Array.from(el.children).filter(c => (c as HTMLElement).dataset.spacer === undefined) as HTMLElement[];
      const center = el.scrollLeft + el.offsetWidth / 2;
      let closest = 0, minDist = Infinity;
      children.forEach((child, idx) => {
        const d = Math.abs(child.offsetLeft + child.offsetWidth / 2 - center);
        if (d < minDist) { minDist = d; closest = idx; }
      });
      setActive(closest);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollRef, plans.length]);

  if (plans.length === 0) return null;

  return (
    <div className="md:hidden flex justify-center gap-1.5 mt-5">
      {plans.map((_, i) => (
        <button key={i} aria-label={`Plan ${i + 1}`}
          onClick={() => {
            const el = scrollRef.current;
            if (!el) return;
            const card = el.children[i] as HTMLElement;
            el.scrollTo({ left: card.offsetLeft - (el.offsetWidth - card.offsetWidth) / 2, behavior: 'smooth' });
          }}
          className={`h-1.5 rounded-full transition-all duration-300 ${
            i === active ? 'w-5 bg-foreground' : 'w-1.5 bg-muted-foreground/25'
          }`}
        />
      ))}
    </div>
  );
}
