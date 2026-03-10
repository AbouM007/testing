import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { MessageCircle, Save, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function AdminPaymentMethods() {
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'whatsapp_number')
      .maybeSingle()
      .then(({ data }) => {
        if (data) setWhatsappNumber(data.value);
        setLoading(false);
      });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase
      .from('app_settings')
      .update({ value: whatsappNumber, updated_at: new Date().toISOString() })
      .eq('key', 'whatsapp_number');

    if (error) {
      toast.error('Failed to save');
    } else {
      toast.success('WhatsApp number updated!');
    }
    setSaving(false);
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
            <MessageCircle className="w-5 h-5 text-green-500" />
            WhatsApp Payment
          </CardTitle>
          <CardDescription>
            This number is used on the "Buy via WhatsApp" buttons in the pricing page.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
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
          <Button onClick={handleSave} disabled={saving} className="gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
