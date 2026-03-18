import { useLanguage } from '@/contexts/LanguageContext';
import { Switch } from '@/components/ui/switch';

interface BillingToggleProps {
  isYearly: boolean;
  onChange: (yearly: boolean) => void;
}

export function BillingToggle({ isYearly, onChange }: BillingToggleProps) {
  const { lang } = useLanguage();

  return (
    <div className="flex items-center justify-center gap-3 mb-10">
      <span className={`text-sm font-medium transition-colors ${!isYearly ? 'text-foreground' : 'text-muted-foreground'}`}>
        {lang === 'ar' ? 'شهري' : 'Monthly'}
      </span>
      <Switch checked={isYearly} onCheckedChange={onChange} />
      <span className={`text-sm font-medium transition-colors ${isYearly ? 'text-foreground' : 'text-muted-foreground'}`}>
        {lang === 'ar' ? 'سنوي' : 'Yearly'}
      </span>
      {isYearly && (
        <span className="ml-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          {lang === 'ar' ? 'وفر 20%' : 'Save 20%'}
        </span>
      )}
    </div>
  );
}
