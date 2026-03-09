import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getTranslations } from '@/lib/translations';
import { StyleSeed } from '@/types/project';

interface OrderFormProps {
  language: string;
  productName: string;
  projectId: string;
  price?: string;
  currency?: string;
  styleSeed: StyleSeed;
}

export function OrderForm({ language, productName, projectId, price, currency, styleSeed }: OrderFormProps) {
  const t = getTranslations(language);
  const isRTL = t.isRTL;
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ fullName: '', phone: '', address: '' });

  const canSubmit = form.fullName.trim().length > 0 && form.phone.trim().length > 0 && form.address.trim().length > 0;

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await (supabase as any).from('orders').insert({
        project_id: projectId,
        product_name: productName,
        full_name: form.fullName.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
      });

      // Sync order to Google Sheets (fire and forget)
      supabase.functions.invoke('sync-order-sheets', {
        body: {
          project_id: projectId,
          product_name: productName,
          full_name: form.fullName.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
        },
      }).catch((err: any) => console.error('Sheets sync error:', err));

      setSubmitted(true);
    } catch (err) {
      console.error('Order submission error:', err);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div id="order-form" className="py-16 px-6 text-center" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="max-w-md mx-auto">
          <div
            className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center"
            style={{ background: styleSeed.hex + '20' }}
          >
            <Check className="w-8 h-8" style={{ color: styleSeed.hex }} />
          </div>
          <h3 className="text-2xl font-bold text-foreground mb-2">{t.orderForm.success}</h3>
          <p className="text-muted-foreground text-sm">{t.orderForm.successDesc}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      id="order-form"
      className="py-12 px-6"
      dir={isRTL ? 'rtl' : 'ltr'}
      style={{ background: `linear-gradient(180deg, transparent, ${styleSeed.hex}15)` }}
    >
      <div className="max-w-md mx-auto">
        <h3 className="text-xl font-bold text-foreground text-center mb-2">{t.orderForm.title}</h3>
        {price && currency && (
          <p className="text-center text-lg font-bold mb-6" style={{ color: styleSeed.hex }}>
            {price} {currency}
          </p>
        )}

        <div className="space-y-4">
          <input
            value={form.fullName}
            onChange={e => setForm(prev => ({ ...prev, fullName: e.target.value }))}
            placeholder={t.orderForm.fullName}
            className="w-full px-4 py-4 rounded-2xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 transition-all text-base touch-manipulation"
            style={{ ['--tw-ring-color' as any]: styleSeed.hex + '60' }}
            dir={isRTL ? 'rtl' : 'ltr'}
            autoComplete="name"
          />
          <input
            value={form.phone}
            onChange={e => setForm(prev => ({ ...prev, phone: e.target.value }))}
            placeholder={t.orderForm.phone}
            type="tel"
            inputMode="tel"
            className="w-full px-4 py-4 rounded-2xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 transition-all text-base touch-manipulation"
            style={{
              ['--tw-ring-color' as any]: styleSeed.hex + '60',
              textAlign: isRTL && !form.phone ? 'right' : 'left',
              direction: form.phone ? 'ltr' : (isRTL ? 'rtl' : 'ltr'),
            }}
            autoComplete="tel"
          />
          <textarea
            value={form.address}
            onChange={e => setForm(prev => ({ ...prev, address: e.target.value }))}
            placeholder={t.orderForm.address}
            rows={3}
            className="w-full px-4 py-4 rounded-2xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 transition-all resize-none text-base touch-manipulation"
            style={{ ['--tw-ring-color' as any]: styleSeed.hex + '60' }}
            dir={isRTL ? 'rtl' : 'ltr'}
            autoComplete="street-address"
          />
        </div>

        <button
          onClick={handleSubmit}
          disabled={!canSubmit || submitting}
          className="w-full mt-5 py-4 rounded-2xl text-base font-bold text-white transition-all active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-2 touch-manipulation"
          style={{ background: styleSeed.hex }}
        >
          {submitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            t.orderForm.submit
          )}
        </button>
      </div>
    </div>
  );
}
