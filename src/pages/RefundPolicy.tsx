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

          <p className="text-muted-foreground text-sm mb-4">
            {ar ? 'آخر تحديث: مارس 2026' : 'Last updated: March 2026'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '1. نظام الأرصدة' : '1. Credit-Based System'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'تعمل PageZ بنظام الأرصدة. عند شراء باقة (Starter أو Seller أو Growth أو Agency)، تحصل على عدد محدد من الأرصدة التي يمكن استخدامها لإنشاء صفحات هبوط.'
              : 'PageZ operates on a credit-based system. When you purchase a plan (Starter, Seller, Growth, or Agency), you receive a set number of credits that can be used to generate landing pages.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '2. عدم استرداد الأرصدة المستخدمة' : '2. No Refunds on Used Credits'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'بمجرد استخدام الأرصدة لإنشاء صفحات هبوط، فإنها غير قابلة للاسترداد. كل رصيد يتوافق مع عملية إنشاء تستهلك موارد معالجة الذكاء الاصطناعي، والتي لا يمكن التراجع عنها.'
              : 'Once credits have been used to generate landing pages, they are non-refundable. Each credit corresponds to a generation that consumes AI processing resources, which cannot be reversed.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '3. أهلية الاسترداد' : '3. Refund Eligibility'}
          </h2>
          <p className="text-muted-foreground">
            {ar ? 'قد تكون مؤهلاً للاسترداد في الحالات التالية:' : 'You may be eligible for a refund in the following cases:'}
          </p>
          <ul className="text-muted-foreground list-disc pl-5 space-y-2">
            <li>{ar ? 'تم تحصيل رسوم منك بشكل خاطئ أو عدة مرات لنفس عملية الشراء.' : 'You were charged incorrectly or multiple times for the same purchase.'}</li>
            <li>{ar ? 'اشتريت باقة ولم تتمكن من استخدام الخدمة بسبب مشكلة تقنية من طرفنا.' : 'You purchased a plan but were unable to use the Service due to a technical issue on our end.'}</li>
            <li>{ar ? 'طلبت الاسترداد خلال 24 ساعة من الشراء ولم تستخدم أي أرصدة من الباقة.' : 'You request a refund within 24 hours of purchase and have not used any credits from the plan.'}</li>
          </ul>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '4. عملية الاسترداد' : '4. Refund Process'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'لطلب استرداد، يرجى التواصل معنا عبر البريد الإلكتروني '
              : 'To request a refund, please contact us via email at '}
            <a href="mailto:Support@CreaX.live" className="text-primary underline">Support@CreaX.live</a>
            {ar
              ? ' أو WhatsApp مع بريدك الإلكتروني ووصف المشكلة. تتم مراجعة طلبات الاسترداد خلال 3-5 أيام عمل.'
              : ' or WhatsApp with your account email and a description of the issue. Refund requests are reviewed within 3–5 business days.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '5. معالجة الدفع' : '5. Payment Processing'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'تتم معالجة المدفوعات عبر Paddle، وكيل البيع المعتمد لدينا. Paddle هو البائع المعتمد لخدمات CreaX. سيتم معالجة المبالغ المستردة المعتمدة إلى وسيلة الدفع الأصلية. قد يستغرق ظهور المبلغ المسترد في كشف حسابك من 5 إلى 10 أيام عمل.'
              : 'Payments are processed via Paddle, our Merchant of Record. Paddle is the authorized reseller of CreaX services. Approved refunds will be processed back to the original payment method. It may take 5–10 business days for the refund to appear on your statement.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '6. المدفوعات اليدوية / عبر WhatsApp' : '6. Manual / WhatsApp Payments'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'للمدفوعات التي تمت عبر WhatsApp (تحويل بنكي، نقدًا، إلخ)، سيتم ترتيب المبالغ المستردة المعتمدة من خلال نفس القناة المستخدمة للدفع الأصلي.'
              : 'For payments made via WhatsApp (bank transfer, cash, etc.), approved refunds will be arranged through the same channel used for the original payment.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '7. إلغاء الاشتراك' : '7. Subscription Cancellation'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'يمكنك إلغاء اشتراكك في أي وقت. عند الإلغاء، ستحتفظ بحق الوصول إلى أرصدتك المتبقية حتى يتم استخدامها. لا يتم إصدار استرداد جزئي للأجزاء غير المستخدمة من فترة الفوترة.'
              : 'You may cancel your subscription at any time. Upon cancellation, you will retain access to your remaining credits until they are used. No partial refunds are issued for unused portions of a billing period.'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">
            {ar ? '8. تواصل معنا' : '8. Contact'}
          </h2>
          <p className="text-muted-foreground">
            {ar
              ? 'لاستفسارات الاسترداد، يرجى التواصل مع SOLUTIONS AGENCY LLC عبر '
              : 'For refund inquiries, please reach out to SOLUTIONS AGENCY LLC at '}
            <a href="mailto:Support@CreaX.live" className="text-primary underline">Support@CreaX.live</a>
            {ar ? ' أو عبر قناة WhatsApp الخاصة بنا. نسعى لحل جميع طلبات الاسترداد بسرعة وعدالة.' : ' or through our WhatsApp support channel. We aim to resolve all refund requests promptly and fairly.'}
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
