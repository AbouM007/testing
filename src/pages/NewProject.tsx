import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Loader2, AlertTriangle, Wand2, Image, Save, CreditCard } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { IntakeForm } from '@/components/IntakeForm';
import { AdImageIntakeForm } from '@/components/AdImageIntakeForm';
import { AdPreviewMockup } from '@/components/AdPreviewMockup';
import { VideoIntakeForm } from '@/components/VideoIntakeForm';
import { VideoGeneratingSteps, VideoPreviewPanel } from '@/components/VideoGeneratingOverlay';
import { TestLpGeneratingOverlay } from '@/components/TestLpGeneratingOverlay';
import { CreationTypeSidebar, CreationType } from '@/components/CreationTypeSidebar';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { AuthModal } from '@/components/AuthModal';
import { IntakeFormData, LP_TYPES, AdIntakeFormData, AD_IMAGE_CREDIT_COST, VideoIntakeFormData, VIDEO_AD_CREDIT_COST, AdImageSize } from '@/types/project';
import { generateStyleSeed, generateMockSections } from '@/lib/mock-data';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';
import { useOnboardingFlow } from '@/hooks/useOnboardingFlow';

function GeneratingOverlay() {
  const { t } = useLanguage();
  const GENERATION_STEPS = [
    { icon: Wand2, label: t('gen.step1'), tip: t('gen.step1tip'), duration: 4000 },
    { icon: Wand2, label: t('gen.step2'), tip: t('gen.step2tip'), duration: 6000 },
    { icon: Image, label: t('gen.step3'), tip: t('gen.step3tip'), duration: 12000 },
    { icon: Image, label: t('gen.step4'), tip: t('gen.step4tip'), duration: 8000 },
    { icon: Save, label: t('gen.step5'), tip: t('gen.step5tip'), duration: 5000 },
  ];

  const FUN_FACTS = [
    t('gen.fact1'), t('gen.fact2'), t('gen.fact3'), t('gen.fact4'),
    t('gen.fact5'), t('gen.fact6'), t('gen.fact7'),
  ];

  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [factIndex, setFactIndex] = useState(0);
  const [particles] = useState(() =>
    Array.from({ length: 20 }, (_, i) => ({
      id: i, x: Math.random() * 100, y: Math.random() * 100,
      size: Math.random() * 4 + 2, delay: Math.random() * 3, duration: Math.random() * 3 + 2,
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
      {particles.map(p => (
        <motion.div
          key={p.id}
          className="absolute rounded-full bg-primary/20"
          style={{ width: p.size, height: p.size, left: `${p.x}%`, top: `${p.y}%` }}
          animate={{ y: [0, -30, 0], opacity: [0, 0.6, 0], scale: [0.5, 1, 0.5] }}
          transition={{ duration: p.duration, delay: p.delay, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}

      <div className="relative">
        <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.div key={stepIndex} initial={{ opacity: 0, scale: 0.5, rotate: -20 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.5, rotate: 20 }} transition={{ duration: 0.3 }}>
              <StepIcon className="w-8 h-8 text-primary" />
            </motion.div>
          </AnimatePresence>
        </div>
        {[0, 0.5, 1].map((delay) => (
          <motion.div key={delay} className="absolute -inset-2 rounded-2xl border-2 border-primary/15" animate={{ scale: [1, 1.2, 1], opacity: [0.4, 0, 0.4] }} transition={{ duration: 2, delay, repeat: Infinity }} />
        ))}
      </div>

      <div className="space-y-1.5">
        <AnimatePresence mode="wait">
          <motion.p key={stepIndex} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="text-base font-semibold text-foreground">
            {currentStep.label}
          </motion.p>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.p key={`tip-${stepIndex}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-xs text-muted-foreground max-w-xs">
            {currentStep.tip}
          </motion.p>
        </AnimatePresence>
      </div>

      <div className="w-72 space-y-1.5">
        <div className="flex justify-between text-[10px] text-muted-foreground font-medium">
          <span>{t('gen.stepOf', { current: String(stepIndex + 1), total: String(GENERATION_STEPS.length) })}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
          <motion.div className="h-full rounded-full relative overflow-hidden" style={{ background: 'hsl(var(--primary))' }} animate={{ width: `${progress}%` }} transition={{ duration: 0.3 }}>
            <motion.div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.3) 50%, transparent 100%)' }} animate={{ x: ['-100%', '200%'] }} transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }} />
          </motion.div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {GENERATION_STEPS.map((step, i) => {
          const Icon = step.icon;
          return (
            <motion.div key={i} className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors duration-300 ${i < stepIndex ? 'bg-primary/20' : i === stepIndex ? 'bg-primary/15 ring-1 ring-primary/30' : 'bg-muted/50'}`} animate={i === stepIndex ? { scale: [1, 1.1, 1] } : {}} transition={{ duration: 1.5, repeat: Infinity }}>
              <Icon className={`w-3.5 h-3.5 ${i <= stepIndex ? 'text-primary' : 'text-muted-foreground/30'}`} />
            </motion.div>
          );
        })}
      </div>

      <div className="h-8 flex items-center">
        <AnimatePresence mode="wait">
          <motion.p key={factIndex} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.4 }} className="text-xs text-muted-foreground/70">
            {FUN_FACTS[factIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-destructive/5 border border-destructive/10">
        <AlertTriangle className="w-4 h-4 text-destructive/70 shrink-0" />
        <p className="text-xs text-destructive/70 font-medium">{t('gen.dontLeave')}</p>
      </div>

      <p className="text-xs text-muted-foreground/50">{t('gen.usuallyTakes')}</p>
    </div>
  );
}

export default function NewProject() {
  const { user, profile, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const { flow: onboardingFlow } = useOnboardingFlow();
  const navigate = useNavigate();
  const [creationType, setCreationType] = useState<CreationType>('lp');
  const [generating, setGenerating] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [generationStep, setGenerationStep] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const pendingFormData = useRef<IntakeFormData | null>(null);
  const autoGenerateTriggered = useRef(false);
  const generationInProgress = useRef(false);
  const [liveData, setLiveData] = useState<IntakeFormData>({
    productUrl: '', productName: '', productDescription: '',
    targetCountry: 'Morocco', price: '', currency: 'MAD',
    language: 'Arabic (Darija)', brandColor: ['#7C3AED'], lpType: 'simple',
  });
  const [postAuthProcessing, setPostAuthProcessing] = useState(false);
  const [adImageSize, setAdImageSize] = useState<AdImageSize>('1:1');
  const [adProductName, setAdProductName] = useState('');
  const [testLpProgress, setTestLpProgress] = useState<{ completed: number; total: number; thumbnails: string[] }>({ completed: 0, total: 0, thumbnails: [] });

  // Block access if user doesn't have enough credits (minimum 5 for simplest LP)
  // But NOT during active generation (credits are already deducted)
  useEffect(() => {
    if (!user || !profile) return;
    if (generating || generationInProgress.current) return; // Don't redirect during generation
    
    // Allow if there's pending generation data (first-time signup flow)
    const hasPending = sessionStorage.getItem('pendingGenerationData');
    if (hasPending) return;

    const minCreditCost = creationType === 'ad' ? AD_IMAGE_CREDIT_COST : creationType === 'video' ? VIDEO_AD_CREDIT_COST : 5;
    const userCredits = profile.credits ?? 0;
    const userPlan = profile.plan || 'free';

    const checkAccess = async () => {
      // Free users with < 5 credits are fully locked → redirect to choose plan
      if ((userPlan === 'free' || userPlan === '') && userCredits < minCreditCost) {
        toast.error(t('gen.insufficientCredits', { needed: String(minCreditCost), have: String(userCredits) }) || 'You need more credits to generate a landing page. Please choose a plan.');
        navigate('/choose-plan');
        return;
      }

      // Check if user already has projects (first LP may be free in some flows)
      const { count } = await supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id);

      const hasExistingProjects = (count ?? 0) > 0;

      // If user has existing projects and insufficient credits, block access
      if (hasExistingProjects && userCredits < minCreditCost) {
        toast.error(t('gen.insufficientCredits', { needed: String(minCreditCost), have: String(userCredits) }) || 'You need more credits to generate a landing page.');
        navigate('/choose-plan');
      }
    };
    checkAccess();
  }, [user, profile, onboardingFlow, navigate, generating, creationType]);

  useEffect(() => {
    const stored = sessionStorage.getItem('pendingGenerationData');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        pendingFormData.current = parsed;
        setLiveData(parsed);
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (user && !generating && !autoGenerateTriggered.current && !generationInProgress.current) {
      const stored = sessionStorage.getItem('pendingGenerationData');
      if (stored) {
        autoGenerateTriggered.current = true;
        setPostAuthProcessing(true);
        sessionStorage.removeItem('pendingGenerationData');
        try {
          const data = JSON.parse(stored);
          pendingFormData.current = null;

          const checkAndGenerate = async () => {
            const credits = profile?.credits ?? 0;
            const lpType = data.lpType || 'simple';
            const creditCost = LP_TYPES.find(lp => lp.value === lpType)?.credits || 5;

            if (onboardingFlow === 'watermark') {
              const { count } = await supabase
                .from('projects')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', user.id);
              if ((count ?? 0) > 0 && credits < creditCost) {
                toast.error(t('gen.insufficientCredits', { needed: String(creditCost), have: String(credits) }));
                navigate('/pricing');
                return;
              }
              doGenerate(data);
              return;
            }

            // Subscribe flow: check credits
            const { count } = await supabase
              .from('projects')
              .select('id', { count: 'exact', head: true })
              .eq('user_id', user.id);

            if (credits <= 0 && (count ?? 0) > 0) {
              toast.info(t('gen.needPlan') || 'You need a plan to generate. Redirecting...');
              navigate('/choose-plan');
              return;
            }

            doGenerate(data);
          };
          checkAndGenerate();
        } catch {
          setPostAuthProcessing(false);
        }
      }
    }
  }, [user, generating, onboardingFlow]);

  useEffect(() => {
    if (!generating) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [generating]);

  const styleSeed = { ...generateStyleSeed(), hex: liveData.brandColor || ['#7C3AED'] };

  const handleFormChange = (data: IntakeFormData) => { setLiveData(data); };

  /** Resolve brand colors: if empty (AI mode), call AI to suggest based on product */
  const resolveBrandColors = async (brandColor: string[] | undefined, productName: string, productDescription: string, imageUrl?: string): Promise<string[]> => {
    if (brandColor && brandColor.length > 0) return brandColor;
    try {
      const { data, error } = await supabase.functions.invoke('suggest-brand-colors', {
        body: { productName, productDescription, productImageUrl: imageUrl },
      });
      if (!error && data?.colors?.length > 0) {
        console.log('[AI Colors] Suggested:', data.colors);
        return data.colors;
      }
    } catch (err) {
      console.warn('[AI Colors] Failed, using fallback:', err);
    }
    return ['#1A1A2E'];
  };

  const handleAuthSuccess = useCallback(() => { setShowAuthModal(false); setPostAuthProcessing(true); }, []);

  const handleSubmit = async (data: IntakeFormData) => {
    setGenerationFailed(false);
    if (!user) {
      pendingFormData.current = data;
      const { imageFile, productImageBase64, ...serializableData } = data;
      sessionStorage.setItem('pendingGenerationData', JSON.stringify(serializableData));
      setShowAuthModal(true);
      return;
    }

    // Check if user is blocked from generating
    if (profile?.generation_blocked) {
      toast.error(t('gen.blocked') || 'Generation is temporarily unavailable for your account. Please contact support.');
      return;
    }

    // Check if user is on cooldown
    if (profile?.generation_cooldown_until) {
      const cooldownEnd = new Date(profile.generation_cooldown_until);
      if (cooldownEnd > new Date()) {
        const remainingMs = cooldownEnd.getTime() - Date.now();
        const remainingMin = Math.ceil(remainingMs / 60000);
        toast.error(`Try again after ${remainingMin} minute${remainingMin > 1 ? 's' : ''}.`);
        return;
      }
    }

    const creditCost = LP_TYPES.find(lp => lp.value === (data.lpType || 'simple'))?.credits || 5;
    const userCredits = profile?.credits ?? 0;

    // Check if user already has projects (i.e. free LP already used)
    const { count } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);

    const hasExistingProjects = (count ?? 0) > 0;

    // If user has existing projects and not enough credits → block
    if (hasExistingProjects && userCredits < creditCost) {
      toast.error(t('gen.insufficientCredits', { needed: String(creditCost), have: String(userCredits) }));
      navigate('/pricing');
      return;
    }

    // Show overlay immediately so user sees progress right away
    setGenerating(true);
    setLiveData(data);

    await doGenerate(data);
  };

  const doGenerate = async (data: IntakeFormData) => {
    if (generationInProgress.current) return;
    generationInProgress.current = true;

    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (!currentUser) {
      toast.error('Please sign in to continue.');
      generationInProgress.current = false;
      return;
    }

    // Fetch fresh profile
    let freshProfile: { credits: number; plan: string } | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: profileData, error: profileError } = await supabase
        .from('profiles').select('credits, plan').eq('id', currentUser.id).maybeSingle();
      if (profileData) { freshProfile = profileData; break; }
      console.warn(`Profile fetch attempt ${attempt + 1} failed:`, profileError?.message || 'no data');
      await new Promise(r => setTimeout(r, 1500));
    }

    if (!freshProfile) {
      console.error('Profile not found after retries for user:', currentUser.id);
      toast.error('Unable to load your account. Please try again.');
      generationInProgress.current = false;
      return;
    }

    const creditCost = LP_TYPES.find(lp => lp.value === (data.lpType || 'simple'))?.credits || 5;

    // In watermark flow, check if this is first LP (free) or user has enough credits
    const isWatermarkFlow = onboardingFlow === 'watermark';

    if (isWatermarkFlow) {
      const { count: existingCount } = await supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', currentUser.id);
      if ((existingCount ?? 0) > 0 && freshProfile.credits < creditCost) {
        toast.error(t('gen.insufficientCredits', { needed: String(creditCost), have: String(freshProfile.credits) }));
        navigate('/pricing');
        generationInProgress.current = false;
        return;
      }
    }

    // Subscribe flow: Check if user has credits — if not, save as pending_payment and redirect
    if (!isWatermarkFlow && freshProfile.credits < creditCost) {
      setGenerating(true);
      setLiveData(data);

      const brandColors = await resolveBrandColors(data.brandColor, data.productName, data.productDescription, data.imageUrl);
      const seed = { ...generateStyleSeed(), hex: brandColors };

      // Upload product image if available
      let productImageUrl: string | undefined = data.imageUrl;
      try {
        let imageBlob: Blob | undefined;
        if (data.imageFile) {
          imageBlob = data.imageFile;
        } else if (data.productImageBase64) {
          const base64 = data.productImageBase64;
          const mimeMatch = base64.match(/^data:([^;]+);base64,/);
          const mime = mimeMatch?.[1] || 'image/png';
          const raw = atob(base64.replace(/^data:[^;]+;base64,/, ''));
          const arr = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
          imageBlob = new Blob([arr], { type: mime });
        }

        const tempId = crypto.randomUUID();
        if (imageBlob) {
          const ext = imageBlob.type === 'image/webp' ? 'webp' : imageBlob.type === 'image/jpeg' ? 'jpg' : 'png';
          const storagePath = `product-inputs/${tempId}/product.${ext}`;
          const { error: uploadErr } = await supabase.storage
            .from('landing-images')
            .upload(storagePath, imageBlob, { contentType: imageBlob.type, upsert: true });
          if (!uploadErr) {
            const { data: urlData } = supabase.storage.from('landing-images').getPublicUrl(storagePath);
            productImageUrl = urlData.publicUrl;
          }
        }
      } catch (err) {
        console.warn('Image upload error:', err);
      }

      const { data: insertedProject, error: insertError } = await supabase
        .from('projects')
        .insert({
          user_id: currentUser.id, name: data.productName, description: data.productDescription || '',
          target_country: data.targetCountry, price: data.price, currency: data.currency,
          language: data.language, image_url: productImageUrl || null,
          brand_color: Array.isArray(brandColors) ? brandColors.join(',') : (brandColors[0] || '#1A1A2E'),
          style_seed: seed as any, sections: [] as any, generated_images: [] as any,
          text_content: {
            intake_inputs: {
              productUrl: data.productUrl || '', offer: data.offer || '',
              delivery: data.delivery || '', variants: data.variants || '',
              compareToPrice: data.compareToPrice || '', specialRequest: data.specialRequest || '',
              lpType: data.lpType || 'simple',
            },
          } as any,
          is_non_latin: false, status: 'pending_payment', generation_flow: 'subscribe',
        })
        .select('id').single();

      setGenerating(false);

      if (insertError || !insertedProject) {
        console.error('Failed to create project:', insertError);
        toast.error('Something went wrong. Please try again.');
        generationInProgress.current = false;
        return;
      }

      generationInProgress.current = false;
      navigate('/choose-plan');
      return;
    }

    // User has enough credits — proceed with normal generation flow
    setGenerating(true);
    setLiveData(data);

    const brandColors = await resolveBrandColors(data.brandColor, data.productName, data.productDescription, data.imageUrl);
    const seed = { ...generateStyleSeed(), hex: brandColors };

    const { data: insertedProject, error: insertError } = await supabase
      .from('projects')
      .insert({
        user_id: currentUser.id, name: data.productName, description: data.productDescription || '',
        target_country: data.targetCountry, price: data.price, currency: data.currency,
        language: data.language, image_url: data.imageUrl || null,
        brand_color: Array.isArray(brandColors) ? brandColors.join(',') : (brandColors[0] || '#1A1A2E'),
        style_seed: seed as any, sections: [] as any, generated_images: [] as any,
        text_content: {
          intake_inputs: {
            productUrl: data.productUrl || '', offer: data.offer || '',
            delivery: data.delivery || '', variants: data.variants || '',
            compareToPrice: data.compareToPrice || '', specialRequest: data.specialRequest || '',
            lpType: data.lpType || 'simple',
          },
        } as any,
        is_non_latin: false, status: 'generating', generation_flow: isWatermarkFlow ? 'watermark' : 'subscribe',
      })
      .select('id').single();

    if (insertError || !insertedProject) {
      console.error('Failed to create project:', insertError);
      toast.error('Something went wrong. Please try again.');
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }

    const projectId = insertedProject.id;

    // In watermark flow, for the user's very first project, call the edge function
    // to grant 5 welcome credits so the subsequent deduction succeeds.
    if (isWatermarkFlow) {
      const { count: existingCount2 } = await supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', currentUser.id);
      const isFirstProject = (existingCount2 ?? 0) <= 1;

      if (isFirstProject) {
        const { data: giftData, error: giftError } = await supabase.functions.invoke('grant-welcome-credits', {
          body: { userId: currentUser.id },
        });
        if (giftError || giftData?.error) {
          console.error('Welcome credits grant error:', giftError || giftData?.error);
        }
        await refreshProfile();
      }
    }

    // Deduct credits for every generation
    const { data: creditOk, error: rpcError } = await supabase.rpc('deduct_credit', {
      p_user_id: currentUser.id, p_project_id: projectId, p_amount: creditCost,
    });
    if (rpcError || !creditOk) {
      console.error('deduct_credit error:', rpcError || 'returned false');
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error('Unable to process credits. Please try again.');
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }
    await refreshProfile();

    // Upload product image to storage first, then pass URL
    let productImageUrl: string | undefined = data.imageUrl;
    let productImageBase64ForEdge: string | undefined;

    try {
      let imageBlob: Blob | undefined;
      
      if (data.imageFile) {
        imageBlob = data.imageFile;
      } else if (data.productImageBase64) {
        const base64 = data.productImageBase64;
        const mimeMatch = base64.match(/^data:([^;]+);base64,/);
        const mime = mimeMatch?.[1] || 'image/png';
        const raw = atob(base64.replace(/^data:[^;]+;base64,/, ''));
        const arr = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
        imageBlob = new Blob([arr], { type: mime });
      }

      if (imageBlob) {
        const ext = imageBlob.type === 'image/webp' ? 'webp' : imageBlob.type === 'image/jpeg' ? 'jpg' : 'png';
        const storagePath = `product-inputs/${projectId}/product.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('landing-images')
          .upload(storagePath, imageBlob, { contentType: imageBlob.type, upsert: true });
        
        if (!uploadErr) {
          const { data: urlData } = supabase.storage.from('landing-images').getPublicUrl(storagePath);
          productImageUrl = urlData.publicUrl;
        } else {
          console.warn('Storage upload failed, falling back to base64:', uploadErr.message);
          if (data.imageFile) {
            productImageBase64ForEdge = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result as string);
              reader.readAsDataURL(data.imageFile!);
            });
          } else if (data.productImageBase64) {
            productImageBase64ForEdge = data.productImageBase64;
          }
        }
      }
    } catch (err) {
      console.warn('Image upload error, falling back:', err);
    }

    supabase.functions.invoke('generate-landing-images', {
      body: {
        projectId, productName: data.productName, productDescription: data.productDescription,
        targetCountry: data.targetCountry, price: data.price, currency: data.currency,
        language: data.language, styleSeed: seed,
        productImageBase64: productImageBase64ForEdge,
        productImageUrl: productImageUrl,
        lpType: data.lpType || 'basic',
        offer: data.offer || '', delivery: data.delivery || '', variants: data.variants || '',
        compareToPrice: data.compareToPrice || '', specialRequest: data.specialRequest || '',
        generationFlow: creationType === 'test_lp' ? 'test_lp' : undefined,
      },
    }).catch(err => {
      console.warn('Edge function invoke returned error (may be timeout, checking poll):', err);
    });

    // Set initial total blocks for test LP progress tracking
    if (creationType === 'test_lp') {
      const lpT = data.lpType || 'simple';
      const blockCount = lpT === 'advanced' ? 5 : lpT === 'detailed' ? 2 : 1;
      setTestLpProgress({ completed: 0, total: blockCount, thumbnails: [] });
    }

    const maxPolls = 120;
    let polls = 0;
    const pollInterval = setInterval(async () => {
      polls++;
      try {
        const { data: project } = await supabase
          .from('projects')
          .select('status, sections, generated_images, text_content, is_non_latin')
          .eq('id', projectId).single();

        if (!project) return;

        // Track block completion for test LP
        if (creationType === 'test_lp') {
          const images = (project.generated_images as any[]) || [];
          const completedUrls = images
            .map((img: any) => typeof img === 'string' ? img : img?.url || img?.publicUrl || '')
            .filter(Boolean);
          setTestLpProgress(prev => ({
            ...prev,
            completed: completedUrls.length,
            thumbnails: completedUrls,
          }));
        }

        if (project.status === 'ready') {
          clearInterval(pollInterval);
          setGenerating(false);
          navigate(`/project/${projectId}`);
        } else if (project.status === 'failed') {
          clearInterval(pollInterval);
          setGenerating(false);
          setGenerationFailed(true);
          generationInProgress.current = false;
          await refreshProfile();
          const rawReason = (project.text_content as any)?.failureReason || '';
          // Sanitize: only show user-friendly messages, never technical details
          const safeMessages = [
            'overloaded', 'try again', 'failed', 'unavailable', 'please try',
          ];
          const isSafe = safeMessages.some(k => rawReason.toLowerCase().includes(k));
          const userMessage = isSafe && rawReason
            ? rawReason
            : 'Something went wrong. Your credits have been refunded. Please try again.';
          toast.error(userMessage);
        } else if (polls >= maxPolls) {
          clearInterval(pollInterval);
          setGenerating(false);
          generationInProgress.current = false;
          toast.info('Your project is still generating. It will appear in your dashboard when ready.', { duration: 8000 });
          navigate('/dashboard');
        }
      } catch {}
    }, 3000);
  };

  const handleAdSubmit = async (data: AdIntakeFormData) => {
    setGenerationFailed(false);
    if (!user) {
      const { imageFile, productImageBase64, ...serializableData } = data;
      sessionStorage.setItem('pendingAdGenerationData', JSON.stringify(serializableData));
      setShowAuthModal(true);
      return;
    }

    if (profile?.generation_blocked) {
      toast.error(t('gen.blocked') || 'Generation is temporarily unavailable.');
      return;
    }

    const userCredits = profile?.credits ?? 0;
    if (userCredits < AD_IMAGE_CREDIT_COST) {
      toast.error(`You need ${AD_IMAGE_CREDIT_COST} credits but have ${userCredits}. Please choose a plan.`);
      navigate('/choose-plan');
      return;
    }

    setGenerating(true);

    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (!currentUser) {
      toast.error('Please sign in to continue.');
      setGenerating(false);
      return;
    }

    const brandColors = await resolveBrandColors(data.brandColor, data.productName, data.productDescription, data.imageUrl);

    // Upload product image
    let productImageUrl: string | undefined = data.imageUrl;
    let productImageBase64ForEdge: string | undefined;
    try {
      let imageBlob: Blob | undefined;
      if (data.imageFile) {
        imageBlob = data.imageFile;
      } else if (data.productImageBase64) {
        const base64 = data.productImageBase64;
        const mimeMatch = base64.match(/^data:([^;]+);base64,/);
        const mime = mimeMatch?.[1] || 'image/png';
        const raw = atob(base64.replace(/^data:[^;]+;base64,/, ''));
        const arr = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
        imageBlob = new Blob([arr], { type: mime });
      }
      const tempId = crypto.randomUUID();
      if (imageBlob) {
        const ext = imageBlob.type === 'image/webp' ? 'webp' : imageBlob.type === 'image/jpeg' ? 'jpg' : 'png';
        const storagePath = `product-inputs/${tempId}/product.${ext}`;
        const { error: uploadErr } = await supabase.storage.from('landing-images').upload(storagePath, imageBlob, { contentType: imageBlob.type, upsert: true });
        if (!uploadErr) {
          const { data: urlData } = supabase.storage.from('landing-images').getPublicUrl(storagePath);
          productImageUrl = urlData.publicUrl;
        } else if (data.productImageBase64) {
          productImageBase64ForEdge = data.productImageBase64;
        }
      }
    } catch (err) {
      console.warn('Image upload error:', err);
    }

    // Create project
    const { data: insertedProject, error: insertError } = await supabase
      .from('projects')
      .insert({
        user_id: currentUser.id, name: data.productName, description: data.productDescription || '',
        target_country: data.targetCountry, price: data.price, currency: data.currency,
        language: data.language, image_url: productImageUrl || null,
        brand_color: Array.isArray(brandColors) ? brandColors.join(',') : (brandColors || '#7C3AED'),
        style_seed: { hex: brandColors } as any, sections: [] as any, generated_images: [] as any,
        text_content: { intake_inputs: { imageSize: data.imageSize } } as any,
        is_non_latin: false, status: 'generating', generation_flow: 'ad_image',
      })
      .select('id').single();

    if (insertError || !insertedProject) {
      toast.error('Something went wrong. Please try again.');
      setGenerating(false);
      return;
    }

    const projectId = insertedProject.id;

    // Deduct credits using existing deduct_credit with p_amount=3
    const { data: creditOk, error: rpcError } = await supabase.rpc('deduct_credit', {
      p_user_id: currentUser.id, p_project_id: projectId, p_amount: AD_IMAGE_CREDIT_COST,
    });
    if (rpcError || !creditOk) {
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error('Unable to process credits. Please try again.');
      setGenerating(false);
      return;
    }
    await refreshProfile();

    // Invoke edge function
    supabase.functions.invoke('generate-ad-image', {
      body: {
        projectId, productName: data.productName, productDescription: data.productDescription,
        targetCountry: data.targetCountry, price: data.price, currency: data.currency,
        language: data.language, brandColor: brandColors, imageSize: data.imageSize,
        productImageUrl, productImageBase64: productImageBase64ForEdge,
        offer: data.offer || '', delivery: data.delivery || '', variants: data.variants || '',
        compareToPrice: data.compareToPrice || '', specialRequest: data.specialRequest || '',
      },
    }).catch(err => console.warn('Ad gen invoke error:', err));

    // Poll for completion
    const maxPolls = 40;
    let polls = 0;
    const pollInterval = setInterval(async () => {
      polls++;
      try {
        const { data: project } = await supabase.from('projects').select('status').eq('id', projectId).single();
        if (!project) return;
        if (project.status === 'ready') {
          clearInterval(pollInterval);
          setGenerating(false);
          navigate(`/project/${projectId}`);
        } else if (project.status === 'failed') {
          clearInterval(pollInterval);
          setGenerating(false);
          setGenerationFailed(true);
          generationInProgress.current = false;
          await refreshProfile();
          toast.error('Ad image generation failed. Credits have been refunded.');
        } else if (polls >= maxPolls) {
          clearInterval(pollInterval);
          setGenerating(false);
          setGenerationFailed(true);
          generationInProgress.current = false;
          toast.error('This is taking longer than expected. Please try again.');
        }
      } catch {}
    }, 3000);
  };

  const handleVideoSubmit = async (data: VideoIntakeFormData) => {
    setGenerationFailed(false);
    if (!user) {
      const { imageFile, productImageBase64, ...serializableData } = data;
      sessionStorage.setItem('pendingVideoGenerationData', JSON.stringify(serializableData));
      setShowAuthModal(true);
      return;
    }

    if (profile?.generation_blocked) {
      toast.error(t('gen.blocked') || 'Generation is temporarily unavailable.');
      return;
    }

    const userCredits = profile?.credits ?? 0;
    if (userCredits < VIDEO_AD_CREDIT_COST) {
      toast.error(`You need ${VIDEO_AD_CREDIT_COST} credits but have ${userCredits}.`);
      navigate('/pricing');
      return;
    }

    generationInProgress.current = true;
    setGenerating(true);

    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (!currentUser) {
      toast.error('Please sign in to continue.');
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }

    const brandColors = await resolveBrandColors(data.brandColor, data.productName, data.productDescription, data.imageUrl);

    // Upload product image
    let productImageUrl: string | undefined = data.imageUrl;
    let productImageBase64ForEdge: string | undefined;
    try {
      let imageBlob: Blob | undefined;
      if (data.imageFile) {
        imageBlob = data.imageFile;
      } else if (data.productImageBase64) {
        const base64 = data.productImageBase64;
        const mimeMatch = base64.match(/^data:([^;]+);base64,/);
        const mime = mimeMatch?.[1] || 'image/png';
        const raw = atob(base64.replace(/^data:[^;]+;base64,/, ''));
        const arr = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
        imageBlob = new Blob([arr], { type: mime });
      }
      const tempId = crypto.randomUUID();
      if (imageBlob) {
        const ext = imageBlob.type === 'image/webp' ? 'webp' : imageBlob.type === 'image/jpeg' ? 'jpg' : 'png';
        const storagePath = `product-inputs/${tempId}/product.${ext}`;
        const { error: uploadErr } = await supabase.storage.from('landing-images').upload(storagePath, imageBlob, { contentType: imageBlob.type, upsert: true });
        if (!uploadErr) {
          const { data: urlData } = supabase.storage.from('landing-images').getPublicUrl(storagePath);
          productImageUrl = urlData.publicUrl;
        } else if (data.productImageBase64) {
          productImageBase64ForEdge = data.productImageBase64;
        }
      }
    } catch (err) {
      console.warn('Image upload error:', err);
    }

    // Create project
    const { data: insertedProject, error: insertError } = await supabase
      .from('projects')
      .insert({
        user_id: currentUser.id, name: data.productName, description: data.productDescription || '',
        target_country: data.targetCountry, price: data.price, currency: data.currency,
        language: data.language, image_url: productImageUrl || null,
        brand_color: Array.isArray(brandColors) ? brandColors.join(',') : (brandColors || '#7C3AED'),
        style_seed: { hex: brandColors } as any, sections: [] as any, generated_images: [] as any,
        text_content: {
          intake_inputs: {
            dialect: data.dialect, videoType: data.videoType, videoSize: data.videoSize,
            videoLength: data.videoLength, presenterGender: data.presenterGender, ageRange: data.ageRange,
            selectedScript: data.selectedScript, timeline: data.timeline,
          },
        } as any,
        is_non_latin: false, status: 'generating', generation_flow: 'video_ad',
      })
      .select('id').single();

    if (insertError || !insertedProject) {
      toast.error('Something went wrong. Please try again.');
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }

    const projectId = insertedProject.id;

    // Deduct credits
    const { data: creditOk, error: rpcError } = await supabase.rpc('deduct_credit', {
      p_user_id: currentUser.id, p_project_id: projectId, p_amount: VIDEO_AD_CREDIT_COST,
    });
    if (rpcError || !creditOk) {
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error('Unable to process credits. Please try again.');
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }
    await refreshProfile();

    // Invoke edge function
    supabase.functions.invoke('generate-video-ad', {
      body: {
        projectId, productName: data.productName, productDescription: data.productDescription,
        targetCountry: data.targetCountry, language: data.language, dialect: data.dialect,
        videoType: data.videoType, videoSize: data.videoSize, videoLength: data.videoLength,
        presenterGender: data.presenterGender, ageRange: data.ageRange,
        script: data.selectedScript, timeline: data.timeline,
        productImageUrl, productImageBase64: productImageBase64ForEdge,
        brandColor: brandColors,
      },
    }).catch(err => console.warn('Video gen invoke error:', err));

    // Poll for completion — stay on the generation screen until the video is actually ready
    let didShowLongWaitNotice = false;
    const pollInterval = setInterval(async () => {
      try {
        const { data: project } = await supabase.from('projects').select('status, text_content').eq('id', projectId).single();
        if (!project) return;
        if (project.status === 'ready') {
          clearInterval(pollInterval);
          setGenerating(false);
          navigate(`/project/${projectId}`);
        } else if (project.status === 'failed') {
          clearInterval(pollInterval);
          setGenerating(false);
          setGenerationFailed(true);
          generationInProgress.current = false;
          await refreshProfile();
          const reason = (project.text_content as any)?.failureReason;
          toast.error(reason || 'Video ad generation failed. Credits have been refunded.');
        }
      } catch {}
    }, 3000);
  };

  const previewSections = liveData.productName
    ? generateMockSections(liveData.productName, liveData.productDescription || 'Your amazing product')
    : generateMockSections('Your Product', 'Add a product name to see your live preview populate here.');

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <AuthModal
        open={showAuthModal}
        onClose={() => { setShowAuthModal(false); pendingFormData.current = null; }}
        onAuthenticated={handleAuthSuccess}
      />
      <AnimatePresence>
          {generating && creationType !== 'video' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex items-center justify-center">
            {creationType === 'test_lp' ? (
              <TestLpGeneratingOverlay
                lpType={liveData.lpType || 'simple'}
                completedBlocks={testLpProgress.completed}
                totalBlocks={testLpProgress.total}
                generatedThumbnails={testLpProgress.thumbnails}
              />
            ) : (
              <GeneratingOverlay />
            )}
          </motion.div>
        )}
        {postAuthProcessing && !generating && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-sm font-medium text-foreground">{t('gen.preparing') || 'Preparing your landing page...'}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="pt-14 h-screen flex overflow-hidden">
        {/* Creation Type Sidebar – desktop only */}
        <div className="hidden md:block">
          <CreationTypeSidebar value={creationType} onChange={setCreationType} />
        </div>

        <div className="flex-1 flex overflow-hidden">
          <div className="w-full lg:w-1/2 overflow-y-auto border-e border-border">
            {/* Creation Type Toggle – mobile only, pinned below navbar */}
            <div className="md:hidden sticky top-0 z-20 bg-background/95 backdrop-blur-md border-b border-border">
              <CreationTypeSidebar value={creationType} onChange={setCreationType} />
            </div>

            {/* Show generation steps when video is generating */}
            {creationType === 'video' && generating && (
              <VideoGeneratingSteps />
            )}
            <div className="p-8 lg:p-12" style={{ display: (creationType === 'video' && generating) ? 'none' : undefined }}>
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Sparkles className="w-4 h-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-primary">
                      {creationType === 'ad' ? 'Ad Image Generator' : creationType === 'video' ? 'Video Ad Generator' : creationType === 'test_lp' ? '🧪 Test LP Generator' : t('new.badge')}
                    </span>
                  </div>
                  <h1 className="text-2xl font-black text-foreground tracking-tight mb-2">
                    {creationType === 'ad' ? 'Create Ad Image' : creationType === 'video' ? 'Create Video Ad' : creationType === 'test_lp' ? '🧪 Test Landing Page' : t('new.title')}
                  </h1>
                  <p className="text-sm text-muted-foreground mb-10">
                    {creationType === 'ad' ? 'Generate a professional ad creative for your product campaigns.' : creationType === 'video' ? 'Generate AI-powered video ads with custom scripts and timelines.' : creationType === 'test_lp' ? 'Test the full LP generation flow without affecting production.' : t('new.desc')}
                  </p>

                  {(creationType === 'lp' || creationType === 'test_lp') ? (
                    <IntakeForm onSubmit={handleSubmit} onChange={handleFormChange} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} userPlan={profile?.plan || 'free'} retryMode={generationFailed} />
                  ) : creationType === 'ad' ? (
                    <AdImageIntakeForm onSubmit={handleAdSubmit} onChange={(d) => { setAdImageSize(d.imageSize || '1:1'); setAdProductName(d.productName || ''); }} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} retryMode={generationFailed} />
                  ) : (
                    <VideoIntakeForm onSubmit={handleVideoSubmit} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} retryMode={generationFailed} />
                  )}
                </motion.div>
              </div>
          </div>

          {(creationType === 'lp' || creationType === 'test_lp') && (
            <div className="hidden lg:flex lg:w-1/2 flex-col bg-card overflow-hidden relative">
              <div className="sticky top-0 z-10 px-4 py-3 bg-card/90 backdrop-blur-md border-b border-border flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{t('new.livePreview')}</span>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-destructive/50" />
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-500/50" />
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/50" />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto">
                <LandingPagePreview sections={previewSections} styleSeed={styleSeed} productName={liveData.productName || 'Your Product'} language={liveData.language} price={liveData.price} currency={liveData.currency} />
              </div>
            </div>
          )}

          {creationType === 'ad' && (
            <div className="hidden lg:flex lg:w-1/2 flex-col bg-card overflow-hidden relative items-center justify-center">
              <div className="text-center p-8 space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
                  <Image className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-lg font-bold text-foreground">Ad Preview</h3>
                <p className="text-sm text-muted-foreground max-w-xs">Your generated ad image will appear here after generation.</p>
              </div>
            </div>
          )}

          {creationType === 'video' && (
            <VideoPreviewPanel isGenerating={generating} />
          )}
        </div>
      </main>
    </div>
  );
}
