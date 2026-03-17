import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { useLanguage } from '@/contexts/LanguageContext';

export default function Privacy() {
  const { lang } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main className="flex-1 pt-20 pb-12 px-4">
        <div className="max-w-3xl mx-auto prose prose-sm dark:prose-invert">
          <h1 className="text-3xl font-bold text-foreground mb-6">
            {lang === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
          </h1>

          <p className="text-muted-foreground text-sm mb-4">
            {lang === 'ar' ? 'آخر تحديث: مارس 2026' : 'Last updated: March 2026'}
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">1. Information We Collect</h2>
          <p className="text-muted-foreground">
            We collect information you provide directly: email address, name, and payment information. We also automatically collect usage data including IP addresses, browser type, device information, and interaction data with our platform.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">2. How We Use Your Information</h2>
          <p className="text-muted-foreground">
            We use your information to provide and improve the Service, process transactions, communicate with you, ensure security, and comply with legal obligations.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">3. Data Storage and Security</h2>
          <p className="text-muted-foreground">
            Your data is stored securely using industry-standard encryption and security practices. We use trusted third-party services for data storage and payment processing.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">4. Third-Party Services</h2>
          <p className="text-muted-foreground">
            We may use third-party services including payment processors (Stripe), analytics providers, and AI services. These services have their own privacy policies governing the use of your information.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">5. Cookies and Tracking</h2>
          <p className="text-muted-foreground">
            We use cookies and similar technologies to maintain your session, remember preferences, and analyze usage patterns. You can disable cookies in your browser settings.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">6. Your Rights</h2>
          <p className="text-muted-foreground">
            You have the right to access, correct, or delete your personal data. You may also request a copy of your data or opt out of marketing communications at any time.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">7. Data Retention</h2>
          <p className="text-muted-foreground">
            We retain your data for as long as your account is active or as needed to provide services. After account deletion, data is removed within 30 days unless legally required to retain it.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">8. Children's Privacy</h2>
          <p className="text-muted-foreground">
            The Service is not intended for users under 18 years of age. We do not knowingly collect information from children.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">9. Changes to This Policy</h2>
          <p className="text-muted-foreground">
            We may update this privacy policy periodically. We will notify you of significant changes via email or through the Service.
          </p>

          <h2 className="text-xl font-semibold text-foreground mt-8 mb-3">10. Contact Us</h2>
          <p className="text-muted-foreground">
            For privacy-related inquiries, please contact SOLUTIONS AGENCY LLC at <a href="mailto:Support@pagez.live" className="text-primary underline">Support@pagez.live</a> or through our WhatsApp support channel.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
