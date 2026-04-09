import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useLanguage } from '@/contexts/LanguageContext';

export default function Terms() {
  const { lang, isRTL } = useLanguage();
  const ar = lang === 'ar';

  return (
    <div className="min-h-screen flex flex-col bg-background" dir={isRTL ? 'rtl' : 'ltr'}>
      <Navbar />
      <main className="flex-1 pt-20 pb-12 px-4">
        <div className="max-w-3xl mx-auto prose prose-sm dark:prose-invert">
          <h1 className="text-3xl font-bold text-foreground mb-6">
            {ar ? 'شروط الخدمة' : 'Terms of Service'}
          </h1>

          <p className="text-muted-foreground mb-6">
            {ar
              ? 'مرحبًا بك في Creax.io. باستخدامك لموقعنا، فإنك توافق على الشروط التالية المقدمة من BLDI LLC.'
              : 'Welcome to Creax.io. By using our website, you agree to the following terms provided by BLDI LLC.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '1. وصف الخدمة' : '1. Service Description'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'يوفر Creax.io أدوات مدعومة بالذكاء الاصطناعي لإنشاء صفحات الهبوط والصور ومقاطع الفيديو.'
              : 'Creax.io provides AI-powered tools for generating landing pages, images, and videos.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '2. مسؤولية الحساب' : '2. Account Responsibility'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'أنت مسؤول عن الحفاظ على أمان حسابك.'
              : 'You are responsible for maintaining the security of your account.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '3. الدفع والفوترة' : '3. Payment and Billing'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'تتم معالجة جميع المدفوعات بواسطة DodoPayments. بالاشتراك، فإنك توافق على تقديم معلومات دفع صالحة. يعتمد نظام الفوترة على رصيد AI يُجدد شهرياً أو سنوياً حسب خطتك.'
              : 'All payments are processed by DodoPayments. By subscribing, you agree to provide valid payment information. Our billing system is based on AI credits that renew monthly or yearly depending on your plan.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '4. الملكية الفكرية' : '4. Intellectual Property'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'القوالب والأدوات مملوكة لشركة BLDI LLC. المحتوى المحدد الذي تنشئه (نصوصك وصورك) يعود لك، شريطة الامتثال لسياسات الاستخدام الخاصة بنا.'
              : 'The templates and tools are owned by BLDI LLC. The specific content you generate (your copy and images) belongs to you, provided you comply with our usage policies.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '5. الاستخدامات المحظورة' : '5. Prohibited Use'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'لا يجوز لك استخدام الذكاء الاصطناعي الخاص بنا لإنشاء محتوى غير قانوني أو ضار أو ينتهك حقوق النشر.'
              : 'You may not use our AI to generate illegal, harmful, or copyright-infringing content.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '6. تحديد المسؤولية' : '6. Limitation of Liability'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'لن تكون BLDI LLC مسؤولة عن أي أضرار غير مباشرة أو تبعية ناتجة عن استخدام أدوات الذكاء الاصطناعي الخاصة بنا.'
              : 'BLDI LLC is not liable for any indirect or consequential damages arising from the use of our AI tools.'}
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
