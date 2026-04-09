import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

import { useLanguage } from '@/contexts/LanguageContext';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { DodoPayments } from 'dodopayments-checkout';
import { openDodoCheckout } from '@/lib/dodo-sdk';
import { usePaddleCheckout } from '@/hooks/usePaddleCheckout';
import { PricingCard } from '@/components/pricing/PricingCard';
import { BillingToggle } from '@/components/pricing/BillingToggle';
import { TrustSignals } from '@/components/pricing/TrustSignals';
import { CompareFeatures } from '@/components/pricing/CompareFeatures';
import { CarouselDots } from '@/components/pricing/CarouselDots';
import { BuyCredits } from '@/components/pricing/BuyCredits';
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
  const [fastSpringEnabled, setFastSpringEnabled] = useState(false);
  const [dodoEnabled, setDodoEnabled] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [isYearly, setIsYearly] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const { ready: paddleReady, openCheckout: openPaddleCheckout } = usePaddleCheckout({
    clientToken: paddleClientToken, environment: paddleEnvironment,
    enabled: paddleEnabled && !!paddleClientToken,
  });

  useEffect(() => {
    supabase.from('pricing_plans').select('*').eq('is_active', true).order('sort_order', { ascending: true })
      .then(({ data }) => {
        if (data) {
          const isAdmin = profile?.is_admin;
          const filtered = data.filter((p: any) => {
            const isFastSpringTestPlan = p.name === 'test_fastspring' || p.name === 'Test FastSpring Plan';
            return (!p.admin_only && !isFastSpringTestPlan) || isAdmin;
          });
          setPlans(filtered.map((p: any) => ({ ...p, features: Array.isArray(p.features) ? p.features : [] })));
        }
      });
    supabase.from('app_settings').select('key, value')
      .in('key', ['whatsapp_number', 'stripe_publishable_key', 'stripe_enabled', 'paddle_enabled', 'paddle_client_token', 'paddle_environment', 'whop_enabled', 'fastspring_enabled', 'dodo_enabled'])
      .then(({ data }) => {
        if (data) data.forEach((s: any) => {
          if (s.key === 'whatsapp_number') setWhatsappNumber(s.value);
          if (s.key === 'stripe_publishable_key') setStripeKey(s.value);
          if (s.key === 'stripe_enabled') setStripeEnabled(s.value !== 'false');
          if (s.key === 'paddle_enabled') setPaddleEnabled(s.value === 'true');
          if (s.key === 'paddle_client_token') setPaddleClientToken(s.value);
          if (s.key === 'paddle_environment') setPaddleEnvironment(s.value as 'sandbox' | 'production');
          if (s.key === 'whop_enabled') setWhopEnabled(s.value === 'true');
          if (s.key === 'fastspring_enabled') setFastSpringEnabled(s.value === 'true');
          if (s.key === 'dodo_enabled') setDodoEnabled(s.value === 'true');
        });
      });
  }, [profile?.is_admin]);


  // Map profile plan names to pricing_plans names for comparison
  const PLAN_NAME_MAP: Record<string, string[]> = {
    'starter': ['starter', 'tester', 'quick_start'],
    'seller': ['seller', 'solo_seller'],
    'growth': ['growth', 'pro', 'growth_master'],
    'agency elite': ['agency', 'agency_elite', 'agency elite', 'expert', 'team', 'studio'],
  };

  const isCurrentPlan = (plan: PricingPlan) => {
    const userPlan = (profile?.plan || '').toLowerCase().trim();
    const planName = plan.name.toLowerCase().trim();
    // Direct match
    if (userPlan === planName) return true;
    // Check if user's plan is an alias for this pricing plan
    const aliases = PLAN_NAME_MAP[planName];
    return aliases ? aliases.includes(userPlan) : false;
  };

  const getUserPlanSortOrder = (): number => {
    const userPlan = (profile?.plan || '').toLowerCase().trim();
    if (!userPlan || userPlan === 'free') return 0;
    for (const plan of plans) {
      const planName = plan.name.toLowerCase().trim();
      if (userPlan === planName) return plan.sort_order ?? 0;
      const aliases = PLAN_NAME_MAP[planName];
      if (aliases?.includes(userPlan)) return plan.sort_order ?? 0;
    }
    return 0;
  };

  const hasAnyPlan = () => {
    const userPlan = (profile?.plan || '').toLowerCase().trim();
    return !!userPlan && userPlan !== 'free';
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

  const handleFastSpringCheckout = (plan: PricingPlan) => {
    if (!user) { toast.error('Please sign in to subscribe'); return; }
    const productPath = isYearly ? plan.fastspring_product_path_yearly : plan.fastspring_product_path;
    if (!productPath) {
      toast.error('FastSpring product is not configured for this billing period');
      return;
    }
    navigate(`/checkout/fastspring/${plan.id}?billing=${isYearly ? 'yearly' : 'monthly'}`);
  };

  const handleDodoCheckout = async (plan: PricingPlan) => {
    if (!user) { toast.error('Please sign in to subscribe'); return; }
    const productId = isYearly ? plan.dodo_product_id_yearly : plan.dodo_product_id;
    if (!productId) {
      toast.error('DodoPayments product is not configured for this billing period');
      return;
    }
    setCheckoutLoading(plan.id);
    try {
      const res = await supabase.functions.invoke('create-dodo-checkout', {
        body: { productId, planId: plan.id, yearly: isYearly, lang },
      });
      if (res.error) throw new Error(res.error.message);
      if (!res.data?.ok) throw new Error(res.data?.error || res.data?.details || 'Failed to start checkout');
      const checkoutUrl = res.data?.data?.url;
      if (!checkoutUrl) throw new Error('No checkout URL returned');
      
      // Open DodoPayments overlay checkout
      openDodoCheckout(checkoutUrl);
    } catch (err: any) {
      toast.error(err.message || 'Failed to start checkout');
    } finally {
      setCheckoutLoading(null);
    }
  };

  const cardProps = (plan: PricingPlan, i: number, isMobile = false) => {
    const stripePriceId = isYearly ? plan.stripe_price_id_yearly : plan.stripe_price_id;
    const paddlePriceId = isYearly ? plan.paddle_price_id_yearly : plan.paddle_price_id;
    const whopPlanId = isYearly ? plan.whop_plan_id_yearly : plan.whop_plan_id;
    const fsProductPath = isYearly ? plan.fastspring_product_path_yearly : plan.fastspring_product_path;
    const dodoProductId = isYearly ? plan.dodo_product_id_yearly : plan.dodo_product_id;

    return {
      plan, index: i,
      isActive: isMobile && i === activeCardIndex,
      isMobile,
      isCurrentPlan: isCurrentPlan(plan),
      hasAnyPlan: hasAnyPlan(),
      userPlanSortOrder: getUserPlanSortOrder(),
      isYearly,
      hasStripe: !!stripeKey && stripeEnabled && !!stripePriceId,
      hasPaddle: paddleEnabled && !!paddleClientToken && !!paddlePriceId,
      hasWhop: whopEnabled && !!whopPlanId,
      hasFastSpring: fastSpringEnabled && !!fsProductPath,
      hasDodo: dodoEnabled && !!dodoProductId,
      checkoutLoading, paddleReady, whatsappNumber,
      userEmail: profile?.email || '',
      onStripeCheckout: handleStripeCheckout,
      onPaddleCheckout: handlePaddleCheckout,
      onFastSpringCheckout: handleFastSpringCheckout,
      onDodoCheckout: handleDodoCheckout,
      isLast: i === plans.length - 1,
    };
  };

  const { isRTL } = useLanguage();

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'}>
      <main className="pb-24">

        {/* Header */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-8 sm:pt-20 sm:pb-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-center"
          >
            {profile && (
              <div className="inline-flex items-center gap-3 px-5 py-2.5 rounded-full border border-border bg-card/80 backdrop-blur-sm shadow-sm mb-6">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  <span className="text-xs font-medium text-muted-foreground">{t('choosePlan.currentPlan')}</span>
                  <span className="text-sm font-bold text-foreground capitalize">{profile?.plan ? getLocalizedPlanName(profile.plan, lang) : 'Free'}</span>
                </div>
                <div className="w-px h-4 bg-border" />
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-primary">{profile.quota_projects}</span>
                  <span className="text-xs font-medium text-muted-foreground">{lang === 'ar' ? 'رصيد AI متبقي' : 'AI credits left'}</span>
                </div>
              </div>
            )}
            <h1 className="text-3xl sm:text-5xl font-extrabold text-foreground tracking-tight">
              {t('pricing.title')}
            </h1>
            <p className="text-muted-foreground text-sm sm:text-base mt-4 max-w-xl mx-auto leading-relaxed">
              {lang === 'ar'
                ? 'كل نوع مشروع يكلف عدداً مختلفاً من رصيد AI. راجع جدول الاستخدام العادل أدناه.'
                : 'Each project type costs a different number of AI credits. See the fair usage table below.'}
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

        {/* Buy credits one-time */}
        <BuyCredits />

        {/* Trust signals */}
        <TrustSignals />

        {/* Compare features */}
        <CompareFeatures />

        <p className="text-center text-xs text-muted-foreground mt-12 max-w-md mx-auto px-4">
          {t('pricing.footer')}
        </p>
      </main>

    </div>
  );
}
