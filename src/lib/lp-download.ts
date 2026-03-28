import { supabase } from '@/integrations/supabase/client';

export type DownloadFormat = 'png' | 'jpeg' | 'webp';

const MAX_CANVAS_EDGE = 16384;
const MAX_CANVAS_AREA = 268_000_000;

async function fetchImageAsElement(url: string): Promise<{ image: HTMLImageElement; cleanup: () => void }> {
  const res = await fetch(url, { mode: 'cors', cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch image: ${res.status}`);

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = blobUrl;
  });

  return {
    image,
    cleanup: () => URL.revokeObjectURL(blobUrl),
  };
}

async function getProjectImageUrl(projectId: string, blockIndex: number, fallbackUrl: string) {
  const { data: { session } } = await supabase.auth.getSession();
  const baseUrl = import.meta.env.VITE_SUPABASE_URL || `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co`;
  const proxiedUrl = `${baseUrl}/functions/v1/serve-image?project_id=${encodeURIComponent(projectId)}&block=${blockIndex}&v=${Date.now()}`;

  try {
    const res = await fetch(proxiedUrl, {
      mode: 'cors',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${session?.access_token || ''}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '',
      },
    });

    if (!res.ok) throw new Error(`Proxy failed: ${res.status}`);
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  } catch {
    return fallbackUrl;
  }
}

export async function exportLandingPageImage({
  imageUrls,
  projectId,
  format,
}: {
  imageUrls: string[];
  projectId?: string;
  format: DownloadFormat;
}) {
  const cleanupFns: Array<() => void> = [];

  try {
    const loadedImages = await Promise.all(
      imageUrls.map(async (url, index) => {
        const sourceUrl = projectId && projectId !== 'preview' && projectId !== 'new'
          ? await getProjectImageUrl(projectId, index, url)
          : url;

        const asset = await fetchImageAsElement(sourceUrl);
        cleanupFns.push(asset.cleanup);

        if (sourceUrl !== url) {
          cleanupFns.push(() => URL.revokeObjectURL(sourceUrl));
        }

        return asset.image;
      })
    );

    const sourceWidth = Math.max(...loadedImages.map((img) => img.naturalWidth || img.width));
    const sourceHeight = loadedImages.reduce(
      (sum, img) => sum + ((img.naturalHeight || img.height) * (sourceWidth / (img.naturalWidth || img.width))),
      0
    );

    const baseScale = Math.min(
      1,
      MAX_CANVAS_EDGE / sourceWidth,
      MAX_CANVAS_EDGE / sourceHeight,
      Math.sqrt(MAX_CANVAS_AREA / (sourceWidth * sourceHeight))
    );

    const exportAttempts = [baseScale, baseScale * 0.8, baseScale * 0.65].filter(
      (value, index, arr) => value > 0 && arr.indexOf(value) === index
    );
    const mimeType = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';

    let exportedBlob: Blob | null = null;
    let exportedFormat: DownloadFormat = format;

    for (const scale of exportAttempts) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(sourceWidth * scale));
      canvas.height = Math.max(1, Math.floor(sourceHeight * scale));

      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      let y = 0;
      for (const img of loadedImages) {
        const imgWidth = img.naturalWidth || img.width;
        const imgHeight = img.naturalHeight || img.height;
        const scaledHeight = imgHeight * (canvas.width / imgWidth);
        ctx.drawImage(img, 0, y, canvas.width, scaledHeight);
        y += scaledHeight;
      }

      exportedBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), mimeType, 0.95));
      if (exportedBlob) break;

      exportedBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
      if (exportedBlob) {
        exportedFormat = 'png';
        break;
      }
    }

    if (!exportedBlob) throw new Error('Canvas export failed');

    return { blob: exportedBlob, format: exportedFormat };
  } finally {
    cleanupFns.forEach((cleanup) => cleanup());
  }
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const downloadUrl = URL.createObjectURL(blob);

  // Try the standard <a download> approach first
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();

  // Fallback: if we're inside an iframe the click may be silently blocked.
  // Open the blob in a new tab so the user can save it manually.
  const isInIframe = window.self !== window.top;
  if (isInIframe) {
    try {
      window.open(downloadUrl, '_blank');
    } catch {
      // Some browsers block window.open too; nothing more we can do
    }
  }

  window.setTimeout(() => {
    if (link.parentNode) link.parentNode.removeChild(link);
    // Don't revoke immediately if we opened a new tab
    if (!isInIframe) URL.revokeObjectURL(downloadUrl);
  }, 3000);

  // For iframe case, revoke after a longer delay to give the new tab time to load
  if (isInIframe) {
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 30000);
  }
}