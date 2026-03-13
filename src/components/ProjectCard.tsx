import { useState } from 'react';
import { Project, getPrimaryHex } from '@/types/project';
import { Link } from 'react-router-dom';
import { ExternalLink, Download, Pencil, Globe, Copy, Check, Loader2, MoreVertical, Crosshair, Sheet, Trash2, ClipboardList, Lock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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
  onDelete?: (id: string) => void;
}

const STATUS_STYLES: Record<Project['status'], string> = {
  draft: 'bg-muted text-muted-foreground',
  generating: 'bg-accent/20 text-accent',
  ready: 'bg-primary/15 text-primary',
  published: 'bg-emerald-500/15 text-emerald-400',
};

interface PixelData {
  pixel_facebook: string;
  pixel_tiktok: string;
  pixel_snapchat: string;
  pixel_google: string;
}

export function ProjectCard({ project, onStatusChange, onDelete }: ProjectCardProps) {
  const { profile } = useAuth();
  const userPlan = profile?.plan || 'free';
  const isFree = userPlan === 'free';
  const isPro = ['pro', 'team', 'studio'].includes(userPlan);
  const isTeam = ['team', 'studio'].includes(userPlan);
  const canEdit = (profile?.credits ?? 0) >= 1;
  const canDownload = !isFree;

  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(
    project.status === 'published' && project.slug ? `https://pagez.lovable.app/p/${project.slug}` : null
  );
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState(false);

  // Pixel dialog state
  const [showPixelDialog, setShowPixelDialog] = useState(false);
  const [pixelData, setPixelData] = useState<PixelData>({
    pixel_facebook: '',
    pixel_tiktok: '',
    pixel_snapchat: '',
    pixel_google: '',
  });
  const [pixelLoading, setPixelLoading] = useState(false);
  const [pixelSaving, setPixelSaving] = useState(false);
  const [showOrdersDialog, setShowOrdersDialog] = useState(false);
  const [ordersData, setOrdersData] = useState<{ product_name: string; full_name: string; phone: string; address: string; created_at: string }[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const { error } = await supabase
        .from('projects')
        .update({ status: 'published', slug })
        .eq('id', project.id);

      if (error) throw error;

      const url = `https://pagez.lovable.app/p/${slug}`;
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
    await navigator.clipboard.writeText(publishedUrl);
    setCopied(true);
    toast.success('Link copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async (format: 'png' | 'jpeg' | 'webp') => {
    setDownloadingFormat(true);
    try {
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

      const loadImage = async (url: string): Promise<HTMLImageElement> => {
        const res = await fetch(url);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => { URL.revokeObjectURL(blobUrl); resolve(img); };
          img.onerror = () => { URL.revokeObjectURL(blobUrl); reject(new Error('Failed to load image')); };
          img.src = blobUrl;
        });
      };

      const loadedImages = await Promise.all(images.map(loadImage));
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

  const handleOpenPixels = async () => {
    setShowPixelDialog(true);
    setPixelLoading(true);
    try {
      const { data } = await supabase
        .from('projects')
        .select('pixel_facebook, pixel_tiktok, pixel_snapchat, pixel_google')
        .eq('id', project.id)
        .single();
      if (data) {
        setPixelData({
          pixel_facebook: (data as any).pixel_facebook || '',
          pixel_tiktok: (data as any).pixel_tiktok || '',
          pixel_snapchat: (data as any).pixel_snapchat || '',
          pixel_google: (data as any).pixel_google || '',
        });
      }
    } catch {
      // use defaults
    } finally {
      setPixelLoading(false);
    }
  };

  const handleSavePixels = async () => {
    setPixelSaving(true);
    try {
      const { error } = await supabase
        .from('projects')
        .update({
          pixel_facebook: pixelData.pixel_facebook,
          pixel_tiktok: pixelData.pixel_tiktok,
          pixel_snapchat: pixelData.pixel_snapchat,
          pixel_google: pixelData.pixel_google,
        } as any)
        .eq('id', project.id);
      if (error) throw error;
      toast.success('Tracking pixels saved!');
      setShowPixelDialog(false);
    } catch {
      toast.error('Failed to save pixels');
    } finally {
      setPixelSaving(false);
    }
  };

  const buildOrderRows = async () => {
    const { data, error } = await supabase
      .from('orders')
      .select('full_name, phone, address, product_name, created_at')
      .eq('project_id', project.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    if (!data || data.length === 0) return null;

    const headers = ['Product Name', 'Date', 'Time', 'Full Name', 'Phone', 'Address', 'Price', 'Currency'];
    const rows = data.map(o => {
      const d = new Date(o.created_at);
      return [
        o.product_name,
        d.toLocaleDateString('en-GB'),
        d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        o.full_name,
        o.phone,
        o.address,
        project.price || '',
        project.currency || '',
      ];
    });
    return { headers, rows, count: data.length };
  };

  const handleViewOrders = async () => {
    try {
      const result = await buildOrderRows();
      if (!result) { toast.info('No orders yet for this landing page'); return; }
      const { headers, rows, count } = result;
      const tsv = [headers, ...rows].map(r => r.map(c => `${(c || '').replace(/\t/g, ' ')}`).join('\t')).join('\r\n');
      const blob = new Blob(['\uFEFF' + 'sep=\t\r\n' + tsv], { type: 'text/tab-separated-values;charset=utf-8;' });
      const link = document.createElement('a');
      link.download = `orders-${project.name.replace(/\s+/g, '-')}.xls`;
      link.href = URL.createObjectURL(blob);
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success(`${count} orders exported!`);
    } catch {
      toast.error('Failed to export orders');
    }
  };

  const handleCheckOrders = async () => {
    setShowOrdersDialog(true);
    setOrdersLoading(true);
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('full_name, phone, address, product_name, created_at')
        .eq('project_id', project.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setOrdersData(data || []);
    } catch {
      toast.error('Failed to load orders');
    } finally {
      setOrdersLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this project?')) return;
    try {
      const { error } = await supabase.from('projects').delete().eq('id', project.id);
      if (error) throw error;
      onDelete?.(project.id);
      toast.success('Project deleted');
    } catch {
      toast.error('Failed to delete');
    }
  };

  const PIXEL_FIELDS = [
    { key: 'pixel_facebook' as const, label: 'Facebook Pixel', placeholder: 'e.g. 123456789012345', icon: '📘' },
    { key: 'pixel_tiktok' as const, label: 'TikTok Pixel', placeholder: 'e.g. CXXXXXXXXXXXXXX', icon: '🎵' },
    { key: 'pixel_snapchat' as const, label: 'Snapchat Pixel', placeholder: 'e.g. abc123-def456', icon: '👻' },
    { key: 'pixel_google' as const, label: 'Google Pixel (GA4)', placeholder: 'e.g. G-XXXXXXXXXX', icon: '🔍' },
  ];

  return (
    <>
      <div className="group relative glass rounded-xl overflow-hidden hover:glow-primary transition-all duration-300">
        {/* Style seed color strip */}
        <div className="h-1.5 w-full" style={{ background: getPrimaryHex(project.styleSeed.hex) }} />

        <div className="p-5">
          <div className="flex items-start justify-between mb-3">
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-foreground text-lg leading-tight truncate">{project.name}</h3>
              <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{project.description}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-3">
              <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_STYLES[project.status]}`}>
                {project.status}
              </span>

              {/* 3-dot menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="p-1.5 rounded-lg hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground">
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {isTeam && (
                    <DropdownMenuItem onClick={handleOpenPixels} className="gap-2">
                      <Crosshair className="w-4 h-4" />
                      Tracking Pixels
                    </DropdownMenuItem>
                  )}
                  {!isTeam && (
                    <DropdownMenuItem disabled className="gap-2 opacity-50">
                      <Lock className="w-4 h-4" />
                      Tracking Pixels (Team+)
                    </DropdownMenuItem>
                  )}
                  {isPro ? (
                    <>
                      <DropdownMenuItem onClick={handleCheckOrders} className="gap-2">
                        <ClipboardList className="w-4 h-4" />
                        Check Orders
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={handleViewOrders} className="gap-2">
                        <Sheet className="w-4 h-4" />
                        Export Orders (CSV)
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <DropdownMenuItem disabled className="gap-2 opacity-50">
                      <Lock className="w-4 h-4" />
                      Orders (Pro+)
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleDelete} className="gap-2 text-destructive focus:text-destructive">
                    <Trash2 className="w-4 h-4" />
                    Delete Project
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Style seed preview */}
          <div className="flex items-center gap-3 mb-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full" style={{ background: getPrimaryHex(project.styleSeed.hex) }} />
              <span>{getPrimaryHex(project.styleSeed.hex)}</span>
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
            <Link
              to={`/project/${project.id}`}
              className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">View</span>
            </Link>

            {canDownload ? (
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
            ) : (
              <button
                onClick={() => toast.error('Download is available on Starter plan and above. Upgrade to unlock!')}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-secondary/50 text-muted-foreground opacity-50 cursor-not-allowed text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Save</span>
              </button>
            )}

            <Link
              to={canEdit ? `/project/${project.id}?edit=true` : `/project/${project.id}`}
              aria-disabled={!canEdit}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-medium transition-colors ${
                canEdit
                  ? 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                  : 'bg-secondary/50 text-muted-foreground opacity-50 cursor-not-allowed pointer-events-none'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </Link>

            <button
              onClick={() => {
                if (!isPro) {
                  toast.error('Publish is available on Pro plan and above. Upgrade to unlock!');
                  return;
                }
                if (project.status === 'published') {
                  setShowPublishDialog(true);
                } else {
                  handlePublish();
                }
              }}
              disabled={publishing}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-medium transition-colors ${
                !isPro
                  ? 'bg-secondary/60 text-muted-foreground hover:bg-secondary/80'
                  : project.status === 'published'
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
              <code className="text-sm text-foreground break-all">{publishedUrl}</code>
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

      {/* Pixel tracking dialog */}
      <Dialog open={showPixelDialog} onOpenChange={setShowPixelDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crosshair className="w-5 h-5 text-primary" />
              Tracking Pixels
            </DialogTitle>
            <DialogDescription>
              Add your pixel IDs to track visitors on this landing page. This lets you retarget visitors with ads.
            </DialogDescription>
          </DialogHeader>

          {pixelLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 text-primary animate-spin" />
            </div>
          ) : (
            <div className="space-y-4 mt-2">
              {PIXEL_FIELDS.map(({ key, label, placeholder, icon }) => (
                <div key={key}>
                  <label className="text-sm font-medium text-foreground flex items-center gap-2 mb-1.5">
                    <span>{icon}</span> {label}
                  </label>
                  <input
                    value={pixelData[key]}
                    onChange={e => setPixelData(prev => ({ ...prev, [key]: e.target.value }))}
                    placeholder={placeholder}
                    className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-foreground text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
              ))}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setShowPixelDialog(false)}
                  className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSavePixels}
                  disabled={pixelSaving}
                  className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors flex items-center gap-2"
                >
                  {pixelSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Pixels
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Orders dialog */}
      <Dialog open={showOrdersDialog} onOpenChange={setShowOrdersDialog}>
        <DialogContent className="sm:max-w-3xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-primary" />
              Orders ({ordersData.length})
            </DialogTitle>
            <DialogDescription>
              All orders for {project.name}
            </DialogDescription>
          </DialogHeader>

          {ordersLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 text-primary animate-spin" />
            </div>
          ) : ordersData.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No orders yet</div>
          ) : (
            <div className="overflow-auto flex-1 -mx-6 px-6">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">#</th>
                    <th className="pb-2 pr-3 font-medium">Date</th>
                    <th className="pb-2 pr-3 font-medium">Name</th>
                    <th className="pb-2 pr-3 font-medium">Phone</th>
                    <th className="pb-2 pr-3 font-medium">Address</th>
                  </tr>
                </thead>
                <tbody>
                  {ordersData.map((order, i) => {
                    const d = new Date(order.created_at);
                    return (
                      <tr key={i} className="border-b border-border/50 hover:bg-secondary/50">
                        <td className="py-2.5 pr-3 text-muted-foreground">{i + 1}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{d.toLocaleDateString('en-GB')} {d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</td>
                        <td className="py-2.5 pr-3 font-medium">{order.full_name}</td>
                        <td className="py-2.5 pr-3">{order.phone}</td>
                        <td className="py-2.5 pr-3 max-w-[200px] truncate">{order.address}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-between items-center pt-3 border-t border-border">
            <button
              onClick={handleViewOrders}
              className="px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80 transition-colors flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              onClick={() => setShowOrdersDialog(false)}
              className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              Close
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
