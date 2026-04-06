import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useFastSpringCheckout } from '@/hooks/useFastSpringCheckout';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { WhopPlanSummary } from '@/components/checkout/WhopPlanSummary';
import { WhopCheckoutSkeleton } from '@/components/checkout/WhopCheckoutSkeleton';

type CheckoutData = {
  name: string;
  productPath: string;
  credits: number;
  price_mad: number;
  billingPeriod: 'monthly' | 'yearly';
  adminOnly?: boolean;
};

type EmbedState = 'booting' | 'loading' | 'ready';

export default function FastSpringCheckout() {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { t, isRTL } = useLanguage();
  const [checkoutData, setCheckoutData] = useState<CheckoutData | null>(null);
  const [loading, setLoading] = useState(true);
  const [fastSpringEnabled, setFastSpringEnabled] = useState(false);
  const [storefrontPath, setStorefrontPath] = useState('');
  const [embedState, setEmbedState] = useState<EmbedState>('booting');
  const [launchNonce, setLaunchNonce] = useState(0);
  const [showSlowMessage, setShowSlowMessage] = useState(false);
  const launchedRef = useRef<string | null>(null);
  const billingPeriod = searchParams.get('billing') === 'yearly' ? 'yearly' : 'monthly';

  const { ready: fastSpringReady, openCheckout } = useFastSpringCheckout({
    storefrontPath,
    enabled: fastSpringEnabled && !!storefrontPath && !!checkoutData,
    onMarkupReady: () => {
      setEmbedState('ready');
      setShowSlowMessage(false);
    },
  });

  useEffect(() => {
    let isMounted = true;

    const loadCheckout = async () => {
      if (!planId) {
        navigate('/pricing');
        return;
      }

      const [{ data: settings }, { data: plan, error }] = await Promise.all([
        supabase
          .from('app_settings')
          .select('key, value')
          .in('key', ['fastspring_enabled', 'fastspring_storefront_path']),
        supabase
          .from('pricing_plans')
          .select('name, fastspring_product_path, fastspring_product_path_yearly, quota_projects, price_mad, admin_only')
          .eq('id', planId)
          .single(),
      ]);

      if (!isMounted) return;

      const settingsMap = new Map((settings ?? []).map((entry: { key: string; value: string }) => [entry.key, entry.value]));
      const enabled = settingsMap.get('fastspring_enabled') === 'true';
      const storefront = settingsMap.get('fastspring_storefront_path') || '';
      const productPath = billingPeriod === 'yearly'
        ? plan?.fastspring_product_path_yearly || null
        : plan?.fastspring_product_path || null;

      setFastSpringEnabled(enabled);
      setStorefrontPath(storefront);

      if (!enabled || !storefront) {
        toast.error('FastSpring checkout is not configured');
        navigate('/pricing');
        return;
      }

      if (error || !plan || !productPath) {
        toast.error(t('checkout.planNotFound'));
        navigate('/pricing');
        return;
      }

      const isAdminOnlyPlan = Boolean(plan.admin_only);
      const isAdminUser = Boolean(profile?.is_admin);

      if (isAdminOnlyPlan && !isAdminUser) {
        toast.error(t('checkout.planNotFound'));
        navigate('/pricing');
        return;
      }

      setCheckoutData({
        name: plan.name,
        productPath,
        credits: plan.quota_projects,
        price_mad: plan.price_mad,
        billingPeriod,
        adminOnly: plan.admin_only,
      });
      setLoading(false);
    };

    loadCheckout();

    return () => {
      isMounted = false;
    };
  }, [billingPeriod, navigate, planId, profile?.is_admin, t]);

  const prefillEmail = useMemo(() => profile?.email || user?.email || '', [profile?.email, user?.email]);
  const embedKey = useMemo(
    () => (checkoutData ? `${checkoutData.productPath}:${prefillEmail || 'no-email'}:${launchNonce}` : ''),
    [checkoutData, prefillEmail, launchNonce]
  );

  useEffect(() => {
    if (!checkoutData || launchedRef.current === embedKey) return;

    launchedRef.current = null;
    setEmbedState('booting');
    setShowSlowMessage(false);

    const container = document.getElementById('fsc-embedded-checkout-container');
    if (container) container.innerHTML = '';

    const timeout = window.setTimeout(() => {
      setShowSlowMessage(true);
    }, 8000);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [embedKey, checkoutData]);

  useEffect(() => {
    if (!checkoutData || !user || !fastSpringReady || launchedRef.current === embedKey) return;

    window.fbq?.('track', 'InitiateCheckout', {
      content_name: checkoutData.name,
      value: checkoutData.price_mad,
      currency: 'USD',
    });

    (window as any).ttq?.track('InitiateCheckout', {
      content_name: checkoutData.name,
      value: checkoutData.price_mad,
      currency: 'USD',
    });

    setEmbedState('loading');

    const opened = openCheckout(checkoutData.productPath, user.id, prefillEmail);
    if (!opened) {
      toast.error('Failed to start FastSpring checkout');
      return;
    }

    launchedRef.current = embedKey;

    const readyTimer = window.setTimeout(() => {
      setEmbedState('ready');
      setShowSlowMessage(false);
    }, 900);

    return () => {
      window.clearTimeout(readyTimer);
    };
  }, [checkoutData, embedKey, fastSpringReady, openCheckout, prefillEmail, user]);

  const isLoading = embedState !== 'ready';

  if (loading || !checkoutData) {
    return (
      <div>
        <main className="max-w-xl mx-auto">
          <div className="h-6 w-28 bg-muted rounded animate-pulse mb-6" />
          <div className="rounded-2xl border border-border bg-card p-6 mb-6 animate-pulse">
            <div className="h-6 w-40 bg-muted rounded mb-2" />
            <div className="h-4 w-32 bg-muted rounded" />
          </div>
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <WhopCheckoutSkeleton />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'}>
      <main className="max-w-xl mx-auto">
        <motion.button
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6 group"
        >
          <ArrowLeft className={`w-4 h-4 transition-transform ${isRTL ? 'rotate-180 group-hover:translate-x-0.5' : 'group-hover:-translate-x-0.5'}`} />
          {t('checkout.backToPlans')}
        </motion.button>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <WhopPlanSummary
            credits={checkoutData.credits}
            name={checkoutData.name}
            price={checkoutData.price_mad}
            billingPeriod={checkoutData.billingPeriod}
          />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl border border-border bg-background overflow-hidden"
        >
          <div className="relative min-h-[720px]" aria-busy={isLoading}>
            <AnimatePresence>
              {isLoading && (
                <motion.div
                  key="loading-overlay"
                  initial={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4, ease: 'easeOut' }}
                  className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-background px-6 text-center"
                >
                  <div className="w-full max-w-sm">
                    <WhopCheckoutSkeleton />
                  </div>

                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    <span>{t('checkout.loadingPayment')}</span>
                  </div>

                  <AnimatePresence>
                    {showSlowMessage && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="mt-1 space-y-2 text-center"
                      >
                        <p className="text-xs text-muted-foreground">
                          {t('checkout.takingLong')}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => setLaunchNonce((current) => current + 1)}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {t('checkout.reloadForm')}
                        </Button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="transition-opacity duration-300" style={{ opacity: isLoading ? 0 : 1 }}>
              <div id="fsc-embedded-checkout-container" className="min-h-[720px] w-full" />
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}