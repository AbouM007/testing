import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, Gift, MessageCircle, Check } from 'lucide-react';
import { CardPaymentIcon } from '@/components/CardPaymentIcon';
import { motion } from 'framer-motion';
import { toast } from 'sonner';

interface PricingPlan {
  id: string;
  name: string;
  credits: number;
  price_mad: number;
  price_per_lp: number;
  features: any;
  is_popular: boolean;
  stripe_price_id: string | null;
}

export default function ChoosePlan() {
  const { user, profile } = useAuth();
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [whatsappNumber, setWhatsappNumber] = useState('212657426296');
  const [stripeKey, setStripeKey] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);

  useEffect(() => {
    if (!user) { navigate('/auth'); return; }

    const fetchData = async () => {
      const [plansRes, settingsRes] = await Promise.all([
        supabase.from('pricing_plans').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('app_settings').select('key, value').in('key', ['whatsapp_number', 'stripe_publishable_key']),
      ]);
      if (plansRes.data) setPlans(plansRes.data as PricingPlan[]);
      if (settingsRes.data) {
        settingsRes.data.forEach((s: any) => {
          if (s.key === 'whatsapp_number') setWhatsappNumber(s.value);
          if (s.key === 'stripe_publishable_key') setStripeKey(s.value);
        });
      }
      setLoading(false);
    };
    fetchData();
  }, [user]);

  const buildWhatsAppUrl = (plan: PricingPlan) => {
    const msg = lang === 'ar'
      ? `مرحبا، أريد الاشتراك في خطة ${plan.name} (${plan.price_mad} درهم / ${plan.credits} اعتمادات). بريدي: ${profile?.email || ''}`
      : `Hi, I want to subscribe to the ${plan.name} plan (${plan.price_mad} MAD/mo / ${plan.credits} credits). My email: ${profile?.email || ''}`;
    return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(msg)}`;
  };

  const isCurrentPlan = (plan: PricingPlan) => {
    return profile?.plan?.toLowerCase() === plan.name.toLowerCase();
  };

  const hasAnyPlan = () => {
    if (!profile?.plan) return false;
    const p = profile.plan.toLowerCase();
    return p !== 'starter' && p !== 'free' && p !== '';
  };

  const handleStripeCheckout = async (plan: PricingPlan) => {
    setCheckoutLoading(plan.id);
    try {
      const res = await supabase.functions.invoke('create-checkout', {
        body: { planId: plan.id },
      });
      if (res.error) throw new Error(res.error.message);
      if (res.data?.url) {
        window.location.href = res.data.url;
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to start checkout');
    } finally {
      setCheckoutLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-16 px-6 max-w-4xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-10"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-sm font-semibold mb-4">
            <Gift className="w-4 h-4" />
            {t('choosePlan.freeBanner')}
          </div>
          <h1 className="text-3xl font-black text-foreground tracking-tight mb-2">
            {t('choosePlan.title')}
          </h1>
          <p className="text-muted-foreground max-w-lg mx-auto">
            {t('choosePlan.desc')}
          </p>
        </motion.div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {plans.map((plan, i) => {
              const features = Array.isArray(plan.features) ? plan.features : [];
              const hasStripe = !!plan.stripe_price_id && !!stripeKey;
              return (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className={`relative rounded-2xl border p-6 flex flex-col ${
                    plan.is_popular
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                      : 'border-border bg-card'
                  }`}
                >
                  {plan.is_popular && (
                    <span className="absolute -top-3 start-4 px-3 py-1 rounded-full bg-primary text-primary-foreground text-xs font-bold">
                      {t('pricing.mostPopular')}
                    </span>
                  )}
                  <h3 className="text-lg font-bold text-foreground">{plan.name}</h3>
                  <div className="mt-2 mb-1">
                    <span className="text-3xl font-black text-foreground">${String(plan.price_mad).split('.')[0]}</span>
                    {String(plan.price_mad).includes('.') && (
                      <span className="text-lg font-bold text-foreground align-top">.{String(plan.price_mad).split('.')[1]}</span>
                    )}
                    <span className="text-sm text-muted-foreground ms-1">/mo</span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-4">
                    {plan.credits} {t('pricing.credits')} · {plan.price_per_lp} {t('pricing.perLp')}
                  </p>
                  <ul className="space-y-2 mb-6 flex-1">
                    {features.map((f: string, fi: number) => (
                      <li key={fi} className="flex items-start gap-2 text-sm text-foreground">
                        <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {isCurrentPlan(plan) && (
                    <p className="text-xs text-muted-foreground mb-3">
                      {t('pricing.cancelNote')} <a href="mailto:Customer@Pagez.live" className="text-primary hover:underline">Customer@Pagez.live</a>
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    {hasStripe && (
                      <button
                        onClick={() => handleStripeCheckout(plan)}
                        disabled={checkoutLoading === plan.id}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-colors ${
                          isCurrentPlan(plan)
                            ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                            : 'bg-primary text-primary-foreground hover:bg-primary/90'
                        }`}
                      >
                        {checkoutLoading === plan.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CardPaymentIcon className="w-4 h-4" />
                        )}
                        {isCurrentPlan(plan) ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')}
                      </button>
                    )}
                    {!hasStripe && (
                      <a
                        href={buildWhatsAppUrl(plan)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 text-white text-sm font-semibold hover:bg-emerald-600 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        {isCurrentPlan(plan) ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')}
                      </a>
                    )}
                    {hasStripe && (
                      <a
                        href={buildWhatsAppUrl(plan)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center w-11 h-11 rounded-xl bg-[#25D366] text-white hover:bg-[#20bd5a] transition-all active:scale-95 shrink-0"
                        title={t('choosePlan.contactWhatsApp')}
                      >
                        <MessageCircle className="w-5 h-5" />
                      </a>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        <p className="text-center text-xs text-muted-foreground mt-8 max-w-lg mx-auto">
          {t('choosePlan.footer')}
        </p>
      </main>
    </div>
  );
}
