import { useState } from 'react';
import { Project } from '@/types/project';
import { Link } from 'react-router-dom';
import { ExternalLink, Download, Pencil, Globe, Copy, Check, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

interface ProjectCardProps {
  project: Project;
  onStatusChange?: (id: string, status: string) => void;
}

const STATUS_STYLES: Record<Project['status'], string> = {
  draft: 'bg-muted text-muted-foreground',
  generating: 'bg-accent/20 text-accent',
  ready: 'bg-primary/15 text-primary',
  published: 'bg-emerald-500/15 text-emerald-400',
};

export function ProjectCard({ project, onStatusChange }: ProjectCardProps) {
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(
    project.status === 'published' && project.slug ? `pagez.lovable.dev/${project.slug}` : null
  );
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [copied, setCopied] = useState(false);

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const { error } = await supabase
        .from('projects')
        .update({ status: 'published', slug })
        .eq('id', project.id);

      if (error) throw error;

      const url = `pagez.lovable.dev/${slug}`;
      setPublishedUrl(url);
      setShowPublishDialog(true);
      onStatusChange?.(project.id, 'published');
      toast.success('Landing page published!');
    } catch {
      toast.error('Failed to publish');
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!publishedUrl) return;
    await navigator.clipboard.writeText(`https://${publishedUrl}`);
    setCopied(true);
    toast.success('Link copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  const [downloadingFormat, setDownloadingFormat] = useState(false);

  const handleDownload = async (format: 'png' | 'jpeg' | 'webp') => {
    setDownloadingFormat(true);
    try {
      // Fetch project with generated images
      const { data } = await supabase
        .from('projects')
        .select('generated_images')
        .eq('id', project.id)
        .single();

      const images = (data?.generated_images as string[]) || [];
      if (!images.length) {
        toast.error('No images to download');
        return;
      }

      // Load all images
      const loadImage = (url: string): Promise<HTMLImageElement> =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = url;
        });

      const loadedImages = await Promise.all(images.map(loadImage));

      // Stitch vertically onto a canvas
      const width = Math.max(...loadedImages.map(img => img.width));
      const totalHeight = loadedImages.reduce((sum, img) => sum + (img.height * (width / img.width)), 0);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = totalHeight;
      const ctx = canvas.getContext('2d')!;

      let y = 0;
      for (const img of loadedImages) {
        const scaledHeight = img.height * (width / img.width);
        ctx.drawImage(img, 0, y, width, scaledHeight);
        y += scaledHeight;
      }

      // Convert to desired format
      const mimeType = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), mimeType, 0.95)
      );

      const link = document.createElement('a');
      link.download = `${project.name}.${format}`;
      link.href = URL.createObjectURL(blob);
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success(`Downloaded as ${format.toUpperCase()}`);
    } catch (err) {
      console.error('Download failed:', err);
      toast.error('Download failed');
    } finally {
      setDownloadingFormat(false);
    }
  };

  return (
    <>
      <div className="group relative glass rounded-xl overflow-hidden hover:glow-primary transition-all duration-300">
        {/* Style seed color strip */}
        <div className="h-1.5 w-full" style={{ background: project.styleSeed.hex }} />

        <div className="p-5">
          <div className="flex items-start justify-between mb-3">
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-foreground text-lg leading-tight truncate">{project.name}</h3>
              <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{project.description}</p>
            </div>
            <span className={`text-xs px-2.5 py-1 rounded-full font-medium shrink-0 ml-3 ${STATUS_STYLES[project.status]}`}>
              {project.status}
            </span>
          </div>

          {/* Style seed preview */}
          <div className="flex items-center gap-3 mb-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full" style={{ background: project.styleSeed.hex }} />
              <span>{project.styleSeed.hex}</span>
            </div>
            <span>•</span>
            <span className="capitalize">{project.styleSeed.mood}</span>
          </div>

          {/* Info row */}
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-4">
            <span>{project.targetCountry}</span>
            <span>•</span>
            <span>{project.price} {project.currency}</span>
            <span>•</span>
            <span>{project.language}</span>
          </div>

          {/* Published URL */}
          {publishedUrl && (
            <div className="mb-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <code className="text-xs text-emerald-400 truncate flex-1">{publishedUrl}</code>
              <button onClick={handleCopyUrl} className="shrink-0">
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground" />}
              </button>
            </div>
          )}

          {/* Actions */}
          <div className="grid grid-cols-4 gap-2">
            {/* View */}
            <Link
              to={`/project/${project.id}`}
              className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">View</span>
            </Link>

            {/* Download */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild disabled={downloadingFormat}>
                <button className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80 transition-colors">
                  {downloadingFormat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">Save</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center">
                <DropdownMenuItem onClick={() => handleDownload('png')}>PNG</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleDownload('jpeg')}>JPEG</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleDownload('webp')}>WebP</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Edit */}
            <Link
              to={`/project/${project.id}?edit=true`}
              className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </Link>

            {/* Publish */}
            <button
              onClick={project.status === 'published' ? () => setShowPublishDialog(true) : handlePublish}
              disabled={publishing}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-medium transition-colors ${
                project.status === 'published'
                  ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                  : 'bg-accent text-accent-foreground hover:bg-accent/80'
              }`}
            >
              {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{project.status === 'published' ? 'Live' : 'Publish'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Publish success dialog */}
      <Dialog open={showPublishDialog} onOpenChange={setShowPublishDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>🎉 Landing Page Published!</DialogTitle>
            <DialogDescription>Share this link with your audience</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 mt-4">
            <div className="flex-1 px-3 py-2.5 rounded-lg bg-secondary border border-border">
              <code className="text-sm text-foreground break-all">https://{publishedUrl}</code>
            </div>
            <button
              onClick={handleCopyUrl}
              className="shrink-0 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
