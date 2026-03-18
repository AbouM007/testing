import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { ArrowLeft, CreditCard, ExternalLink, Loader2, Shield, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { WhopPlanSummary } from '@/components/checkout/WhopPlanSummary';
import { WhopCheckoutSkeleton } from '@/components/checkout/WhopCheckoutSkeleton';

const LazyWhopCheckoutEmbed = lazy(async () => {
  const mod = await import('@whop/checkout/react');
  return { default: mod.WhopCheckoutEmbed };
});

type Plan = {
  name: string;
  whop_plan_id: string;
  credits: number;
  price_mad: number;
};

export default function WhopCheckout() {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const { user, profile, refreshProfile } = useAuth();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCheckout, setShowCheckout] = useState(false);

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

  useEffect(() => {
    if (!plan) return;

    const timer = window.setTimeout(() => {
      import('@whop/checkout/react').catch(() => null);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [plan]);

  const prefillEmail = useMemo(() => profile?.email || user?.email || '', [profile?.email, user?.email]);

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
          {!showCheckout ? (
            <div className="p-6 sm:p-7">
              <div className="flex items-start gap-3 mb-5">
                <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-foreground">Fast secure checkout</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    The payment form is loaded only when you need it, so this page feels instant.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-muted/30 p-4 mb-5 space-y-3">
                <div className="flex items-center gap-2 text-sm text-foreground font-medium">
                  <CreditCard className="w-4 h-4 text-primary" />
                  Ready to pay with your saved email
                </div>
                <p className="text-sm text-muted-foreground break-all">
                  {prefillEmail || 'Your account email will be added automatically when checkout opens.'}
                </p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Shield className="w-3.5 h-3.5 text-primary" />
                  Your secure payment form opens on demand instead of slowing down the whole page.
                </div>
              </div>

              <button
                onClick={() => setShowCheckout(true)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-3.5 text-sm font-bold transition-colors hover:bg-primary/90"
              >
                <ExternalLink className="w-4 h-4" />
                Continue to secure payment
              </button>

              <p className="text-xs text-muted-foreground text-center mt-3">
                This avoids forcing users to wait for the payment iframe before they’re ready.
              </p>
            </div>
          ) : (
            <Suspense fallback={<WhopCheckoutSkeleton />}>
              <div className="relative">
                <div className="px-4 pt-4 flex items-center justify-between gap-3 border-b border-border bg-card/70 backdrop-blur supports-[backdrop-filter]:bg-card/70">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Secure payment</p>
                    <p className="text-xs text-muted-foreground">Complete your subscription below</p>
                  </div>
                  <button
                    onClick={() => setShowCheckout(false)}
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Close
                  </button>
                </div>

                <LazyWhopCheckoutEmbed
                  planId={plan.whop_plan_id}
                  prefill={{ email: prefillEmail }}
                  disableEmail
                  returnUrl={window.location.origin + '/dashboard?checkout=success&provider=whop'}
                  skipRedirect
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
            </Suspense>
          )}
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
