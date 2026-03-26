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

          <p className="text-muted-foreground text-sm mb-4">
            {ar ? 'آخر تحديث: مارس 2026' : 'Last updated: March 2026'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '1. المعلومات التي نجمعها' : '1. Information We Collect'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'نجمع المعلومات التي تقدمها مباشرة: عنوان البريد الإلكتروني، الاسم، ومعلومات الدفع. كما نجمع تلقائيًا بيانات الاستخدام بما في ذلك عناوين IP، نوع المتصفح، معلومات الجهاز، وبيانات تفاعلك مع منصتنا.'
              : 'We collect information you provide directly: email address, name, and payment information. We also automatically collect usage data including IP addresses, browser type, device information, and interaction data with our platform.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '2. كيف نستخدم معلوماتك' : '2. How We Use Your Information'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'نستخدم معلوماتك لتقديم الخدمة وتحسينها، معالجة المعاملات، التواصل معك، ضمان الأمان، والامتثال للالتزامات القانونية.'
              : 'We use your information to provide and improve the Service, process transactions, communicate with you, ensure security, and comply with legal obligations.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '3. تخزين البيانات والأمان' : '3. Data Storage and Security'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'يتم تخزين بياناتك بشكل آمن باستخدام معايير التشفير وممارسات الأمان المعتمدة في الصناعة. نستخدم خدمات طرف ثالث موثوقة لتخزين البيانات ومعالجة المدفوعات.'
              : 'Your data is stored securely using industry-standard encryption and security practices. We use trusted third-party services for data storage and payment processing.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '4. خدمات الطرف الثالث' : '4. Third-Party Services'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'قد نستخدم خدمات طرف ثالث بما في ذلك معالجي الدفع (Stripe)، مزودي التحليلات، وخدمات الذكاء الاصطناعي. لهذه الخدمات سياسات خصوصية خاصة بها تحكم استخدام معلوماتك.'
              : 'We may use third-party services including payment processors (Stripe), analytics providers, and AI services. These services have their own privacy policies governing the use of your information.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '5. ملفات تعريف الارتباط والتتبع' : '5. Cookies and Tracking'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'نستخدم ملفات تعريف الارتباط وتقنيات مشابهة للحفاظ على جلستك، تذكر تفضيلاتك، وتحليل أنماط الاستخدام. يمكنك تعطيل ملفات تعريف الارتباط في إعدادات المتصفح.'
              : 'We use cookies and similar technologies to maintain your session, remember preferences, and analyze usage patterns. You can disable cookies in your browser settings.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '6. حقوقك' : '6. Your Rights'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'لديك الحق في الوصول إلى بياناتك الشخصية أو تصحيحها أو حذفها. يمكنك أيضًا طلب نسخة من بياناتك أو إلغاء الاشتراك في الرسائل التسويقية في أي وقت.'
              : 'You have the right to access, correct, or delete your personal data. You may also request a copy of your data or opt out of marketing communications at any time.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '7. الاحتفاظ بالبيانات' : '7. Data Retention'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'نحتفظ ببياناتك طالما أن حسابك نشط أو حسب الحاجة لتقديم الخدمات. بعد حذف الحساب، تتم إزالة البيانات خلال 30 يومًا ما لم يكن مطلوبًا قانونيًا الاحتفاظ بها.'
              : 'We retain your data for as long as your account is active or as needed to provide services. After account deletion, data is removed within 30 days unless legally required to retain it.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '8. خصوصية الأطفال' : "8. Children's Privacy"}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'الخدمة غير مخصصة للمستخدمين الذين تقل أعمارهم عن 18 عامًا. لا نجمع معلومات من الأطفال عن قصد.'
              : 'The Service is not intended for users under 18 years of age. We do not knowingly collect information from children.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '9. تعديل هذه السياسة' : '9. Changes to This Policy'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'قد نقوم بتحديث سياسة الخصوصية هذه بشكل دوري. سنُعلمك بالتغييرات الجوهرية عبر البريد الإلكتروني أو من خلال الخدمة.'
              : 'We may update this privacy policy periodically. We will notify you of significant changes via email or through the Service.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '10. تواصل معنا' : '10. Contact Us'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'لأي استفسارات تتعلق بالخصوصية، يرجى التواصل مع SOLUTIONS AGENCY LLC عبر '
              : 'For privacy-related inquiries, please contact SOLUTIONS AGENCY LLC at '}
            <a href="mailto:Support@pagez.live" className="text-primary underline">Support@pagez.live</a>
            {ar ? ' أو عبر قناة WhatsApp الخاصة بنا.' : ' or through our WhatsApp support channel.'}
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
