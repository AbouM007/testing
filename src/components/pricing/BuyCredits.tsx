import { useState } from 'react';
import { motion } from 'framer-motion';
import { Coins, AlertTriangle, Loader2, Zap, CreditCard } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const CREDITS_PER_DOLLAR = 4;
const MIN_AMOUNT = 1.25;
const MIN_CREDITS_FOR_LP = 5;
const PRESETS = [5, 10, 25];

export function BuyCredits() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);

  const dollars = parseFloat(amount) || 0;
  const credits = Math.floor(dollars * CREDITS_PER_DOLLAR);
  const isValid = dollars >= MIN_AMOUNT;
  const isBelowLP = credits > 0 && credits < MIN_CREDITS_FOR_LP;

  const handleBuy = async () => {
    if (!user) {
      toast.error(t('buyCredits.signInRequired'));
      return;
    }
    if (!isValid) return;

    setLoading(true);
    try {
      const res = await supabase.functions.invoke('create-credit-checkout', {
        body: { amount: dollars },
      });
      if (res.error) throw new Error(res.error.message);
      if (res.data?.url) {
        const checkoutWindow = window.open(res.data.url, '_blank', 'noopener,noreferrer');
        if (!checkoutWindow) {
          window.location.assign(res.data.url);
        }
      } else {
        throw new Error('No checkout URL received');
      }
    } catch (err: any) {
      toast.error(err?.message || err?.details || 'Failed to create checkout');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
      className="max-w-2xl mx-auto px-4 sm:px-6 mt-20 mb-4"
    >
      {/* Section title */}
      <div className="text-center mb-6">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">
          <CreditCard className="w-3.5 h-3.5" />
          {t('buyCredits.badge')}
        </span>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
          {t('buyCredits.title')}
        </h2>
        <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
          {t('buyCredits.subtitle')}
        </p>
      </div>

      <div className="relative rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm overflow-hidden">
        {/* Subtle glow */}
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-32 h-32 bg-accent/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative space-y-5">
          {/* Preset buttons */}
          <div className="flex items-center justify-center gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                onClick={() => setAmount(String(preset))}
                className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-all ${
                  dollars === preset
                    ? 'bg-primary text-primary-foreground border-primary shadow-md'
                    : 'bg-muted/50 text-foreground border-border hover:border-primary/50 hover:bg-muted'
                }`}
              >
                ${preset}
              </button>
            ))}
          </div>

          {/* Custom amount input */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-lg">$</span>
              <Input
                type="number"
                min="1"
                step="0.25"
                placeholder="5.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-8 text-lg font-semibold h-12"
              />
            </div>
            <div className="flex items-center gap-1.5 px-5 h-12 rounded-xl bg-primary/10 text-primary font-bold text-xl min-w-[110px] justify-center">
              <Zap className="w-4 h-4" />
              {credits}
            </div>
          </div>

          {/* Rate info */}
          <p className="text-xs text-muted-foreground text-center">
            {t('buyCredits.rate')}
          </p>

          {/* Warning: not enough for LP */}
          {isBelowLP && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="flex items-center gap-2 rounded-lg bg-destructive/10 border border-destructive/20 p-3"
            >
              <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />
              <span className="text-xs text-destructive">
                {t('buyCredits.notEnough')}
              </span>
            </motion.div>
          )}

          {/* Buy button */}
          <Button
            onClick={handleBuy}
            disabled={!isValid || loading}
            className="w-full h-12 text-base font-semibold"
            size="lg"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <Coins className="w-4 h-4 mr-2" />
            )}
            {loading
              ? t('buyCredits.processing')
              : isValid
                ? `${t('buyCredits.buy')} ${credits} ${t('buyCredits.creditsFor')} $${dollars.toFixed(2)}`
                : t('buyCredits.enterAmount')}
          </Button>
        </div>
      </div>
    </motion.section>
  );
}
