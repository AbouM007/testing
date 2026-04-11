import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { PixelTracker } from '@/components/PixelTracker';
import { useOnboardingFlow } from '@/hooks/useOnboardingFlow';

export default function PublicLanding() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const { flow } = useOnboardingFlow();
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [ownerIsFree, setOwnerIsFree] = useState(false);
  const [versionImages, setVersionImages] = useState<string[] | null>(null);
  const [versionIndex, setVersionIndex] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!slug) return;

    const load = async () => {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('slug', slug)
        .eq('status', 'published')
        .single();

      if (error || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setProject(data);

      // Check if a specific version is requested via ?v= param
      const vParam = searchParams.get('v');
      if (vParam !== null) {
        const vIdx = parseInt(vParam, 10);
        const storedVersions = (data.text_content as any)?.lp_versions;
        if (Array.isArray(storedVersions) && storedVersions[vIdx]?.images) {
          setVersionIndex(vIdx);
          setVersionImages(storedVersions[vIdx].images);
        }
      }

      const { data: ownerProfile } = await supabase
        .from('profiles')
        .select('plan')
        .eq('id', data.user_id)
        .single();
      setOwnerIsFree(!ownerProfile || ownerProfile.plan === 'free');

      setLoading(false);

      try {
        await supabase.from('analytics_events').insert({
          project_id: data.id,
          event_type: 'view',
          ip_hash: '',
          user_agent: navigator.userAgent,
        });
      } catch {
      }
    };

    load();
  }, [slug, searchParams]);

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: '#7C3AED' }} />
      </div>
    );
  }

  if (notFound || !project) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-center px-6">
        <div>
          <h1 className="text-2xl font-bold text-white mb-2">Page Not Found</h1>
          <p className="text-gray-400">This landing page doesn't exist or isn't published yet.</p>
        </div>
      </div>
    );
  }

  const styleSeed = project.style_seed || {
    hex: project.brand_color || '#7C3AED',
    lightingStyle: 'studio',
    cameraAngle: 'hero',
    mood: 'premium',
  };

  const effectiveFlow = project.generation_flow ?? flow;
  const shouldShowWatermarkUi = effectiveFlow === 'watermark' && ownerIsFree;

  // Use version-specific images if available, otherwise fall back to project's generated_images
  const images = versionImages || (project.generated_images as string[]) || [];

  return (
    <>
      <PixelTracker
        facebookPixelId={(project as any).pixel_facebook || ''}
        tiktokPixelId={(project as any).pixel_tiktok || ''}
        snapchatPixelId={(project as any).pixel_snapchat || ''}
        googlePixelId={(project as any).pixel_google || ''}
      />

      <LandingPagePreview
        sections={project.sections || []}
        styleSeed={styleSeed}
        productName={project.name}
        generatedImages={images}
        language={project.language || 'English'}
        price={project.price}
        currency={project.currency}
        projectId={project.id}
        showWatermark={shouldShowWatermarkUi}
        versionIndex={versionIndex}
      />
    </>
  );
}
