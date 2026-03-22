import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, Crown, Star, Zap } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { motion } from 'framer-motion';
import type { PricingPlan } from './types';
import { getLocalizedPlanName } from './plan-labels';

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
  isYearly: boolean;
  hasStripe: boolean;
  hasPaddle: boolean;
  hasWhop: boolean;
  checkoutLoading: string | null;
  paddleReady: boolean;
  whatsappNumber: string;
  userEmail: string;
  onStripeCheckout: (plan: PricingPlan) => void;
  onPaddleCheckout: (plan: PricingPlan) => void;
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
  'AI edits at 1 credit per change': 'تعديلات الذكاء الاصطناعي بـ1 اعتماد لكل تغيير',
  'One-click Publishing': 'نشر بنقرة واحدة',
  'One-click to Publish online': 'نشر أونلاين بنقرة واحدة',
  'Order Management & CSV export': 'إدارة الطلبات وتصدير CSV',
  'Support available': 'دعم فني متاح',
  'Support': 'دعم فني',
  '10 Credits + 1 FREE Welcome LP': '10 اعتمادات + صفحة هبوط ترحيبية مجانية',
  'Facebook & TikTok Pixels available (beta)': 'بكسلات Facebook و TikTok متاحة (تجريبي)',
  '65 Credits + 1 FREE Welcome LP': '65 اعتماد + صفحة هبوط ترحيبية مجانية',
  'FB/TikTok/Snap Pixel integration (beta)': 'تكامل بكسلات FB/TikTok/Snap (تجريبي)',
  'FB/TikTok/Snap Pixel integration': 'تكامل بكسلات FB/TikTok/Snap',
  '150 Credits + 1 FREE Welcome LP': '150 اعتماد + صفحة هبوط ترحيبية مجانية',
  'Priority AI Queue — 1.5x faster generation': 'أولوية في الذكاء الاصطناعي — إنشاء أسرع 1.5×',
  'Premium Direct Support': 'دعم مباشر متميّز',
  '450 Credits + 1 FREE Welcome LP': '450 اعتماد + صفحة هبوط ترحيبية مجانية',
  'Largest credit bundle for massive scaling': 'أكبر حزمة اعتمادات للتوسع الضخم',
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
  // landing page counts
  '2 landing pages + 1 FREE': '2 صفحات هبوط + 1 مجانية',
  '10 landing pages + 1 FREE': '10 صفحات هبوط + 1 مجانية',
  '24 landing pages + 1 FREE': '24 صفحة هبوط + 1 مجانية',
  '64 landing pages + 1 FREE': '64 صفحة هبوط + 1 مجانية',
  'AI image generation': 'توليد صور بالذكاء الاصطناعي',
  'Download as Png / Jpeg / Webp': 'تحميل بصيغة Png / Jpeg / Webp',
  'AI editing (1 credit/edit)': 'تعديل بالذكاء الاصطناعي (1 اعتماد/تعديل)',
  'Publish landing pages (Beta)': 'نشر صفحات الهبوط (تجريبي)',
  'Check & export orders': 'عرض وتصدير الطلبات',
  'Tracking pixels': 'بكسلات التتبع',
  'Priority support': 'دعم ذو أولوية',
  'editing': 'تعديل',
};

const WHATSAPP_SVG_PATH = "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z";

function WhatsAppIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d={WHATSAPP_SVG_PATH} />
    </svg>
  );
}

function buildWhatsAppUrl(number: string, planName: string, totalPrice: number, credits: number, email?: string) {
  const madPrice = MAD_PRICES[planName.toLowerCase()] ?? totalPrice;
  const emailPart = email ? ` My email: ${email}` : '';
  return `https://wa.me/${number}?text=${encodeURIComponent(
    `Hi! I'd like to purchase the *${planName}* plan (${credits} credits for ${madPrice} MAD/month). Please send me payment details.${emailPart}`
  )}`;
}

const TIER_BORDER: Record<string, string> = {
  starter: 'border-border',
  tester: 'border-border',
  quick_start: 'border-border',
  seller: 'border-primary/50',
  solo_seller: 'border-primary/50',
  growth: 'border-border',
  pro: 'border-border',
  growth_master: 'border-border',
  agency: 'border-amber-500/50',
  'agency elite': 'border-amber-500/50',
  expert: 'border-amber-500/50',
  agency_elite: 'border-amber-500/50',
};

export function PricingCard({
  plan, index, isActive = false, isMobile = false,
  isCurrentPlan, hasAnyPlan, isYearly,
  hasStripe, hasPaddle, hasWhop,
  checkoutLoading, paddleReady, whatsappNumber, userEmail,
  onStripeCheckout, onPaddleCheckout, isLast,
}: PricingCardProps) {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const hasAnyPayment = hasStripe || hasPaddle || hasWhop;
  const isPopular = plan.is_popular;
  const isBestValue = isLast && !isPopular;
  const translateFeature = (f: string) => lang === 'ar' ? (FEATURE_AR[f] || f) : f;
  const lps = Math.floor(plan.credits / 5);
  const displayName = getLocalizedPlanName(plan.name, lang);
  const borderClass = TIER_BORDER[plan.name.toLowerCase()] || 'border-border';

  const monthlyPrice = plan.price_mad;
  const yearlyTotal = monthlyPrice * 10;
  const yearlyMonthly = yearlyTotal / 12;
  const displayPrice = isYearly ? yearlyMonthly : monthlyPrice;
  const priceInt = String(displayPrice.toFixed(2)).split('.')[0];
  const priceDec = String(displayPrice.toFixed(2)).split('.')[1];

  const btnLabel = isCurrentPlan
    ? t('pricing.subscribed')
    : hasAnyPlan ? t('pricing.upgrade') : t('pricing.subscribe');

  // Descriptions
  const getDesc = () => {
    const k = plan.name.toLowerCase();
    if (lang === 'ar') {
      if (k === 'starter' || k === 'tester' || k === 'quick_start')
        return `إنشاء ${lps} صفحة هبوط + 1 مجانية.\nمثالي لاختبار المنتجات.`;
      if (k === 'seller' || k === 'solo_seller')
        return `إنشاء ${lps} صفحة هبوط + 1 مجانية.\nمصمم للبائعين المتنامين.`;
      if (k === 'growth' || k === 'pro' || k === 'growth_master')
        return `إنشاء ${lps} صفحة هبوط + 1 مجانية.\nللبائعين المحترفين.`;
      return `إنشاء ${lps} صفحة هبوط + 1 مجانية.\nللوكالات وكبار البائعين.`;
    }
    if (k === 'starter' || k === 'tester' || k === 'quick_start')
      return `Generate ${lps} landing pages + 1 FREE.\nPerfect for testing products.`;
    if (k === 'seller' || k === 'solo_seller')
      return `Generate ${lps} landing pages + 1 FREE.\nBuilt for growing sellers.`;
    if (k === 'growth' || k === 'pro' || k === 'growth_master')
      return `Generate ${lps} landing pages + 1 FREE.\nFor professional sellers scaling up.`;
    return `Generate ${lps} landing pages + 1 FREE.\nFor agencies and high-volume sellers.`;
  };

  const handleCheckout = (gateway: 'stripe' | 'paddle' | 'whop') => {
    fireAddToCart(plan.name, plan.price_mad);
    setTimeout(() => {
      if (gateway === 'stripe') onStripeCheckout(plan);
      else if (gateway === 'paddle') onPaddleCheckout(plan);
      else navigate(`/checkout/whop/${plan.id}?billing=${isYearly ? 'yearly' : 'monthly'}`);
    }, 300);
  };

  // Primary CTA button
  const renderCTA = () => {
    const baseClasses = 'flex-1 flex items-center justify-center gap-2 h-[46px] sm:h-[52px] rounded-xl text-sm sm:text-[15px] font-bold tracking-wide transition-all active:scale-[0.98]';

    const btnClass = isCurrentPlan
      ? `${baseClasses} bg-primary/15 text-primary border-2 border-primary/30 cursor-default`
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
    // No payment gateway — WhatsApp as primary
    return (
      <a
        href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, userEmail)}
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

      {/* Credits corner ribbon – 3D folded gold */}
      <div className="absolute -top-[2px] -right-[2px] z-20 pointer-events-none" style={{ width: '120px', height: '120px' }}>
        {/* Back fold – left leg (shadow behind card edge) */}
        <div
          className="absolute"
          style={{
            bottom: '0px',
            left: '-4px',
            width: '42px',
            height: '26px',
            background: 'linear-gradient(135deg, #6b4c00 0%, #4a3500 100%)',
            clipPath: 'polygon(0 100%, 100% 0, 100% 100%)',
            filter: 'brightness(0.5)',
          }}
        />
        {/* Back fold – top leg */}
        <div
          className="absolute"
          style={{
            top: '-4px',
            right: '0px',
            width: '26px',
            height: '42px',
            background: 'linear-gradient(225deg, #6b4c00 0%, #4a3500 100%)',
            clipPath: 'polygon(0 0, 100% 0, 100% 100%)',
            filter: 'brightness(0.5)',
          }}
        />
        {/* Main ribbon surface */}
        <div
          className="absolute"
          style={{
            top: '0',
            right: '0',
            width: '120px',
            height: '120px',
            overflow: 'hidden',
          }}
        >
          <div
            className="absolute rotate-45"
            style={{
              top: '14px',
              right: '-16px',
              width: '150px',
              textAlign: 'center',
              background: 'linear-gradient(180deg, #fffbe6 0%, #fde68a 8%, #f59e0b 25%, #d97706 45%, #b45309 55%, #d97706 65%, #f59e0b 80%, #fbbf24 92%, #fde68a 100%)',
              boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.7), inset 0 -1px 2px rgba(0,0,0,0.3), 0 3px 10px rgba(0,0,0,0.35)',
              padding: '7px 0 6px',
            }}
          >
            <span
              style={{
                fontFamily: '"Trebuchet MS", "Helvetica Neue", Arial, sans-serif',
                fontWeight: 800,
                fontSize: '12.5px',
                color: '#fff',
                textShadow: '0 1px 3px rgba(0,0,0,0.6), 0 0 1px rgba(0,0,0,0.4)',
                letterSpacing: '1px',
                textTransform: 'uppercase',
              }}
            >
              {plan.credits} Credits
            </span>
          </div>
        </div>
        {/* Specular highlight strip */}
        <div
          className="absolute rotate-45"
          style={{
            top: '19px',
            right: '32px',
            width: '80px',
            height: '3px',
            background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.5) 30%, rgba(255,255,255,0.7) 50%, rgba(255,255,255,0.5) 70%, transparent 100%)',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Card */}
      <div className={`
        rounded-2xl flex flex-col flex-1 p-5 sm:p-8 border ${borderClass}
        bg-card text-card-foreground overflow-hidden
        ${isMobile && isActive ? 'shadow-lg' : 'shadow-sm'}
      `}>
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

        {/* LP count + credits pill */}
        <div className="flex flex-col items-center gap-1.5 mb-3 sm:mb-4">
          <span className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full bg-primary/10 border border-primary/20 text-sm sm:text-base font-extrabold text-primary whitespace-nowrap">
            🚀 {lps} {lang === 'ar' ? (lps <= 10 ? 'صفحات هبوط' : 'صفحة هبوط') : 'LPs'}
          </span>
          <span className="text-[11px] text-muted-foreground">
            + 1 {lang === 'ar' ? 'مجانية' : 'FREE'} · {plan.credits} {t('pricing.credits')}
          </span>
        </div>

        {/* Description */}
        <p className="text-xs text-muted-foreground text-center mb-4 sm:mb-5 whitespace-pre-line leading-relaxed">
          {getDesc()}
        </p>

        {/* Divider */}
        <div className="h-px bg-border mb-4 sm:mb-5" />

        {/* Features — collapsed by default, expandable */}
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
            {t('pricing.cancelNote')} <a href="mailto:Customer@Pagez.live" className="text-primary hover:underline">Customer@Pagez.live</a>
          </p>
        )}

        {/* CTA row: main button + WhatsApp icon */}
        <div className="flex items-center gap-2 mt-auto">
          {renderCTA()}
          <a
            href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, userEmail)}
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
