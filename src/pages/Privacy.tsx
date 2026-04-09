import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useLanguage } from '@/contexts/LanguageContext';

export default function Privacy() {
  const { lang, isRTL } = useLanguage();
  const ar = lang === 'ar';

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRTL ? 'rtl' : 'ltr'}>
      <Navbar />
      <main className="flex-1 pt-20 pb-12 px-4">
        <div className="max-w-3xl mx-auto prose prose-sm dark:prose-invert">
          <h1 className="text-3xl font-bold text-foreground mb-6">
            {ar ? 'سياسة الخصوصية' : 'Privacy Policy'}
          </h1>

          <p className="text-muted-foreground mb-6">
            {ar
              ? 'توضح سياسة الخصوصية هذه كيف يقوم Creax.io ("نحن" أو "لنا")، المُدار من طرف BLDI LLC، بجمع واستخدام معلوماتك.'
              : 'This Privacy Policy describes how Creax.io ("we", "our", or "us"), operated by BLDI LLC, collects and uses your information.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '1. المعلومات التي نجمعها' : '1. Information We Collect'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'نجمع بريدك الإلكتروني، اسمك، ومعلومات الدفع عبر معالج الدفع لدينا (DodoPayments).'
              : 'We collect your email, name, and payment information via our payment processor (DodoPayments).'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '2. كيف نستخدم البيانات' : '2. How We Use Data'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'لتقديم خدمات الإنشاء بالذكاء الاصطناعي، إدارة حسابك، ومعالجة المدفوعات. نحن لا نبيع بياناتك الشخصية لأطراف ثالثة.'
              : 'To provide our AI generation services, manage your account, and process payments. We do not sell your personal data to third parties.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '3. معالجو الطرف الثالث' : '3. Third-Party Processors'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'نستخدم DodoPayments كمعالج للمدفوعات. يتعاملون مع جميع بيانات الدفع بشكل آمن وفقًا لمعايير PCI-DSS.'
              : 'We use DodoPayments as our payment processor. They handle all payment data securely according to PCI-DSS standards.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '4. ملفات تعريف الارتباط' : '4. Cookies'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'نستخدم ملفات تعريف الارتباط لتحسين تجربتك والحفاظ على جلسة تسجيل الدخول الخاصة بك.'
              : 'We use cookies to enhance your experience and maintain your login session.'}
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
