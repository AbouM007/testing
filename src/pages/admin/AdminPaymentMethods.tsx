import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { MessageCircle, Save, Loader2, CreditCard, Settings2 } from 'lucide-react';
import { toast } from 'sonner';

export default function AdminPaymentMethods() {
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [stripeKey, setStripeKey] = useState('');
  const [onboardingFlow, setOnboardingFlow] = useState<'subscribe' | 'watermark'>('subscribe');
  const [showWhatsappButton, setShowWhatsappButton] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('app_settings')
      .select('key, value')
      .in('key', ['whatsapp_number', 'stripe_publishable_key', 'onboarding_flow', 'show_whatsapp_button'])
      .then(({ data }) => {
        if (data) {
          data.forEach((s: any) => {
            if (s.key === 'whatsapp_number') setWhatsappNumber(s.value);
            if (s.key === 'stripe_publishable_key') setStripeKey(s.value);
            if (s.key === 'onboarding_flow') setOnboardingFlow(s.value as 'subscribe' | 'watermark');
            if (s.key === 'show_whatsapp_button') setShowWhatsappButton(s.value !== 'false');
          });
        }
        setLoading(false);
      });
  }, []);

  const handleFlowToggle = async (checked: boolean) => {
    const newFlow = checked ? 'watermark' : 'subscribe';
    setOnboardingFlow(newFlow);
    await handleSave('onboarding_flow', newFlow);
  };

  const handleSave = async (key: string, value: string) => {
    setSaving(key);
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });

    if (error) {
      toast.error('Failed to save');
    } else {
      toast.success('Saved!');
    }
    setSaving(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Payment Methods</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Configure payment channels for your pricing plans.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Settings2 className="w-5 h-5 text-primary" />
            Onboarding Flow
          </CardTitle>
          <CardDescription>
            Switch between two user onboarding models. Changes take effect immediately for all new users.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                {onboardingFlow === 'watermark' ? 'FREE 5 CREDITS with WATERMARK' : 'GENERATE AFTER SUBSCRIBE'}
              </p>
              <p className="text-xs text-muted-foreground max-w-sm">
                {onboardingFlow === 'watermark'
                  ? 'Users generate immediately for free. Previews show watermarks. Upgrade to remove watermarks & download HD.'
                  : 'Users must subscribe and have credits before generating. No watermarks for paid users.'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">Subscribe</span>
              <Switch
                checked={onboardingFlow === 'watermark'}
                onCheckedChange={handleFlowToggle}
                disabled={saving === 'onboarding_flow'}
              />
              <span className="text-xs text-muted-foreground">Watermark</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CreditCard className="w-5 h-5 text-primary" />
            Stripe (Monthly Subscriptions)
          </CardTitle>
          <CardDescription>
            Enter your Stripe publishable key to enable card payments. The secret key is already configured securely.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="stripe-key">Publishable Key</Label>
            <Input
              id="stripe-key"
              placeholder="pk_live_... or pk_test_..."
              value={stripeKey}
              onChange={(e) => setStripeKey(e.target.value)}
              className="max-w-lg font-mono text-xs"
            />
            <p className="text-xs text-muted-foreground">
              Find this in your Stripe Dashboard → Developers → API Keys
            </p>
          </div>
          <div className="space-y-2">
            <Label>Webhook URL</Label>
            <code className="block text-xs bg-muted px-3 py-2 rounded-lg text-foreground break-all max-w-lg">
              {`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/stripe-webhook`}
            </code>
            <p className="text-xs text-muted-foreground">
              Add this URL in Stripe Dashboard → Developers → Webhooks. Listen for: checkout.session.completed, invoice.paid, customer.subscription.deleted, customer.subscription.updated
            </p>
          </div>
          <Button onClick={() => handleSave('stripe_publishable_key', stripeKey)} disabled={saving === 'stripe_publishable_key'} className="gap-2">
            {saving === 'stripe_publishable_key' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Stripe Key
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageCircle className="w-5 h-5 text-green-500" />
            WhatsApp Payment
          </CardTitle>
          <CardDescription>
            This number is used on the "Buy via WhatsApp" buttons in the pricing page.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                {showWhatsappButton ? 'Floating Button Visible' : 'Floating Button Hidden'}
              </p>
              <p className="text-xs text-muted-foreground max-w-sm">
                Show or hide the sticky WhatsApp contact button on all pages.
              </p>
            </div>
            <Switch
              checked={showWhatsappButton}
              onCheckedChange={async (checked) => {
                setShowWhatsappButton(checked);
                await handleSave('show_whatsapp_button', checked ? 'true' : 'false');
              }}
              disabled={saving === 'show_whatsapp_button'}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="whatsapp">WhatsApp Number (with country code, no +)</Label>
            <Input
              id="whatsapp"
              placeholder="212651652855"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="max-w-sm"
            />
            <p className="text-xs text-muted-foreground">
              Example: 212651652855 (Morocco), 966501234567 (Saudi Arabia)
            </p>
          </div>
          <Button onClick={() => handleSave('whatsapp_number', whatsappNumber)} disabled={saving === 'whatsapp_number'} className="gap-2">
            {saving === 'whatsapp_number' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
