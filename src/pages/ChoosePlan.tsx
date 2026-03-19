import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, Gift, MessageCircle, Check, Star, Crown, ShieldCheck, Zap } from 'lucide-react';
import { CardPaymentIcon } from '@/components/CardPaymentIcon';
import { BillingToggle } from '@/components/pricing/BillingToggle';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { usePaddleCheckout } from '@/hooks/usePaddleCheckout';

const DISPLAY_NAMES: Record<string, string> = {
  starter: 'Starter', seller: 'Seller', growth: 'Growth', 'agency elite': 'Agency ELITE',
  tester: 'Basic', pro: 'Growth', expert: 'Agency',
  quick_start: 'Basic', solo_seller: 'Solo Seller', growth_master: 'Growth', agency_elite: 'Agency ELITE',
};
const DISPLAY_NAMES_AR: Record<string, string> = {
  starter: 'مبتدئ', seller: 'بائع', growth: 'نمو', 'agency elite': 'وكالة',
  tester: 'مبتدئ', pro: 'نمو', expert: 'وكالة',
  quick_start: 'مبتدئ', solo_seller: 'بائع', growth_master: 'نمو', agency_elite: 'وكالة',
};
const FEATURE_AR: Record<string, string> = {
  '10 Credits + 1 FREE Welcome LP': '10 اعتمادات + صفحة هبوط ترحيبية مجانية',
  'Simple LPs unlocked': 'صفحات هبوط بسيطة مفتوحة',
  'Download LPs as WebP': 'تحميل الصفحات بصيغة WebP',
  'AI edits at 1 credit per change': 'تعديلات الذكاء الاصطناعي بـ1 اعتماد لكل تغيير',
  'Publishing, Pixels & Orders locked 🔒': 'النشر والبكسلات والطلبات مقفلة 🔒',
  '65 Credits + 1 FREE Welcome LP': '65 اعتماد + صفحة هبوط ترحيبية مجانية',
  'Unlock Detailed & Advanced LPs': 'فتح الصفحات المفصّلة والمتقدمة',
  'All export formats (WebP, PNG, JPEG)': 'جميع صيغ التصدير (WebP, PNG, JPEG)',
  'One-click Publishing': 'نشر بنقرة واحدة',
  'FB/TikTok/Snap Pixel integration': 'تكامل بكسلات FB/TikTok/Snap',
  'Order Management & CSV export': 'إدارة الطلبات وتصدير CSV',
  'Support': 'دعم فني',
  '150 Credits + 1 FREE Welcome LP': '150 اعتماد + صفحة هبوط ترحيبية مجانية',
  'All Seller features included': 'جميع مزايا خطة البائع مشمولة',
  'Priority AI Queue — 1.5x faster generation': 'أولوية في الذكاء الاصطناعي — إنشاء أسرع 1.5×',
  'Premium Direct Support': 'دعم مباشر متميّز',
  'All export formats & publishing unlocked': 'جميع صيغ التصدير والنشر مفتوحة',
  'All Pixel and tracking unlocked (beta)': 'جميع البكسلات والتتبع مفتوحة (تجريبي)',
  '450 Credits + 1 FREE Welcome LP': '450 اعتماد + صفحة هبوط ترحيبية مجانية',
  'Largest credit bundle for massive scaling': 'أكبر حزمة اعتمادات للتوسع الضخم',
  'All advanced features, pixels & exports': 'جميع المزايا المتقدمة والبكسلات والتصدير',
  'VIP Priority — Fastest AI generation': 'أولوية VIP — أسرع إنشاء بالذكاء الاصطناعي',
  'Dedicated premium support': 'دعم متميّز مخصص',
};

interface PricingPlan {
  id: string;
  name: string;
  credits: number;
  price_mad: number;
  price_per_lp: number;
  features: any;
  is_popular: boolean;
  stripe_price_id: string | null;
  stripe_price_id_yearly: string | null;
  paddle_price_id: string | null;
  paddle_price_id_yearly: string | null;
  whop_plan_id: string | null;
  whop_plan_id_yearly: string | null;
  sort_order?: number;
}

export default function ChoosePlan() {
  const { user, profile } = useAuth();
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [whatsappNumber, setWhatsappNumber] = useState('212657426296');
  const [stripeKey, setStripeKey] = useState('');
  const [stripeEnabled, setStripeEnabled] = useState(true);
  const [paddleEnabled, setPaddleEnabled] = useState(false);
  const [paddleClientToken, setPaddleClientToken] = useState('');
  const [paddleEnvironment, setPaddleEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [whopEnabled, setWhopEnabled] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [isYearly, setIsYearly] = useState(false);

  const { ready: paddleReady, openCheckout: openPaddleCheckout } = usePaddleCheckout({
    clientToken: paddleClientToken,
    environment: paddleEnvironment,
    enabled: paddleEnabled && !!paddleClientToken,
  });

  useEffect(() => {
    if (!user) { navigate('/auth'); return; }

    const fetchData = async () => {
      const [plansRes, settingsRes] = await Promise.all([
        supabase.from('pricing_plans').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('app_settings').select('key, value').in('key', [
          'whatsapp_number', 'stripe_publishable_key', 'stripe_enabled',
          'paddle_enabled', 'paddle_client_token', 'paddle_environment',
          'whop_enabled',
        ]),
      ]);
      if (plansRes.data) setPlans(plansRes.data as PricingPlan[]);
      if (settingsRes.data) {
        settingsRes.data.forEach((s: any) => {
          if (s.key === 'whatsapp_number') setWhatsappNumber(s.value);
          if (s.key === 'stripe_publishable_key') setStripeKey(s.value);
          if (s.key === 'stripe_enabled') setStripeEnabled(s.value !== 'false');
          if (s.key === 'paddle_enabled') setPaddleEnabled(s.value === 'true');
          if (s.key === 'paddle_client_token') setPaddleClientToken(s.value);
          if (s.key === 'paddle_environment') setPaddleEnvironment(s.value as 'sandbox' | 'production');
          if (s.key === 'whop_enabled') setWhopEnabled(s.value === 'true');
        });
      }
      setLoading(false);
    };
    fetchData();
  }, [user]);

  const MAD_PRICES: Record<string, number> = { tester: 25, starter: 100, pro: 200, expert: 500 };

  const buildWhatsAppUrl = (plan: PricingPlan) => {
    const madPrice = MAD_PRICES[plan.name.toLowerCase()] ?? plan.price_mad;
    const email = profile?.email || '';
    const msg = lang === 'ar'
      ? `مرحبا، أريد الاشتراك في خطة ${plan.name} (${plan.credits} اعتمادات مقابل ${madPrice} درهم/شهر). بريدي: ${email}`
      : `Hi, I want to subscribe to the ${plan.name} plan (${plan.credits} credits for ${madPrice} MAD/month). My email: ${email}`;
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
        body: { planId: plan.id, yearly: isYearly },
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

  const handlePaddleCheckout = (plan: PricingPlan) => {
    const priceId = isYearly ? plan.paddle_price_id_yearly : plan.paddle_price_id;
    if (!user || !priceId) return;
    openPaddleCheckout(priceId, profile?.email || user.email || '', user.id);
  };

  const isLastPlan = (index: number) => index === plans.length - 1;

  const getPlanDescription = (plan: PricingPlan) => {
    const credits = plan.credits;
    const lps = Math.floor(credits / 5);
    const k = plan.name.toLowerCase();
    if (k === 'tester' || k === 'starter' || k === 'quick_start') {
      return lang === 'ar'
        ? `أنشئ حتى ${lps} صفحة هبوط + 1 مجانية. اختبار سريع لأفكارك.`
        : `Generate up to ${lps} landing pages + 1 FREE. Fast testing for your ideas.`;
    }
    if (k === 'seller' || k === 'solo_seller') {
      return lang === 'ar'
        ? `أنشئ حتى ${lps} صفحة هبوط + 1 مجانية. وسّع مبيعاتك بتتبع متقدم.`
        : `Generate up to ${lps} landing pages + 1 FREE. Scale with premium tracking.`;
    }
    if (k === 'pro' || k === 'growth' || k === 'growth_master') {
      return lang === 'ar'
        ? `أنشئ حتى ${lps} صفحة هبوط + 1 مجانية. حقق أقصى تحويلات بقوة AI.`
        : `Generate up to ${lps} landing pages + 1 FREE. Maximize conversions with AI power.`;
    }
    return lang === 'ar'
      ? `أنشئ حتى ${lps} صفحة هبوط + 1 مجانية. توسع غير محدود مع دعم VIP.`
      : `Generate up to ${lps} landing pages + 1 FREE. Unlimited scaling with VIP support.`;
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-16 px-4 sm:px-6 max-w-6xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-6"
        >
          <p className="text-sm text-muted-foreground mb-1">
            {t('choosePlan.currentPlan')}: <span className="font-bold text-foreground capitalize">{profile?.plan || 'Free'}</span>
          </p>
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-xs font-semibold mb-4">
            <Gift className="w-3.5 h-3.5" />
            {t('choosePlan.freeBanner')}
          </div>
          <h1 className="text-3xl font-black text-foreground tracking-tight mb-1">
            {t('choosePlan.title')}
          </h1>
          <p className="text-muted-foreground text-sm max-w-lg mx-auto">
            {t('choosePlan.desc')}
          </p>
          <div className="mt-4">
            <BillingToggle isYearly={isYearly} onChange={setIsYearly} />
          </div>
        </motion.div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${plans.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
            {plans.map((plan, i) => {
              const features = Array.isArray(plan.features) ? plan.features : [];
              const stripePriceId = isYearly ? plan.stripe_price_id_yearly : plan.stripe_price_id;
              const paddlePriceId = isYearly ? plan.paddle_price_id_yearly : plan.paddle_price_id;
              const whopPlanId = isYearly ? plan.whop_plan_id_yearly : plan.whop_plan_id;
              const hasStripe = !!stripePriceId && !!stripeKey && stripeEnabled;
              const hasPaddle = !!paddlePriceId && paddleEnabled && !!paddleClientToken;
              const hasWhop = !!whopPlanId && whopEnabled;
              const hasAnyPayment = hasStripe || hasPaddle || hasWhop;
              const isBestValue = isLastPlan(i);
              const current = isCurrentPlan(plan);

              return (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  className={`relative rounded-2xl border-2 p-5 flex flex-col transition-all ${
                    plan.is_popular
                      ? 'border-emerald-500 bg-emerald-500/[0.03] shadow-lg shadow-emerald-500/10'
                      : isBestValue
                        ? 'border-amber-500 bg-amber-500/[0.03] shadow-lg shadow-amber-500/10'
                        : current
                          ? 'border-primary/50 bg-primary/[0.03]'
                          : 'border-border bg-card hover:border-muted-foreground/30'
                  }`}
                >
                  {/* Badge */}
                  {plan.is_popular && (
                    <div className="absolute -top-3.5 inset-x-0 flex justify-center">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-bold uppercase tracking-wide shadow-md">
                        <Crown className="w-3 h-3" />
                        {t('pricing.mostPopular')}
                      </span>
                    </div>
                  )}
                  {isBestValue && !plan.is_popular && (
                    <div className="absolute -top-3.5 inset-x-0 flex justify-center">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-500 text-white text-[11px] font-bold uppercase tracking-wide shadow-md">
                        <Star className="w-3 h-3" />
                        {t('pricing.bestValue')}
                      </span>
                    </div>
                  )}

                  {/* Plan name */}
                  <h3 className={`text-xl font-black text-center mt-1 ${
                    plan.is_popular ? 'text-emerald-600 dark:text-emerald-400' : isBestValue ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
                  }`}>
                    {(lang === 'ar' ? DISPLAY_NAMES_AR : DISPLAY_NAMES)[plan.name.toLowerCase()] || plan.name}
                  </h3>

                  {/* Price */}
                  <div className="text-center mt-3 mb-1" dir="ltr">
                    <span className={`text-5xl font-black tracking-tight ${
                      plan.is_popular ? 'text-emerald-600 dark:text-emerald-400' : isBestValue ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
                    }`}>
                      ${String(plan.price_mad).split('.')[0]}
                    </span>
                    {String(plan.price_mad).includes('.') && (
                      <span className={`text-xl font-bold align-top ${
                        plan.is_popular ? 'text-emerald-600 dark:text-emerald-400' : isBestValue ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
                      }`}>
                        .{String(plan.price_mad).split('.')[1]}
                      </span>
                    )}
                    <span className="text-sm text-muted-foreground ms-1">{t('pricing.perMonth')}</span>
                  </div>

                  {/* Credits badge */}
                  <div className="flex justify-center mt-2 mb-1">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold ${
                      plan.is_popular
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : isBestValue
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-primary/10 text-primary'
                    }`}>
                      🎯 {plan.credits} {t('pricing.credits')}
                    </span>
                  </div>

                  {/* Description */}
                  <p className="text-xs text-muted-foreground text-center leading-relaxed mt-1 mb-5 min-h-[40px]">
                    {getPlanDescription(plan)}
                  </p>

                  {/* Divider */}
                  <div className="h-px bg-border mb-4" />

                  {/* Features */}
                  <ul className="space-y-2.5 mb-6 flex-1">
                    {features.map((f: string, fi: number) => {
                      const displayed = lang === 'ar' ? (FEATURE_AR[f] || f) : f;
                      return (
                        <li key={fi} className="flex items-start gap-2.5 text-sm text-foreground">
                          <Check className={`w-4 h-4 shrink-0 mt-0.5 ${
                            plan.is_popular ? 'text-emerald-500' : isBestValue ? 'text-amber-500' : 'text-emerald-500'
                          }`} />
                          <span>{displayed}</span>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Cancel note */}
                  {current && (
                    <p className="text-[11px] text-muted-foreground mb-3 text-center">
                      {t('pricing.cancelNote')} <a href="mailto:Customer@Pagez.live" className="text-primary hover:underline">Customer@Pagez.live</a>
                    </p>
                  )}

                  {/* Actions */}
                  <div className="flex items-center gap-2 mt-auto">
                    {/* Stripe button */}
                    {hasStripe && (
                      <button
                        onClick={() => handleStripeCheckout(plan)}
                        disabled={checkoutLoading === plan.id}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all active:scale-[0.97] ${
                          current
                            ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                            : plan.is_popular
                              ? 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-md shadow-emerald-500/20'
                              : isBestValue
                                ? 'bg-amber-500 text-white hover:bg-amber-600 shadow-md shadow-amber-500/20'
                                : 'bg-primary text-primary-foreground hover:bg-primary/90'
                        }`}
                      >
                        {checkoutLoading === plan.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CardPaymentIcon className="w-4 h-4" />
                        )}
                        {current ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')}
                      </button>
                    )}

                    {/* Paddle button */}
                    {hasPaddle && (
                      <button
                        onClick={() => handlePaddleCheckout(plan)}
                        disabled={!paddleReady}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all active:scale-[0.97] border-2 border-blue-500 text-blue-600 dark:text-blue-400 bg-blue-500/5 hover:bg-blue-500/10`}
                      >
                        <ShieldCheck className="w-4 h-4" />
                        {!paddleReady ? t('pricing.loading') : current ? t('pricing.subscribed') : t('pricing.payWithPaddle')}
                      </button>
                    )}

                    {/* Whop button */}
                    {hasWhop && (
                      <button
                        onClick={() => navigate(`/checkout/whop/${plan.id}`)}
                        className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all active:scale-[0.97] ${
                          current
                            ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                            : plan.is_popular
                              ? 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-md shadow-emerald-500/20'
                              : isBestValue
                                ? 'bg-amber-500 text-white hover:bg-amber-600 shadow-md shadow-amber-500/20'
                                : 'bg-primary text-primary-foreground hover:bg-primary/90'
                        }`}
                      >
                        <Zap className="w-4 h-4" />
                        {current ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')}
                      </button>
                    )}

                    {/* WhatsApp full button when no payment methods */}
                    {!hasAnyPayment && (
                      <a
                        href={buildWhatsAppUrl(plan)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 text-white text-sm font-bold hover:bg-emerald-600 transition-all active:scale-[0.97]"
                      >
                        <MessageCircle className="w-4 h-4" />
                        {current ? t('pricing.subscribed') : hasAnyPlan() ? t('pricing.upgrade') : t('pricing.subscribe')}
                      </a>
                    )}

                    {/* WhatsApp icon when payment methods exist */}
                    {hasAnyPayment && (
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
      <Footer />

    </div>
  );
}
