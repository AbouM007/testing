import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { MessageCircle, Save, Loader2, CreditCard, Settings2, ShieldCheck, Zap, Construction, Sparkles, ToggleLeft } from 'lucide-react';
import { toast } from 'sonner';
import AdminPageHeader from '@/components/admin/AdminPageHeader';

export default function AdminPaymentMethods() {
  const [ugcV2Enabled, setUgcV2Enabled] = useState(false);
  const [ugcV3Enabled, setUgcV3Enabled] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [stripeKey, setStripeKey] = useState('');
  const [stripeEnabled, setStripeEnabled] = useState(true);
  const [onboardingFlow, setOnboardingFlow] = useState<'subscribe' | 'watermark'>('subscribe');
  const [constructionMode, setConstructionMode] = useState(false);
  const [showWhatsappButton, setShowWhatsappButton] = useState(true);
  const [paddleEnabled, setPaddleEnabled] = useState(false);
  const [paddleEnvironment, setPaddleEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [paddleClientToken, setPaddleClientToken] = useState('');
  const [whopEnabled, setWhopEnabled] = useState(false);
  const [whopApiKey, setWhopApiKey] = useState('');
  const [dodoEnabled, setDodoEnabled] = useState(false);
  const [creditTopupGateway, setCreditTopupGateway] = useState<'whop' | 'dodo'>('whop');
  const [creditTopupDodoProductId, setCreditTopupDodoProductId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('app_settings')
      .select('key, value')
      .in('key', [
        'whatsapp_number', 'stripe_publishable_key', 'stripe_enabled',
        'onboarding_flow', 'show_whatsapp_button',
        'paddle_enabled', 'paddle_environment', 'paddle_client_token',
        'whop_enabled', 'whop_api_key', 'construction_mode',
        'dodo_enabled', 'credit_topup_gateway', 'credit_topup_dodo_product_id',
        'ugc_v2_enabled', 'ugc_v3_enabled',
      ]);

    if (data) {
      data.forEach((s: any) => {
        if (s.key === 'whatsapp_number') setWhatsappNumber(s.value);
        if (s.key === 'stripe_publishable_key') setStripeKey(s.value);
        if (s.key === 'stripe_enabled') setStripeEnabled(s.value !== 'false');
        if (s.key === 'onboarding_flow') setOnboardingFlow(s.value as 'subscribe' | 'watermark');
        if (s.key === 'show_whatsapp_button') setShowWhatsappButton(s.value !== 'false');
        if (s.key === 'paddle_enabled') setPaddleEnabled(s.value === 'true');
        if (s.key === 'paddle_environment') setPaddleEnvironment(s.value as 'sandbox' | 'production');
        if (s.key === 'paddle_client_token') setPaddleClientToken(s.value);
        if (s.key === 'whop_enabled') setWhopEnabled(s.value === 'true');
        if (s.key === 'whop_api_key') setWhopApiKey(s.value);
        if (s.key === 'construction_mode') setConstructionMode(s.value === 'true');
        if (s.key === 'dodo_enabled') setDodoEnabled(s.value === 'true');
        if (s.key === 'credit_topup_gateway') setCreditTopupGateway(s.value === 'dodo' ? 'dodo' : 'whop');
        if (s.key === 'credit_topup_dodo_product_id') setCreditTopupDodoProductId(s.value);
        if (s.key === 'ugc_v2_enabled') setUgcV2Enabled(s.value === 'true');
        if (s.key === 'ugc_v3_enabled') setUgcV3Enabled(s.value === 'true');
      });
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadSettings(); }, [loadSettings]);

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
    <div>
      <AdminPageHeader
        title="Settings"
        description="Configure payment channels and onboarding flow"
        icon={<Settings2 className="w-5 h-5 text-primary" />}
        onRefresh={loadSettings}
        refreshing={loading}
      />

      <div className="space-y-4 max-w-2xl">
        {/* Construction Mode */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Construction className="w-4 h-4 text-orange-500" />
              Construction Mode
            </CardTitle>
            <CardDescription className="text-xs">
              Put the entire website in maintenance mode. Only admins can access the site.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className={`flex items-center justify-between p-4 rounded-xl border ${constructionMode ? 'border-orange-500/50 bg-orange-500/10' : 'border-border bg-muted/30'}`}>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {constructionMode ? '🚧 Maintenance Mode Active' : '✅ Website is Live'}
                </p>
                <p className="text-xs text-muted-foreground max-w-sm">
                  {constructionMode
                    ? 'All non-admin users see a maintenance page. Toggle off to go live.'
                    : 'Website is accessible to everyone. Toggle on to block access.'}
                </p>
              </div>
              <Switch
                checked={constructionMode}
                onCheckedChange={async (checked) => {
                  setConstructionMode(checked);
                  await handleSave('construction_mode', checked ? 'true' : 'false');
                }}
                disabled={saving === 'construction_mode'}
              />
            </div>
          </CardContent>
        </Card>

        {/* Feature Flags */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ToggleLeft className="w-4 h-4 text-primary" />
              Feature Flags
            </CardTitle>
            <CardDescription className="text-xs">
              Show or hide creation types for all users.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className={`flex items-center justify-between p-4 rounded-xl border ${ugcV2Enabled ? 'border-border bg-muted/30' : 'border-destructive/40 bg-destructive/5'}`}>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">UGC v2</p>
                <p className="text-xs text-muted-foreground">
                  {ugcV2Enabled ? 'Visible to users in creation picker.' : 'Hidden from creation picker.'}
                </p>
              </div>
              <Switch
                checked={ugcV2Enabled}
                onCheckedChange={async (checked) => {
                  setUgcV2Enabled(checked);
                  await handleSave('ugc_v2_enabled', checked ? 'true' : 'false');
                }}
                disabled={saving === 'ugc_v2_enabled'}
              />
            </div>
            <div className={`flex items-center justify-between p-4 rounded-xl border ${ugcV3Enabled ? 'border-border bg-muted/30' : 'border-destructive/40 bg-destructive/5'}`}>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">UGC v3</p>
                <p className="text-xs text-muted-foreground">
                  {ugcV3Enabled ? 'Visible to users in creation picker.' : 'Hidden from creation picker.'}
                </p>
              </div>
              <Switch
                checked={ugcV3Enabled}
                onCheckedChange={async (checked) => {
                  setUgcV3Enabled(checked);
                  await handleSave('ugc_v3_enabled', checked ? 'true' : 'false');
                }}
                disabled={saving === 'ugc_v3_enabled'}
              />
            </div>
          </CardContent>
        </Card>

        {/* Onboarding Flow */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings2 className="w-4 h-4 text-primary" />
              Onboarding Flow
            </CardTitle>
            <CardDescription className="text-xs">
              Switch between user onboarding models.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {onboardingFlow === 'watermark' ? 'FREE 5 CREDITS with WATERMARK' : 'GENERATE AFTER SUBSCRIBE'}
                </p>
                <p className="text-xs text-muted-foreground max-w-sm">
                  {onboardingFlow === 'watermark'
                    ? 'Users generate free. Previews show watermarks. Upgrade to remove.'
                    : 'Users must subscribe before generating. No watermarks.'}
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

        {/* Stripe */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CreditCard className="w-4 h-4 text-primary" />
              Stripe
            </CardTitle>
            <CardDescription className="text-xs">Monthly subscriptions via Stripe.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {stripeEnabled ? 'Stripe Payments Active' : 'Stripe Payments Disabled'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {stripeEnabled
                    ? 'Users can pay via Stripe. WhatsApp button shown as secondary.'
                    : 'Stripe is off. Users see a full "Buy via WhatsApp" button instead.'}
                </p>
              </div>
              <Switch
                checked={stripeEnabled}
                onCheckedChange={async (checked) => {
                  setStripeEnabled(checked);
                  await handleSave('stripe_enabled', checked ? 'true' : 'false');
                }}
                disabled={saving === 'stripe_enabled'}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="stripe-key">Publishable Key</Label>
              <Input
                id="stripe-key"
                placeholder="pk_live_... or pk_test_..."
                value={stripeKey}
                onChange={(e) => setStripeKey(e.target.value)}
                className="max-w-lg font-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label>Webhook URL</Label>
              <code className="block text-xs bg-muted px-3 py-2 rounded-lg text-foreground break-all max-w-lg">
                {`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/stripe-webhook`}
              </code>
              <p className="text-xs text-muted-foreground">
                Events: checkout.session.completed, invoice.paid, customer.subscription.deleted/updated
              </p>
            </div>
            <Button onClick={() => handleSave('stripe_publishable_key', stripeKey)} disabled={saving === 'stripe_publishable_key'} className="gap-2">
              {saving === 'stripe_publishable_key' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save
            </Button>
          </CardContent>
        </Card>

        {/* Paddle */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="w-4 h-4 text-blue-500" />
              Paddle
            </CardTitle>
            <CardDescription className="text-xs">Paddle checkout overlay — independent from Stripe.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {paddleEnabled ? 'Paddle Payments Active' : 'Paddle Payments Disabled'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {paddleEnabled
                    ? 'Users can pay via Paddle checkout overlay.'
                    : 'Paddle is off. Enable to show Paddle pay buttons.'}
                </p>
              </div>
              <Switch
                checked={paddleEnabled}
                onCheckedChange={async (checked) => {
                  setPaddleEnabled(checked);
                  await handleSave('paddle_enabled', checked ? 'true' : 'false');
                }}
                disabled={saving === 'paddle_enabled'}
              />
            </div>

            <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Environment: {paddleEnvironment === 'sandbox' ? '🧪 Sandbox' : '🚀 Production'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {paddleEnvironment === 'sandbox'
                    ? 'Test mode — no real charges. Switch to Production when ready.'
                    : 'Live mode — real payments will be processed.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">Sandbox</span>
                <Switch
                  checked={paddleEnvironment === 'production'}
                  onCheckedChange={async (checked) => {
                    const env = checked ? 'production' : 'sandbox';
                    setPaddleEnvironment(env);
                    await handleSave('paddle_environment', env);
                  }}
                  disabled={saving === 'paddle_environment'}
                />
                <span className="text-xs text-muted-foreground">Production</span>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="paddle-token">Client-Side Token</Label>
              <Input
                id="paddle-token"
                placeholder="test_... or live_..."
                value={paddleClientToken}
                onChange={(e) => setPaddleClientToken(e.target.value)}
                className="max-w-lg font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                From Paddle Dashboard → Developer Tools → Authentication → Client-side token
              </p>
            </div>

            <div className="space-y-2">
              <Label>Webhook URL</Label>
              <code className="block text-xs bg-muted px-3 py-2 rounded-lg text-foreground break-all max-w-lg">
                {`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/paddle-webhook`}
              </code>
              <p className="text-xs text-muted-foreground">
                Events: subscription.activated, subscription.canceled, transaction.completed
              </p>
            </div>

            <Button onClick={() => handleSave('paddle_client_token', paddleClientToken)} disabled={saving === 'paddle_client_token'} className="gap-2">
              {saving === 'paddle_client_token' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save
            </Button>
          </CardContent>
        </Card>

        {/* Whop */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Zap className="w-4 h-4 text-purple-500" />
              Whop
            </CardTitle>
            <CardDescription className="text-xs">Whop embedded checkout — pay directly on your site.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {whopEnabled ? 'Whop Payments Active' : 'Whop Payments Disabled'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {whopEnabled
                    ? 'Users can pay via Whop embedded checkout.'
                    : 'Whop is off. Enable to show Whop pay buttons.'}
                </p>
              </div>
              <Switch
                checked={whopEnabled}
                onCheckedChange={async (checked) => {
                  setWhopEnabled(checked);
                  await handleSave('whop_enabled', checked ? 'true' : 'false');
                }}
                disabled={saving === 'whop_enabled'}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="whop-api-key">Company API Key</Label>
              <Input
                id="whop-api-key"
                placeholder="ak_..."
                value={whopApiKey}
                onChange={(e) => setWhopApiKey(e.target.value)}
                className="max-w-lg font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                From Whop Dashboard → Settings → API Keys → Company API Key (public, client-side)
              </p>
            </div>

            <div className="space-y-2">
              <Label>Webhook URL</Label>
              <code className="block text-xs bg-muted px-3 py-2 rounded-lg text-foreground break-all max-w-lg">
                {`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/whop-webhook`}
              </code>
              <p className="text-xs text-muted-foreground">
                Events: membership.activated, membership.deactivated
              </p>
            </div>

            <Button onClick={() => handleSave('whop_api_key', whopApiKey)} disabled={saving === 'whop_api_key'} className="gap-2">
              {saving === 'whop_api_key' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save
            </Button>
          </CardContent>
        </Card>

        {/* DodoPayments */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Zap className="w-4 h-4 text-green-500" />
              DodoPayments
            </CardTitle>
            <CardDescription className="text-xs">DodoPayments overlay checkout — supports cards, Apple Pay & Google Pay.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {dodoEnabled ? 'DodoPayments Active' : 'DodoPayments Disabled'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {dodoEnabled
                    ? 'Users can pay via DodoPayments overlay checkout.'
                    : 'DodoPayments is off. Enable to show DodoPay buttons.'}
                </p>
              </div>
              <Switch
                checked={dodoEnabled}
                onCheckedChange={async (checked) => {
                  setDodoEnabled(checked);
                  await handleSave('dodo_enabled', checked ? 'true' : 'false');
                }}
                disabled={saving === 'dodo_enabled'}
              />
            </div>

            <div className="space-y-2">
              <Label>Webhook URL</Label>
              <code className="block text-xs bg-muted px-3 py-2 rounded-lg text-foreground break-all max-w-lg">
                {`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/dodo-webhook`}
              </code>
              <p className="text-xs text-muted-foreground">
                Events: payment.succeeded, subscription.active, subscription.cancelled
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Credit Top-Up Gateway */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Credit Top-Up Gateway
            </CardTitle>
            <CardDescription className="text-xs">
              Choose which payment gateway to use for the "Buy Extra AI Credits" section.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Gateway: {creditTopupGateway === 'whop' ? '🟣 Whop' : '🟢 DodoPayments'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {creditTopupGateway === 'whop'
                    ? 'Credit purchases go through Whop checkout.'
                    : 'Credit purchases go through DodoPayments overlay.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">Whop</span>
                <Switch
                  checked={creditTopupGateway === 'dodo'}
                  onCheckedChange={async (checked) => {
                    const gw = checked ? 'dodo' : 'whop';
                    setCreditTopupGateway(gw);
                    await handleSave('credit_topup_gateway', gw);
                  }}
                  disabled={saving === 'credit_topup_gateway'}
                />
                <span className="text-xs text-muted-foreground">Dodo</span>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="credit-topup-dodo-product-id">DodoPayments Product ID (for credits)</Label>
              <Input
                id="credit-topup-dodo-product-id"
                placeholder="pdt_..."
                value={creditTopupDodoProductId}
                onChange={(e) => setCreditTopupDodoProductId(e.target.value)}
                className="max-w-lg font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                Create a one-time product in DodoPayments for credit top-ups and paste its Product ID here. Used when gateway is set to DodoPayments.
              </p>
            </div>
            <Button
              onClick={() => handleSave('credit_topup_dodo_product_id', creditTopupDodoProductId)}
              disabled={saving === 'credit_topup_dodo_product_id'}
              className="gap-2"
            >
              {saving === 'credit_topup_dodo_product_id' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save
            </Button>
          </CardContent>
        </Card>

        {/* WhatsApp */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageCircle className="w-4 h-4 text-emerald-500" />
              WhatsApp
            </CardTitle>
            <CardDescription className="text-xs">WhatsApp payment button configuration.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {showWhatsappButton ? 'Floating Button Visible' : 'Floating Button Hidden'}
                </p>
                <p className="text-xs text-muted-foreground">Show/hide the sticky WhatsApp button.</p>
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
            </div>
            <Button onClick={() => handleSave('whatsapp_number', whatsappNumber)} disabled={saving === 'whatsapp_number'} className="gap-2">
              {saving === 'whatsapp_number' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
