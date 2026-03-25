import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Film, Clapperboard, Sparkles, CheckCircle2, Video } from 'lucide-react';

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

/** Inline steps panel for left side during generation */
export function VideoGeneratingSteps() {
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

  return (
    <div className="space-y-6 p-8 lg:p-12">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
            <Video className="w-4 h-4 text-primary" />
          </div>
          <span className="text-sm font-medium text-primary">Generating Video Ad</span>
        </div>
        <h1 className="text-2xl font-black text-foreground tracking-tight mb-1">Your video is being created</h1>
        <p className="text-sm text-muted-foreground">This typically takes 5–10 minutes. Don't close this page.</p>
      </div>

      {/* Progress bar */}
      <div className="space-y-2">
        <div className="flex justify-between text-xs text-muted-foreground font-medium">
          <span>Step {stepIndex + 1} of {VIDEO_STEPS.length}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="w-full h-2.5 bg-muted/50 rounded-full overflow-hidden">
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

      {/* Step list */}
      <div className="space-y-3">
        {VIDEO_STEPS.map((step, i) => {
          const Icon = step.icon;
          const isDone = i < stepIndex;
          const isActive = i === stepIndex;
          return (
            <motion.div
              key={i}
              className={`flex items-start gap-3 p-3 rounded-xl border transition-all duration-500 ${
                isDone ? 'border-primary/20 bg-primary/5' :
                isActive ? 'border-primary/40 bg-primary/10 shadow-sm shadow-primary/5' :
                'border-border/50 bg-muted/20 opacity-50'
              }`}
              animate={isActive ? { scale: [1, 1.01, 1] } : {}}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                isDone ? 'bg-primary/20' : isActive ? 'bg-primary/20' : 'bg-muted/30'
              }`}>
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                ) : isActive ? (
                  <motion.div animate={{ rotate: 360 }} transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}>
                    <Icon className="w-4 h-4 text-primary" />
                  </motion.div>
                ) : (
                  <Icon className="w-4 h-4 text-muted-foreground/40" />
                )}
              </div>
              <div className="min-w-0">
                <p className={`text-sm font-medium ${isDone || isActive ? 'text-foreground' : 'text-muted-foreground/50'}`}>
                  {step.label}
                </p>
                {isActive && (
                  <motion.p
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="text-xs text-muted-foreground mt-0.5"
                  >
                    {step.tip}
                  </motion.p>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Fun tip */}
      <div className="pt-2">
        <AnimatePresence mode="wait">
          <motion.p
            key={tipIndex}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.4 }}
            className="text-sm text-muted-foreground/60 text-center"
          >
            {TIPS[tipIndex]}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Right-side video preview placeholder with loading animation */
export function VideoPreviewPanel({ isGenerating = false }: { isGenerating?: boolean }) {
  return (
    <div className="hidden lg:flex lg:w-1/2 flex-col bg-card overflow-hidden relative items-center justify-center">
      {/* Background subtle pattern */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.02] via-transparent to-primary/[0.04]" />

      <div className="relative z-10 flex flex-col items-center gap-6 p-8">
        {/* Phone mockup frame */}
        <div className="relative">
          {/* Phone bezel */}
          <div className="w-[220px] h-[400px] rounded-[2rem] border-[3px] border-border/60 bg-background/50 backdrop-blur-sm overflow-hidden relative shadow-2xl shadow-black/10">
            {/* Notch */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-20 h-5 bg-border/40 rounded-b-xl z-10" />

            {/* Video area */}
            <div className="w-full h-full bg-muted/30 flex items-center justify-center relative overflow-hidden">
              {isGenerating ? (
                <>
                  {/* Animated shimmer effect */}
                  <motion.div
                    className="absolute inset-0"
                    style={{
                      background: 'linear-gradient(135deg, transparent 30%, hsl(var(--primary) / 0.08) 50%, transparent 70%)',
                    }}
                    animate={{
                      backgroundPosition: ['200% 200%', '-200% -200%'],
                    }}
                    transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
                  />

                  {/* Pulsing play icon */}
                  <motion.div
                    className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center"
                    animate={{ scale: [1, 1.1, 1], opacity: [0.6, 1, 0.6] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  >
                    <Film className="w-7 h-7 text-primary/60" />
                  </motion.div>

                  {/* Scanning line */}
                  <motion.div
                    className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-primary/30 to-transparent"
                    animate={{ top: ['10%', '90%', '10%'] }}
                    transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                  />
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 text-center px-6">
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                    <Video className="w-6 h-6 text-primary/50" />
                  </div>
                  <p className="text-xs text-muted-foreground font-medium">Video Preview</p>
                  <p className="text-[10px] text-muted-foreground/60 leading-relaxed">
                    Your AI-generated video ad will appear here
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Glow effect behind phone when generating */}
          {isGenerating && (
            <motion.div
              className="absolute -inset-8 rounded-[3rem] -z-10"
              style={{ background: 'radial-gradient(circle, hsl(var(--primary) / 0.1), transparent 70%)' }}
              animate={{ opacity: [0.3, 0.6, 0.3], scale: [0.95, 1.05, 0.95] }}
              transition={{ duration: 3, repeat: Infinity }}
            />
          )}
        </div>

        {/* Status text below phone */}
        <div className="text-center space-y-1">
          {isGenerating ? (
            <>
              <motion.p
                className="text-sm font-medium text-foreground"
                animate={{ opacity: [0.7, 1, 0.7] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                Rendering your video...
              </motion.p>
              <p className="text-xs text-muted-foreground">9:16 vertical • AI-powered</p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-foreground/60">No video yet</p>
              <p className="text-xs text-muted-foreground/50">Fill in the details and generate</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
