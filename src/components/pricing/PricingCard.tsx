import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, Crown, Star, ChevronDown, ArrowRight } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { motion } from 'framer-motion';
import type { PricingPlan } from './types';
import { getLocalizedPlanName } from './plan-labels';

function fireAddToCart(planName: string, value: number) {
  const payload = { content_name: planName, value, currency: 'USD' };
  console.log('[Pixel] AddToCart firing', payload);

  // Facebook Pixel – fire via SDK and a fallback image beacon
  try {
    const fbq = (window as any).fbq;
    if (typeof fbq === 'function') {
      fbq('track', 'AddToCart', payload);
    }
  } catch (e) { console.warn('[FB] AddToCart error', e); }

  // Fallback: direct image beacon so the event survives navigation
  try {
    const fbPixelId = '4996502340570634';
    const img = new Image();
    img.src = `https://www.facebook.com/tr?id=${fbPixelId}&ev=AddToCart&cd[content_name]=${encodeURIComponent(planName)}&cd[value]=${value}&cd[currency]=USD&noscript=1`;
  } catch (_) {}

  // TikTok Pixel
  try {
    const ttq = (window as any).ttq;
    if (ttq && typeof ttq.track === 'function') {
      ttq.track('AddToCart', payload);
    }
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

const COLLAPSED_FEATURES = 3;

const MAD_PRICES: Record<string, number> = {
  starter: 30, tester: 30, quick_start: 30,
  seller: 130, solo_seller: 130,
  growth: 250, pro: 250, growth_master: 250,
  agency: 600, 'agency elite': 600, expert: 600, agency_elite: 600,
};

// Feature translations (English → Arabic)
const FEATURE_AR: Record<string, string> = {
  // Shared across plans
  'All LP types unlocked': 'جميع أنواع صفحات الهبوط مفتوحة',
  'All LP types available': 'جميع أنواع صفحات الهبوط متاحة',
  'All export formats (WebP, PNG, JPEG)': 'جميع صيغ التصدير (WebP, PNG, JPEG)',
  'AI edits at 1 credit per change': 'تعديلات الذكاء الاصطناعي بـ1 اعتماد لكل تغيير',
  'One-click Publishing': 'نشر بنقرة واحدة',
  'One-click to Publish online': 'نشر أونلاين بنقرة واحدة',
  'Order Management & CSV export': 'إدارة الطلبات وتصدير CSV',
  'Support available': 'دعم فني متاح',
  'Support': 'دعم فني',
  // Starter
  '10 Credits + 1 FREE Welcome LP': '10 اعتمادات + صفحة هبوط ترحيبية مجانية',
  'Facebook & TikTok Pixels available (beta)': 'بكسلات Facebook و TikTok متاحة (تجريبي)',
  // Seller
  '65 Credits + 1 FREE Welcome LP': '65 اعتماد + صفحة هبوط ترحيبية مجانية',
  'FB/TikTok/Snap Pixel integration (beta)': 'تكامل بكسلات FB/TikTok/Snap (تجريبي)',
  'FB/TikTok/Snap Pixel integration': 'تكامل بكسلات FB/TikTok/Snap',
  // Growth
  '150 Credits + 1 FREE Welcome LP': '150 اعتماد + صفحة هبوط ترحيبية مجانية',
  'Priority AI Queue — 1.5x faster generation': 'أولوية في الذكاء الاصطناعي — إنشاء أسرع 1.5×',
  'Premium Direct Support': 'دعم مباشر متميّز',
  // Agency
  '450 Credits + 1 FREE Welcome LP': '450 اعتماد + صفحة هبوط ترحيبية مجانية',
  'Largest credit bundle for massive scaling': 'أكبر حزمة اعتمادات للتوسع الضخم',
  'VIP Priority — Fastest AI generation': 'أولوية VIP — أسرع إنشاء بالذكاء الاصطناعي',
  'Dedicated premium support': 'دعم متميّز مخصص',
  // Legacy keys
  'Simple LPs unlocked': 'صفحات هبوط بسيطة مفتوحة',
  'Download LPs as WebP': 'تحميل الصفحات بصيغة WebP',
  'Publishing, Pixels & Orders locked 🔒': 'النشر والبكسلات والطلبات مقفلة 🔒',
  'Unlock Detailed & Advanced LPs': 'فتح الصفحات المفصّلة والمتقدمة',
  'All Seller features included': 'جميع مزايا خطة البائع مشمولة',
  'All export formats & publishing unlocked': 'جميع صيغ التصدير والنشر مفتوحة',
  'All Pixel and tracking unlocked (beta)': 'جميع البكسلات والتتبع مفتوحة (تجريبي)',
  'All advanced features, pixels & exports': 'جميع المزايا المتقدمة والبكسلات والتصدير',
};

// Tier accent colors using CSS variable HSL values
const TIER_COLORS: Record<string, { border: string; glow: string; badge: string }> = {
  starter: {
    border: 'border-muted-foreground/20',
    glow: '',
    badge: 'bg-secondary text-secondary-foreground',
  },
  seller: {
    border: 'border-primary/40',
    glow: 'shadow-[0_0_30px_hsl(var(--primary)/0.15)]',
    badge: 'bg-gradient-to-r from-primary to-neon-pink text-primary-foreground',
  },
  growth: {
    border: 'border-primary/30',
    glow: 'shadow-[0_0_20px_hsl(var(--primary)/0.1)]',
    badge: 'bg-gradient-to-r from-primary to-neon-cyan text-primary-foreground',
  },
  'agency elite': {
    border: 'border-amber-500/30',
    glow: 'shadow-[0_0_20px_hsl(40_100%_50%/0.1)]',
    badge: 'bg-gradient-to-r from-amber-500 to-amber-400 text-white',
  },
  // Legacy keys
  quick_start: {
    border: 'border-muted-foreground/20',
    glow: '',
    badge: 'bg-secondary text-secondary-foreground',
  },
  solo_seller: {
    border: 'border-primary/40',
    glow: 'shadow-[0_0_30px_hsl(var(--primary)/0.15)]',
    badge: 'bg-gradient-to-r from-primary to-neon-pink text-primary-foreground',
  },
  growth_master: {
    border: 'border-primary/30',
    glow: 'shadow-[0_0_20px_hsl(var(--primary)/0.1)]',
    badge: 'bg-gradient-to-r from-primary to-neon-cyan text-primary-foreground',
  },
  agency_elite: {
    border: 'border-amber-500/30',
    glow: 'shadow-[0_0_20px_hsl(40_100%_50%/0.1)]',
    badge: 'bg-gradient-to-r from-amber-500 to-amber-400 text-white',
  },
};

function getTierStyle(name: string) {
  return TIER_COLORS[name.toLowerCase()] || TIER_COLORS.starter;
}

const WHATSAPP_SVG_PATH = "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z";

function WhatsAppIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="#25D366">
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

function getSubtitle(name: string, lang: string) {
  const k = name.toLowerCase();
  if (k === 'starter' || k === 'tester' || k === 'quick_start') return lang === 'ar' ? 'اختبار سريع لأفكار عالية الأداء' : 'Fast testing for high-performance ideas';
  if (k === 'seller' || k === 'solo_seller') return lang === 'ar' ? 'وسّع نتائجك بتتبع وتصميم متميز' : 'Scale results with premium tracking & design';
  if (k === 'growth' || k === 'pro' || k === 'growth_master') return lang === 'ar' ? 'حقق أقصى تحويلات بقوة الذكاء الاصطناعي' : 'Maximize conversions with priority AI power';
  return lang === 'ar' ? 'توسع غير محدود مع دعم VIP للوكالات' : 'Unlimited scaling with VIP agency support';
}

export function PricingCard({
  plan, index, isActive = false, isMobile = false,
  isCurrentPlan, hasAnyPlan, isYearly,
  hasStripe, hasPaddle, hasWhop,
  checkoutLoading, paddleReady, whatsappNumber, userEmail,
  onStripeCheckout, onPaddleCheckout, isLast,
}: PricingCardProps) {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);

  const hasAnyPayment = hasStripe || hasPaddle || hasWhop;
  const isPopular = plan.is_popular;
  const isBestValue = isLast && !isPopular;
  const translateFeature = (f: string) => lang === 'ar' ? (FEATURE_AR[f] || f) : f;
  const visibleFeatures = expanded ? plan.features : plan.features.slice(0, COLLAPSED_FEATURES);
  const hasMore = plan.features.length > COLLAPSED_FEATURES;
  const lps = Math.floor(plan.credits / 5);
  const displayName = getLocalizedPlanName(plan.name, lang);
  const tierStyle = getTierStyle(plan.name);

  const monthlyPrice = plan.price_mad;
  // Yearly = 10 months price (2 months free), shown as monthly equivalent
  const yearlyTotal = monthlyPrice * 10;
  const yearlyMonthly = yearlyTotal / 12;
  const displayPrice = isYearly ? yearlyMonthly : monthlyPrice;
  const priceInt = String(displayPrice.toFixed(2)).split('.')[0];
  const priceDec = String(displayPrice.toFixed(2)).split('.')[1];

  const btnLabel = isCurrentPlan
    ? t('pricing.subscribed')
    : hasAnyPlan ? t('pricing.upgrade') : t('pricing.subscribe');

  // Button styles per tier
  const getBtnClass = () => {
    if (isCurrentPlan)
      return 'bg-primary/10 text-primary border-2 border-primary/30 cursor-default font-semibold';
    if (isPopular)
      return 'relative overflow-hidden bg-gradient-to-r from-primary to-neon-pink text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 transition-shadow';
    return 'bg-primary text-primary-foreground font-semibold hover:bg-primary/90 shadow-md shadow-primary/15 transition-all';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{
        opacity: 1, y: isPopular && !isMobile ? -10 : 0,
        scale: isMobile ? (isActive ? 1.02 : 0.96) : isPopular ? 1.05 : 1,
      }}
      whileHover={!isMobile ? { scale: isPopular ? 1.1 : 1.06, zIndex: 20 } : undefined}
      transition={{ delay: index * 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className={`relative flex flex-col h-full ${isPopular && !isMobile ? 'z-10' : ''}`}
    >
      {/* Badges */}
      {isPopular && (
        <div className="absolute -top-4 inset-x-0 flex justify-center z-20">
          <span className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-full ${tierStyle.badge} text-xs sm:text-[13px] font-bold uppercase tracking-wide shadow-xl shadow-primary/30 ring-1 ring-white/20`}>
            <Crown className="w-3.5 h-3.5" /> {t('pricing.mostPopular')}
          </span>
        </div>
      )}
      {isBestValue && (
        <div className="absolute -top-4 inset-x-0 flex justify-center z-20">
          <span className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-full ${tierStyle.badge} text-xs sm:text-[13px] font-bold uppercase tracking-wide shadow-xl shadow-amber-500/30 ring-1 ring-white/20`}>
            <Star className="w-3.5 h-3.5" /> {t('pricing.bestValue')}
          </span>
        </div>
      )}

      {/* Card */}
      <div className={`
        relative rounded-2xl flex flex-col flex-1 p-8 sm:p-10 transition-all duration-500
        bg-card/80 backdrop-blur-sm border
        ${isPopular
          ? `${tierStyle.border} ${tierStyle.glow} ${isPopular ? 'animate-glow-border' : ''}`
          : isBestValue
            ? `${tierStyle.border} ${tierStyle.glow}`
            : `${tierStyle.border} shadow-sm`
        }
        ${isMobile && isActive ? 'shadow-xl' : ''}
        hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300
      `}>
        {/* Shine overlay for popular */}
        {isPopular && (
          <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
            <div className="absolute top-0 h-full w-1/3 bg-gradient-to-r from-transparent via-primary-foreground/5 to-transparent animate-shine" />
          </div>
        )}

        {/* Header */}
        <div className="mb-6 text-center">
          <p className={`text-lg font-extrabold tracking-wide ${isPopular ? 'text-primary' : 'text-foreground'}`}>
            {displayName}
          </p>
          <p className="text-xs text-muted-foreground mt-1">{getSubtitle(plan.name, lang)}</p>
        </div>

        {/* Price */}
        <div className="mb-3" dir="ltr">
          <div className="flex items-baseline gap-0.5 justify-center">
            <span className="text-5xl font-black leading-none tracking-tight text-foreground">
              ${priceInt}
            </span>
            <sup className="text-base font-medium text-muted-foreground relative -top-4">.{priceDec}</sup>
            <span className="text-[11px] font-medium text-muted-foreground ml-1 self-end mb-1.5">{t('pricing.perMonth')}</span>
          </div>

          {isYearly && (
            <p className="text-xs text-muted-foreground mt-1.5 line-through">
              ${monthlyPrice.toFixed(2)}{t('pricing.perMonth')}
            </p>
          )}
        </div>

        {/* Credits */}
        <div className="mt-2 flex justify-center">
          <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-muted/60 border border-border/50">
            <span className="text-base">🎯</span>
            <span className="text-sm font-bold text-primary">{plan.credits} {t('pricing.credits')}</span>
          </div>
        </div>
        {/* Page capacity */}
        <p className="text-sm font-bold text-foreground mt-3 mb-1 text-center">
          {t('pricing.buildUpToPages', { count: lps + 1 })}
        </p>

        {/* CTA */}
        <div className="mb-6 mt-3 space-y-2.5">
          {hasStripe && (
            <button
              onClick={() => { fireAddToCart(plan.name, plan.price_mad); setTimeout(() => onStripeCheckout(plan), 300); }}
              disabled={checkoutLoading === plan.id || isCurrentPlan}
              className={`w-full flex items-center justify-center gap-2 h-[52px] rounded-xl text-[15px] tracking-wide transition-all active:scale-[0.98] ${getBtnClass()}`}
            >
              {checkoutLoading === plan.id && <Loader2 className="w-4 h-4 animate-spin" />}
              {btnLabel}
              {!isCurrentPlan && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          )}
          {hasPaddle && (
            <button
              onClick={() => { fireAddToCart(plan.name, plan.price_mad); setTimeout(() => onPaddleCheckout(plan), 300); }}
              disabled={!paddleReady || isCurrentPlan}
              className={`w-full flex items-center justify-center gap-2 h-[52px] rounded-xl text-[15px] tracking-wide transition-all active:scale-[0.98] ${getBtnClass()}`}
            >
              {!paddleReady ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {!paddleReady ? t('pricing.loading') : btnLabel}
              {paddleReady && !isCurrentPlan && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          )}
          {hasWhop && (
            <button
              onClick={() => { fireAddToCart(plan.name, plan.price_mad); setTimeout(() => navigate(`/checkout/whop/${plan.id}?billing=${isYearly ? 'yearly' : 'monthly'}`), 300); }}
              className={`w-full flex items-center justify-center gap-2 h-[52px] rounded-xl text-[15px] tracking-wide transition-all active:scale-[0.98] ${getBtnClass()}`}
            >
              {btnLabel}
              {!isCurrentPlan && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          )}
          {/* If no payment gateway is active, WhatsApp becomes the primary CTA */}
          {!hasAnyPayment && (
            <a
              href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, userEmail)}
              target="_blank" rel="noopener noreferrer"
              onClick={() => { fireAddToCart(plan.name, plan.price_mad); }}
              className={`w-full flex items-center justify-center gap-2 h-[52px] rounded-xl text-[15px] tracking-wide font-semibold transition-all active:scale-[0.98] bg-[#25D366] hover:bg-[#20BD5A] text-white`}
            >
              <WhatsAppIcon /> {btnLabel}
            </a>
          )}
        </div>

        {/* Divider */}
        <div className="h-px bg-border/60 mb-5" />

        {/* Features */}
        <div className="flex-1">
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-[0.15em] mb-3">
            {t('pricing.includes')}
          </p>
          <ul className="space-y-3">
            {visibleFeatures.map((f, fi) => {
              const translated = translateFeature(f);
              // Highlight "FREE" or "مجانية" with accent color
              const highlightFree = (text: string) => {
                return text.replace(/(FREE|مجانية)/gi, '###FREE###').split('###FREE###').map((part, i, arr) =>
                  i < arr.length - 1 ? (
                    <span key={i}>{part}<span className="font-bold text-primary">{text.match(/(FREE|مجانية)/gi)?.[i] || 'FREE'}</span></span>
                  ) : <span key={i}>{part}</span>
                );
              };
              const isLocked = translated.includes('🔒');
              return (
                <li key={fi} className={`flex items-start gap-3 text-[13px] ${isLocked ? 'text-muted-foreground/50' : 'text-foreground/80'}`}>
                  <div className={`w-4 h-4 shrink-0 mt-0.5 rounded-full flex items-center justify-center ${isLocked ? 'bg-amber-500/15' : 'bg-primary/10'}`}>
                    {isLocked
                      ? <span className="text-[10px]">🔒</span>
                      : <Check className="w-2.5 h-2.5 text-primary" strokeWidth={3} />
                    }
                  </div>
                  <span>{isLocked ? translated.replace('🔒', '').trim() : highlightFree(translated)}</span>
                </li>
              );
            })}
          </ul>
          {hasMore && (
            <button
              onClick={() => setExpanded(p => !p)}
              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground/70 hover:text-foreground mt-4 transition-colors"
            >
              {expanded
                ? t('pricing.showLess')
                : t('pricing.viewAllFeatures', { count: plan.features.length })}
              <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>

        {/* Current plan note */}
        {isCurrentPlan && (
          <p className="text-[11px] text-muted-foreground mt-5 text-center">
            {t('pricing.cancelNote')} <a href="mailto:Customer@Pagez.live" className="text-primary hover:underline">Customer@Pagez.live</a>
          </p>
        )}

        {/* WhatsApp link — always visible at bottom */}
        <a
          href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, userEmail)}
          target="_blank" rel="noopener noreferrer"
          onClick={() => { fireAddToCart(plan.name, plan.price_mad); }}
          className="flex items-center justify-center gap-2 text-xs text-muted-foreground hover:text-foreground mt-5 py-2 transition-colors"
        >
          <WhatsAppIcon className="w-4 h-4" />
          {t('pricing.orPayWhatsApp')}
        </a>
      </div>
    </motion.div>
  );
}
