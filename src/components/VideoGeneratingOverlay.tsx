import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Film, Clapperboard, Sparkles, CheckCircle2, AlertTriangle, Video } from 'lucide-react';

const VIDEO_STEPS = [
  { icon: Sparkles, label: 'Crafting your script...', tip: 'Our AI is writing a compelling marketing narration', duration: 8000 },
  { icon: Mic, label: 'Generating voiceover...', tip: 'Converting your script to natural speech', duration: 12000 },
  { icon: Clapperboard, label: 'Composing scene frames...', tip: 'Building the visual storyboard shot by shot', duration: 15000 },
  { icon: Film, label: 'Rendering video...', tip: 'Bringing scenes to life with AI video generation', duration: 120000 },
  { icon: Video, label: 'Finalizing your ad...', tip: 'Applying final touches and encoding', duration: 20000 },
];

const TIPS = [
  '🎬 AI video ads can boost conversion rates by up to 80%',
  '📱 Vertical video gets 3x more engagement on mobile',
  '🗣️ Native dialect voiceovers increase trust by 60%',
  '⚡ UGC-style ads outperform polished ones by 4x',
  '🎯 Short-form video is the #1 ad format in 2026',
  '💡 Authentic product demos build more trust than reviews',
];

export function VideoGeneratingOverlay() {
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    let elapsed = 0;
    const totalDuration = VIDEO_STEPS.reduce((s, st) => s + st.duration, 0);
    const interval = setInterval(() => {
      elapsed += 200;
      setProgress(Math.min(95, (elapsed / totalDuration) * 100));
      let acc = 0;
      for (let i = 0; i < VIDEO_STEPS.length; i++) {
        acc += VIDEO_STEPS[i].duration;
        if (elapsed < acc) { setStepIndex(i); break; }
        if (i === VIDEO_STEPS.length - 1) setStepIndex(i);
      }
    }, 200);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setTipIndex(prev => (prev + 1) % TIPS.length), 6000);
    return () => clearInterval(interval);
  }, []);

  const currentStep = VIDEO_STEPS[stepIndex];
  const StepIcon = currentStep.icon;

  return (
    <div className="h-full flex flex-col items-center justify-center gap-8 p-8 text-center relative overflow-hidden">
      {/* Animated background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-primary/10" />
      <motion.div
        className="absolute inset-0 opacity-30"
        style={{ background: 'radial-gradient(circle at 50% 50%, hsl(var(--primary) / 0.15), transparent 70%)' }}
        animate={{ scale: [1, 1.2, 1], opacity: [0.2, 0.4, 0.2] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Main icon with pulse rings */}
      <div className="relative z-10">
        <motion.div
          className="w-24 h-24 rounded-3xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center backdrop-blur-sm"
          animate={{ rotate: [0, 2, -2, 0] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={stepIndex}
              initial={{ opacity: 0, scale: 0.5, rotate: -15 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.5, rotate: 15 }}
              transition={{ duration: 0.4 }}
            >
              <StepIcon className="w-10 h-10 text-primary" />
            </motion.div>
          </AnimatePresence>
        </motion.div>
        {[0, 0.7, 1.4].map((delay) => (
          <motion.div
            key={delay}
            className="absolute -inset-3 rounded-3xl border border-primary/10"
            animate={{ scale: [1, 1.3, 1], opacity: [0.3, 0, 0.3] }}
            transition={{ duration: 2.5, delay, repeat: Infinity }}
          />
        ))}
      </div>

      {/* Step label + tip */}
      <div className="space-y-2 z-10">
        <AnimatePresence mode="wait">
          <motion.h2
            key={stepIndex}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="text-xl font-bold text-foreground"
          >
            {currentStep.label}
          </motion.h2>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.p
            key={`tip-${stepIndex}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-sm text-muted-foreground max-w-sm"
          >
            {currentStep.tip}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Progress bar */}
      <div className="w-80 space-y-2 z-10">
        <div className="flex justify-between text-xs text-muted-foreground font-medium">
          <span>Step {stepIndex + 1} of {VIDEO_STEPS.length}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="w-full h-2.5 bg-muted/50 rounded-full overflow-hidden backdrop-blur-sm">
          <motion.div
            className="h-full rounded-full relative overflow-hidden"
            style={{ background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.7))' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5 }}
          >
            <motion.div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.4) 50%, transparent 100%)' }}
              animate={{ x: ['-100%', '200%'] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
            />
          </motion.div>
        </div>
      </div>

      {/* Step indicators */}
      <div className="flex items-center gap-2 z-10">
        {VIDEO_STEPS.map((step, i) => {
          const Icon = step.icon;
          const isDone = i < stepIndex;
          const isActive = i === stepIndex;
          return (
            <motion.div
              key={i}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-500
                ${isDone ? 'bg-primary/20 border border-primary/30' : isActive ? 'bg-primary/15 border border-primary/40 shadow-lg shadow-primary/10' : 'bg-muted/30 border border-border/50'}`}
              animate={isActive ? { scale: [1, 1.08, 1] } : {}}
              transition={{ duration: 2, repeat: Infinity }}
            >
              {isDone ? (
                <CheckCircle2 className="w-4 h-4 text-primary" />
              ) : (
                <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : 'text-muted-foreground/30'}`} />
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Fun tip carousel */}
      <div className="h-10 flex items-center z-10">
        <AnimatePresence mode="wait">
          <motion.p
            key={tipIndex}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.5 }}
            className="text-sm text-muted-foreground/70"
          >
            {TIPS[tipIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Warning */}
      <div className="flex items-center gap-2.5 px-5 py-3 rounded-xl bg-destructive/5 border border-destructive/10 z-10">
        <AlertTriangle className="w-4 h-4 text-destructive/70 shrink-0" />
        <p className="text-xs text-destructive/70 font-medium">Don't close this page — your video is being generated</p>
      </div>

      <p className="text-xs text-muted-foreground/40 z-10">Video generation typically takes 5–10 minutes</p>
    </div>
  );
}
