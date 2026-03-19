import { useEffect, useRef, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Gift } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { usePaddleCheckout } from '@/hooks/usePaddleCheckout';
import { PricingCard } from '@/components/pricing/PricingCard';
import { BillingToggle } from '@/components/pricing/BillingToggle';
import { TrustSignals } from '@/components/pricing/TrustSignals';
import { CompareFeatures } from '@/components/pricing/CompareFeatures';
import { CarouselDots } from '@/components/pricing/CarouselDots';
import type { PricingPlan } from '@/components/pricing/types';
import { getLocalizedPlanName } from '@/components/pricing/plan-labels';

export default function Pricing() {
  const { user, profile } = useAuth();
  const { t, lang } = useLanguage();
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [whatsappNumber, setWhatsappNumber] = useState('212657426296');
  const [stripeKey, setStripeKey] = useState('');
  const [stripeEnabled, setStripeEnabled] = useState(true);
  const [paddleEnabled, setPaddleEnabled] = useState(false);
  const [paddleClientToken, setPaddleClientToken] = useState('');
  const [paddleEnvironment, setPaddleEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [whopEnabled, setWhopEnabled] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [isYearly, setIsYearly] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { ready: paddleReady, openCheckout: openPaddleCheckout } = usePaddleCheckout({
    clientToken: paddleClientToken, environment: paddleEnvironment,
    enabled: paddleEnabled && !!paddleClientToken,
  });

  useEffect(() => {
    supabase.from('pricing_plans').select('*').eq('is_active', true).order('price_mad', { ascending: true })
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

  // On mobile: instantly show last (most expensive) plan, then smooth-scroll to first (cheapest)
  useEffect(() => {
    if (!plans.length || !scrollRef.current) return;
    const el = scrollRef.current;
    const last = el.children[plans.length - 1] as HTMLElement | undefined;
    if (!last) return;
    // Instantly position at last plan (no animation)
    requestAnimationFrame(() => {
      el.scrollLeft = last.offsetLeft - (el.offsetWidth - last.offsetWidth) / 2;
      // After a pause, smoothly scroll to first plan
      setTimeout(() => {
        const first = el.children[0] as HTMLElement | undefined;
        if (first) el.scrollTo({ left: first.offsetLeft - (el.offsetWidth - first.offsetWidth) / 2, behavior: 'smooth' });
      }, 1000);
    });
  }, [plans]);

  const isCurrentPlan = (plan: PricingPlan) => profile?.plan?.toLowerCase() === plan.name.toLowerCase();
  const hasAnyPlan = () => {
    if (!profile?.plan) return false;
    const p = profile.plan.toLowerCase();
    return p !== 'starter' && p !== 'free' && p !== '';
  };

  const handleStripeCheckout = async (plan: PricingPlan) => {
    if (!user) { toast.error('Please sign in to subscribe'); return; }
    setCheckoutLoading(plan.id);
    try {
      const res = await supabase.functions.invoke('create-checkout', {
        body: { planId: plan.id, yearly: isYearly },
      });
      if (res.error) throw new Error(res.error.message);
      if (res.data?.url) window.location.href = res.data.url;
    } catch (err: any) { toast.error(err.message || 'Failed to start checkout'); }
    finally { setCheckoutLoading(null); }
  };

  const handlePaddleCheckout = (plan: PricingPlan) => {
    if (!user) { toast.error('Please sign in to subscribe'); return; }
    const priceId = isYearly ? plan.paddle_price_id_yearly : plan.paddle_price_id;
    if (!priceId) return;
    openPaddleCheckout(priceId, profile?.email || user.email || '', user.id);
  };

  const cardProps = (plan: PricingPlan, i: number, isMobile = false) => {
    const stripePriceId = isYearly ? plan.stripe_price_id_yearly : plan.stripe_price_id;
    const paddlePriceId = isYearly ? plan.paddle_price_id_yearly : plan.paddle_price_id;
    const whopPlanId = isYearly ? plan.whop_plan_id_yearly : plan.whop_plan_id;

    return {
      plan, index: i,
      isActive: isMobile && i === activeCardIndex,
      isMobile,
      isCurrentPlan: isCurrentPlan(plan),
      hasAnyPlan: hasAnyPlan(),
      isYearly,
      hasStripe: !!stripeKey && stripeEnabled && !!stripePriceId,
      hasPaddle: paddleEnabled && !!paddleClientToken && !!paddlePriceId,
      hasWhop: whopEnabled && !!whopPlanId,
      checkoutLoading, paddleReady, whatsappNumber,
      userEmail: profile?.email || '',
      onStripeCheckout: handleStripeCheckout,
      onPaddleCheckout: handlePaddleCheckout,
      isLast: i === plans.length - 1,
    };
  };

  const { isRTL } = useLanguage();

  return (
    <div className="min-h-screen bg-background" dir={isRTL ? 'rtl' : 'ltr'}>
      <Navbar />

      <main className="pt-20 pb-24">
        {/* Animated free banner */}
        <div className="relative border-b border-border overflow-hidden bg-gradient-to-r from-amber-500/5 via-primary/5 to-amber-500/5">
          <div className="absolute inset-0 bg-gradient-to-r from-amber-500/10 via-transparent to-amber-500/10 animate-banner-glow" />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-center gap-2.5 py-3">
            <Gift className="w-4 h-4 text-amber-500 animate-pulse" />
            <span className="text-xs sm:text-sm font-semibold text-foreground">
              {t('choosePlan.freeBanner')}
            </span>
            <span className="text-xs text-amber-500 font-bold">🎁</span>
          </div>
        </div>

        {/* Header */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-8 sm:pt-20 sm:pb-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-center"
          >
            {profile && (
              <p className="text-sm text-muted-foreground mb-5">
                {t('choosePlan.currentPlan')}:{' '}
                <span className="font-semibold text-foreground capitalize">{profile?.plan ? getLocalizedPlanName(profile.plan, lang) : 'Free'}</span>
                <span className="mx-2 text-border">·</span>
                <span className="font-semibold text-foreground">{profile.credits}</span> {t('pricing.credits')}
              </p>
            )}
            <h1 className="text-3xl sm:text-5xl font-extrabold text-foreground tracking-tight">
              {t('pricing.title')}
            </h1>
            <p className="text-muted-foreground text-sm sm:text-base mt-4 max-w-xl mx-auto leading-relaxed">
              {t('pricing.desc')}
            </p>
          </motion.div>
        </div>

        {/* Billing toggle */}
        <BillingToggle isYearly={isYearly} onChange={setIsYearly} />

        {/* Desktop grid */}
        <div className="hidden md:block max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
            {plans.map((plan, i) => (
              <PricingCard key={plan.id} {...cardProps(plan, i)} />
            ))}
          </div>
        </div>

        {/* Mobile carousel */}
        <div
          ref={scrollRef}
          className="md:hidden flex gap-5 overflow-x-auto overflow-y-visible snap-x snap-mandatory scroll-smooth px-[15vw] pt-6 pb-3"
          style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', msOverflowStyle: 'none' }}
        >
          {plans.map((plan, i) => (
            <div key={plan.id} className="snap-center shrink-0 overflow-visible" style={{ width: 'calc(75vw)' }}>
              <PricingCard {...cardProps(plan, i, true)} />
            </div>
          ))}
        </div>

        <CarouselDots plans={plans} scrollRef={scrollRef} onActiveChange={setActiveCardIndex} />

        {/* Trust signals */}
        <TrustSignals />

        {/* Compare features */}
        <CompareFeatures />

        <p className="text-center text-xs text-muted-foreground mt-12 max-w-md mx-auto px-4">
          {t('pricing.footer')}
        </p>
      </main>

      <Footer />
    </div>
  );
}
