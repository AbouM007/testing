import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, Crown, Star, Zap, Sparkles } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/hooks/useAuth';
import { motion } from 'framer-motion';
import type { PricingPlan } from './types';
import { getLocalizedPlanName } from './plan-labels';
import { FAIR_USAGE_TABLE } from '@/lib/project-costs';

function fireAddToCart(planName: string, value: number) {
  const payload = { content_name: planName, value, currency: 'USD' };
  console.log('[Pixel] AddToCart firing', payload);
  try {
    const fbq = (window as any).fbq;
    if (typeof fbq === 'function') fbq('track', 'AddToCart', payload);
  } catch (e) { console.warn('[FB] AddToCart error', e); }
  try {
    const fbPixelId = '4996502340570634';
    const img = new Image();
    img.src = `https://www.facebook.com/tr?id=${fbPixelId}&ev=AddToCart&cd[content_name]=${encodeURIComponent(planName)}&cd[value]=${value}&cd[currency]=USD&noscript=1`;
  } catch (_) {}
  try {
    const ttq = (window as any).ttq;
    if (ttq && typeof ttq.track === 'function') ttq.track('AddToCart', payload);
  } catch (e) { console.warn('[TT] AddToCart error', e); }
}

interface PricingCardProps {
  plan: PricingPlan;
  index: number;
  isActive?: boolean;
  isMobile?: boolean;
  isCurrentPlan: boolean;
  hasAnyPlan: boolean;
  userPlanSortOrder: number;
  isYearly: boolean;
  hasStripe: boolean;
  hasPaddle: boolean;
  hasWhop: boolean;
  hasFastSpring?: boolean;
  hasDodo?: boolean;
  checkoutLoading: string | null;
  paddleReady: boolean;
  whatsappNumber: string;
  userEmail: string;
  onStripeCheckout: (plan: PricingPlan) => void;
  onPaddleCheckout: (plan: PricingPlan) => void;
  onFastSpringCheckout?: (plan: PricingPlan) => void;
  onDodoCheckout?: (plan: PricingPlan) => void;
  isLast: boolean;
}

const MAD_PRICES: Record<string, number> = {
  starter: 30, tester: 30, quick_start: 30,
  seller: 130, solo_seller: 130,
  growth: 250, pro: 250, growth_master: 250,
  agency: 600, 'agency elite': 600, expert: 600, agency_elite: 600,
};

const FEATURE_AR: Record<string, string> = {
  'All LP types unlocked': 'جميع أنواع صفحات الهبوط مفتوحة',
  'All LP types available': 'جميع أنواع صفحات الهبوط متاحة',
  'All export formats (WebP, PNG, JPEG)': 'جميع صيغ التصدير (WebP, PNG, JPEG)',
  'AI edits at 1 AI credit per change': 'تعديلات الذكاء الاصطناعي برصيد AI واحد لكل تغيير',
  'AI edits at 1 credit per change': 'تعديلات الذكاء الاصطناعي برصيد AI واحد لكل تغيير',
  'AI edits at 1 project per change': 'تعديلات الذكاء الاصطناعي برصيد AI واحد لكل تغيير',
  'One-click Publishing': 'نشر بنقرة واحدة',
  'One-click to Publish online': 'نشر أونلاين بنقرة واحدة',
  'Order Management & CSV export': 'إدارة الطلبات وتصدير CSV',
  'Support available': 'دعم فني متاح',
  'Support': 'دعم فني',
  'Up to 15 AI Credits + 5 FREE Welcome Credits': '15 رصيد AI',
  'Up to 80 AI Credits + 5 FREE Welcome Credits': '80 رصيد AI',
  'Up to 160 AI Credits + 5 FREE Welcome Credits': '160 رصيد AI',
  'Up to 400 AI Credits + 5 FREE Welcome Credits': '400 رصيد AI',
  'Up to 15 AI Credits': '15 رصيد AI',
  'Up to 80 AI Credits': '80 رصيد AI',
  'Up to 160 AI Credits': '160 رصيد AI',
  'Up to 400 AI Credits': '400 رصيد AI',
  '15 AI Credits': '15 رصيد AI',
  '80 AI Credits': '80 رصيد AI',
  '160 AI Credits': '160 رصيد AI',
  '400 AI Credits': '400 رصيد AI',
  'Up to 3 Projects + 1 FREE Welcome Project': '15 رصيد AI',
  'Up to 15 Projects + 1 FREE Welcome Project': '80 رصيد AI',
  'Up to 30 Projects + 1 FREE Welcome Project': '160 رصيد AI',
  'Up to 80 Projects + 1 FREE Welcome Project': '400 رصيد AI',
  '3 Projects + 1 FREE Welcome Project': '15 رصيد AI',
  '15 Projects + 1 FREE Welcome Project': '80 رصيد AI',
  '30 Projects + 1 FREE Welcome Project': '160 رصيد AI',
  '80 Projects + 1 FREE Welcome Project': '400 رصيد AI',
  '15 Credits + 1 FREE Welcome LP': '15 رصيد AI',
  '80 Credits + 1 FREE Welcome LP': '80 رصيد AI',
  '160 Credits + 1 FREE Welcome LP': '160 رصيد AI',
  '400 Credits + 1 FREE Welcome LP': '400 رصيد AI',
  'Facebook & TikTok Pixels available (beta)': 'بكسلات Facebook و TikTok متاحة (تجريبي)',
  'FB/TikTok/Snap Pixel integration (beta)': 'تكامل بكسلات FB/TikTok/Snap (تجريبي)',
  'FB/TikTok/Snap Pixel integration': 'تكامل بكسلات FB/TikTok/Snap',
  'Priority AI Queue — 1.5x faster generation': 'أولوية في الذكاء الاصطناعي — إنشاء أسرع 1.5×',
  'Premium Direct Support': 'دعم مباشر متميّز',
  'Largest AI credit bundle for massive scaling': 'أكبر حزمة رصيد AI للتوسع الضخم',
  'Largest project bundle for massive scaling': 'أكبر حزمة رصيد AI للتوسع الضخم',
  'Largest credit bundle for massive scaling': 'أكبر حزمة رصيد AI للتوسع الضخم',
  'VIP Priority — Fastest AI generation': 'أولوية VIP — أسرع إنشاء بالذكاء الاصطناعي',
  'Dedicated premium support': 'دعم متميّز مخصص',
  'Simple LPs unlocked': 'صفحات هبوط بسيطة مفتوحة',
  'Download LPs as WebP': 'تحميل الصفحات بصيغة WebP',
  'Publishing, Pixels & Orders locked 🔒': 'النشر والبكسلات والطلبات مقفلة 🔒',
  'Unlock Detailed & Advanced LPs': 'فتح الصفحات المفصّلة والمتقدمة',
  'All Seller features included': 'جميع مزايا خطة البائع مشمولة',
  'All export formats & publishing unlocked': 'جميع صيغ التصدير والنشر مفتوحة',
  'All Pixel and tracking unlocked (beta)': 'جميع البكسلات والتتبع مفتوحة (تجريبي)',
  'All advanced features, pixels & exports': 'جميع المزايا المتقدمة والبكسلات والتصدير',
  'AI image generation': 'توليد صور بالذكاء الاصطناعي',
  'Download as Png / Jpeg / Webp': 'تحميل بصيغة Png / Jpeg / Webp',
  'AI editing (1 AI credit/edit)': 'تعديل بالذكاء الاصطناعي (رصيد AI واحد/تعديل)',
  'AI editing (1 credit/edit)': 'تعديل بالذكاء الاصطناعي (رصيد AI واحد/تعديل)',
  'AI editing (1 project/edit)': 'تعديل بالذكاء الاصطناعي (رصيد AI واحد/تعديل)',
  'Publish landing pages (Beta)': 'نشر صفحات الهبوط (تجريبي)',
  'Check & export orders': 'عرض وتصدير الطلبات',
  'Tracking pixels': 'بكسلات التتبع',
  'Priority support': 'دعم ذو أولوية',
  'editing': 'تعديل',
  'Generate UGC videos': 'إنشاء فيديوهات UGC',
  'Generate Ad images': 'إنشاء صور إعلانية',
};

const WHATSAPP_SVG_PATH = "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z";

function WhatsAppIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d={WHATSAPP_SVG_PATH} />
    </svg>
  );
}

function buildWhatsAppUrl(number: string, planName: string, totalPrice: number, quota: number, email?: string) {
  const madPrice = MAD_PRICES[planName.toLowerCase()] ?? totalPrice;
  const emailPart = email ? ` My email: ${email}` : '';
  return `https://wa.me/${number}?text=${encodeURIComponent(
    `Hi! I'd like to purchase the *${planName}* plan (Up to ${quota} AI credits for ${madPrice} MAD/month). Please send me payment details.${emailPart}`
  )}`;
}

const TIER_BORDER: Record<string, string> = {
  starter: 'border-2 border-primary/70',
  tester: 'border border-border',
  quick_start: 'border border-border',
  seller: 'border-2 border-emerald-500/90',
  solo_seller: 'border-2 border-emerald-500/90',
  growth: 'border-2 border-primary/70',
  pro: 'border border-border',
  growth_master: 'border border-border',
  agency: 'border-2 border-amber-500/90',
  'agency elite': 'border-2 border-amber-500/90',
  expert: 'border-2 border-amber-500/90',
  agency_elite: 'border-2 border-amber-500/90',
};

export function PricingCard({
  plan, index, isActive = false, isMobile = false,
  isCurrentPlan, hasAnyPlan, userPlanSortOrder, isYearly,
  hasStripe, hasPaddle, hasWhop, hasFastSpring = false, hasDodo = false,
  checkoutLoading, paddleReady, whatsappNumber, userEmail,
  onStripeCheckout, onPaddleCheckout, onFastSpringCheckout, onDodoCheckout, isLast,
}: PricingCardProps) {
  const { t, lang } = useLanguage();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const FEATURE_NORMALIZED: Record<string, string> = {
    '10 Credits + 1 FREE Welcome LP': '15 AI Credits',
    '15 Credits + 1 FREE Welcome LP': '15 AI Credits',
    '65 Credits + 1 FREE Welcome LP': '80 AI Credits',
    '80 Credits + 1 FREE Welcome LP': '80 AI Credits',
    '150 Credits + 1 FREE Welcome LP': '160 AI Credits',
    '160 Credits + 1 FREE Welcome LP': '160 AI Credits',
    '400 Credits + 1 FREE Welcome LP': '400 AI Credits',
    '450 Credits + 1 FREE Welcome LP': '400 AI Credits',
    'Up to 3 Projects + 1 FREE Welcome Project': '15 AI Credits',
    'Up to 15 Projects + 1 FREE Welcome Project': '80 AI Credits',
    'Up to 30 Projects + 1 FREE Welcome Project': '160 AI Credits',
    'Up to 80 Projects + 1 FREE Welcome Project': '400 AI Credits',
    'Up to 15 AI Credits': '15 AI Credits',
    'Up to 80 AI Credits': '80 AI Credits',
    'Up to 160 AI Credits': '160 AI Credits',
    'Up to 400 AI Credits': '400 AI Credits',
    'AI edits at 1 credit per change': 'AI edits at 1 AI credit per change',
    'AI edits at 1 project per change': 'AI edits at 1 AI credit per change',
    'AI editing (1 credit/edit)': 'AI editing (1 AI credit/edit)',
    'AI editing (1 project/edit)': 'AI editing (1 AI credit/edit)',
    'Largest credit bundle for massive scaling': 'Largest AI credit bundle for massive scaling',
    'Largest project bundle for massive scaling': 'Largest AI credit bundle for massive scaling',
  };

  const hasAnyPayment = hasStripe || hasPaddle || hasWhop;
  const nameLower = plan.name.toLowerCase();
  const isPopular = plan.is_popular;
  const isBestValue = isLast && !isPopular;
  const isSeller = nameLower === 'seller' || nameLower === 'solo_seller';
  const normalizeFeature = (f: string) => FEATURE_NORMALIZED[f] || f;
  const translateFeature = (f: string) => {
    const normalized = normalizeFeature(f);
    return lang === 'ar' ? (FEATURE_AR[normalized] || normalized) : normalized;
  };
  const displayName = getLocalizedPlanName(plan.name, lang);
  const borderClass = TIER_BORDER[nameLower] || 'border-border';

  // Projects quota from plan
  const quota = plan.quota_projects || 0;

  const monthlyPrice = plan.price_mad;
  const yearlyTotal = monthlyPrice * 10;
  const yearlyMonthly = yearlyTotal / 12;
  const displayPrice = isYearly ? yearlyMonthly : monthlyPrice;
  const priceInt = String(displayPrice.toFixed(2)).split('.')[0];
  const priceDec = String(displayPrice.toFixed(2)).split('.')[1];

  const planSortOrder = plan.sort_order ?? 0;
  const isDowngrade = hasAnyPlan && userPlanSortOrder > 0 && planSortOrder < userPlanSortOrder;
  const btnLabel = isCurrentPlan
    ? (lang === 'ar' ? 'مشترك ✓' : 'Subscribed ✓')
    : isDowngrade
      ? (lang === 'ar' ? 'تخفيض' : 'Downgrade')
      : hasAnyPlan
        ? (lang === 'ar' ? 'ترقية' : 'Upgrade')
        : (lang === 'ar' ? 'اشترك الآن' : 'Subscribe');

  // Descriptions
  const getDesc = () => {
    const k = plan.name.toLowerCase();
    if (lang === 'ar') {
      if (k === 'starter' || k === 'tester' || k === 'quick_start')
        return `حتى ${quota} رصيد AI شهرياً.\nمثالي لاختبار المنتجات.`;
      if (k === 'seller' || k === 'solo_seller')
        return `حتى ${quota} رصيد AI شهرياً.\nمصمم للبائعين المتنامين.`;
      if (k === 'growth' || k === 'pro' || k === 'growth_master')
        return `حتى ${quota} رصيد AI شهرياً.\nللبائعين المحترفين.`;
      return `حتى ${quota} رصيد AI شهرياً.\nللوكالات وكبار البائعين.`;
    }
    if (k === 'starter' || k === 'tester' || k === 'quick_start')
      return `Up to ${quota} AI credits/month.\nPerfect for testing products.`;
    if (k === 'seller' || k === 'solo_seller')
      return `Up to ${quota} AI credits/month.\nBuilt for growing sellers.`;
    if (k === 'growth' || k === 'pro' || k === 'growth_master')
      return `Up to ${quota} AI credits/month.\nFor professional sellers scaling up.`;
    return `Up to ${quota} AI credits/month.\nFor agencies and high-volume sellers.`;
  };

  const handleCheckout = (gateway: 'stripe' | 'paddle' | 'whop' | 'fastspring' | 'dodo') => {
    fireAddToCart(plan.name, plan.price_mad);
    setTimeout(() => {
      if (gateway === 'stripe') onStripeCheckout(plan);
      else if (gateway === 'paddle') onPaddleCheckout(plan);
      else if (gateway === 'fastspring') onFastSpringCheckout?.(plan);
      else if (gateway === 'dodo') onDodoCheckout?.(plan);
      else navigate(`/checkout/whop/${plan.id}?billing=${isYearly ? 'yearly' : 'monthly'}`);
    }, 300);
  };

  // Primary CTA button
  const renderCTA = () => {
    const baseClasses = 'w-full flex items-center justify-center gap-2 h-[46px] sm:h-[52px] rounded-xl text-sm sm:text-[15px] font-bold tracking-wide transition-all active:scale-[0.98]';

    const btnClass = isCurrentPlan
      ? `${baseClasses} bg-primary/15 text-primary border-2 border-primary/30 cursor-default`
      : isDowngrade
        ? `${baseClasses} bg-muted text-muted-foreground hover:bg-muted/80 border border-border shadow-sm`
        : isSeller
          ? `${baseClasses} bg-emerald-500 text-white hover:bg-emerald-600 shadow-md`
          : `${baseClasses} bg-primary text-primary-foreground hover:bg-primary/90 shadow-md`;

    if (hasStripe) {
      return (
        <button onClick={() => handleCheckout('stripe')} disabled={checkoutLoading === plan.id || isCurrentPlan} className={btnClass}>
          {checkoutLoading === plan.id && <Loader2 className="w-4 h-4 animate-spin" />}
          <Zap className="w-4 h-4" />
          {btnLabel}
        </button>
      );
    }
    if (hasPaddle) {
      return (
        <button onClick={() => handleCheckout('paddle')} disabled={!paddleReady || isCurrentPlan} className={btnClass}>
          {!paddleReady && <Loader2 className="w-4 h-4 animate-spin" />}
          <Zap className="w-4 h-4" />
          {paddleReady ? btnLabel : t('pricing.loading')}
        </button>
      );
    }
    if (hasWhop) {
      return (
        <button onClick={() => handleCheckout('whop')} className={btnClass}>
          <Zap className="w-4 h-4" />
          {btnLabel}
        </button>
      );
    }
    if (hasFastSpring) {
      return (
        <button onClick={() => handleCheckout('fastspring')} disabled={isCurrentPlan} className={btnClass}>
          <Zap className="w-4 h-4" />
          {btnLabel}
        </button>
      );
    }
    if (hasDodo) {
      return (
        <button onClick={() => handleCheckout('dodo')} disabled={checkoutLoading === plan.id || isCurrentPlan} className={btnClass}>
          {checkoutLoading === plan.id && <Loader2 className="w-4 h-4 animate-spin" />}
          <Zap className="w-4 h-4" />
          {btnLabel}
        </button>
      );
    }
    // No payment gateway — WhatsApp as primary
    return (
      <a
        href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, quota, userEmail)}
        target="_blank" rel="noopener noreferrer"
        onClick={() => fireAddToCart(plan.name, plan.price_mad)}
        className={`${baseClasses} bg-[#25D366] hover:bg-[#20BD5A] text-white`}
      >
        <WhatsAppIcon /> {btnLabel}
      </a>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0, scale: isMobile ? (isActive ? 1 : 0.95) : 1 }}
      transition={{ delay: index * 0.08, duration: 0.4 }}
      className="relative flex flex-col h-full"
    >
      {/* Badges */}
      {isPopular && (
        <div className="absolute -top-4 left-0 right-0 flex justify-center z-20" style={{ pointerEvents: 'none' }}>
          <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wide shadow-lg">
            <Crown className="w-3.5 h-3.5" /> {t('pricing.mostPopular')}
          </span>
        </div>
      )}
      {isBestValue && (
        <div className="absolute -top-4 left-0 right-0 flex justify-center z-20" style={{ pointerEvents: 'none' }}>
          <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-500 text-white text-xs font-bold uppercase tracking-wide shadow-lg">
            <Star className="w-3.5 h-3.5" /> {t('pricing.bestValue')}
          </span>
        </div>
      )}

      {/* Card */}
      <div className={`
        rounded-2xl flex flex-col flex-1 p-5 sm:py-8 sm:px-6 ${borderClass || 'border border-border'}
        bg-card text-card-foreground overflow-hidden relative
        ${isMobile && isActive ? 'shadow-lg' : 'shadow-sm'}
      `}>
        {/* Top badge: projects */}
        <div className="flex justify-center -mt-1 mb-2">
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-primary/15 border border-primary/30 text-[11px] font-bold text-primary">
            <Sparkles className="w-3 h-3" />
            {lang === 'ar' ? `حتى ${quota} رصيد AI` : `Up to ${quota} AI credits`}
          </span>
        </div>

        {/* Plan name */}
        <h3 className={`text-lg sm:text-xl font-bold text-center mb-3 sm:mb-4 ${isPopular ? 'text-primary' : isBestValue ? 'text-amber-500' : 'text-foreground'}`}>
          {displayName}
        </h3>

        {/* Price */}
        <div className="text-center mb-2 sm:mb-3" dir="ltr">
          <div className="flex items-baseline justify-center gap-0.5">
            <span className="text-[42px] sm:text-5xl font-black text-foreground">${priceInt}</span>
            <sup className="text-base sm:text-lg font-semibold text-muted-foreground relative -top-3 sm:-top-4">.{priceDec}</sup>
            <span className="text-xs sm:text-sm text-muted-foreground ml-1 self-end mb-1">/{lang === 'ar' ? 'شهر' : 'month'}</span>
          </div>
          {isYearly && (
            <p className="text-xs text-muted-foreground mt-1 line-through">${monthlyPrice.toFixed(2)}/{lang === 'ar' ? 'شهر' : 'month'}</p>
          )}
        </div>

        {/* Projects count pill */}
        <div className="flex flex-col items-center gap-1.5 mb-3 sm:mb-4">
          <span className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-primary/10 border border-primary/20 text-sm sm:text-base font-extrabold text-primary whitespace-nowrap">
            🚀 {lang === 'ar' ? `حتى ${Math.floor(quota / 3)} مشروع` : `Up to ${Math.floor(quota / 3)} Projects`}
          </span>
        </div>

        {/* Divider */}
        <div className="h-px bg-border mb-4 sm:mb-5" />

        {/* Features */}
        <ul className="space-y-2.5 sm:space-y-3 flex-1 mb-5 sm:mb-6">
          {(!mobileExpanded ? plan.features.slice(0, 6) : plan.features).map((f, fi) => {
            const translated = translateFeature(f);
            const isLocked = translated.includes('🔒');
            return (
              <li key={fi} className={`flex items-start gap-2.5 text-[13px] sm:text-sm ${isLocked ? 'text-muted-foreground/50' : 'text-foreground/80'}`}>
                {isLocked ? (
                  <span className="text-[10px] mt-0.5">🔒</span>
                ) : (
                  <Check className="w-4 h-4 shrink-0 mt-0.5 text-primary" strokeWidth={3} />
                )}
                <span>{isLocked ? translated.replace('🔒', '').trim() : translated}</span>
              </li>
            );
          })}
          {plan.features.length > 6 && (
            <li className="text-center pt-0.5">
              <button
                onClick={() => setMobileExpanded(prev => !prev)}
                className="text-[12px] text-primary font-medium hover:underline"
              >
                {mobileExpanded
                  ? (lang === 'ar' ? 'عرض أقل' : 'Show less')
                  : `+${plan.features.length - 6} ${lang === 'ar' ? 'مزايا أخرى' : 'more features'}`}
              </button>
            </li>
          )}
        </ul>

        {/* Cancel note for current plan */}
        {isCurrentPlan && (
          <p className="text-[11px] text-muted-foreground text-center mb-3 sm:mb-4">
            {t('pricing.cancelNote')} <a href="mailto:Customer@CreaX.live" className="text-primary hover:underline">Customer@CreaX.live</a>
          </p>
        )}

        {/* CTA row: main button + WhatsApp icon */}
        <div className="flex items-center gap-2 mt-auto">
          {renderCTA()}
          <a
            href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, quota, userEmail)}
            target="_blank" rel="noopener noreferrer"
            onClick={() => fireAddToCart(plan.name, plan.price_mad)}
            className="shrink-0 w-[46px] sm:w-[52px] h-[46px] sm:h-[52px] rounded-xl bg-[#25D366] hover:bg-[#20BD5A] text-white flex items-center justify-center transition-colors"
          >
            <WhatsAppIcon className="w-5 h-5" />
          </a>
        </div>
      </div>
    </motion.div>
  );
}
