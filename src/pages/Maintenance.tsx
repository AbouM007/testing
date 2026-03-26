import { Construction, Wrench } from 'lucide-react';

export default function Maintenance() {
  // Maintenance page is shown before LanguageProvider, so we detect from localStorage
  const lang = typeof window !== 'undefined' ? localStorage.getItem('pagez-lang') || 'en' : 'en';
  const ar = lang === 'ar';

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4" dir={ar ? 'rtl' : 'ltr'}>
      <div className="text-center max-w-md space-y-6">
        <div className="mx-auto w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center">
          <Construction className="w-10 h-10 text-primary" />
        </div>
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-foreground">
            {ar ? 'صيانة جارية' : 'Under Maintenance'}
          </h1>
          <p className="text-muted-foreground text-base leading-relaxed">
            {ar
              ? 'نقوم بإجراء بعض التحسينات لنقدم لك تجربة أفضل. سنعود قريبًا!'
              : "We're making some improvements to give you a better experience. We'll be back online shortly!"}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Wrench className="w-4 h-4" />
          <span>{ar ? 'يرجى المحاولة مرة أخرى قريبًا' : 'Please check back soon'}</span>
        </div>
      </div>
    </div>
  );
}
