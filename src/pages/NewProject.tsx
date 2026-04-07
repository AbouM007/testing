import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Loader2, AlertTriangle, CreditCard } from 'lucide-react';

import { IntakeForm } from '@/components/IntakeForm';
import { AdImageIntakeForm } from '@/components/AdImageIntakeForm';
import { AdPreviewMockup } from '@/components/AdPreviewMockup';
import { VideoIntakeForm } from '@/components/VideoIntakeForm';

import { VideoPreviewPanel } from '@/components/VideoGeneratingOverlay';
import { CreationTypeSidebar, CreationType } from '@/components/CreationTypeSidebar';
import { MobileCreationPicker } from '@/components/MobileCreationPicker';
import { useIsMobile } from '@/hooks/use-mobile';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { AuthModal } from '@/components/AuthModal';
import { IntakeFormData, LP_TYPES, AdIntakeFormData, AD_IMAGE_CREDIT_COST, VideoIntakeFormData, VIDEO_AD_CREDIT_COST, getVideoAdCreditCost, AdImageSize } from '@/types/project';
import { generateStyleSeed, generateMockSections } from '@/lib/mock-data';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';
import { useOnboardingFlow } from '@/hooks/useOnboardingFlow';
import { getLpProjectCost, getVideoProjectCost, PROJECT_COSTS } from '@/lib/project-costs';

export default function NewProject() {
  const { user, profile, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const { flow: onboardingFlow } = useOnboardingFlow();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [mobileTypeChosen, setMobileTypeChosen] = useState(false);
  const [creationType, setCreationType] = useState<CreationType>('test_lp');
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
  const isProjectsModel = profile?.pricing_model === 'projects';

  const getInsufficientBalanceMessage = (needed: number, have: number) => {
    if (isProjectsModel) {
      return `You need ${needed} ${needed === 1 ? 'project' : 'projects'} but have ${have}. Please choose a plan.`;
    }

    return t('newProject.needCredits', { needed: String(needed), have: String(have) });
  };

  const getBalanceFailureMessage = () => {
    if (isProjectsModel) {
      return 'Unable to process project quota. Please try again.';
    }

    return t('newProject.creditsFailed');
  };
  

  // No credit-gate on page entry — all users can browse the creation flow.
  // Credits are checked only when the user clicks the final Generate button.

  useEffect(() => {
    const stored = sessionStorage.getItem('pendingGenerationData');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        pendingFormData.current = parsed;
        setLiveData(parsed);
      } catch {}
    }
    // Also restore creation type for video/ad pending data
    if (sessionStorage.getItem('pendingVideoGenerationData')) {
      setCreationType('video');
      setMobileTypeChosen(true);
    } else if (sessionStorage.getItem('pendingHgVideoGenerationData')) {
      setCreationType('hg_video');
      setMobileTypeChosen(true);
    } else if (sessionStorage.getItem('pendingUgcV3GenerationData')) {
      setCreationType('ugc_v3');
      setMobileTypeChosen(true);
    } else if (sessionStorage.getItem('pendingAdGenerationData')) {
      setCreationType('ad');
      setMobileTypeChosen(true);
    }
  }, []);

  useEffect(() => {
    if (user && !generating && !autoGenerateTriggered.current && !generationInProgress.current) {
      // Check all pending data keys
      const pendingLp = sessionStorage.getItem('pendingGenerationData');
      const pendingAd = sessionStorage.getItem('pendingAdGenerationData');
      const pendingVideo = sessionStorage.getItem('pendingVideoGenerationData');
      const pendingHgVideo = sessionStorage.getItem('pendingHgVideoGenerationData');
      const pendingKey = pendingLp ? 'pendingGenerationData' : pendingAd ? 'pendingAdGenerationData' : pendingHgVideo ? 'pendingHgVideoGenerationData' : pendingVideo ? 'pendingVideoGenerationData' : null;
      const pendingRaw = pendingLp || pendingAd || pendingHgVideo || pendingVideo;

      if (pendingRaw && pendingKey) {
        autoGenerateTriggered.current = true;

        const resumeAfterAuth = async () => {
          // Fetch fresh profile with retry (profile trigger may not have completed yet)
          let freshProfile: { plan: string; credits: number } | null = null;
          for (let attempt = 0; attempt < 5; attempt++) {
            const { data: p } = await supabase
              .from('profiles').select('plan, credits').eq('id', user.id).maybeSingle();
            if (p) { freshProfile = p; break; }
            await new Promise(r => setTimeout(r, 800));
          }

          const isPaid = freshProfile?.plan && freshProfile.plan !== 'free';
          const hasEnoughCredits = (freshProfile?.credits ?? 0) >= 5;

          if (!isPaid || !hasEnoughCredits) {
            // Save the project as pending_payment so it appears in the dashboard
            const data = JSON.parse(pendingRaw);
            const flowType = pendingKey === 'pendingHgVideoGenerationData' ? 'hg_video_ad'
              : pendingKey === 'pendingVideoGenerationData' ? 'video_ad'
              : pendingKey === 'pendingAdGenerationData' ? 'ad_image' : 'test_lp';

            const { error: insertErr } = await supabase.from('projects').insert({
              user_id: user.id,
              name: data.productName || 'Untitled Project',
              description: data.productDescription || '',
              target_country: data.targetCountry || 'Morocco',
              price: data.price || '',
              currency: data.currency || 'MAD',
              language: data.language || 'English',
              image_url: data.imageUrl || null,
              brand_color: Array.isArray(data.brandColor) ? data.brandColor.join(',') : (data.brandColor || '#7C3AED'),
              style_seed: { hex: data.brandColor || ['#7C3AED'] } as any,
              sections: [] as any,
              generated_images: [] as any,
              text_content: { intake_inputs: data } as any,
              is_non_latin: false,
              status: 'pending_payment',
              generation_flow: flowType,
            });

            if (insertErr) {
              console.error('Failed to save draft project:', insertErr);
              toast.error('Failed to save your project. Please try again.');
            }

            sessionStorage.removeItem(pendingKey);
            toast.info('Please choose a plan to start generating.');
            navigate('/choose-plan');
            return;
          }

          // User has a paid plan — proceed with generation
          sessionStorage.removeItem(pendingKey);
          try {
            const data = JSON.parse(pendingRaw);
            setPostAuthProcessing(true);

            if (pendingKey === 'pendingHgVideoGenerationData') {
              setCreationType('hg_video');
              setMobileTypeChosen(true);
              handleVideoSubmit(data);
            } else if (pendingKey === 'pendingVideoGenerationData') {
              setCreationType('video');
              setMobileTypeChosen(true);
              handleVideoSubmit(data);
            } else if (pendingKey === 'pendingAdGenerationData') {
              setCreationType('ad');
              setMobileTypeChosen(true);
              handleAdSubmit(data);
            } else {
              pendingFormData.current = null;
              doGenerate(data);
            }
          } catch {
            setPostAuthProcessing(false);
          }
        };

        resumeAfterAuth();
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
    console.log('[GEN-DEBUG] handleSubmit called, user:', !!user, 'generating:', generating, 'generationInProgress:', generationInProgress.current);
    if (!user) {
      pendingFormData.current = data;
      const { imageFile, productImageBase64, ...serializableData } = data;
      sessionStorage.setItem('pendingGenerationData', JSON.stringify(serializableData));
      setShowAuthModal(true);
      return;
    }

    // Check if user is blocked from generating
    if (profile?.generation_blocked) {
      console.log('[GEN-DEBUG] BLOCKED: generation_blocked is true');
      toast.error(t('gen.blocked') || 'Generation is temporarily unavailable for your account. Please contact support.');
      return;
    }

    // Check if user is on cooldown
    if (profile?.generation_cooldown_until) {
      const cooldownEnd = new Date(profile.generation_cooldown_until);
      if (cooldownEnd > new Date()) {
        const remainingMs = cooldownEnd.getTime() - Date.now();
        const remainingMin = Math.ceil(remainingMs / 60000);
        console.log('[GEN-DEBUG] BLOCKED: cooldown active, remaining:', remainingMin, 'min, cooldownEnd:', profile.generation_cooldown_until);
        toast.error(t('newProject.cooldown', { min: String(remainingMin) }));
        return;
      }
    }

    const creditCost = LP_TYPES.find(lp => lp.value === (data.lpType || 'simple'))?.credits || 5;
    const projectCost = getLpProjectCost(data.lpType || 'simple');
    const requiredBalance = isProjectsModel ? projectCost : creditCost;
    const userBalance = isProjectsModel ? (profile?.quota_projects ?? 0) : (profile?.credits ?? 0);

    if (userBalance < requiredBalance) {
      console.log('[GEN-DEBUG] BLOCKED: insufficient balance, need:', requiredBalance, 'have:', userBalance, 'pricingModel:', profile?.pricing_model);
      toast.error(getInsufficientBalanceMessage(requiredBalance, userBalance));
      navigate('/choose-plan');
      return;
    }

    // Show overlay immediately so user sees progress right away
    setGenerating(true);
    setLiveData(data);
    console.log('[GEN-DEBUG] handleSubmit passed all checks, calling doGenerate');

    await doGenerate(data);
  };

  const doGenerate = async (data: IntakeFormData) => {
    if (generationInProgress.current) {
      console.log('[GEN-DEBUG] BLOCKED: generationInProgress.current is already true');
      return;
    }
    generationInProgress.current = true;
    console.log('[GEN-DEBUG] doGenerate started');

    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (!currentUser) {
      toast.error(t('newProject.signIn'));
      generationInProgress.current = false;
      return;
    }

    // Fetch fresh profile
    let freshProfile: { credits: number; quota_projects: number; plan: string; pricing_model: string } | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: profileData, error: profileError } = await supabase
        .from('profiles').select('credits, quota_projects, plan, pricing_model').eq('id', currentUser.id).maybeSingle();
      if (profileData) { freshProfile = profileData; break; }
      console.warn(`Profile fetch attempt ${attempt + 1} failed:`, profileError?.message || 'no data');
      await new Promise(r => setTimeout(r, 1500));
    }

    if (!freshProfile) {
      console.error('Profile not found after retries for user:', currentUser.id);
      console.log('[GEN-DEBUG] BLOCKED: freshProfile is null after retries');
      toast.error(t('newProject.loadFailed'));
      generationInProgress.current = false;
      return;
    }

    const creditCost = LP_TYPES.find(lp => lp.value === (data.lpType || 'simple'))?.credits || 5;
    const projectCost = getLpProjectCost(data.lpType || 'simple');
    const isFreshProjectsModel = freshProfile.pricing_model === 'projects';
    const requiredBalance = isFreshProjectsModel ? projectCost : creditCost;
    const availableBalance = isFreshProjectsModel ? (freshProfile.quota_projects ?? 0) : Math.floor(freshProfile.credits ?? 0);

    if (availableBalance < requiredBalance) {
      toast.error(getInsufficientBalanceMessage(requiredBalance, availableBalance));
      navigate('/choose-plan');
      generationInProgress.current = false;
      setGenerating(false);
      return;
    }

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
        is_non_latin: false, status: 'generating', generation_flow: creationType === 'test_lp' ? 'test_lp' : 'subscribe',
      })
      .select('id').single();

    if (insertError || !insertedProject) {
      console.error('Failed to create project:', insertError);
      console.log('[GEN-DEBUG] BLOCKED: project insert failed:', insertError?.message);
      toast.error(t('newProject.somethingWrong'));
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }

    const projectId = insertedProject.id;

    const deductionRpc = isFreshProjectsModel ? 'deduct_project_quota' : 'deduct_credit';
    const deductionPayload = isFreshProjectsModel
      ? { p_user_id: currentUser.id, p_project_id: projectId, p_amount: projectCost }
      : { p_user_id: currentUser.id, p_project_id: projectId, p_amount: creditCost };
    console.log('[GEN-DEBUG] Calling RPC:', deductionRpc, 'with payload:', JSON.stringify(deductionPayload));
    const { data: balanceOk, error: rpcError } = await supabase.rpc(deductionRpc as 'deduct_project_quota', deductionPayload as any);
    console.log('[GEN-DEBUG] RPC result:', { balanceOk, rpcError: rpcError?.message, rpcCode: rpcError?.code, rpcDetails: rpcError?.details });
    if (rpcError || !balanceOk) {
      console.error(`${deductionRpc} error:`, rpcError || 'returned false');
      console.log('[GEN-DEBUG] BLOCKED: balance deduction failed');
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error(getBalanceFailureMessage());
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

    console.log('[GEN-DEBUG] Invoking generate-landing-images edge function for project:', projectId);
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

    // Redirect to dashboard immediately — project shows as "generating" there
    toast.success(t('newProject.generationStarted') || 'Generation started!', {
      description: t('newProject.generationStartedDesc') || 'Your project is being generated. Track progress in your dashboard.',
      duration: 5000,
      icon: '🚀',
      style: {
        background: 'hsl(var(--primary))',
        color: 'hsl(var(--primary-foreground))',
        border: '1px solid hsl(var(--primary))',
        fontSize: '14px',
        fontWeight: 600,
      },
      descriptionClassName: '!text-primary-foreground/80',
    });
    navigate('/dashboard');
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

    const userBalance = isProjectsModel ? (profile?.quota_projects ?? 0) : (profile?.credits ?? 0);
    const requiredBalance = isProjectsModel ? PROJECT_COSTS.ad_image : AD_IMAGE_CREDIT_COST;

    if (userBalance < requiredBalance) {
      toast.error(getInsufficientBalanceMessage(requiredBalance, userBalance));
      navigate('/choose-plan');
      return;
    }

    setGenerating(true);

    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (!currentUser) {
      toast.error(t('newProject.signIn'));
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
        productImageBase64ForEdge = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(data.imageFile!);
        });
      } else if (data.productImageBase64) {
        productImageBase64ForEdge = data.productImageBase64;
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
      toast.error(t('newProject.somethingWrong'));
      setGenerating(false);
      return;
    }

    const projectId = insertedProject.id;


    const deductionRpc = isProjectsModel ? 'deduct_project_quota' : 'deduct_credit';
    const deductionPayload = isProjectsModel
      ? { p_user_id: currentUser.id, p_project_id: projectId, p_amount: PROJECT_COSTS.ad_image }
      : { p_user_id: currentUser.id, p_project_id: projectId, p_amount: AD_IMAGE_CREDIT_COST };
    console.log('[GEN-DEBUG-AD] Calling RPC:', deductionRpc, 'with payload:', JSON.stringify(deductionPayload));
    const { data: balanceOk, error: rpcError } = await supabase.rpc(deductionRpc as 'deduct_project_quota', deductionPayload as any);
    console.log('[GEN-DEBUG-AD] RPC result:', { balanceOk, rpcError: rpcError?.message });
    if (rpcError || !balanceOk) {
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error(getBalanceFailureMessage());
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

    // Redirect to dashboard immediately
    toast.success(t('newProject.generationStarted') || 'Generation started!', {
      description: t('newProject.generationStartedDesc') || 'Your project is being generated. Track progress in your dashboard.',
      duration: 5000,
      icon: '🚀',
      style: {
        background: 'hsl(var(--primary))',
        color: 'hsl(var(--primary-foreground))',
        border: '1px solid hsl(var(--primary))',
        fontSize: '14px',
        fontWeight: 600,
      },
      descriptionClassName: '!text-primary-foreground/80',
    });
    navigate('/dashboard');
  };

  const handleVideoSubmit = async (data: VideoIntakeFormData) => {
    setGenerationFailed(false);
    if (!user) {
      const { imageFile, productImageBase64, ...serializableData } = data;
      const storageKey = creationType === 'hg_video' || creationType === 'ugc_v2' ? 'pendingHgVideoGenerationData' : 'pendingVideoGenerationData';
      sessionStorage.setItem(storageKey, JSON.stringify(serializableData));
      setShowAuthModal(true);
      return;
    }

    if (profile?.generation_blocked) {
      toast.error(t('gen.blocked') || 'Generation is temporarily unavailable.');
      return;
    }

    const videoCreditCost = getVideoAdCreditCost(data.videoLength || 15);
    const videoProjectCost = getVideoProjectCost(data.videoLength || 15);
    const userBalance = isProjectsModel ? (profile?.quota_projects ?? 0) : (profile?.credits ?? 0);
    const requiredBalance = isProjectsModel ? videoProjectCost : videoCreditCost;
    if (userBalance < requiredBalance) {
      toast.error(getInsufficientBalanceMessage(requiredBalance, userBalance));
      navigate('/choose-plan');
      return;
    }

    generationInProgress.current = true;
    setGenerating(true);

    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (!currentUser) {
      toast.error(t('newProject.signIn'));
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

      const convertWebpToPng = async (blob: Blob): Promise<Blob> => {
        if (blob.type !== 'image/webp') return blob;

        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;

        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');

        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();

        const pngBlob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob(resolve, 'image/png');
        });

        if (!pngBlob) throw new Error('Failed to convert WEBP to PNG');
        return pngBlob;
      };

      const tempId = crypto.randomUUID();
      if (imageBlob) {
        imageBlob = await convertWebpToPng(imageBlob);
        const ext = imageBlob.type === 'image/jpeg' ? 'jpg' : 'png';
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
            selectedScript: data.selectedScript, timeline: data.timeline, showCaptions: data.showCaptions || false,
          },
        } as any,
        is_non_latin: false, status: 'generating', generation_flow: creationType === 'hg_video' ? 'hg_video_ad' : creationType === 'ugc_v2' ? 'ugc_v2_ad' : creationType === 'ugc_v3' ? 'ugc_v3_ad' : 'video_ad',
      })
      .select('id').single();

    if (insertError || !insertedProject) {
      toast.error(t('newProject.somethingWrong'));
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }

    const projectId = insertedProject.id;

    const deductionRpc = isProjectsModel ? 'deduct_project_quota' : 'deduct_credit';
    const deductionPayload = isProjectsModel
      ? { p_user_id: currentUser.id, p_project_id: projectId, p_amount: videoProjectCost }
      : { p_user_id: currentUser.id, p_project_id: projectId, p_amount: videoCreditCost };
    const { data: balanceOk, error: rpcError } = await supabase.rpc(deductionRpc as 'deduct_project_quota', deductionPayload as any);
    if (rpcError || !balanceOk) {
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error(getBalanceFailureMessage());
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }
    await refreshProfile();

    // Invoke the correct edge function for the selected video flow
    const videoFunctionName = creationType === 'hg_video' ? 'generate-hg-video-ad' : creationType === 'ugc_v2' ? 'generate-ugc-v2-ad' : creationType === 'ugc_v3' ? 'generate-ugc-v3-ad' : 'generate-video-ad';

    supabase.functions.invoke(videoFunctionName, {
      body: {
        projectId, productName: data.productName, productDescription: data.productDescription,
        targetCountry: data.targetCountry, language: data.language, dialect: data.dialect,
        videoType: data.videoType, videoSize: data.videoSize, videoLength: data.videoLength,
        presenterGender: data.presenterGender, ageRange: data.ageRange,
        script: data.selectedScript, timeline: data.timeline,
        productImageUrl, productImageBase64: productImageBase64ForEdge,
        brandColor: brandColors, showCaptions: data.showCaptions || false,
        showDesignElements: data.showDesignElements !== false,
      },
    }).catch(err => console.warn(`${videoFunctionName} invoke error:`, err));

    // Redirect to dashboard immediately
    toast.success(t('newProject.generationStarted') || 'Generation started!', {
      description: t('newProject.generationStartedDesc') || 'Your project is being generated. Track progress in your dashboard.',
      duration: 5000,
      icon: '🚀',
      style: {
        background: 'hsl(var(--primary))',
        color: 'hsl(var(--primary-foreground))',
        border: '1px solid hsl(var(--primary))',
        fontSize: '14px',
        fontWeight: 600,
      },
      descriptionClassName: '!text-primary-foreground/80',
    });
    navigate('/dashboard');
  };


  const previewSections = liveData.productName
    ? generateMockSections(liveData.productName, liveData.productDescription || 'Your amazing product')
    : generateMockSections('Your Product', 'Add a product name to see your live preview populate here.');

  return (
    <div className="min-h-screen bg-background">
      <AuthModal
        open={showAuthModal}
        onClose={() => { setShowAuthModal(false); pendingFormData.current = null; }}
        onAuthenticated={handleAuthSuccess}
      />
      <AnimatePresence>
        {postAuthProcessing && !generating && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-sm font-medium text-foreground">{t('newProject.preparing')}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile: full-screen type picker before form */}
      {isMobile && !mobileTypeChosen && !generating && !postAuthProcessing && (
        <div className="flex-1 flex flex-col pt-14">
          <MobileCreationPicker onSelect={(type) => { setCreationType(type); setMobileTypeChosen(true); }} />
        </div>
      )}

      {/* Main content — hidden on mobile until type is chosen */}
      {(!isMobile || mobileTypeChosen || generating || postAuthProcessing) && (
      <main className="pt-14 h-screen flex overflow-hidden">
        {/* Creation Type Sidebar – desktop only */}
        <div className="hidden md:block">
          <CreationTypeSidebar value={creationType} onChange={setCreationType} />
        </div>

        <div className="flex-1 flex overflow-hidden">
          <div className="w-full lg:w-1/2 overflow-y-auto border-e border-border">
            {/* Creation Type Toggle – mobile only, pinned below navbar */}
            <div className="md:hidden sticky top-0 z-20 bg-background/95 backdrop-blur-md border-b border-border">
              <CreationTypeSidebar value={creationType} onChange={(type) => { setCreationType(type); }} />
            </div>

            <div className="p-8 lg:p-12">
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Sparkles className="w-4 h-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-primary">
                    {creationType === 'ad' ? t('newProject.adBadge') : creationType === 'video' ? t('newProject.videoBadge') : creationType === 'hg_video' ? t('newProject.hgVideoBadge') : creationType === 'ugc_v2' ? t('newProject.ugcV2Badge') : creationType === 'ugc_v3' ? t('newProject.ugcV3Badge') : creationType === 'test_lp' ? t('newProject.lpBadge') : t('new.badge')}
                    </span>
                  </div>
                  <h1 className="text-2xl font-black text-foreground tracking-tight mb-2">
                    {creationType === 'ad' ? t('newProject.adTitle') : creationType === 'video' ? t('newProject.videoTitle') : creationType === 'hg_video' ? t('newProject.hgVideoTitle') : creationType === 'ugc_v2' ? t('newProject.ugcV2Title') : creationType === 'ugc_v3' ? t('newProject.ugcV3Title') : creationType === 'test_lp' ? t('newProject.lpTitle') : t('new.title')}
                  </h1>
                  <p className="text-sm text-muted-foreground mb-10">
                    {creationType === 'ad' ? t('newProject.adDesc') : creationType === 'video' ? t('newProject.videoDesc') : creationType === 'hg_video' ? t('newProject.hgVideoDesc') : creationType === 'ugc_v2' ? t('newProject.ugcV2Desc') : creationType === 'ugc_v3' ? t('newProject.ugcV3Desc') : creationType === 'test_lp' ? t('newProject.lpDesc') : t('new.desc')}
                  </p>

                  {creationType === 'test_lp' ? (
                    <IntakeForm onSubmit={handleSubmit} onChange={handleFormChange} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} userPlan={profile?.plan || 'free'} retryMode={generationFailed} pricingModel={profile?.pricing_model ?? 'credits'} userQuota={profile?.quota_projects ?? 0} />
                  ) : creationType === 'ad' ? (
                    <AdImageIntakeForm onSubmit={handleAdSubmit} onChange={(d) => { setAdImageSize(d.imageSize || '1:1'); setAdProductName(d.productName || ''); }} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} retryMode={generationFailed} pricingModel={profile?.pricing_model ?? 'credits'} userQuota={profile?.quota_projects ?? 0} />
                  ) : creationType === 'video' || creationType === 'hg_video' || creationType === 'ugc_v2' || creationType === 'ugc_v3' ? (
                    <VideoIntakeForm onSubmit={handleVideoSubmit} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} retryMode={generationFailed} isHgFlow={creationType === 'hg_video' || creationType === 'ugc_v2' || creationType === 'ugc_v3'} isUgcV2={creationType === 'ugc_v2'} isUgcV3={creationType === 'ugc_v3'} pricingModel={profile?.pricing_model ?? 'credits'} userQuota={profile?.quota_projects ?? 0} />
                  ) : null}
                </motion.div>
              </div>
          </div>

          {creationType === 'test_lp' && (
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
            <div className="hidden lg:flex lg:w-1/2 flex-col bg-card overflow-hidden relative items-center justify-center p-8">
              <AdPreviewMockup imageSize={adImageSize} productName={adProductName} />
            </div>
          )}

          {(creationType === 'video' || creationType === 'hg_video' || creationType === 'ugc_v2') && (
            <VideoPreviewPanel isGenerating={generating} />
          )}
        </div>
      </main>
      )}
    </div>
  );
}
