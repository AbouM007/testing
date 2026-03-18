import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useLanguage } from '@/contexts/LanguageContext';

export default function AboutUs() {
  const { lang } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main className="flex-1 pt-20 pb-12 px-4">
        <div className="max-w-3xl mx-auto prose prose-sm dark:prose-invert">
          <h1 className="text-3xl font-bold text-foreground mb-6">
            {lang === 'ar' ? 'من نحن' : 'About Us'}
          </h1>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {lang === 'ar' ? 'مهمتنا' : 'Our Mission'}
          </h2>
          <p className="text-muted-foreground">
            {lang === 'ar'
              ? 'PageZ هي منصة تعمل بالذكاء الاصطناعي لإنشاء صفحات هبوط احترافية في دقائق. نساعد رواد الأعمال والمسوقين على إطلاق منتجاتهم بسرعة دون الحاجة لمهارات تصميم أو برمجة.'
              : 'PageZ is an AI-powered platform that generates professional landing pages in minutes. We help entrepreneurs and marketers launch their products quickly — no design or coding skills required.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {lang === 'ar' ? 'من نحن' : 'Who We Are'}
          </h2>
          <p className="text-muted-foreground">
            {lang === 'ar'
              ? 'PageZ هي خدمة مقدمة من SOLUTIONS AGENCY LLC، شركة مسجلة في الولايات المتحدة الأمريكية. فريقنا شغوف بتبسيط التسويق الرقمي وجعل الأدوات الاحترافية في متناول الجميع.'
              : 'PageZ is a service by SOLUTIONS AGENCY LLC, a company registered in the United States. Our team is passionate about simplifying digital marketing and making professional tools accessible to everyone.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {lang === 'ar' ? 'لماذا PageZ؟' : 'Why PageZ?'}
          </h2>
          <ul className="text-muted-foreground list-disc pl-5 space-y-2">
            <li>{lang === 'ar' ? 'إنشاء صفحات هبوط بالذكاء الاصطناعي في دقائق' : 'AI-generated landing pages in minutes'}</li>
            <li>{lang === 'ar' ? 'دعم متعدد اللغات بما في ذلك العربية' : 'Multi-language support including Arabic'}</li>
            <li>{lang === 'ar' ? 'نظام ائتمان مرن يناسب جميع الميزانيات' : 'Flexible credit system for every budget'}</li>
            <li>{lang === 'ar' ? 'تكامل مع بكسلات التتبع وأدوات التسويق' : 'Tracking pixel integration and marketing tools'}</li>
            <li>{lang === 'ar' ? 'نشر فوري بروابط مخصصة' : 'Instant publishing with custom links'}</li>
          </ul>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {lang === 'ar' ? 'تواصل معنا' : 'Contact Us'}
          </h2>
          <p className="text-muted-foreground">
            {lang === 'ar' ? 'لأي استفسار، تواصل معنا عبر البريد الإلكتروني' : 'For any inquiries, reach out to us at'}{' '}
            <a href="mailto:Support@pagez.live" className="text-primary underline">Support@pagez.live</a>{' '}
            {lang === 'ar' ? 'أو عبر قناة WhatsApp الخاصة بنا.' : 'or through our WhatsApp support channel.'}
          </p>

          <div className="mt-8 p-4 rounded-lg border border-border bg-muted/30">
            <p className="text-sm text-muted-foreground font-semibold">SOLUTIONS AGENCY LLC</p>
            <p className="text-xs text-muted-foreground/70">4979 DURSTON RD, BOZEMAN, MT 59718</p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
