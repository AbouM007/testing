import { useEffect, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Check, Zap, Crown, Users, Building2, MessageCircle } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

const ICON_MAP: Record<string, any> = { Tester: Zap, Starter: Zap, Pro: Crown, Expert: Building2, Team: Users, Studio: Building2 };
function buildWhatsAppUrl(number: string, planName: string, totalPrice: number, credits: number) {
  const message = encodeURIComponent(
    `Hi! I'd like to purchase the *${planName}* plan (${credits} credits for ${totalPrice} MAD). Please send me payment details.`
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
}

export default function Pricing() {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [whatsappNumber, setWhatsappNumber] = useState('212657426296');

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
      .select('value')
      .eq('key', 'whatsapp_number')
      .maybeSingle()
      .then(({ data }) => {
        if (data) setWhatsappNumber(data.value);
      });
  }, []);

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
                    <span className="text-3xl font-black text-foreground">{plan.price_mad}</span>
                    <span className="text-muted-foreground ms-1">MAD</span>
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
                  <a
                    href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => { window.fbq?.('track', 'Purchase', { value: plan.price_mad, currency: 'MAD', content_name: plan.name }); window.ttq?.track('CompletePayment', { value: plan.price_mad, currency: 'MAD', content_name: plan.name }); }}
                    className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-all active:scale-[0.98] ${
                      plan.is_popular ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    {t('pricing.buyWhatsApp')}
                  </a>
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
