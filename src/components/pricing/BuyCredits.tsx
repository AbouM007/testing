import { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Loader2, FolderKanban } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

const PROJECTS_PER_DOLLAR = 2;
const MIN_AMOUNT = 1;
const PRESETS = [5, 10, 25];

export function BuyCredits() {
  const { lang } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);

  const dollars = parseFloat(amount) || 0;
  const projects = Math.floor(dollars * PROJECTS_PER_DOLLAR);
  const isValid = dollars >= MIN_AMOUNT;

  const handleBuy = async () => {
    if (!user) {
      toast.error(lang === 'ar' ? 'يرجى تسجيل الدخول أولاً' : 'Please sign in first');
      return;
    }
    if (!isValid) return;

    setLoading(true);
    try {
      navigate(`/checkout/whop/credits?amount=${encodeURIComponent(dollars)}&projects=${encodeURIComponent(projects)}`);
    } finally {
      setLoading(false);
    }
  };

  const unitLabel = lang === 'ar' ? 'مشاريع' : 'projects';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6">
      {/* OR divider */}
      <div className="flex items-center gap-4 my-14">
        <div className="flex-1 h-px bg-border" />
        <span className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
          {lang === 'ar' ? 'أو' : 'OR'}
        </span>
        <div className="flex-1 h-px bg-border" />
      </div>

      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="max-w-xl mx-auto"
      >
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
          {/* Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 mb-3">
              <FolderKanban className="w-6 h-6 text-primary" />
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">
              {lang === 'ar' ? 'شراء مشاريع إضافية' : 'Buy Extra Projects'}
            </h2>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-sm mx-auto">
              {lang === 'ar' ? 'أضف مشاريع إضافية لرصيدك بدون اشتراك' : 'Add extra projects to your balance without a subscription'}
            </p>
          </div>

          {/* Presets */}
          <div className="flex items-center justify-center gap-2 mb-5">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                onClick={() => setAmount(String(preset))}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                  dollars === preset
                    ? 'bg-primary text-primary-foreground border-primary shadow-md scale-105'
                    : 'bg-muted/40 text-foreground border-border hover:border-primary/40 hover:bg-muted/70'
                }`}
              >
                ${preset}
              </button>
            ))}
          </div>

          {/* Input + quantity display */}
          <div className="flex items-center gap-3 mb-3">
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
            <div className="flex items-center gap-1.5 px-5 h-12 rounded-xl bg-primary/10 border border-primary/20 text-primary font-extrabold text-xl min-w-[110px] justify-center">
              <FolderKanban className="w-4 h-4" />
              {projects}
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground text-center mb-5">
            {lang === 'ar' ? `${PROJECTS_PER_DOLLAR} مشاريع لكل دولار` : `${PROJECTS_PER_DOLLAR} projects per $1`}
          </p>

          <Button
            onClick={handleBuy}
            disabled={!isValid || loading}
            className="w-full h-12 text-base font-semibold rounded-xl"
            size="lg"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <FolderKanban className="w-4 h-4 mr-2" />
            )}
            {loading
              ? (lang === 'ar' ? 'جاري المعالجة...' : 'Processing...')
              : isValid
                ? `${lang === 'ar' ? 'شراء' : 'Buy'} ${projects} ${unitLabel} — $${dollars.toFixed(2)}`
                : (lang === 'ar' ? 'أدخل المبلغ' : 'Enter amount')}
          </Button>
        </div>
      </motion.section>
    </div>
  );
}
