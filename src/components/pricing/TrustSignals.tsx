import { ShieldCheck, XCircle, Headphones } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

export function TrustSignals() {
  const { t } = useLanguage();

  const items = [
    { icon: XCircle, label: t('pricing.cancelAnytime') },
    { icon: ShieldCheck, label: t('pricing.secureSSL') },
    { icon: Headphones, label: t('pricing.support247') },
  ];

  return (
    <div className="flex flex-wrap items-center justify-center gap-8 sm:gap-12 mt-14 px-4">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2.5 text-muted-foreground">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
            <item.icon className="w-4 h-4 text-primary" />
          </div>
          <span className="text-xs font-semibold">{item.label}</span>
        </div>
      ))}
    </div>
  );
}
