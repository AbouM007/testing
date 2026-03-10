import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Loader2, AlertTriangle, Wand2, Image, Save, CreditCard } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { IntakeForm } from '@/components/IntakeForm';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { AuthModal } from '@/components/AuthModal';
import { IntakeFormData } from '@/types/project';
import { generateStyleSeed, generateMockSections } from '@/lib/mock-data';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';
import { generateStyleSeed, generateMockSections } from '@/lib/mock-data';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

const GENERATION_STEPS = [
  { icon: Wand2, label: 'Analyzing your product…', duration: 4000 },
  { icon: Wand2, label: 'Crafting persuasive copy…', duration: 6000 },
  { icon: Image, label: 'Generating landing page images…', duration: 12000 },
  { icon: Image, label: 'Rendering high-quality visuals…', duration: 8000 },
  { icon: Save, label: 'Finalizing your landing page…', duration: 5000 },
];

function GeneratingOverlay() {
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let elapsed = 0;
    const totalDuration = GENERATION_STEPS.reduce((s, st) => s + st.duration, 0);
    const interval = setInterval(() => {
      elapsed += 100;
      // Progress up to 92% max (last 8% when actually done)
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

  const currentStep = GENERATION_STEPS[stepIndex];
  const StepIcon = currentStep.icon;

  return (
    <div className="h-full flex flex-col items-center justify-center gap-6 p-8 text-center">
      {/* Animated icon */}
      <div className="relative">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={stepIndex}
              initial={{ opacity: 0, scale: 0.5, rotate: -20 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.5, rotate: 20 }}
              transition={{ duration: 0.3 }}
            >
              <StepIcon className="w-7 h-7 text-primary" />
            </motion.div>
          </AnimatePresence>
        </div>
        <motion.div
          className="absolute -inset-2 rounded-2xl border-2 border-primary/20"
          animate={{ scale: [1, 1.15, 1], opacity: [0.5, 0, 0.5] }}
          transition={{ duration: 2, repeat: Infinity }}
        />
      </div>

      {/* Step label */}
      <AnimatePresence mode="wait">
        <motion.p
          key={stepIndex}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="text-sm font-medium text-foreground"
        >
          {currentStep.label}
        </motion.p>
      </AnimatePresence>

      {/* Progress bar */}
      <div className="w-64 h-1.5 bg-muted rounded-full overflow-hidden">
        <motion.div
          className="h-full bg-primary rounded-full"
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.3 }}
        />
      </div>

      {/* Step indicators */}
      <div className="flex items-center gap-1.5">
        {GENERATION_STEPS.map((_, i) => (
          <div
            key={i}
            className={`w-1.5 h-1.5 rounded-full transition-colors duration-300 ${
              i <= stepIndex ? 'bg-primary' : 'bg-muted-foreground/20'
            }`}
          />
        ))}
      </div>

      {/* Warning */}
      <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-destructive/5 border border-destructive/10 mt-2">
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
  const [liveData, setLiveData] = useState<IntakeFormData>({
    productUrl: '',
    productName: '',
    productDescription: '',
    targetCountry: 'Morocco',
    price: '',
    currency: 'MAD',
    language: 'Arabic (Darija)',
    brandColor: '#7C3AED',
    lpType: 'basic',
  });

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
    hex: liveData.brandColor || '#7C3AED',
  };

  const handleFormChange = (data: IntakeFormData) => {
    setLiveData(data);
  };

  const handleAuthSuccess = useCallback(() => {
    setShowAuthModal(false);
    if (pendingFormData.current) {
      const savedData = pendingFormData.current;
      pendingFormData.current = null;
      // Delay to let auth state and profile load
      setTimeout(() => {
        doGenerate(savedData);
      }, 800);
    }
  }, []);

  const handleSubmit = async (data: IntakeFormData) => {
    if (!user) {
      pendingFormData.current = data;
      setShowAuthModal(true);
      return;
    }
    await doGenerate(data);
  };

  const doGenerate = async (data: IntakeFormData) => {
    // Re-fetch profile to get latest credits
    const { data: freshProfile } = await supabase
      .from('profiles')
      .select('credits')
      .eq('id', (await supabase.auth.getUser()).data.user?.id ?? '')
      .single();

    if (!freshProfile || freshProfile.credits < 5) {
      toast.error('You need at least 5 credits to generate a landing page. Buy credits from your dashboard.');
      return;
    }

    setGenerating(true);
    setLiveData(data);

    const seed = { ...generateStyleSeed(), hex: data.brandColor || '#7C3AED' };
    const fallbackSections = generateMockSections(data.productName, data.productDescription);

    let generatedImages: string[] = [];
    let aiSections = fallbackSections;
    let textContent: any = {};
    let isNonLatin = false;
    try {
      setGenerationStep('Generating landing page content & images…');

      let productImageBase64: string | undefined;
      if (data.imageFile) {
        productImageBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(data.imageFile!);
        });
      }

      const { data: fnData, error } = await supabase.functions.invoke('generate-landing-images', {
        body: {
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
      });

      if (error) throw new Error('Generation failed. Please try again.');

      if (fnData) {
        if (fnData.images) generatedImages = fnData.images;
        if (fnData.sections?.length > 0) aiSections = fnData.sections;
        if (fnData.textContent) textContent = fnData.textContent;
        if (fnData.isNonLatin) isNonLatin = fnData.isNonLatin;
      }
    } catch (err: any) {
      console.error('Generation error:', err);
      toast.error(err?.message || 'Generation failed. Please try again. No credits were deducted.');
      setGenerating(false);
      setGenerationStep('');
      return;
    }

    if (!generatedImages.length || generatedImages.every(img => !img)) {
      toast.error('Generation produced no images. Please try again. No credits were deducted.');
      setGenerating(false);
      setGenerationStep('');
      return;
    }

    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (!currentUser) {
      toast.error('Authentication error. Please try again.');
      setGenerating(false);
      return;
    }

    const { data: creditOk } = await supabase.rpc('deduct_credit', { p_user_id: currentUser.id });
    if (!creditOk) {
      toast.error('Not enough credits.');
      setGenerating(false);
      return;
    }
    await refreshProfile();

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
        brand_color: data.brandColor || '#7C3AED',
        style_seed: seed as any,
        sections: aiSections as any,
        generated_images: generatedImages as any,
        text_content: textContent as any,
        is_non_latin: isNonLatin,
        status: 'ready',
      })
      .select('id')
      .single();

    setGenerating(false);

    const projectId = insertedProject?.id || 'new-' + Date.now();
    if (insertError) {
      console.error('Failed to save project:', insertError);
      toast.error('Project generated but failed to save. You can still preview it.');
    }

    navigate(`/project/${projectId}`, {
      state: {
        formData: data,
        styleSeed: seed,
        sections: aiSections,
        generatedImages,
        textContent,
        isNonLatin,
      },
    });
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
                <span className="text-sm font-medium text-primary">New Project</span>
              </div>
              <h1 className="text-2xl font-black text-foreground tracking-tight mb-2">
                Tell us about your product
              </h1>
              <p className="text-sm text-muted-foreground mb-10">
                Fill in the details below. The preview updates live as you type.
              </p>
              <IntakeForm
                onSubmit={handleSubmit}
                onChange={handleFormChange}
                isGenerating={generating}
                generationStep={generationStep}
              />
            </motion.div>
          </div>
        </div>

        {/* Right: Live Preview */}
        <div className="hidden lg:flex lg:w-1/2 flex-col bg-card overflow-hidden relative">
          <div className="sticky top-0 z-10 px-4 py-3 bg-card/90 backdrop-blur-md border-b border-border flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Live Preview</span>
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
