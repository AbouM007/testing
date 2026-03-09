import { useState } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, Globe, Code2, Share2, Smartphone, Monitor } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { LandingPagePreview } from '@/components/LandingPagePreview';

import { MOCK_PROJECTS, generateMockSections } from '@/lib/mock-data';

export default function ProjectPreview() {
  const { id } = useParams();
  const location = useLocation();
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('mobile');
  const [published, setPublished] = useState(false);

  // Use data from navigation state if available, otherwise fall back to mock data
  const stateData = location.state as any;
  const project = stateData?.formData ? {
    id: id || 'new',
    name: stateData.formData.productName,
    description: stateData.formData.productDescription,
    styleSeed: stateData.styleSeed,
    sections: stateData.sections,
    status: 'ready' as const,
    slug: stateData.formData.productName.toLowerCase().replace(/\s+/g, '-'),
    targetCountry: stateData.formData.targetCountry,
    price: stateData.formData.price,
    currency: stateData.formData.currency,
    language: stateData.formData.language,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } : (MOCK_PROJECTS.find(p => p.id === id) || {
    id: id || 'new',
    name: 'New Project',
    description: 'Your freshly generated landing page',
    styleSeed: { hex: '#7C3AED', lightingStyle: 'studio' as const, cameraAngle: 'hero' as const, mood: 'premium' as const },
    sections: generateMockSections('New Project', 'Your freshly generated landing page'),
    status: 'ready' as const,
    slug: 'new-project',
    targetCountry: 'United States',
    price: '99',
    currency: 'USD',
    language: 'English',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-16">
        {/* Toolbar */}
        <div className="sticky top-16 z-40 glass border-b border-border px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/dashboard" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
            <span className="text-muted-foreground/30">|</span>
            <h1 className="text-sm font-semibold text-foreground truncate max-w-[200px]">{project.name}</h1>
            {/* Style seed indicator */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
              <div className="w-3 h-3 rounded-full" style={{ background: project.styleSeed.hex }} />
              <span>{project.styleSeed.hex}</span>
              <span>•</span>
              <span className="capitalize">{project.styleSeed.mood}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View toggle */}
            <div className="flex items-center bg-secondary rounded-lg p-0.5 gap-0.5">
              <button
                onClick={() => setViewMode('mobile')}
                className={`p-2 rounded-md transition-colors ${viewMode === 'mobile' ? 'bg-background shadow-sm' : ''}`}
              >
                <Smartphone className="w-4 h-4 text-foreground" />
              </button>
              <button
                onClick={() => setViewMode('desktop')}
                className={`p-2 rounded-md transition-colors ${viewMode === 'desktop' ? 'bg-background shadow-sm' : ''}`}
              >
                <Monitor className="w-4 h-4 text-foreground" />
              </button>
            </div>
            <button className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80 transition-colors">
              <Code2 className="w-3.5 h-3.5" /> Export
            </button>
            <button
              onClick={() => setPublished(!published)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-all ${
                published
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90'
              }`}
            >
              {published ? (
                <><Globe className="w-3.5 h-3.5" /> Published</>
              ) : (
                <><Share2 className="w-3.5 h-3.5" /> Publish</>
              )}
            </button>
          </div>
        </div>

        {/* Slug display when published */}
        {published && (
          <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-6 py-2 text-center">
            <span className="text-xs text-emerald-400">
              🌍 Live at{' '}
              <code className="font-mono bg-emerald-500/10 px-2 py-0.5 rounded">
                pagez.ai/{project.slug}
              </code>
            </span>
          </div>
        )}

        {/* Preview frame */}
        <div className="flex justify-center py-10 px-4">
          <div
            className={`bg-card shadow-2xl overflow-hidden transition-all duration-500 ${
              viewMode === 'mobile'
                ? 'w-full max-w-sm rounded-[2rem] border-4 border-border'
                : 'w-full max-w-4xl rounded-xl border border-border'
            }`}
          >
            <LandingPagePreview
              sections={project.sections}
              styleSeed={project.styleSeed}
              productName={project.name}
              generatedImages={stateData?.generatedImages || []}
              language={(project as any).language || 'English'}
              price={(project as any).price}
              currency={(project as any).currency}
              projectId={project.id}
              textContent={stateData?.textContent}
              isNonLatin={stateData?.isNonLatin || false}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
