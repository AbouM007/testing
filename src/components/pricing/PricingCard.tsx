import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, MessageCircle, Loader2, Crown, Star, ChevronDown, ArrowRight } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { motion } from 'framer-motion';
import type { PricingPlan } from './types';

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
const DISPLAY_NAMES: Record<string, string> = {
  quick_start: 'Quick Start',
  solo_seller: 'Solo Entrepreneur',
  growth_master: 'Growth Master',
  agency_elite: 'Agency Elite',
};
const DISPLAY_NAMES_AR: Record<string, string> = {
  quick_start: 'بداية سريعة',
  solo_seller: 'رائد أعمال',
  growth_master: 'نمو احترافي',
  agency_elite: 'وكالات النخبة',
};

const MAD_PRICES: Record<string, number> = { quick_start: 28, solo_seller: 130, growth_master: 250, agency_elite: 600 };

function buildWhatsAppUrl(number: string, planName: string, totalPrice: number, credits: number, email?: string) {
  const madPrice = MAD_PRICES[planName.toLowerCase()] ?? totalPrice;
  const emailPart = email ? ` My email: ${email}` : '';
  return `https://wa.me/${number}?text=${encodeURIComponent(
    `Hi! I'd like to purchase the *${planName}* plan (${credits} credits for ${madPrice} MAD/month). Please send me payment details.${emailPart}`
  )}`;
}

function getSubtitle(name: string, lang: string) {
  const k = name.toLowerCase();
  if (k === 'quick_start') return lang === 'ar' ? 'لتجربة سريعة' : 'Perfect for a quick test drive';
  if (k === 'solo_seller') return lang === 'ar' ? 'كل ما تحتاجه للبيع' : 'Start selling like a pro';
  if (k === 'growth_master') return lang === 'ar' ? 'وسّع أعمالك أسرع' : 'Scale your business faster';
  return lang === 'ar' ? 'للوكالات الكبرى' : 'High-volume powerhouse';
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
  const visibleFeatures = expanded ? plan.features : plan.features.slice(0, COLLAPSED_FEATURES);
  const hasMore = plan.features.length > COLLAPSED_FEATURES;
  const lps = Math.floor(plan.credits / 5);
  const displayName = (lang === 'ar' ? DISPLAY_NAMES_AR : DISPLAY_NAMES)[plan.name.toLowerCase()] || plan.name;

  // Yearly pricing with 20% discount
  const monthlyPrice = plan.price_mad;
  const displayPrice = isYearly ? monthlyPrice * 0.8 : monthlyPrice;
  const priceInt = String(displayPrice.toFixed(2)).split('.')[0];
  const priceDec = String(displayPrice.toFixed(2)).split('.')[1];

  const btnLabel = isCurrentPlan
    ? t('pricing.subscribed')
    : hasAnyPlan
      ? t('pricing.upgrade')
      : t('pricing.subscribe');

  // Popular plan gets gradient CTA with pulse
  const btnClass = isCurrentPlan
    ? 'bg-primary/10 text-primary border border-primary/20 cursor-default'
    : isPopular
      ? 'bg-gradient-to-r from-primary to-[hsl(var(--neon-pink))] text-primary-foreground hover:opacity-90 shadow-lg shadow-primary/25 animate-[pulse_3s_ease-in-out_infinite]'
      : 'bg-foreground/90 text-background hover:bg-foreground border border-foreground/20';

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{
        opacity: 1, y: 0,
        scale: isMobile ? (isActive ? 1.03 : 0.95) : isPopular ? 1.05 : 1,
      }}
      whileHover={{ scale: isMobile ? undefined : (isPopular ? 1.08 : 1.05) }}
      transition={{ delay: index * 0.07, duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] }}
      className={`relative flex flex-col h-full ${isPopular && !isMobile ? 'z-10' : ''} group`}
    >
      {/* Badges */}
      {isPopular && (
        <div className="absolute -top-3.5 inset-x-0 flex justify-center z-20">
          <span className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-gradient-to-r from-primary to-[hsl(var(--neon-pink))] text-primary-foreground text-[10px] font-bold uppercase tracking-wider shadow-md shadow-primary/30">
            <Crown className="w-3 h-3" /> {t('pricing.mostPopular')}
          </span>
        </div>
      )}
      {isBestValue && (
        <div className="absolute -top-3.5 inset-x-0 flex justify-center z-20">
          <span className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-gradient-to-r from-amber-500 to-amber-400 text-white text-[10px] font-bold uppercase tracking-wider shadow-md shadow-amber-500/30">
            <Star className="w-3 h-3" /> {lang === 'ar' ? 'أفضل قيمة' : 'Best Value'}
          </span>
        </div>
      )}

      {/* Card */}
      <div className={`relative rounded-2xl flex flex-col flex-1 p-7 sm:p-8 transition-all duration-300 ease-in-out ${
        isPopular
          ? 'bg-card border-2 border-primary/50 shadow-xl shadow-primary/10 group-hover:border-primary/80 group-hover:shadow-2xl group-hover:shadow-primary/20 ring-1 ring-primary/10'
          : isBestValue
            ? 'bg-card border border-amber-500/30 shadow-lg shadow-amber-500/5 group-hover:shadow-2xl group-hover:border-amber-500/50'
            : 'bg-card border border-border/60 shadow-md group-hover:shadow-2xl group-hover:border-border'
      } ${isMobile && isActive ? 'shadow-xl' : ''}`}>

        {/* Header - centered */}
        <div className="mb-5 text-center">
          <p className={`text-sm font-bold tracking-wide ${isPopular ? 'text-primary' : 'text-foreground'}`}>
            {displayName}
          </p>
          <p className="text-[13px] text-muted-foreground mt-1">{getSubtitle(plan.name, lang)}</p>
        </div>

        {/* Price - centered, superscript style */}
        <div className="mb-6 text-center">
          <div className="inline-flex items-start gap-0.5">
            <span className="text-sm font-semibold text-muted-foreground mt-1">$</span>
            <span className="text-[48px] font-extrabold leading-none tracking-tight text-foreground">
              {priceInt}
            </span>
            <span className="text-sm font-semibold text-muted-foreground mt-1">.{priceDec}</span>
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">/ {lang === 'ar' ? 'شهر' : 'mo'}</div>
          {isYearly && (
            <p className="text-xs text-muted-foreground mt-1 line-through">
              ${monthlyPrice.toFixed(2)}/{lang === 'ar' ? 'شهر' : 'mo'}
            </p>
          )}

          {/* Page capacity */}
          <p className="text-sm font-bold text-foreground mt-3">
            {lang === 'ar'
              ? `أنشئ حتى ${lps + 1} صفحات`
              : `Build up to ${lps + 1} Pages`}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {plan.credits} {lang === 'ar' ? 'رصيد' : 'credits'} · {lps} {lang === 'ar' ? 'صفحات' : 'pages'} + 1 {lang === 'ar' ? 'مجانية' : 'free'}
          </p>
        </div>

        {/* CTA Buttons */}
        <div className="mb-5 space-y-2">
          {hasStripe && (
            <button onClick={() => onStripeCheckout(plan)} disabled={checkoutLoading === plan.id || isCurrentPlan}
              className={`w-full flex items-center justify-center gap-2 h-12 rounded-xl text-sm font-semibold transition-all duration-300 active:scale-[0.98] group-hover:brightness-110 group-hover:scale-[1.02] ${btnClass}`}>
              {checkoutLoading === plan.id ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {btnLabel}
              {!isCurrentPlan && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          )}
          {hasPaddle && (
            <button onClick={() => onPaddleCheckout(plan)} disabled={!paddleReady || isCurrentPlan}
              className={`w-full flex items-center justify-center gap-2 h-12 rounded-xl text-sm font-semibold transition-all duration-300 active:scale-[0.98] group-hover:brightness-110 group-hover:scale-[1.02] ${btnClass}`}>
              {!paddleReady ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {!paddleReady ? 'Loading...' : btnLabel}
              {paddleReady && !isCurrentPlan && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          )}
          {hasWhop && (
            <button onClick={() => navigate(`/checkout/whop/${plan.id}`)}
              className={`w-full flex items-center justify-center gap-2 h-12 rounded-xl text-sm font-semibold transition-all duration-300 active:scale-[0.98] group-hover:brightness-110 group-hover:scale-[1.02] ${btnClass}`}>
              {btnLabel}
              {!isCurrentPlan && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          )}
          {!hasAnyPayment && (
            <a href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, userEmail)}
              target="_blank" rel="noopener noreferrer"
              className={`w-full flex items-center justify-center gap-2 h-12 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] ${btnClass}`}>
              <MessageCircle className="w-4 h-4" /> {btnLabel}
            </a>
          )}
        </div>

        {/* Divider */}
        <div className="h-px bg-border mb-4" />

        {/* Features */}
        <div className="flex-1">
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest mb-3">
            {lang === 'ar' ? 'يشمل' : 'Includes'}
          </p>
          <ul className="space-y-2.5">
            {visibleFeatures.map((f, fi) => {
              const hasLock = f.includes('🔒');
              const isQuickStart = plan.name.toLowerCase() === 'quick_start';
              return (
                <li key={fi} className={`flex items-start gap-2.5 text-[13px] ${hasLock && isQuickStart ? 'text-amber-500/90' : 'text-foreground/80'}`}>
                  <Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${hasLock && isQuickStart ? 'text-amber-500' : 'text-primary'}`} />
                  <span>{f}</span>
                </li>
              );
            })}
          </ul>
          {hasMore && (
            <button
              onClick={() => setExpanded(p => !p)}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground mt-3 transition-colors"
            >
              {expanded
                ? (lang === 'ar' ? 'عرض أقل' : 'Show less')
                : (lang === 'ar' ? `+ ${plan.features.length - COLLAPSED_FEATURES} مزايا أخرى` : `+ ${plan.features.length - COLLAPSED_FEATURES} more`)}
              <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>

        {/* Cancel note */}
        {isCurrentPlan && (
          <p className="text-[11px] text-muted-foreground mt-4 text-center">
            {t('pricing.cancelNote')} <a href="mailto:Customer@Pagez.live" className="text-primary hover:underline">Customer@Pagez.live</a>
          </p>
        )}

        {/* WhatsApp link with green icon */}
        {hasAnyPayment && (
          <a href={buildWhatsAppUrl(whatsappNumber, plan.name, plan.price_mad, plan.credits, userEmail)}
            target="_blank" rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mt-4 transition-colors">
            <svg className="w-4 h-4 text-[#25D366]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
            {lang === 'ar' ? 'أو عبر واتساب' : 'Or pay via WhatsApp'}
          </a>
        )}
      </div>
    </motion.div>
  );
}
