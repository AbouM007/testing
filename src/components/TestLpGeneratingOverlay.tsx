import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Image, CheckCircle2, FileText, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

type PipelineStage = 'copy' | 'qa' | 'images' | 'done';

interface TestLpGeneratingOverlayProps {
  lpType: string;
  completedBlocks: number;
  totalBlocks: number;
  generatedThumbnails?: string[];
}

export function TestLpGeneratingOverlay({ lpType }: TestLpGeneratingOverlayProps) {
  const { t } = useLanguage();

  const LP_CONFIG: Record<string, { label: string; icon: string; description: string }> = {
    simple: { label: t('testLp.simple'), icon: '⚡', description: t('testLp.simpleDesc') },
    detailed: { label: t('testLp.detailed'), icon: '📋', description: t('testLp.detailedDesc') },
    advanced: { label: t('testLp.advanced'), icon: '🚀', description: t('testLp.advancedDesc') },
  };

  const PIPELINE_STEPS = [
    { id: 'copy' as const, icon: FileText, label: t('testLp.writingCopy'), sublabel: t('testLp.writingCopySub') },
    { id: 'qa' as const, icon: ShieldCheck, label: t('testLp.qualityCheck'), sublabel: t('testLp.qualityCheckSub') },
    { id: 'images' as const, icon: Image, label: t('testLp.generatingImages'), sublabel: t('testLp.generatingImagesSub') },
    { id: 'done' as const, icon: CheckCircle2, label: t('testLp.finalizing'), sublabel: t('testLp.finalizingSub') },
  ];

  const config = LP_CONFIG[lpType] || LP_CONFIG.simple;
  const [elapsedMs, setElapsedMs] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  const TIPS = [
    t('testLp.tip1'), t('testLp.tip2'), t('testLp.tip3'),
    t('testLp.tip4'), t('testLp.tip5'), t('testLp.tip6'),
  ];

  useEffect(() => {
    const interval = setInterval(() => setElapsedMs(p => p + 100), 100);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setTipIndex(p => (p + 1) % TIPS.length), 4000);
    return () => clearInterval(interval);
  }, []);

  const stage: PipelineStage = useMemo(() => {
    if (elapsedMs < 12000) return 'copy';
    if (elapsedMs < 20000) return 'qa';
    return 'images';
  }, [elapsedMs]);

  const progress = useMemo(() => {
    if (elapsedMs < 12000) return Math.min(15, (elapsedMs / 12000) * 15);
    if (elapsedMs < 20000) return 15 + Math.min(13, ((elapsedMs - 12000) / 8000) * 13);
    const imageElapsed = elapsedMs - 20000;
    const imageDuration = 70000;
    const t = Math.min(1, imageElapsed / imageDuration);
    const eased = 1 - Math.pow(1 - t, 2.5);
    return 28 + eased * 64;
  }, [elapsedMs]);

  return (
    <div className="h-full flex flex-col items-center justify-center gap-6 p-8 text-center relative overflow-hidden">
      {Array.from({ length: 15 }).map((_, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-primary/10"
          style={{ width: Math.random() * 6 + 2, height: Math.random() * 6 + 2, left: `${Math.random() * 100}%`, top: `${Math.random() * 100}%` }}
          animate={{ y: [0, -40, 0], opacity: [0, 0.5, 0] }}
          transition={{ duration: Math.random() * 4 + 3, delay: Math.random() * 2, repeat: Infinity }}
        />
      ))}

      <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20">
        <span className="text-lg">{config.icon}</span>
        <span className="text-sm font-bold text-primary">{config.label} LP</span>
        <span className="text-xs text-primary/60">{config.description}</span>
      </motion.div>

      <div className="relative">
        <motion.div
          className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center"
          animate={{ borderColor: ['hsl(var(--primary) / 0.2)', 'hsl(var(--primary) / 0.5)', 'hsl(var(--primary) / 0.2)'] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <AnimatePresence mode="wait">
            <motion.div key={stage} initial={{ opacity: 0, scale: 0.5, rotate: -15 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.5, rotate: 15 }} transition={{ duration: 0.3 }}>
              {stage === 'copy' && <FileText className="w-8 h-8 text-primary" />}
              {stage === 'qa' && <ShieldCheck className="w-8 h-8 text-primary" />}
              {stage === 'images' && <Image className="w-8 h-8 text-primary" />}
            </motion.div>
          </AnimatePresence>
        </motion.div>
        {[0, 0.6, 1.2].map((delay) => (
          <motion.div key={delay} className="absolute -inset-3 rounded-2xl border border-primary/10" animate={{ scale: [1, 1.15, 1], opacity: [0.3, 0, 0.3] }} transition={{ duration: 2.5, delay, repeat: Infinity }} />
        ))}
      </div>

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

      <div className="h-6 flex items-center">
        <AnimatePresence mode="wait">
          <motion.p key={tipIndex} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }} className="text-xs text-muted-foreground/60 max-w-sm">
            {TIPS[tipIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-destructive/5 border border-destructive/10">
        <AlertTriangle className="w-3.5 h-3.5 text-destructive/60 shrink-0" />
        <p className="text-[11px] text-destructive/60 font-medium">{t('testLp.dontClose')}</p>
      </div>
    </div>
  );
}
