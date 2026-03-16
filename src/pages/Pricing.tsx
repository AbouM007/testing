import { useEffect, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Check, Zap, Crown, Users, Building2, MessageCircle, Loader2 } from 'lucide-react';
import { CardPaymentIcon } from '@/components/CardPaymentIcon';
import { useLanguage } from '@/contexts/LanguageContext';
import { toast } from 'sonner';

const ICON_MAP: Record<string, any> = { Tester: Zap, Starter: Zap, Pro: Crown, Expert: Building2, Team: Users, Studio: Building2 };

function buildWhatsAppUrl(number: string, planName: string, totalPrice: number, credits: number) {
  const message = encodeURIComponent(
    `Hi! I'd like to purchase the *${planName}* plan (${credits} credits for ${totalPrice} MAD/month). Please send me payment details.`
  );
  return `https://wa.me/${number}?text=${message}`;
}

interface Plan {
  id: string;
  name: string;
  credits: number;
  price_mad: number;
  price_per_lp: number;
  features: string[];
  is_popular: boolean;
  stripe_price_id: string | null;
  billing_period: string;
}

export default function Pricing() {
  const { user, profile } = useAuth();
  const { t } = useLanguage();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [whatsappNumber, setWhatsappNumber] = useState('212657426296');
  const [stripeKey, setStripeKey] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('pricing_plans')
      .select('*')
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data }) => {
        if (data) setPlans(data.map((p: any) => ({ ...p, features: Array.isArray(p.features) ? p.features : [] })));
      });
    supabase
      .from('app_settings')
      .select('key, value')
      .in('key', ['whatsapp_number', 'stripe_publishable_key'])
      .then(({ data }) => {
        if (data) {
          data.forEach((s: any) => {
            if (s.key === 'whatsapp_number') setWhatsappNumber(s.value);
            if (s.key === 'stripe_publishable_key') setStripeKey(s.value);
          });
        }
      });
  }, []);

  const isCurrentPlan = (plan: Plan) => {
    return profile?.plan?.toLowerCase() === plan.name.toLowerCase();
  };

  const hasAnyPlan = () => {
    if (!profile?.plan) return false;
    const p = profile.plan.toLowerCase();
    return p !== 'starter' && p !== 'free' && p !== '';
  };

  const handleStripeCheckout = async (plan: Plan) => {
    if (!user) {
      toast.error('Please sign in to subscribe');
      return;
    }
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
      <main className="pt-24 pb-20 px-6 max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <h1 className="text-4xl font-black text-foreground tracking-tight mb-3">{t('pricing.title')}</h1>
          <p className="text-muted-foreground text-lg max-w-xl mx-auto">{t('pricing.desc')}</p>
          {profile && (
            <p className="mt-3 text-sm text-primary font-medium">
              {t('pricing.currentBalance')} {profile.credits} {t('pricing.credits')}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {plans.map((plan) => {
            const Icon = ICON_MAP[plan.name] || Zap;
            const hasStripe = !!plan.stripe_price_id && !!stripeKey;
            return (
              <div
                key={plan.id}
                className={`relative glass rounded-2xl overflow-hidden transition-all duration-300 hover:scale-[1.02] ${plan.is_popular ? 'ring-2 ring-primary' : ''}`}
              >
                {plan.is_popular && (
                  <div className="bg-primary text-primary-foreground text-xs font-bold text-center py-1.5">{t('pricing.mostPopular')}</div>
                )}
                <div className="p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center"><Icon className="w-5 h-5 text-primary" /></div>
                    <h2 className="text-xl font-bold text-foreground">{plan.name}</h2>
                  </div>
                  <div className="mb-1">
                    <span className="text-3xl font-black text-foreground">${String(plan.price_mad).split('.')[0]}</span>
                    {String(plan.price_mad).includes('.') && (
                      <span className="text-lg font-bold text-foreground align-top">.{String(plan.price_mad).split('.')[1]}</span>
                    )}
                    <span className="text-muted-foreground ms-1">/mo</span>
                  </div>
                  <p className="text-sm text-primary font-medium mb-1">{plan.credits} {t('pricing.credits')}</p>
                  <p className="text-xs text-muted-foreground mb-6">{plan.price_per_lp} {t('pricing.perLp')}</p>
                  <ul className="space-y-2.5 mb-6">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm text-foreground">
                        <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <span>{f}</span>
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
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-all active:scale-[0.98] ${
                          isCurrentPlan(plan)
                            ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                            : plan.is_popular ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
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
                        href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-all active:scale-[0.98] ${
                          plan.is_popular ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                        }`}
                      >
                        <MessageCircle className="w-4 h-4" />
                        {isCurrentPlan(plan) ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')}
                      </a>
                    )}
                    {hasStripe && (
                      <a
                        href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => { window.fbq?.('track', 'Purchase', { value: plan.price_mad, currency: 'MAD', content_name: plan.name }); window.ttq?.track('CompletePayment', { value: plan.price_mad, currency: 'MAD', content_name: plan.name }); }}
                        className="flex items-center justify-center w-11 h-11 rounded-xl bg-[#25D366] text-white hover:bg-[#20bd5a] transition-all active:scale-95 shrink-0"
                        title={t('pricing.buyWhatsApp')}
                      >
                        <MessageCircle className="w-5 h-5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-muted-foreground mt-10 max-w-lg mx-auto">{t('pricing.footer')}</p>
      </main>
    </div>
  );
}
