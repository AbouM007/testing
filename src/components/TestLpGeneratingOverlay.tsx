import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Wand2, Image, CheckCircle2, Loader2, Sparkles, FileText, ShieldCheck, AlertTriangle, Layers } from 'lucide-react';

type PipelineStage = 'copy' | 'qa' | 'images' | 'done';

interface TestLpGeneratingOverlayProps {
  lpType: string;
  completedBlocks: number;
  totalBlocks: number;
  generatedThumbnails?: string[];
}

const LP_CONFIG: Record<string, { label: string; icon: string; blocks: number; description: string }> = {
  simple: { label: 'Simple', icon: '⚡', blocks: 1, description: '1 high-density block' },
  detailed: { label: 'Detailed', icon: '📋', blocks: 2, description: '2 blocks (Hero + Body)' },
  advanced: { label: 'Advanced', icon: '🚀', blocks: 5, description: '5-block sales funnel' },
};

const PIPELINE_STEPS = [
  { id: 'copy' as const, icon: FileText, label: 'Writing Copy', sublabel: 'AI is crafting persuasive sales copy in your chosen dialect…' },
  { id: 'qa' as const, icon: ShieldCheck, label: 'Quality Check', sublabel: 'Validating language, dialect consistency & color rules…' },
  { id: 'images' as const, icon: Image, label: 'Generating Images', sublabel: 'Rendering 4K cinematic blocks with Nano Banana 2…' },
  { id: 'done' as const, icon: CheckCircle2, label: 'Finalizing', sublabel: 'Assembling your landing page…' },
];

export function TestLpGeneratingOverlay({ lpType, completedBlocks, totalBlocks, generatedThumbnails = [] }: TestLpGeneratingOverlayProps) {
  const config = LP_CONFIG[lpType] || LP_CONFIG.simple;
  const [elapsedMs, setElapsedMs] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  const TIPS = [
    '🎨 Each block is rendered at 4K resolution for maximum quality',
    '🌍 Copy is written in your exact dialect — not generic translations',
    '✨ Dark luxury aesthetic with glassmorphism & volumetric lighting',
    '📱 Optimized for mobile-first viewing experience',
    '🎯 10-15+ product shots per block for maximum density',
    '⚡ All blocks generate in parallel for speed',
  ];

  useEffect(() => {
    const interval = setInterval(() => setElapsedMs(p => p + 100), 100);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setTipIndex(p => (p + 1) % TIPS.length), 4000);
    return () => clearInterval(interval);
  }, []);

  // Determine current pipeline stage based on elapsed time and completed blocks
  const stage: PipelineStage = useMemo(() => {
    if (completedBlocks >= totalBlocks && totalBlocks > 0) return 'done';
    if (completedBlocks > 0) return 'images';
    if (elapsedMs < 8000) return 'copy';
    if (elapsedMs < 14000) return 'qa';
    return 'images';
  }, [elapsedMs, completedBlocks, totalBlocks]);

  const elapsed = Math.floor(elapsedMs / 1000);
  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;
  const timeStr = minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;

  // Progress: copy=10%, qa=20%, images=20%+60%*(completed/total), done=100%
  const progress = useMemo(() => {
    if (stage === 'done') return 100;
    if (stage === 'copy') return Math.min(10, (elapsedMs / 8000) * 10);
    if (stage === 'qa') return 10 + Math.min(10, ((elapsedMs - 8000) / 6000) * 10);
    // images stage
    const baseImageProgress = totalBlocks > 0 ? (completedBlocks / totalBlocks) * 60 : 0;
    return 20 + baseImageProgress;
  }, [stage, elapsedMs, completedBlocks, totalBlocks]);

  return (
    <div className="h-full flex flex-col items-center justify-center gap-6 p-8 text-center relative overflow-hidden">
      {/* Ambient background particles */}
      {Array.from({ length: 15 }).map((_, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-primary/10"
          style={{
            width: Math.random() * 6 + 2,
            height: Math.random() * 6 + 2,
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
          }}
          animate={{ y: [0, -40, 0], opacity: [0, 0.5, 0] }}
          transition={{ duration: Math.random() * 4 + 3, delay: Math.random() * 2, repeat: Infinity }}
        />
      ))}

      {/* Test LP badge */}
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/10 border border-amber-500/20"
      >
        <span className="text-lg">{config.icon}</span>
        <span className="text-sm font-bold text-amber-400">🧪 Test LP — {config.label}</span>
        <span className="text-xs text-amber-400/70">{config.description}</span>
      </motion.div>

      {/* Main icon with pulse */}
      <div className="relative">
        <motion.div
          className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center"
          animate={{ borderColor: ['hsl(var(--primary) / 0.2)', 'hsl(var(--primary) / 0.5)', 'hsl(var(--primary) / 0.2)'] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={stage}
              initial={{ opacity: 0, scale: 0.5, rotate: -15 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.5, rotate: 15 }}
              transition={{ duration: 0.3 }}
            >
              {stage === 'copy' && <FileText className="w-8 h-8 text-primary" />}
              {stage === 'qa' && <ShieldCheck className="w-8 h-8 text-primary" />}
              {stage === 'images' && <Image className="w-8 h-8 text-primary" />}
              {stage === 'done' && <CheckCircle2 className="w-8 h-8 text-emerald-400" />}
            </motion.div>
          </AnimatePresence>
        </motion.div>
        {[0, 0.6, 1.2].map((delay) => (
          <motion.div
            key={delay}
            className="absolute -inset-3 rounded-2xl border border-primary/10"
            animate={{ scale: [1, 1.15, 1], opacity: [0.3, 0, 0.3] }}
            transition={{ duration: 2.5, delay, repeat: Infinity }}
          />
        ))}
      </div>

      {/* Stage label */}
      <div className="space-y-1">
        <AnimatePresence mode="wait">
          <motion.h3
            key={stage}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="text-lg font-bold text-foreground"
          >
            {PIPELINE_STEPS.find(s => s.id === stage)?.label}
          </motion.h3>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.p
            key={`sub-${stage}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-xs text-muted-foreground max-w-sm"
          >
            {PIPELINE_STEPS.find(s => s.id === stage)?.sublabel}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Pipeline steps indicator */}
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
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : 'text-muted-foreground/30'}`} />
                )}
              </motion.div>
              {i < PIPELINE_STEPS.length - 1 && (
                <div className={`w-6 h-0.5 rounded-full transition-colors ${isDone ? 'bg-emerald-500/40' : 'bg-border/30'}`} />
              )}
            </div>
          );
        })}
      </div>

      {/* Block progress (during image generation) */}
      {stage === 'images' && totalBlocks > 1 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3"
        >
          {Array.from({ length: totalBlocks }).map((_, i) => {
            const isDone = i < completedBlocks;
            const isActive = i === completedBlocks;
            const thumb = generatedThumbnails[i];
            return (
              <motion.div
                key={i}
                className={`relative w-12 h-12 rounded-lg overflow-hidden border-2 transition-all ${
                  isDone ? 'border-emerald-500/50 shadow-sm shadow-emerald-500/10'
                    : isActive ? 'border-primary/50 shadow-sm shadow-primary/10'
                    : 'border-border/30 bg-muted/20'
                }`}
                animate={isActive ? { borderColor: ['hsl(var(--primary) / 0.3)', 'hsl(var(--primary) / 0.7)', 'hsl(var(--primary) / 0.3)'] } : {}}
                transition={{ duration: 1.5, repeat: Infinity }}
              >
                {thumb ? (
                  <img src={thumb} alt={`Block ${i + 1}`} className="w-full h-full object-cover" />
                ) : isActive ? (
                  <div className="w-full h-full flex items-center justify-center bg-primary/5">
                    <Loader2 className="w-4 h-4 text-primary animate-spin" />
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Layers className="w-4 h-4 text-muted-foreground/20" />
                  </div>
                )}
                {isDone && (
                  <div className="absolute inset-0 flex items-center justify-center bg-emerald-500/10">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  </div>
                )}
                <span className="absolute bottom-0 inset-x-0 text-[8px] font-bold text-center bg-black/50 text-white py-0.5">
                  {i + 1}
                </span>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* Progress bar */}
      <div className="w-80 space-y-2">
        <div className="flex justify-between text-[10px] text-muted-foreground font-medium">
          <span>
            {stage === 'images' && totalBlocks > 0
              ? `Block ${Math.min(completedBlocks + 1, totalBlocks)}/${totalBlocks}`
              : stage === 'done' ? 'Complete!' : PIPELINE_STEPS.find(s => s.id === stage)?.label}
          </span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="w-full h-2.5 bg-muted/50 rounded-full overflow-hidden border border-border/30">
          <motion.div
            className="h-full rounded-full relative overflow-hidden"
            style={{
              background: stage === 'done'
                ? 'hsl(142 76% 36%)'
                : 'hsl(var(--primary))',
            }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <motion.div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.25) 50%, transparent 100%)' }}
              animate={{ x: ['-100%', '200%'] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
            />
          </motion.div>
        </div>
      </div>

      {/* Fun tips */}
      <div className="h-6 flex items-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={tipIndex}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.3 }}
            className="text-xs text-muted-foreground/60 max-w-sm"
          >
            {TIPS[tipIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Timer + Warning */}
      <div className="flex flex-col items-center gap-3">
        <span className="text-xs font-mono text-muted-foreground/50">⏱ {timeStr}</span>
        <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-destructive/5 border border-destructive/10">
          <AlertTriangle className="w-3.5 h-3.5 text-destructive/60 shrink-0" />
          <p className="text-[11px] text-destructive/60 font-medium">Don't close this page while generating</p>
        </div>
      </div>
    </div>
  );
}
