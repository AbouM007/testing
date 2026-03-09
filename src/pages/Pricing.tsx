import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/hooks/useAuth';
import { Check, Zap, Crown, Users, Building2, MessageCircle } from 'lucide-react';

const PLANS = [
  {
    name: 'Starter',
    icon: Zap,
    pricePerLP: 5,
    totalPrice: 50,
    credits: 10,
    color: 'hsl(var(--primary))',
    popular: false,
    features: ['10 landing pages', 'AI image generation', 'Download as image', 'Basic editing'],
  },
  {
    name: 'Pro',
    icon: Crown,
    pricePerLP: 3,
    totalPrice: 120,
    credits: 40,
    color: 'hsl(var(--primary))',
    popular: true,
    features: ['40 landing pages', 'AI image generation', 'Download as image', 'AI editing (5 edits/credit)', 'Priority support'],
  },
  {
    name: 'Team',
    icon: Users,
    pricePerLP: 2,
    totalPrice: 200,
    credits: 100,
    color: 'hsl(var(--primary))',
    popular: false,
    features: ['100 landing pages', 'AI image generation', 'Download as image', 'AI editing (5 edits/credit)', 'Priority support'],
  },
  {
    name: 'Studio',
    icon: Building2,
    pricePerLP: 1,
    totalPrice: 500,
    credits: 500,
    color: 'hsl(var(--primary))',
    popular: false,
    features: ['500 landing pages', 'AI image generation', 'Download as image', 'AI editing (5 edits/credit)', 'Dedicated support', 'Best value'],
  },
];

const WHATSAPP_NUMBER = '212651652855';

function buildWhatsAppUrl(planName: string, totalPrice: number, credits: number) {
  const message = encodeURIComponent(
    `Hi! I'd like to purchase the *${planName}* plan (${credits} credits for ${totalPrice} MAD). Please send me payment details.`
  );
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${message}`;
}

export default function Pricing() {
  const { profile } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20 px-6 max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <h1 className="text-4xl font-black text-foreground tracking-tight mb-3">
            Choose Your Plan
          </h1>
          <p className="text-muted-foreground text-lg max-w-xl mx-auto">
            1 credit = 1 landing page. Each AI edit costs 0.2 credits.
          </p>
          {profile && (
            <p className="mt-3 text-sm text-primary font-medium">
              Current balance: {profile.credits} credits
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {PLANS.map((plan) => {
            const Icon = plan.icon;
            return (
              <div
                key={plan.name}
                className={`relative glass rounded-2xl overflow-hidden transition-all duration-300 hover:scale-[1.02] ${
                  plan.popular ? 'ring-2 ring-primary' : ''
                }`}
              >
                {plan.popular && (
                  <div className="bg-primary text-primary-foreground text-xs font-bold text-center py-1.5">
                    MOST POPULAR
                  </div>
                )}

                <div className="p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                      <Icon className="w-5 h-5 text-primary" />
                    </div>
                    <h2 className="text-xl font-bold text-foreground">{plan.name}</h2>
                  </div>

                  <div className="mb-1">
                    <span className="text-3xl font-black text-foreground">{plan.totalPrice}</span>
                    <span className="text-muted-foreground ml-1">MAD</span>
                  </div>

                  <p className="text-sm text-primary font-medium mb-1">
                    {plan.credits} credits
                  </p>
                  <p className="text-xs text-muted-foreground mb-6">
                    {plan.pricePerLP} MAD per landing page
                  </p>

                  <ul className="space-y-2.5 mb-6">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm text-foreground">
                        <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>

                  <a
                    href={buildWhatsAppUrl(plan.name, plan.totalPrice, plan.credits)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-all active:scale-[0.98] ${
                      plan.popular
                        ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                        : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    Buy via WhatsApp
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-muted-foreground mt-10 max-w-lg mx-auto">
          After payment confirmation via WhatsApp, credits will be added to your account within minutes.
          All payments are in Moroccan Dirham (MAD).
        </p>
      </main>
    </div>
  );
}
