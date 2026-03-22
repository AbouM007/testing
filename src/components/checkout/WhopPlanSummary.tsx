import { CheckCircle, Clock, Shield, Zap } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { getLocalizedPlanName } from '@/components/pricing/plan-labels';

interface WhopPlanSummaryProps {
  credits: number;
  name: string;
  price: number;
  billingPeriod: 'monthly' | 'yearly' | 'one_time';
}

export function WhopPlanSummary({ credits, name, price, billingPeriod }: WhopPlanSummaryProps) {
  const { t, lang } = useLanguage();
  const yearlyTotal = price * 10;
  const discountedMonthly = yearlyTotal / 12;

  const priceLabel = billingPeriod === 'yearly'
    ? `$${discountedMonthly.toFixed(2)}/${t('checkout.month')}`
    : billingPeriod === 'one_time'
      ? `$${price.toFixed(2)} ${t('checkout.oneTime')}`
      : `$${price.toFixed(2)}/${t('checkout.month')}`;

  const secondaryLabel = billingPeriod === 'yearly'
    ? `${t('checkout.billedYearly')} $${yearlyTotal.toFixed(2)}/${t('checkout.year')}`
    : billingPeriod === 'one_time'
      ? t('checkout.noSubscription')
      : t('checkout.billedMonthly');

  const localizedName = getLocalizedPlanName(name, lang);
  const title = billingPeriod === 'one_time' ? localizedName : `${localizedName} ${t('checkout.plan')}`;
  const lastBenefit = billingPeriod === 'one_time' ? t('checkout.noCommitment') : t('checkout.cancelAnytime');

  return (
    <div className="rounded-2xl border border-border bg-card p-5 mb-5">
      <div className="flex items-center justify-between mb-3 gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <Zap className="w-4.5 h-4.5 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-foreground leading-tight truncate">{title}</h1>
            <p className="text-sm text-muted-foreground">{priceLabel}</p>
            {billingPeriod !== 'monthly' && <p className="text-xs text-muted-foreground/80">{secondaryLabel}</p>}
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className="text-2xl font-extrabold text-foreground">{credits}</span>
          <p className="text-[11px] text-muted-foreground -mt-0.5">{t('checkout.credits')}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-4 pb-1 border-t border-border">
        <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <CheckCircle className="w-4 h-4 text-primary" />
          {t('checkout.instantActivation')}
        </span>
        <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Shield className="w-4 h-4 text-primary" />
          {t('checkout.securePayment')}
        </span>
        <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Clock className="w-4 h-4 text-primary" />
          {lastBenefit}
        </span>
      </div>
    </div>
  );
}
