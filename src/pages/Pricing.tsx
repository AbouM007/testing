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
    if (!plans.length || !scrollRef.current) return;
    const idx = plans.findIndex(p => p.is_popular);
    if (idx < 0) return;
    const el = scrollRef.current;
    const card = el.children[idx] as HTMLElement | undefined;
    if (card) requestAnimationFrame(() =>
      el.scrollTo({ left: card.offsetLeft - (el.offsetWidth - card.offsetWidth) / 2, behavior: 'smooth' })
    );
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
      const res = await supabase.functions.invoke('create-checkout', { body: { planId: plan.id } });
      if (res.error) throw new Error(res.error.message);
      if (res.data?.url) window.location.href = res.data.url;
    } catch (err: any) { toast.error(err.message || 'Failed to start checkout'); }
    finally { setCheckoutLoading(null); }
  };

  const handlePaddleCheckout = (plan: PricingPlan) => {
    if (!user) { toast.error('Please sign in to subscribe'); return; }
    if (!plan.paddle_price_id) return;
    openPaddleCheckout(plan.paddle_price_id, profile?.email || user.email || '', user.id);
  };

  const cardProps = (plan: PricingPlan, i: number, isMobile = false) => ({
    plan,
    index: i,
    isActive: isMobile && i === activeCardIndex,
    isMobile,
    isCurrentPlan: isCurrentPlan(plan),
    hasAnyPlan: hasAnyPlan(),
    isYearly,
    hasStripe: !!plan.stripe_price_id && !!stripeKey && stripeEnabled,
    hasPaddle: !!plan.paddle_price_id && paddleEnabled && !!paddleClientToken,
    hasWhop: !!plan.whop_plan_id && whopEnabled,
    checkoutLoading,
    paddleReady,
    whatsappNumber,
    userEmail: profile?.email || '',
    onStripeCheckout: handleStripeCheckout,
    onPaddleCheckout: handlePaddleCheckout,
    isLast: i === plans.length - 1,
  });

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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-6 sm:pt-16 sm:pb-8">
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

        {/* Billing toggle */}
        <BillingToggle isYearly={isYearly} onChange={setIsYearly} />

        {/* Desktop grid */}
        <div className="hidden md:block max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {plans.map((plan, i) => (
              <PricingCard key={plan.id} {...cardProps(plan, i)} />
            ))}
          </div>
        </div>

        {/* Mobile carousel */}
        <div
          ref={scrollRef}
          className="md:hidden flex gap-4 overflow-x-auto overflow-y-visible snap-x snap-mandatory scroll-smooth px-[10vw] pt-5 pb-2"
          style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
        >
          {plans.map((plan, i) => (
            <div key={plan.id} className="snap-center shrink-0 overflow-visible" style={{ width: 'calc(80vw)' }}>
              <PricingCard {...cardProps(plan, i, true)} />
            </div>
          ))}
        </div>

        <CarouselDots plans={plans} scrollRef={scrollRef} onActiveChange={setActiveCardIndex} />

        {/* Trust signals */}
        <TrustSignals />

        {/* Compare features accordion */}
        <CompareFeatures />

        <p className="text-center text-xs text-muted-foreground mt-10 max-w-md mx-auto px-4">
          {t('pricing.footer')}
        </p>
      </main>

      <Footer />
    </div>
  );
}
