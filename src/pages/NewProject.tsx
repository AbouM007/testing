import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Loader2, AlertTriangle, Wand2, Image, Save, CreditCard } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { IntakeForm } from '@/components/IntakeForm';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { AuthModal } from '@/components/AuthModal';
import { IntakeFormData, LP_TYPES } from '@/types/project';
import { generateStyleSeed, generateMockSections } from '@/lib/mock-data';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';

const GENERATION_STEPS = [
  { icon: Wand2, label: 'Analyzing your product…', tip: 'We scan your product details to understand key selling points', duration: 4000 },
  { icon: Wand2, label: 'Crafting persuasive copy…', tip: 'Writing headlines, features, and CTAs tailored to your audience', duration: 6000 },
  { icon: Image, label: 'Generating landing page images…', tip: 'Creating 10 high-quality visual blocks with AI', duration: 12000 },
  { icon: Image, label: 'Rendering high-quality visuals…', tip: 'Polishing colors, typography, and layout for each section', duration: 8000 },
  { icon: Save, label: 'Finalizing your landing page…', tip: 'Assembling everything into your ready-to-publish page', duration: 5000 },
];

const FUN_FACTS = [
  '💡 Did you know? Pages with strong CTAs convert 3x better.',
  '🚀 Your page will be mobile-optimized automatically.',
  '🎨 AI designs each block to match your brand color.',
  '📈 Great landing pages can boost sales by up to 300%.',
  '⚡ You can edit any section after generation with AI.',
  '🌍 Your page supports RTL languages like Arabic.',
  '🔥 Most users publish within 2 minutes of generating.',
];

function GeneratingOverlay() {
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [factIndex, setFactIndex] = useState(0);
  const [particles] = useState(() =>
    Array.from({ length: 20 }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 4 + 2,
      delay: Math.random() * 3,
      duration: Math.random() * 3 + 2,
    }))
  );

  useEffect(() => {
    let elapsed = 0;
    const totalDuration = GENERATION_STEPS.reduce((s, st) => s + st.duration, 0);
    const interval = setInterval(() => {
      elapsed += 100;
      setProgress(Math.min(92, (elapsed / totalDuration) * 100));
      let acc = 0;
      for (let i = 0; i < GENERATION_STEPS.length; i++) {
        acc += GENERATION_STEPS[i].duration;
        if (elapsed < acc) { setStepIndex(i); break; }
        if (i === GENERATION_STEPS.length - 1) setStepIndex(i);
      }
    }, 100);
    return () => clearInterval(interval);
  }, []);

  // Rotate fun facts
  useEffect(() => {
    const interval = setInterval(() => {
      setFactIndex(prev => (prev + 1) % FUN_FACTS.length);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const currentStep = GENERATION_STEPS[stepIndex];
  const StepIcon = currentStep.icon;

  return (
    <div className="h-full flex flex-col items-center justify-center gap-5 p-8 text-center relative overflow-hidden">
      {/* Floating particles */}
      {particles.map(p => (
        <motion.div
          key={p.id}
          className="absolute rounded-full bg-primary/20"
          style={{ width: p.size, height: p.size, left: `${p.x}%`, top: `${p.y}%` }}
          animate={{
            y: [0, -30, 0],
            opacity: [0, 0.6, 0],
            scale: [0.5, 1, 0.5],
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      ))}

      {/* Animated icon with pulsing rings */}
      <div className="relative">
        <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={stepIndex}
              initial={{ opacity: 0, scale: 0.5, rotate: -20 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.5, rotate: 20 }}
              transition={{ duration: 0.3 }}
            >
              <StepIcon className="w-8 h-8 text-primary" />
            </motion.div>
          </AnimatePresence>
        </div>
        {/* Multiple pulsing rings */}
        {[0, 0.5, 1].map((delay) => (
          <motion.div
            key={delay}
            className="absolute -inset-2 rounded-2xl border-2 border-primary/15"
            animate={{ scale: [1, 1.2, 1], opacity: [0.4, 0, 0.4] }}
            transition={{ duration: 2, delay, repeat: Infinity }}
          />
        ))}
      </div>

      {/* Step label */}
      <div className="space-y-1.5">
        <AnimatePresence mode="wait">
          <motion.p
            key={stepIndex}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="text-base font-semibold text-foreground"
          >
            {currentStep.label}
          </motion.p>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.p
            key={`tip-${stepIndex}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-xs text-muted-foreground max-w-xs"
          >
            {currentStep.tip}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Progress bar with percentage */}
      <div className="w-72 space-y-1.5">
        <div className="flex justify-between text-[10px] text-muted-foreground font-medium">
          <span>Step {stepIndex + 1} of {GENERATION_STEPS.length}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
          <motion.div
            className="h-full rounded-full relative overflow-hidden"
            style={{ background: 'hsl(var(--primary))' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.3 }}
          >
            {/* Shimmer effect on progress bar */}
            <motion.div
              className="absolute inset-0"
              style={{
                background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.3) 50%, transparent 100%)',
              }}
              animate={{ x: ['-100%', '200%'] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
            />
          </motion.div>
        </div>
      </div>

      {/* Step indicators */}
      <div className="flex items-center gap-2">
        {GENERATION_STEPS.map((step, i) => {
          const Icon = step.icon;
          return (
            <motion.div
              key={i}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors duration-300 ${
                i < stepIndex ? 'bg-primary/20' : i === stepIndex ? 'bg-primary/15 ring-1 ring-primary/30' : 'bg-muted/50'
              }`}
              animate={i === stepIndex ? { scale: [1, 1.1, 1] } : {}}
              transition={{ duration: 1.5, repeat: Infinity }}
            >
              <Icon className={`w-3.5 h-3.5 ${
                i <= stepIndex ? 'text-primary' : 'text-muted-foreground/30'
              }`} />
            </motion.div>
          );
        })}
      </div>

      {/* Fun fact ticker */}
      <div className="h-8 flex items-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={factIndex}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.4 }}
            className="text-xs text-muted-foreground/70"
          >
            {FUN_FACTS[factIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Warning */}
      <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-destructive/5 border border-destructive/10">
        <AlertTriangle className="w-4 h-4 text-destructive/70 shrink-0" />
        <p className="text-xs text-destructive/70 font-medium">
          Please don't leave this page — it may interrupt the generation process.
        </p>
      </div>

      <p className="text-xs text-muted-foreground/50">This usually takes 30–60 seconds</p>
    </div>
  );
}

export default function NewProject() {
  const { user, profile, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [generating, setGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const pendingFormData = useRef<IntakeFormData | null>(null);
  const autoGenerateTriggered = useRef(false);
  const generationInProgress = useRef(false);
  const [liveData, setLiveData] = useState<IntakeFormData>({
    productUrl: '',
    productName: '',
    productDescription: '',
    targetCountry: 'Morocco',
    price: '',
    currency: 'MAD',
    language: 'Arabic (Darija)',
    brandColor: ['#7C3AED'],
    lpType: 'simple',
  });

  // On mount, check if there's pending form data in sessionStorage (from OAuth redirect)
  useEffect(() => {
    const stored = sessionStorage.getItem('pendingGenerationData');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        // Remove imageFile since it can't be serialized
        pendingFormData.current = parsed;
        setLiveData(parsed);
      } catch {}
    }
  }, []);

  // When user becomes available and there's pending data (from OAuth redirect OR modal auth), auto-generate
  useEffect(() => {
    if (user && !generating && !autoGenerateTriggered.current && !generationInProgress.current) {
      const stored = sessionStorage.getItem('pendingGenerationData');
      if (stored) {
        autoGenerateTriggered.current = true;
        sessionStorage.removeItem('pendingGenerationData');
        try {
          const data = JSON.parse(stored);
          pendingFormData.current = null;
          setTimeout(() => {
            doGenerate(data);
          }, 1500);
        } catch {}
      }
    }
  }, [user, generating]);

  // Warn user before leaving during generation
  useEffect(() => {
    if (!generating) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [generating]);

  const styleSeed = {
    ...generateStyleSeed(),
    hex: liveData.brandColor || ['#7C3AED'],
  };

  const handleFormChange = (data: IntakeFormData) => {
    setLiveData(data);
  };

  const handleAuthSuccess = useCallback(() => {
    setShowAuthModal(false);
    // Don't call doGenerate here — the useEffect on [user] will handle it
    // Just ensure the pendingGenerationData stays in sessionStorage
  }, []);

  const handleSubmit = async (data: IntakeFormData) => {
    if (!user) {
      pendingFormData.current = data;
      // Persist to sessionStorage so it survives OAuth redirects
      const { imageFile, ...serializableData } = data;
      sessionStorage.setItem('pendingGenerationData', JSON.stringify(serializableData));
      setShowAuthModal(true);
      return;
    }
    await doGenerate(data);
  };

  const doGenerate = async (data: IntakeFormData) => {
    // Prevent double calls
    if (generationInProgress.current) return;
    generationInProgress.current = true;

    // Re-fetch profile to get latest credits (with retry for new accounts)
    let freshProfile: { credits: number } | null = null;
    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (!currentUser) {
      toast.error('Authentication error. Please try again.');
      generationInProgress.current = false;
      return;
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('credits')
        .eq('id', currentUser.id)
        .maybeSingle();
      if (profileData) {
        freshProfile = profileData;
        break;
      }
      console.warn(`Profile fetch attempt ${attempt + 1} failed:`, profileError?.message || 'no data');
      await new Promise(r => setTimeout(r, 1500));
    }

    if (!freshProfile) {
      console.error('Profile not found after retries for user:', currentUser.id);
      toast.error('Could not load your profile. Please refresh and try again.');
      generationInProgress.current = false;
      return;
    }

    const creditCost = LP_TYPES.find(t => t.value === (data.lpType || 'simple'))?.credits || 5;

    if (freshProfile.credits < creditCost) {
      toast.error(`You need at least ${creditCost} credits to generate this landing page. You have ${freshProfile.credits}. Buy credits from your dashboard.`);
      generationInProgress.current = false;
      return;
    }

    setGenerating(true);
    setLiveData(data);

    const brandColors = data.brandColor || ['#7C3AED'];
    const seed = { ...generateStyleSeed(), hex: brandColors };

    // Create project with 'generating' status first
    const { data: insertedProject, error: insertError } = await supabase
      .from('projects')
      .insert({
        user_id: currentUser.id,
        name: data.productName,
        description: data.productDescription || '',
        target_country: data.targetCountry,
        price: data.price,
        currency: data.currency,
        language: data.language,
        image_url: data.imageUrl || null,
        brand_color: Array.isArray(data.brandColor) ? data.brandColor.join(',') : (data.brandColor || '#7C3AED'),
        style_seed: seed as any,
        sections: [] as any,
        generated_images: [] as any,
        text_content: {
          intake_inputs: {
            productUrl: data.productUrl || '',
            offer: data.offer || '',
            delivery: data.delivery || '',
            variants: data.variants || '',
            compareToPrice: data.compareToPrice || '',
            specialRequest: data.specialRequest || '',
            lpType: data.lpType || 'basic',
          },
        } as any,
        is_non_latin: false,
        status: 'generating',
      })
      .select('id')
      .single();

    if (insertError || !insertedProject) {
      console.error('Failed to create project:', insertError);
      toast.error('Failed to start generation. Please try again.');
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }

    const projectId = insertedProject.id;

    // Deduct credits with project reference
    const { data: creditOk, error: rpcError } = await supabase.rpc('deduct_credit', {
      p_user_id: currentUser.id,
      p_project_id: projectId,
      p_amount: creditCost,
    });
    if (rpcError || !creditOk) {
      console.error('deduct_credit error:', rpcError || 'returned false');
      // Delete the project since we couldn't deduct
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error('Credit deduction failed. Please try again.');
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }
    await refreshProfile();

    // Fire edge function with projectId — don't await the response
    let productImageBase64: string | undefined;
    if (data.imageFile) {
      productImageBase64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(data.imageFile!);
      });
    }

    // Fire and forget — the edge function will update the project in the DB
    supabase.functions.invoke('generate-landing-images', {
      body: {
        projectId,
        productName: data.productName,
        productDescription: data.productDescription,
        targetCountry: data.targetCountry,
        price: data.price,
        currency: data.currency,
        language: data.language,
        styleSeed: seed,
        productImageBase64,
        productImageUrl: data.imageUrl,
        lpType: data.lpType || 'basic',
        offer: data.offer || '',
        delivery: data.delivery || '',
        variants: data.variants || '',
        compareToPrice: data.compareToPrice || '',
        specialRequest: data.specialRequest || '',
      },
    }).catch(err => {
      console.warn('Edge function invoke returned error (may be timeout, checking poll):', err);
    });

    // Poll for completion every 3 seconds
    const maxPolls = 80; // ~4 minutes max
    let polls = 0;
    const pollInterval = setInterval(async () => {
      polls++;
      try {
        const { data: project } = await supabase
          .from('projects')
          .select('status, sections, generated_images, text_content, is_non_latin')
          .eq('id', projectId)
          .single();

        if (!project) return;

        if (project.status === 'ready') {
          clearInterval(pollInterval);
          setGenerating(false);
          navigate(`/project/${projectId}`);
        } else if (project.status === 'failed') {
          clearInterval(pollInterval);
          setGenerating(false);
          toast.error('Generation failed. Your credits have been refunded.');
        } else if (polls >= maxPolls) {
          clearInterval(pollInterval);
          setGenerating(false);
          toast.error('Generation is taking too long. Check your dashboard for the result.');
        }
      } catch {
        // Ignore poll errors, will retry
      }
    }, 3000);
  };

  const previewSections = liveData.productName
    ? generateMockSections(liveData.productName, liveData.productDescription || 'Your amazing product')
    : generateMockSections('Your Product', 'Add a product name to see your live preview populate here.');

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Auth Modal */}
      <AuthModal
        open={showAuthModal}
        onClose={() => { setShowAuthModal(false); pendingFormData.current = null; }}
        onAuthenticated={handleAuthSuccess}
      />
      {/* Full-screen generating overlay */}
      <AnimatePresence>
        {generating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex items-center justify-center"
          >
            <GeneratingOverlay />
          </motion.div>
        )}
      </AnimatePresence>

      <main className="pt-14 h-screen flex overflow-hidden">
        {/* Left: Form */}
        <div className="w-full lg:w-1/2 overflow-y-auto border-r border-border">
          <div className="p-8 lg:p-12">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-primary" />
                </div>
                <span className="text-sm font-medium text-primary">{t('new.badge')}</span>
              </div>
              <h1 className="text-2xl font-black text-foreground tracking-tight mb-2">
                {t('new.title')}
              </h1>
              <p className="text-sm text-muted-foreground mb-10">
                {t('new.desc')}
              </p>
              <IntakeForm
                onSubmit={handleSubmit}
                onChange={handleFormChange}
                isGenerating={generating}
                generationStep={generationStep}
                userCredits={profile?.credits ?? 0}
              />
            </motion.div>
          </div>
        </div>

        {/* Right: Live Preview */}
        <div className="hidden lg:flex lg:w-1/2 flex-col bg-card overflow-hidden relative">
          <div className="sticky top-0 z-10 px-4 py-3 bg-card/90 backdrop-blur-md border-b border-border flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">{t('new.livePreview')}</span>
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-destructive/50" />
              <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/50" />
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/50" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            <LandingPagePreview
              sections={previewSections}
              styleSeed={styleSeed}
              productName={liveData.productName || 'Your Product'}
              language={liveData.language}
              price={liveData.price}
              currency={liveData.currency}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
