import { useState } from 'react';
import { motion } from 'framer-motion';
import { Coins, AlertTriangle, Loader2, Zap } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const CREDITS_PER_DOLLAR = 4;
const MIN_AMOUNT = 1.25; // minimum 5 credits
const MIN_CREDITS_FOR_LP = 5;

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
      toast.error('Please sign in to buy credits');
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
        window.location.href = res.data.url;
      } else {
        throw new Error('No checkout URL received');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to create checkout');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
      className="max-w-lg mx-auto px-4 sm:px-6 mt-16"
    >
      <div className="relative rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm overflow-hidden">
        {/* Subtle glow */}
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-lg bg-primary/10">
            <Coins className="w-5 h-5 text-primary" />
          </div>
          <h3 className="text-lg font-bold text-foreground">
            {t('buyCredits.title')}
          </h3>
        </div>
        <p className="text-sm text-muted-foreground mb-6">
          {t('buyCredits.subtitle')}
        </p>

        <div className="space-y-4">
          {/* Input row */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">$</span>
              <Input
                type="number"
                min="1"
                step="0.25"
                placeholder="5.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-7 text-lg font-semibold h-12"
              />
            </div>
            <div className="flex items-center gap-1.5 px-4 h-12 rounded-lg bg-muted text-foreground font-bold text-lg min-w-[100px] justify-center">
              <Zap className="w-4 h-4 text-primary" />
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
    </motion.div>
  );
}
