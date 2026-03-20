import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useLanguage } from '@/contexts/LanguageContext';

export default function RefundPolicy() {
  const { lang } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main className="flex-1 pt-20 pb-12 px-4">
        <div className="max-w-3xl mx-auto prose prose-sm dark:prose-invert">
          <h1 className="text-3xl font-bold text-foreground mb-6">
            {lang === 'ar' ? 'سياسة الاسترداد' : 'Refund Policy'}
          </h1>

          <p className="text-muted-foreground text-sm mb-4">
            {lang === 'ar' ? 'آخر تحديث: مارس 2026' : 'Last updated: March 2026'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">1. Credit-Based System</h2>
          <p className="text-muted-foreground">
            PageZ operates on a credit-based system. When you purchase a plan (Starter, Seller, Growth, or Agency), you receive a set number of credits that can be used to generate landing pages.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">2. No Refunds on Used Credits</h2>
          <p className="text-muted-foreground">
            Once credits have been used to generate landing pages, they are non-refundable. Each credit corresponds to a generation that consumes AI processing resources, which cannot be reversed.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">3. Refund Eligibility</h2>
          <p className="text-muted-foreground">
            You may be eligible for a refund in the following cases:
          </p>
          <ul className="text-muted-foreground list-disc pl-5 space-y-2">
            <li>You were charged incorrectly or multiple times for the same purchase.</li>
            <li>You purchased a plan but were unable to use the Service due to a technical issue on our end.</li>
            <li>You request a refund within 24 hours of purchase and have not used any credits from the plan.</li>
          </ul>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">4. Refund Process</h2>
          <p className="text-muted-foreground">
            To request a refund, please contact us via email at <a href="mailto:Support@pagez.live" className="text-primary underline">Support@pagez.live</a> or WhatsApp with your account email and a description of the issue. Refund requests are reviewed within 3–5 business days.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">5. Payment Processing</h2>
          <p className="text-muted-foreground">
            Payments are processed via Paddle, our Merchant of Record. Paddle is the authorized reseller of PageZ services. Approved refunds will be processed back to the original payment method. It may take 5–10 business days for the refund to appear on your statement.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">6. Manual / WhatsApp Payments</h2>
          <p className="text-muted-foreground">
            For payments made via WhatsApp (bank transfer, cash, etc.), approved refunds will be arranged through the same channel used for the original payment.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">7. Subscription Cancellation</h2>
          <p className="text-muted-foreground">
            You may cancel your subscription at any time. Upon cancellation, you will retain access to your remaining credits until they are used. No partial refunds are issued for unused portions of a billing period.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">8. Contact</h2>
          <p className="text-muted-foreground">
            For refund inquiries, please reach out to SOLUTIONS AGENCY LLC at <a href="mailto:Support@pagez.live" className="text-primary underline">Support@pagez.live</a> or through our WhatsApp support channel. We aim to resolve all refund requests promptly and fairly.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
