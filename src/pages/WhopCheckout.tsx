import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { WhopCheckoutEmbed } from '@whop/checkout/react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { WhopPlanSummary } from '@/components/checkout/WhopPlanSummary';
import { WhopCheckoutSkeleton } from '@/components/checkout/WhopCheckoutSkeleton';

type CheckoutData = {
  name: string;
  selected_whop_plan_id?: string;
  selected_session_id?: string;
  credits: number;
  price_mad: number;
  billingPeriod: 'monthly' | 'yearly' | 'one_time';
};

type EmbedState = 'booting' | 'loading' | 'ready' | 'disabled';

export default function WhopCheckout() {
  const { planId } = useParams<{ planId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile, refreshProfile } = useAuth();
  const [checkoutData, setCheckoutData] = useState<CheckoutData | null>(null);
  const [loading, setLoading] = useState(true);
  const [embedState, setEmbedState] = useState<EmbedState>('booting');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showSlowMessage, setShowSlowMessage] = useState(false);
  const checkoutRef = useRef<any>(null);
  const trackedInitiateCheckoutRef = useRef<string | null>(null);
  const billingPeriod = searchParams.get('billing') === 'yearly' ? 'yearly' : 'monthly';
  const isCreditsCheckout = planId === 'credits' || location.pathname === '/checkout/whop/credits';

  useEffect(() => {
    let isMounted = true;

    const loadCheckout = async () => {
      if (isCreditsCheckout) {
        const amount = Number(searchParams.get('amount') || '0');
        const credits = Number(searchParams.get('credits') || '0');

        if (!amount || !credits) {
          toast.error('Missing credit checkout details');
          navigate('/pricing');
          return;
        }

        const { data, error } = await supabase.functions.invoke('create-credit-checkout', {
          body: { amount },
        });

        if (!isMounted) return;

        if (error || !data?.sessionId) {
          toast.error(data?.error || 'Failed to initialize credit checkout');
          navigate('/pricing');
          return;
        }

        setCheckoutData({
          name: 'Credit Top-up',
          selected_session_id: data.sessionId,
          credits,
          price_mad: amount,
          billingPeriod: 'one_time',
        });
        setLoading(false);
        return;
      }

      if (!planId) {
        navigate('/pricing');
        return;
      }

      const { data, error } = await supabase
        .from('pricing_plans')
        .select('name, whop_plan_id, whop_plan_id_yearly, credits, price_mad')
        .eq('id', planId)
        .single();

      if (!isMounted) return;

      const selectedWhopPlanId = billingPeriod === 'yearly'
        ? data?.whop_plan_id_yearly || null
        : data?.whop_plan_id || null;

      if (error || !data || !selectedWhopPlanId) {
        toast.error('Plan not found');
        navigate('/pricing');
        return;
      }

      setCheckoutData({
        name: data.name,
        selected_whop_plan_id: selectedWhopPlanId,
        credits: data.credits,
        price_mad: data.price_mad,
        billingPeriod,
      });
      setLoading(false);
    };

    loadCheckout();

    return () => {
      isMounted = false;
    };
  }, [billingPeriod, isCreditsCheckout, navigate, planId, searchParams]);

  const prefillEmail = useMemo(() => profile?.email || user?.email || '', [profile?.email, user?.email]);
  const embedKey = useMemo(
    () => (checkoutData ? `${checkoutData.selected_whop_plan_id || checkoutData.selected_session_id}:${prefillEmail || 'no-email'}:${reloadNonce}` : ''),
    [checkoutData, prefillEmail, reloadNonce] 
  );
  const returnUrl = useMemo(
    () => `${window.location.origin}/dashboard?checkout=success&provider=whop`,
    []
  );

  useEffect(() => {
    if (!checkoutData || trackedInitiateCheckoutRef.current === embedKey) return;

    trackedInitiateCheckoutRef.current = embedKey;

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
  }, [embedKey, checkoutData]);

  useEffect(() => {
    if (!checkoutData) return;

    setEmbedState('booting');
    setShowSlowMessage(false);

    const timeout = window.setTimeout(() => {
      setShowSlowMessage(true);
    }, 8000);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [embedKey, checkoutData]);

  const isLoading = embedState !== 'ready';

  if (loading || !checkoutData) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="pt-24 pb-16 px-4 sm:px-6 max-w-xl mx-auto">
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
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-16 px-4 sm:px-6 max-w-xl mx-auto">
        <motion.button
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6 group"
        >
          <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
          Back to plans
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
          <div className="relative min-h-[420px]" aria-busy={isLoading}>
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
                    <span>Loading payment form…</span>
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
                          Taking longer than expected.
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => setReloadNonce((c) => c + 1)}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Reload form
                        </Button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="transition-opacity duration-300" style={{ opacity: isLoading ? 0 : 1 }}>
              <WhopCheckoutEmbed
                ref={checkoutRef}
                key={embedKey}
                {...(checkoutData.selected_session_id
                  ? { sessionId: checkoutData.selected_session_id }
                  : { planId: checkoutData.selected_whop_plan_id! }
                )}
                theme="light"
                hideAddressForm
                prefill={prefillEmail ? { email: prefillEmail } : undefined}
                hideEmail={Boolean(prefillEmail)}
                returnUrl={returnUrl}
                skipRedirect
                onStateChange={async (state) => {
                  setEmbedState(state);

                  if (state === 'ready') {
                    setShowSlowMessage(false);
                    try {
                      await checkoutRef.current?.setAddress({
                        name: prefillEmail || profile?.full_name || 'Customer',
                        country: 'MA',
                        line1: 'N/A',
                        city: 'Casablanca',
                        state: '',
                        postalCode: '20000',
                      });
                    } catch (err) {
                      console.warn('[Whop] setAddress failed:', err);
                    }
                  }
                }}
                onComplete={async () => {
                  window.fbq?.('track', 'Purchase', { content_name: checkoutData.name, value: checkoutData.price_mad, currency: 'USD' });
                  (window as any).ttq?.track('CompletePayment', { content_name: checkoutData.name, value: checkoutData.price_mad, currency: 'USD' });
                  toast.success('Payment successful! Updating your credits...');
                  await refreshProfile();
                  navigate('/dashboard?checkout=success&provider=whop');
                }}
                fallback={<div className="min-h-[420px]" />}
              />
            </div>
          </div>
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}
