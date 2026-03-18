import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { WhopCheckoutEmbed } from '@whop/checkout/react';
import { Loader2, ArrowLeft, Zap, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';

export default function WhopCheckout() {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [plan, setPlan] = useState<{ name: string; whop_plan_id: string; credits: number; price_mad: number } | null>(null);
  const [loading, setLoading] = useState(true);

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

  if (loading || !plan) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-16 px-4 sm:px-6 max-w-2xl mx-auto">
        {/* Back button */}
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to plans
        </button>

        {/* Plan summary */}
        <div className="rounded-2xl border border-border bg-card p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Zap className="w-5 h-5 text-primary" />
                <h1 className="text-xl font-bold text-foreground">{plan.name} Plan</h1>
              </div>
              <p className="text-sm text-muted-foreground">
                {plan.credits} credits · ${plan.price_mad}/month
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-emerald-600 bg-emerald-500/10 px-3 py-1.5 rounded-full font-semibold">
              <CheckCircle className="w-3.5 h-3.5" />
              Instant activation
            </div>
          </div>
        </div>

        {/* Whop checkout (embedded inline) */}
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <WhopCheckoutEmbed
            planId={plan.whop_plan_id}
            prefill={{ email: profile?.email || user?.email || '' }}
            disableEmail
            returnUrl={window.location.origin + '/dashboard?payment=success'}
            skipRedirect
            onComplete={() => {
              toast.success('Payment successful!');
              navigate('/dashboard?payment=success');
            }}
            fallback={
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            }
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}
