import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useLocation, useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft, Globe, Download, Share2, Smartphone, Monitor, Pencil, Check, Loader2, Save, X } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { LandingPagePreview } from '@/components/LandingPagePreview';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { toPng, toJpeg } from 'html-to-image';

export default function ProjectPreview() {
  const { id } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('mobile');
  const [published, setPublished] = useState(false);
  const [editMode, setEditMode] = useState(searchParams.get('edit') === 'true');
  const [downloading, setDownloading] = useState(false);
  const [dbProject, setDbProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  // Editable fields
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCurrency, setEditCurrency] = useState('');

  // Load project from DB
  useEffect(() => {
    if (!id) return;
    const load = async () => {
      const { data } = await supabase
        .from('projects')
        .select('*')
        .eq('id', id)
        .single();
      if (data) {
        setDbProject(data);
        setPublished(data.status === 'published');
        setEditName(data.name);
        setEditDescription(data.description);
        setEditPrice(data.price);
        setEditCurrency(data.currency);
      }
      setLoading(false);
    };
    load();
  }, [id]);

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
    generatedImages: stateData.generatedImages || [],
  } : dbProject ? {
    id: dbProject.id,
    name: editMode ? editName : dbProject.name,
    description: editMode ? editDescription : dbProject.description,
    styleSeed: dbProject.style_seed || { hex: dbProject.brand_color || '#7C3AED', lightingStyle: 'studio', cameraAngle: 'hero', mood: 'premium' },
    sections: dbProject.sections || [],
    status: dbProject.status,
    slug: dbProject.slug,
    targetCountry: dbProject.target_country,
    price: editMode ? editPrice : dbProject.price,
    currency: editMode ? editCurrency : dbProject.currency,
    language: dbProject.language,
    generatedImages: dbProject.generated_images || [],
  } : null;

  const handleSaveEdits = async () => {
    if (!id) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('projects')
        .update({
          name: editName,
          description: editDescription,
          price: editPrice,
          currency: editCurrency,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);
      if (error) throw error;
      setDbProject((prev: any) => ({ ...prev, name: editName, description: editDescription, price: editPrice, currency: editCurrency }));
      setEditMode(false);
      toast.success('Changes saved!');
    } catch {
      toast.error('Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = useCallback(async (format: 'png' | 'jpeg' | 'webp') => {
    if (!previewRef.current) return;
    setDownloading(true);
    try {
      const node = previewRef.current;
      let dataUrl: string;

      if (format === 'jpeg') {
        dataUrl = await toJpeg(node, { quality: 0.95, backgroundColor: '#000' });
      } else {
        dataUrl = await toPng(node);
      }

      if (format === 'webp') {
        const img = new Image();
        img.src = dataUrl;
        await new Promise(resolve => { img.onload = resolve; });
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        canvas.getContext('2d')!.drawImage(img, 0, 0);
        dataUrl = canvas.toDataURL('image/webp', 0.95);
      }

      const link = document.createElement('a');
      link.download = `${project?.name || 'landing-page'}.${format}`;
      link.href = dataUrl;
      link.click();
      toast.success(`Downloaded as ${format.toUpperCase()}`);
    } catch (err) {
      console.error(err);
      toast.error('Download failed');
    } finally {
      setDownloading(false);
    }
  }, [project?.name]);

  // Auto-download if URL param present
  const downloadFormat = searchParams.get('download') as 'png' | 'jpeg' | 'webp' | null;
  useEffect(() => {
    if (downloadFormat && !loading && previewRef.current) {
      setTimeout(() => handleDownload(downloadFormat), 1500);
    }
  }, [downloadFormat, loading, handleDownload]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Project not found</p>
      </div>
    );
  }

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
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
              <div className="w-3 h-3 rounded-full" style={{ background: project.styleSeed.hex }} />
              <span>{project.styleSeed.hex}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Edit toggle */}
            {editMode ? (
              <div className="flex items-center gap-1">
                <button
                  onClick={handleSaveEdits}
                  disabled={saving}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save
                </button>
                <button
                  onClick={() => {
                    setEditMode(false);
                    if (dbProject) {
                      setEditName(dbProject.name);
                      setEditDescription(dbProject.description);
                      setEditPrice(dbProject.price);
                      setEditCurrency(dbProject.currency);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80 transition-colors"
                >
                  <X className="w-3.5 h-3.5" /> Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setEditMode(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80 transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit
              </button>
            )}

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

            {/* Download */}
            <button
              onClick={() => handleDownload('png')}
              disabled={downloading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80 transition-colors"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Download</span>
            </button>

            {/* Publish */}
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
                pagez.lovable.dev/{project.slug}
              </code>
            </span>
          </div>
        )}

        <div className={`flex ${editMode ? 'gap-0' : 'justify-center'} py-10 px-4`}>
          {/* Edit panel */}
          {editMode && (
            <div className="w-80 shrink-0 mr-6">
              <div className="sticky top-36 glass rounded-xl border border-border p-5 space-y-5">
                <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-primary" /> Edit Project Details
                </h2>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Product Name</label>
                    <input
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Description</label>
                    <textarea
                      value={editDescription}
                      onChange={e => setEditDescription(e.target.value)}
                      rows={3}
                      className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Price</label>
                      <input
                        value={editPrice}
                        onChange={e => setEditPrice(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Currency</label>
                      <input
                        value={editCurrency}
                        onChange={e => setEditCurrency(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                    </div>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  💡 These changes update the order form & button text. Image content is AI-generated and stays as-is.
                </p>
              </div>
            </div>
          )}

          {/* Preview frame */}
          <div className={`${editMode ? 'flex-1' : ''} flex justify-center`}>
            <div
              ref={previewRef}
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
                generatedImages={project.generatedImages}
                language={project.language || 'English'}
                price={project.price}
                currency={project.currency}
                projectId={project.id}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
