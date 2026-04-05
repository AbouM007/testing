import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useLanguage } from '@/contexts/LanguageContext';

export default function RefundPolicy() {
  const { lang, isRTL } = useLanguage();
  const ar = lang === 'ar';

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRTL ? 'rtl' : 'ltr'}>
      <Navbar />
      <main className="flex-1 pt-20 pb-12 px-4">
        <div className="max-w-3xl mx-auto prose prose-sm dark:prose-invert">
          <h1 className="text-3xl font-bold text-foreground mb-6">
            {ar ? 'سياسة الاسترداد' : 'Refund Policy'}
          </h1>

          <p className="text-muted-foreground mb-6">
            {ar
              ? 'في Creax.io (المُدارة من طرف BLDI LLC)، نسعى لضمان رضا عملائنا عن أدوات التسويق بالذكاء الاصطناعي الخاصة بنا.'
              : 'At Creax.io (operated by BLDI LLC), we strive to ensure our customers are satisfied with our AI marketing tools.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '1. الاشتراكات' : '1. Subscriptions'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'يمكنك إلغاء اشتراكك في أي وقت. بمجرد الإلغاء، ستحتفظ بإمكانية الوصول إلى الخدمة حتى نهاية فترة الفوترة الحالية.'
              : 'You may cancel your subscription at any time. Once canceled, you will retain access to the service until the end of your current billing period.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '2. أهلية الاسترداد' : '2. Refund Eligibility'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'نظرًا لطبيعة الأصول الرقمية والتكاليف الفورية المرتبطة بإنشاء المحتوى بالذكاء الاصطناعي (قدرة معالجة الخوادم)، يتم منح المبالغ المستردة عادةً فقط إذا لم يتم تقديم الخدمة أو إذا كان هناك خلل تقني يمنع الاستخدام.'
              : 'Due to the nature of digital assets and the immediate costs associated with AI generation (server processing power), refunds are typically granted only if the service was not rendered or if there is a technical defect that prevents usage.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '3. طلب استرداد' : '3. Requesting a Refund'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'لطلب استرداد، يرجى التواصل معنا عبر '
              : 'To request a refund, please contact us at '}
            <a href="mailto:support@creax.io" className="text-primary underline">support@creax.io</a>
            {ar
              ? ' خلال 7 أيام من عملية الشراء. يتم التعامل مع كل طلب على حدة.'
              : ' within 7 days of your purchase. Each request is handled on a case-by-case basis.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '4. حصة المشاريع' : '4. Project Quota'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'بمجرد استخدام حصة المشاريع لإنشاء محتوى (صفحات هبوط، صور إعلانية، فيديوهات)، فإنها غير قابلة للاسترداد.'
              : 'Once your project quota is used for generations (landing pages, ad images, videos), it is non-refundable.'}
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
