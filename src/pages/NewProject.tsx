import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Loader2, AlertTriangle, CreditCard } from 'lucide-react';

import { IntakeForm } from '@/components/IntakeForm';
import { AdImageIntakeForm } from '@/components/AdImageIntakeForm';
import { AdPreviewMockup } from '@/components/AdPreviewMockup';
import { VideoIntakeForm } from '@/components/VideoIntakeForm';
import { NewVideoIntakeForm } from '@/components/NewVideoIntakeForm';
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
    if (sessionStorage.getItem('pendingSeedanceVideoGenerationData')) {
      setCreationType('seedance_video');
      setMobileTypeChosen(true);
    } else if (sessionStorage.getItem('pendingNewVideoGenerationData')) {
      setCreationType('new_video');
      setMobileTypeChosen(true);
    } else if (sessionStorage.getItem('pendingVideoGenerationData')) {
      setCreationType('video');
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
      const pendingSeedanceVideo = sessionStorage.getItem('pendingSeedanceVideoGenerationData');
      const pendingNewVideo = sessionStorage.getItem('pendingNewVideoGenerationData');
      const pendingKey = pendingLp ? 'pendingGenerationData' : pendingAd ? 'pendingAdGenerationData' : pendingSeedanceVideo ? 'pendingSeedanceVideoGenerationData' : pendingNewVideo ? 'pendingNewVideoGenerationData' : pendingVideo ? 'pendingVideoGenerationData' : null;
      const pendingRaw = pendingLp || pendingAd || pendingSeedanceVideo || pendingNewVideo || pendingVideo;

      if (pendingRaw && pendingKey) {
        autoGenerateTriggered.current = true;

        const resumeAfterAuth = async () => {
          // Fetch fresh profile to check plan
          const { data: freshProfile } = await supabase
            .from('profiles').select('plan, credits').eq('id', user.id).maybeSingle();

          const isPaid = freshProfile?.plan && freshProfile.plan !== 'free';

          if (!isPaid) {
            // Save the project as pending_payment so it appears in the dashboard
            try {
              const data = JSON.parse(pendingRaw);
              const flowType = pendingKey === 'pendingSeedanceVideoGenerationData' ? 'seedance_video_ad'
                : pendingKey === 'pendingNewVideoGenerationData' ? 'new_video_ad'
                : pendingKey === 'pendingVideoGenerationData' ? 'video_ad'
                : pendingKey === 'pendingAdGenerationData' ? 'ad_image' : 'subscribe';

              await supabase.from('projects').insert({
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
            } catch (err) {
              console.warn('Failed to save draft project:', err);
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

            if (pendingKey === 'pendingSeedanceVideoGenerationData') {
              setCreationType('seedance_video');
              setMobileTypeChosen(true);
              handleSeedanceVideoSubmit(data);
            } else if (pendingKey === 'pendingNewVideoGenerationData') {
              setCreationType('new_video');
              setMobileTypeChosen(true);
              handleNewVideoSubmit(data);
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

  /** Check if the user qualifies for the 5 welcome credits (never received before) */
  const checkWelcomeCreditsEligible = async (userId: string): Promise<boolean> => {
    const { data } = await supabase
      .from('credit_transactions')
      .select('id')
      .eq('user_id', userId)
      .eq('type', 'admin_gift')
      .eq('description', 'Welcome credits (first generation)')
      .limit(1);
    return (data?.length ?? 0) === 0;
  };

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
    const userCredits = profile?.credits ?? 0;
    const isPaid = profile?.plan && profile.plan !== 'free';
    const isWelcomeEligible = isPaid && await checkWelcomeCreditsEligible(user.id);
    const effectiveCredits = isWelcomeEligible ? userCredits + 5 : userCredits;

    if (effectiveCredits < creditCost) {
      console.log('[GEN-DEBUG] BLOCKED: insufficient credits, need:', creditCost, 'have:', effectiveCredits);
      toast.error(t('gen.insufficientCredits', { needed: String(creditCost), have: String(userCredits) }) || `You need ${creditCost} credits but only have ${userCredits}. Please top up or choose a plan.`);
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
      console.log('[GEN-DEBUG] BLOCKED: freshProfile is null after retries');
      toast.error(t('newProject.loadFailed'));
      generationInProgress.current = false;
      return;
    }

    const creditCost = LP_TYPES.find(lp => lp.value === (data.lpType || 'simple'))?.credits || 5;

    // Grant welcome credits if eligible (first generation ever for paid users)
    const isPaidUser = freshProfile.plan && freshProfile.plan !== 'free';
    if (isPaidUser) {
      const welcomeEligible = await checkWelcomeCreditsEligible(currentUser.id);
      if (welcomeEligible) {
        await supabase.rpc('add_credits', {
          p_user_id: currentUser.id, p_amount: 5, p_type: 'admin_gift',
          p_description: 'Welcome credits (first generation)', p_performed_by: currentUser.id,
        });
        toast.success('🎁 5 welcome credits added to your balance!');
        // Re-fetch profile to get updated credits
        const { data: updatedProfile } = await supabase
          .from('profiles').select('credits').eq('id', currentUser.id).maybeSingle();
        if (updatedProfile) freshProfile.credits = updatedProfile.credits;
      }
    }

    if (freshProfile.credits < creditCost) {
      toast.error(t('gen.insufficientCredits', { needed: String(creditCost), have: String(Math.floor(freshProfile.credits)) }) || `You need ${creditCost} credits but only have ${Math.floor(freshProfile.credits)}. Please top up or choose a plan.`);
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

    // Deduct credits
    const { data: creditOk, error: rpcError } = await supabase.rpc('deduct_credit', {
      p_user_id: currentUser.id, p_project_id: projectId, p_amount: creditCost,
    });
    if (rpcError || !creditOk) {
      console.error('deduct_credit error:', rpcError || 'returned false');
      console.log('[GEN-DEBUG] BLOCKED: credit deduction failed');
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error(t('newProject.creditsFailed'));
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

    const isPaid = profile?.plan && profile.plan !== 'free';
    const isWelcomeEligible = isPaid && await checkWelcomeCreditsEligible(user.id);
    const userCredits = profile?.credits ?? 0;
    const effectiveCredits = isWelcomeEligible ? userCredits + 5 : userCredits;

    if (effectiveCredits < AD_IMAGE_CREDIT_COST) {
      toast.error(t('newProject.needCredits', { needed: String(AD_IMAGE_CREDIT_COST), have: String(userCredits) }));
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

    // Grant welcome credits if eligible, then deduct
    const isPaidUser2 = profile?.plan && profile.plan !== 'free';
    if (isPaidUser2) {
      const welcomeEligible = await checkWelcomeCreditsEligible(currentUser.id);
      if (welcomeEligible) {
        await supabase.rpc('add_credits', {
          p_user_id: currentUser.id, p_amount: 5, p_type: 'admin_gift',
          p_description: 'Welcome credits (first generation)', p_performed_by: currentUser.id,
        });
        toast.success('🎁 5 welcome credits added to your balance!');
      }
    }

    const { data: creditOk, error: rpcError } = await supabase.rpc('deduct_credit', {
      p_user_id: currentUser.id, p_project_id: projectId, p_amount: AD_IMAGE_CREDIT_COST,
    });
    if (rpcError || !creditOk) {
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error(t('newProject.creditsFailed'));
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
      sessionStorage.setItem('pendingVideoGenerationData', JSON.stringify(serializableData));
      setShowAuthModal(true);
      return;
    }

    if (profile?.generation_blocked) {
      toast.error(t('gen.blocked') || 'Generation is temporarily unavailable.');
      return;
    }

    const videoCreditCost = getVideoAdCreditCost(data.videoLength || 15);
    const userCredits = profile?.credits ?? 0;
    if (userCredits < videoCreditCost) {
      toast.error(t('newProject.needCredits', { needed: String(videoCreditCost), have: String(userCredits) }));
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
      toast.error(t('newProject.somethingWrong'));
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }

    const projectId = insertedProject.id;

    // Deduct credits
    const { data: creditOk, error: rpcError } = await supabase.rpc('deduct_credit', {
      p_user_id: currentUser.id, p_project_id: projectId, p_amount: videoCreditCost,
    });
    if (rpcError || !creditOk) {
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error(t('newProject.creditsFailed'));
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

  const handleNewVideoSubmit = async (data: VideoIntakeFormData) => {
    setGenerationFailed(false);
    if (!user) {
      const { imageFile, productImageBase64, ...serializableData } = data;
      sessionStorage.setItem('pendingNewVideoGenerationData', JSON.stringify(serializableData));
      setShowAuthModal(true);
      return;
    }

    if (profile?.generation_blocked) {
      toast.error(t('gen.blocked') || 'Generation is temporarily unavailable.');
      return;
    }

    const videoCreditCost = getVideoAdCreditCost(data.videoLength || 15);
    const userCredits = profile?.credits ?? 0;
    if (userCredits < videoCreditCost) {
      toast.error(t('newProject.needCredits', { needed: String(videoCreditCost), have: String(userCredits) }));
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

    // Create project with new_video_ad flow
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
        is_non_latin: false, status: 'generating', generation_flow: 'new_video_ad',
      })
      .select('id').single();

    if (insertError || !insertedProject) {
      toast.error(t('newProject.somethingWrong'));
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }

    const projectId = insertedProject.id;

    // Deduct credits
    const { data: creditOk, error: rpcError } = await supabase.rpc('deduct_credit', {
      p_user_id: currentUser.id, p_project_id: projectId, p_amount: videoCreditCost,
    });
    if (rpcError || !creditOk) {
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error(t('newProject.creditsFailed'));
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }
    await refreshProfile();

    // Invoke HeyGen-based edge function for new video ad
    supabase.functions.invoke('generate-new-video-ad', {
      body: {
        projectId, productName: data.productName, productDescription: data.productDescription,
        targetCountry: data.targetCountry, language: data.language, dialect: data.dialect,
        videoType: data.videoType, videoSize: data.videoSize, videoLength: data.videoLength,
        presenterGender: data.presenterGender, ageRange: data.ageRange,
        script: data.selectedScript, timeline: data.timeline,
        productImageUrl, productImageBase64: productImageBase64ForEdge,
        brandColor: brandColors,
      },
    }).catch(err => console.warn('New video gen invoke error:', err));

    // Show success toast and redirect to dashboard (same as LP flow)
    toast.success('Generation started!', {
      description: 'Your video is being generated. Track progress in your dashboard.',
      duration: 5000,
      icon: '✅',
    });

    navigate('/dashboard?tab=video_ads');
  };

  const handleSeedanceVideoSubmit = async (data: VideoIntakeFormData) => {
    setGenerationFailed(false);
    if (!user) {
      const { imageFile, productImageBase64, ...serializableData } = data;
      sessionStorage.setItem('pendingSeedanceVideoGenerationData', JSON.stringify(serializableData));
      setShowAuthModal(true);
      return;
    }

    if (profile?.generation_blocked) {
      toast.error(t('gen.blocked') || 'Generation is temporarily unavailable.');
      return;
    }

    const videoCreditCost = getVideoAdCreditCost(data.videoLength || 15);
    const userCredits = profile?.credits ?? 0;
    if (userCredits < videoCreditCost) {
      toast.error(t('newProject.needCredits', { needed: String(videoCreditCost), have: String(userCredits) }));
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

    // Create project with seedance_video_ad flow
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
        is_non_latin: false, status: 'generating', generation_flow: 'seedance_video_ad',
      })
      .select('id').single();

    if (insertError || !insertedProject) {
      toast.error(t('newProject.somethingWrong'));
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }

    const projectId = insertedProject.id;

    // Deduct credits
    const { data: creditOk, error: rpcError } = await supabase.rpc('deduct_credit', {
      p_user_id: currentUser.id, p_project_id: projectId, p_amount: videoCreditCost,
    });
    if (rpcError || !creditOk) {
      await supabase.from('projects').delete().eq('id', projectId);
      toast.error(t('newProject.creditsFailed'));
      setGenerating(false);
      generationInProgress.current = false;
      return;
    }
    await refreshProfile();

    // Invoke the same video-ad edge function (for now — will be replaced with Seedance-specific function)
    supabase.functions.invoke('generate-video-ad', {
      body: {
        projectId, productName: data.productName, productDescription: data.productDescription,
        targetCountry: data.targetCountry, language: data.language, dialect: data.dialect,
        videoType: data.videoType, videoSize: data.videoSize, videoLength: data.videoLength,
        presenterGender: data.presenterGender, ageRange: data.ageRange,
        script: data.selectedScript, timeline: data.timeline,
        productImageUrl, productImageBase64: productImageBase64ForEdge,
        brandColor: brandColors,
        pipelineModel: 'seedance',
      },
    }).catch(err => console.warn('Seedance video gen invoke error:', err));

    toast.success('Generation started!', {
      description: 'Your Seedance video is being generated. Track progress in your dashboard.',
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
    navigate('/dashboard?tab=video_ads');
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
                      {creationType === 'ad' ? t('newProject.adBadge') : creationType === 'seedance_video' ? t('newProject.seedanceVideoBadge') : creationType === 'new_video' ? t('newProject.newVideoBadge') : creationType === 'video' ? t('newProject.videoBadge') : creationType === 'test_lp' ? t('newProject.lpBadge') : t('new.badge')}
                    </span>
                  </div>
                  <h1 className="text-2xl font-black text-foreground tracking-tight mb-2">
                    {creationType === 'ad' ? t('newProject.adTitle') : creationType === 'seedance_video' ? t('newProject.seedanceVideoTitle') : creationType === 'new_video' ? t('newProject.newVideoTitle') : creationType === 'video' ? t('newProject.videoTitle') : creationType === 'test_lp' ? t('newProject.lpTitle') : t('new.title')}
                  </h1>
                  <p className="text-sm text-muted-foreground mb-10">
                    {creationType === 'ad' ? t('newProject.adDesc') : creationType === 'seedance_video' ? t('newProject.seedanceVideoDesc') : creationType === 'new_video' ? t('newProject.newVideoDesc') : creationType === 'video' ? t('newProject.videoDesc') : creationType === 'test_lp' ? t('newProject.lpDesc') : t('new.desc')}
                  </p>

                  {(creationType === 'lp' || creationType === 'test_lp') ? (
                    <IntakeForm onSubmit={handleSubmit} onChange={handleFormChange} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} userPlan={profile?.plan || 'free'} retryMode={generationFailed} />
                  ) : creationType === 'ad' ? (
                    <AdImageIntakeForm onSubmit={handleAdSubmit} onChange={(d) => { setAdImageSize(d.imageSize || '1:1'); setAdProductName(d.productName || ''); }} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} retryMode={generationFailed} />
                  ) : creationType === 'new_video' ? (
                    <NewVideoIntakeForm onSubmit={handleNewVideoSubmit} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} retryMode={generationFailed} />
                  ) : creationType === 'seedance_video' ? (
                    <VideoIntakeForm onSubmit={handleSeedanceVideoSubmit} isGenerating={generating} generationStep={generationStep} userCredits={profile?.credits ?? 0} retryMode={generationFailed} />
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
            <div className="hidden lg:flex lg:w-1/2 flex-col bg-card overflow-hidden relative items-center justify-center p-8">
              <AdPreviewMockup imageSize={adImageSize} productName={adProductName} />
            </div>
          )}

          {(creationType === 'video' || creationType === 'new_video' || creationType === 'seedance_video') && (
            <VideoPreviewPanel isGenerating={generating} />
          )}
        </div>
      </main>
      )}
    </div>
  );
}
