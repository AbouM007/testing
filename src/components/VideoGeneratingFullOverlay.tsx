import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Mic, Clapperboard, Film, Video, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

type VideoPipelineStage = 'script' | 'voiceover' | 'scenes' | 'render' | 'finalize';

export function VideoGeneratingFullOverlay() {
  const { t } = useLanguage();

  const PIPELINE_STEPS = [
    { id: 'script' as const, icon: Sparkles, label: t('video.craftingScript'), sublabel: t('video.craftingScriptTip') },
    { id: 'voiceover' as const, icon: Mic, label: t('video.generatingVoiceover'), sublabel: t('video.generatingVoiceoverTip') },
    { id: 'scenes' as const, icon: Clapperboard, label: t('video.composingScenes'), sublabel: t('video.composingScenesTip') },
    { id: 'render' as const, icon: Film, label: t('video.renderingVideo'), sublabel: t('video.renderingVideoTip') },
    { id: 'finalize' as const, icon: Video, label: t('video.finalizingAd'), sublabel: t('video.finalizingAdTip') },
  ];

  const TIPS = [
    t('video.tip1'), t('video.tip2'), t('video.tip3'),
    t('video.tip4'), t('video.tip5'), t('video.tip6'),
  ];

  const [elapsedMs, setElapsedMs] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setElapsedMs(p => p + 100), 100);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setTipIndex(p => (p + 1) % TIPS.length), 5000);
    return () => clearInterval(interval);
  }, []);

  const stage: VideoPipelineStage = useMemo(() => {
    if (elapsedMs < 8000) return 'script';
    if (elapsedMs < 20000) return 'voiceover';
    if (elapsedMs < 35000) return 'scenes';
    if (elapsedMs < 155000) return 'render';
    return 'finalize';
  }, [elapsedMs]);

  const progress = useMemo(() => {
    if (elapsedMs < 8000) return Math.min(8, (elapsedMs / 8000) * 8);
    if (elapsedMs < 20000) return 8 + Math.min(10, ((elapsedMs - 8000) / 12000) * 10);
    if (elapsedMs < 35000) return 18 + Math.min(12, ((elapsedMs - 20000) / 15000) * 12);
    if (elapsedMs < 155000) {
      const renderElapsed = elapsedMs - 35000;
      const renderDuration = 120000;
      const t = Math.min(1, renderElapsed / renderDuration);
      const eased = 1 - Math.pow(1 - t, 2.5);
      return 30 + eased * 58;
    }
    const finalElapsed = elapsedMs - 155000;
    return 88 + Math.min(7, (finalElapsed / 20000) * 7);
  }, [elapsedMs]);

  return (
    <div className="h-full flex flex-col items-center justify-center gap-6 p-8 text-center relative overflow-hidden">
      {/* Floating particles */}
      {Array.from({ length: 18 }).map((_, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-primary/10"
          style={{ width: Math.random() * 6 + 2, height: Math.random() * 6 + 2, left: `${Math.random() * 100}%`, top: `${Math.random() * 100}%` }}
          animate={{ y: [0, -40, 0], opacity: [0, 0.5, 0] }}
          transition={{ duration: Math.random() * 4 + 3, delay: Math.random() * 2, repeat: Infinity }}
        />
      ))}

      {/* Video Ad badge */}
      <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20">
        <span className="text-lg">🎬</span>
        <span className="text-sm font-bold text-primary">{t('video.generatingVideoAd')}</span>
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
              {stage === 'script' && <Sparkles className="w-8 h-8 text-primary" />}
              {stage === 'voiceover' && <Mic className="w-8 h-8 text-primary" />}
              {stage === 'scenes' && <Clapperboard className="w-8 h-8 text-primary" />}
              {stage === 'render' && <Film className="w-8 h-8 text-primary" />}
              {stage === 'finalize' && <Video className="w-8 h-8 text-primary" />}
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
        <p className="text-[11px] text-destructive/60 font-medium">{t('video.dontClose')}</p>
      </div>
    </div>
  );
}
