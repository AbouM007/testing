import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { WhopCheckoutEmbed } from '@whop/checkout/react';
import { ArrowLeft, Zap, CheckCircle, Shield, Clock, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';

function CheckoutSkeleton() {
  return (
    <div className="space-y-4 p-6 animate-pulse">
      {/* Fake email field */}
      <div>
        <div className="h-3 w-16 bg-muted rounded mb-2" />
        <div className="h-10 bg-muted rounded-lg" />
      </div>
      {/* Fake card fields */}
      <div>
        <div className="h-3 w-24 bg-muted rounded mb-2" />
        <div className="h-10 bg-muted rounded-lg" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="h-3 w-12 bg-muted rounded mb-2" />
          <div className="h-10 bg-muted rounded-lg" />
        </div>
        <div>
          <div className="h-3 w-8 bg-muted rounded mb-2" />
          <div className="h-10 bg-muted rounded-lg" />
        </div>
      </div>
      {/* Fake button */}
      <div className="h-12 bg-primary/20 rounded-xl mt-4" />
      {/* Trust badges */}
      <div className="flex justify-center gap-6 pt-2">
        <div className="h-3 w-16 bg-muted rounded" />
        <div className="h-3 w-20 bg-muted rounded" />
      </div>
    </div>
  );
}

export default function WhopCheckout() {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [plan, setPlan] = useState<{ name: string; whop_plan_id: string; credits: number; price_mad: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [iframeReady, setIframeReady] = useState(false);

  useEffect(() => {
    if (!planId) { navigate('/pricing'); return; }

    supabase
      .from('pricing_plans')
      .select('name, whop_plan_id, credits, price_mad')
      .eq('id', planId)
      .single()
      .then(({ data, error }) => {
        if (error || !data?.whop_plan_id) {
          toast.error('Plan not found');
          navigate('/pricing');
          return;
        }
        setPlan(data);
        setLoading(false);
      });
  }, [planId, navigate]);

  // Auto-hide skeleton after a max wait (iframe may not fire onLoad)
  useEffect(() => {
    if (!plan) return;
    const timer = setTimeout(() => setIframeReady(true), 4000);
    return () => clearTimeout(timer);
  }, [plan]);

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
            <CheckoutSkeleton />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-16 px-4 sm:px-6 max-w-xl mx-auto">
        {/* Back button */}
        <motion.button
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6 group"
        >
          <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
          Back to plans
        </motion.button>

        {/* Plan summary card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-2xl border border-border bg-card p-5 mb-5"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                <Zap className="w-4.5 h-4.5 text-primary" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-foreground leading-tight">{plan.name} Plan</h1>
                <p className="text-sm text-muted-foreground">${plan.price_mad}/month</p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-2xl font-extrabold text-foreground">{plan.credits}</span>
              <p className="text-[11px] text-muted-foreground -mt-0.5">credits</p>
            </div>
          </div>

          {/* Trust signals */}
          <div className="flex items-center gap-4 pt-3 border-t border-border">
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
              Instant activation
            </span>
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Shield className="w-3.5 h-3.5 text-blue-500" />
              Secure payment
            </span>
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              Cancel anytime
            </span>
          </div>
        </motion.div>

        {/* Checkout embed with skeleton overlay */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl border border-border bg-card overflow-hidden relative"
        >
          {/* Skeleton overlay that fades out */}
          <AnimatePresence>
            {!iframeReady && (
              <motion.div
                key="skeleton"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="absolute inset-0 z-10 bg-card"
              >
                <CheckoutSkeleton />
              </motion.div>
            )}
          </AnimatePresence>

          <WhopCheckoutEmbed
            planId={plan.whop_plan_id}
            prefill={{ email: profile?.email || user?.email || '' }}
            disableEmail
            returnUrl={window.location.origin + '/dashboard?payment=success'}
            skipRedirect
            onComplete={() => {
              toast.success('Payment successful! Credits added.');
              navigate('/dashboard?payment=success');
            }}
            fallback={<CheckoutSkeleton />}
          />
        </motion.div>

        {/* Bottom trust footer */}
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
