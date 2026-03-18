import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { WhopCheckoutEmbed } from '@whop/checkout/react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { ArrowLeft, CreditCard, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { WhopPlanSummary } from '@/components/checkout/WhopPlanSummary';
import { WhopCheckoutSkeleton } from '@/components/checkout/WhopCheckoutSkeleton';

type Plan = {
  name: string;
  whop_plan_id: string;
  credits: number;
  price_mad: number;
};

type EmbedState = 'booting' | 'loading' | 'ready' | 'disabled';

export default function WhopCheckout() {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const { user, profile, refreshProfile } = useAuth();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [embedState, setEmbedState] = useState<EmbedState>('booting');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showSlowMessage, setShowSlowMessage] = useState(false);

  useEffect(() => {
    if (!planId) {
      navigate('/pricing');
      return;
    }

    let isMounted = true;

    supabase
      .from('pricing_plans')
      .select('name, whop_plan_id, credits, price_mad')
      .eq('id', planId)
      .single()
      .then(({ data, error }) => {
        if (!isMounted) return;

        if (error || !data?.whop_plan_id) {
          toast.error('Plan not found');
          navigate('/pricing');
          return;
        }

        setPlan(data);
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [planId, navigate]);

  const prefillEmail = useMemo(() => profile?.email || user?.email || '', [profile?.email, user?.email]);
  const embedKey = useMemo(
    () => (plan ? `${plan.whop_plan_id}:${prefillEmail || 'no-email'}:${reloadNonce}` : ''),
    [plan, prefillEmail, reloadNonce]
  );
  const returnUrl = useMemo(
    () => `${window.location.origin}/dashboard?checkout=success&provider=whop`,
    []
  );

  useEffect(() => {
    if (!plan) return;

    setEmbedState('booting');
    setShowSlowMessage(false);

    const timeout = window.setTimeout(() => {
      setShowSlowMessage(true);
    }, 5000);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [embedKey, plan]);

  if (loading || !plan) {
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
          <WhopPlanSummary credits={plan.credits} name={plan.name} price={plan.price_mad} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl border border-border bg-card overflow-hidden"
        >
          <div className="relative min-h-[480px]" aria-busy={embedState !== 'ready'}>
            {embedState !== 'ready' && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-card/96 px-6 text-center backdrop-blur-sm">
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Preparing secure payment form...
                </div>
                <div className="w-full max-w-md rounded-2xl border border-border bg-background overflow-hidden">
                  <WhopCheckoutSkeleton />
                </div>
                {showSlowMessage && (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      The preview can make third-party checkouts slow. If it feels stuck, reload the secure form.
                    </p>
                    <div className="flex justify-center">
                      <Button
                        type="button"
                        variant="outline"
                        className="gap-2"
                        onClick={() => setReloadNonce((current) => current + 1)}
                      >
                        <RefreshCw className="w-4 h-4" />
                        Reload form
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <WhopCheckoutEmbed
              key={embedKey}
              planId={plan.whop_plan_id}
              prefill={prefillEmail ? { email: prefillEmail } : undefined}
              disableEmail={Boolean(prefillEmail)}
              returnUrl={returnUrl}
              skipRedirect
              onStateChange={(state) => {
                setEmbedState(state);

                if (state === 'ready') {
                  setShowSlowMessage(false);
                }

                if (state === 'disabled') {
                  toast.error('Secure payment form failed to initialize. Try reloading it.');
                }
              }}
              onComplete={async () => {
                toast.success('Payment successful! Updating your credits...');
                await refreshProfile();
                navigate('/dashboard?checkout=success&provider=whop');
              }}
              fallback={
                <div className="p-6">
                  <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground mb-4">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading secure payment form...
                  </div>
                  <WhopCheckoutSkeleton />
                </div>
              }
            />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="flex items-center justify-center gap-2 mt-4 text-[11px] text-muted-foreground"
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Payments processed securely by Whop</span>
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}
