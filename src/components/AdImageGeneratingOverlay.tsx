import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Palette, Sparkles, ImageIcon, CheckCircle2, AlertTriangle, Wand2 } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

type AdPipelineStage = 'analyzing' | 'composing' | 'rendering' | 'enhancing';

export function AdImageGeneratingOverlay() {
  const { t } = useLanguage();

  const PIPELINE_STEPS = [
    { id: 'analyzing' as const, icon: Sparkles, label: t('adOverlay.analyzing'), sublabel: t('adOverlay.analyzingSub') },
    { id: 'composing' as const, icon: Palette, label: t('adOverlay.composing'), sublabel: t('adOverlay.composingSub') },
    { id: 'rendering' as const, icon: ImageIcon, label: t('adOverlay.rendering'), sublabel: t('adOverlay.renderingSub') },
    { id: 'enhancing' as const, icon: Wand2, label: t('adOverlay.enhancing'), sublabel: t('adOverlay.enhancingSub') },
  ];

  const TIPS = [
    t('adOverlay.tip1'), t('adOverlay.tip2'), t('adOverlay.tip3'),
    t('adOverlay.tip4'), t('adOverlay.tip5'), t('adOverlay.tip6'),
  ];

  const [elapsedMs, setElapsedMs] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setElapsedMs(p => p + 100), 100);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setTipIndex(p => (p + 1) % TIPS.length), 4500);
    return () => clearInterval(interval);
  }, []);

  const stage: AdPipelineStage = useMemo(() => {
    if (elapsedMs < 6000) return 'analyzing';
    if (elapsedMs < 14000) return 'composing';
    if (elapsedMs < 28000) return 'rendering';
    return 'enhancing';
  }, [elapsedMs]);

  const progress = useMemo(() => {
    if (elapsedMs < 6000) return Math.min(15, (elapsedMs / 6000) * 15);
    if (elapsedMs < 14000) return 15 + Math.min(25, ((elapsedMs - 6000) / 8000) * 25);
    if (elapsedMs < 28000) {
      const renderElapsed = elapsedMs - 14000;
      const dur = 14000;
      const t = Math.min(1, renderElapsed / dur);
      const eased = 1 - Math.pow(1 - t, 2);
      return 40 + eased * 40;
    }
    const enhanceElapsed = elapsedMs - 28000;
    const enhanceDur = 15000;
    const t2 = Math.min(1, enhanceElapsed / enhanceDur);
    return 80 + t2 * 14;
  }, [elapsedMs]);

  return (
    <div className="h-full flex flex-col items-center justify-center gap-6 p-8 text-center relative overflow-hidden">
      {/* Floating particles */}
      {Array.from({ length: 15 }).map((_, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-primary/10"
          style={{ width: Math.random() * 6 + 2, height: Math.random() * 6 + 2, left: `${Math.random() * 100}%`, top: `${Math.random() * 100}%` }}
          animate={{ y: [0, -35, 0], opacity: [0, 0.5, 0] }}
          transition={{ duration: Math.random() * 4 + 3, delay: Math.random() * 2, repeat: Infinity }}
        />
      ))}

      {/* Ad Image badge */}
      <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20">
        <span className="text-lg">🖼️</span>
        <span className="text-sm font-bold text-primary">{t('adOverlay.badge')}</span>
        <span className="text-xs text-primary/60">4K</span>
      </motion.div>

      {/* Animated center icon */}
      <div className="relative">
        <motion.div
          className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center"
          animate={{ borderColor: ['hsl(var(--primary) / 0.2)', 'hsl(var(--primary) / 0.5)', 'hsl(var(--primary) / 0.2)'] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <AnimatePresence mode="wait">
            <motion.div key={stage} initial={{ opacity: 0, scale: 0.5, rotate: -15 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.5, rotate: 15 }} transition={{ duration: 0.3 }}>
              {stage === 'analyzing' && <Sparkles className="w-8 h-8 text-primary" />}
              {stage === 'composing' && <Palette className="w-8 h-8 text-primary" />}
              {stage === 'rendering' && <ImageIcon className="w-8 h-8 text-primary" />}
              {stage === 'enhancing' && <Wand2 className="w-8 h-8 text-primary" />}
            </motion.div>
          </AnimatePresence>
        </motion.div>
        {[0, 0.6, 1.2].map((delay) => (
          <motion.div key={delay} className="absolute -inset-3 rounded-2xl border border-primary/10" animate={{ scale: [1, 1.15, 1], opacity: [0.3, 0, 0.3] }} transition={{ duration: 2.5, delay, repeat: Infinity }} />
        ))}
      </div>

      {/* Stage label + sublabel */}
      <div className="space-y-1">
        <AnimatePresence mode="wait">
          <motion.h3 key={stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="text-lg font-bold text-foreground">
            {PIPELINE_STEPS.find(s => s.id === stage)?.label}
          </motion.h3>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.p key={`sub-${stage}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-xs text-muted-foreground max-w-sm">
            {PIPELINE_STEPS.find(s => s.id === stage)?.sublabel}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Pipeline step icons */}
      <div className="flex items-center gap-1.5">
        {PIPELINE_STEPS.map((step, i) => {
          const Icon = step.icon;
          const currentIdx = PIPELINE_STEPS.findIndex(s => s.id === stage);
          const isActive = i === currentIdx;
          const isDone = i < currentIdx;
          return (
            <div key={step.id} className="flex items-center gap-1.5">
              <motion.div
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-300 ${
                  isDone ? 'bg-emerald-500/20 border border-emerald-500/30'
                    : isActive ? 'bg-primary/15 border border-primary/30 shadow-sm shadow-primary/10'
                    : 'bg-muted/30 border border-border/50'
                }`}
                animate={isActive ? { scale: [1, 1.05, 1] } : {}}
                transition={{ duration: 2, repeat: Infinity }}
              >
                {isDone ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : 'text-muted-foreground/30'}`} />}
              </motion.div>
              {i < PIPELINE_STEPS.length - 1 && <div className={`w-6 h-0.5 rounded-full transition-colors ${isDone ? 'bg-emerald-500/40' : 'bg-border/30'}`} />}
            </div>
          );
        })}
      </div>

      {/* Progress bar */}
      <div className="w-80 space-y-2">
        <div className="flex justify-between text-[10px] text-muted-foreground font-medium">
          <span>{PIPELINE_STEPS.find(s => s.id === stage)?.label}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="w-full h-2.5 bg-muted/50 rounded-full overflow-hidden border border-border/30">
          <motion.div className="h-full rounded-full relative overflow-hidden" style={{ background: 'hsl(var(--primary))' }} animate={{ width: `${progress}%` }} transition={{ duration: 0.5, ease: 'easeOut' }}>
            <motion.div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.25) 50%, transparent 100%)' }} animate={{ x: ['-100%', '200%'] }} transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }} />
          </motion.div>
        </div>
      </div>

      {/* Rotating tips */}
      <div className="h-6 flex items-center">
        <AnimatePresence mode="wait">
          <motion.p key={tipIndex} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }} className="text-xs text-muted-foreground/60 max-w-sm">
            {TIPS[tipIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Warning */}
      <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-destructive/5 border border-destructive/10">
        <AlertTriangle className="w-3.5 h-3.5 text-destructive/60 shrink-0" />
        <p className="text-[11px] text-destructive/60 font-medium">{t('adOverlay.dontClose')}</p>
      </div>
    </div>
  );
}
