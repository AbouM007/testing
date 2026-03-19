import { useLanguage } from '@/contexts/LanguageContext';
import { Switch } from '@/components/ui/switch';

interface BillingToggleProps {
  isYearly: boolean;
  onChange: (yearly: boolean) => void;
}

export function BillingToggle({ isYearly, onChange }: BillingToggleProps) {
  const { lang } = useLanguage();

  return (
    <div className="flex items-center justify-center gap-3 mb-12">
      <span className={`text-sm font-semibold transition-colors ${!isYearly ? 'text-foreground' : 'text-muted-foreground'}`}>
        {lang === 'ar' ? 'شهري' : 'Monthly'}
      </span>
      <Switch checked={isYearly} onCheckedChange={onChange} />
      <span className={`text-sm font-semibold transition-colors ${isYearly ? 'text-foreground' : 'text-muted-foreground'}`}>
        {lang === 'ar' ? 'سنوي' : 'Yearly'}
      </span>
      <span className={`ml-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-300 ${
        isYearly
          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 scale-100 opacity-100'
          : 'bg-emerald-500/10 text-emerald-600/50 dark:text-emerald-400/50 border border-emerald-500/10 scale-95 opacity-60'
      }`}>
        <span className="text-sm">🎁</span>
        {lang === 'ar' ? '٢ شهور مجاناً' : '2 Months Free'}
      </span>
    </div>
  );
}
