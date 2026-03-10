import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Sparkles, Loader2 } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { IntakeForm } from '@/components/IntakeForm';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { IntakeFormData } from '@/types/project';
import { generateStyleSeed, generateMockSections } from '@/lib/mock-data';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

export default function NewProject() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [generating, setGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState('');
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

  // Style seed derived from brandColor
  const styleSeed = {
    ...generateStyleSeed(),
    hex: liveData.brandColor || '#7C3AED',
  };

  const handleFormChange = (data: IntakeFormData) => {
    setLiveData(data);
  };

  const handleSubmit = async (data: IntakeFormData) => {
    // Check credits (pre-check only, actual deduction happens after success)
    if (!profile || profile.credits < 5) {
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
      return; // Don't deduct credit, don't save project
    }

    // Verify we actually got images before deducting credit
    if (!generatedImages.length || generatedImages.every(img => !img)) {
      toast.error('Generation produced no images. Please try again. No credits were deducted.');
      setGenerating(false);
      setGenerationStep('');
      return;
    }

    // Deduct credit only after successful generation
    const { data: creditOk } = await supabase.rpc('deduct_credit', { p_user_id: user!.id });
    if (!creditOk) {
      toast.error('Not enough credits.');
      setGenerating(false);
      return;
    }
    await refreshProfile();

    // Save project to database
    const { data: insertedProject, error: insertError } = await supabase
      .from('projects')
      .insert({
        user_id: user!.id,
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
      <main className="pt-16 h-screen flex overflow-hidden">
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
            {generating ? (
              <div className="h-full flex flex-col items-center justify-center gap-4 p-8 text-center">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
                <p className="text-sm text-muted-foreground">{generationStep}</p>
                <p className="text-xs text-muted-foreground/60">This may take 15–30 seconds</p>
              </div>
            ) : (
              <LandingPagePreview
                sections={previewSections}
                styleSeed={styleSeed}
                productName={liveData.productName || 'Your Product'}
                language={liveData.language}
                price={liveData.price}
                currency={liveData.currency}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
