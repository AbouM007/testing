import { supabase } from '@/integrations/supabase/client';

export type DownloadFormat = 'png' | 'jpeg' | 'webp';
export type BlobDeliveryResult = 'downloaded' | 'shared' | 'opened';

const MAX_CANVAS_EDGE = 16384;
const MAX_CANVAS_AREA = 268_000_000;

function isLikelyMobileDevice() {
  if (typeof navigator === 'undefined') return false;
  const touchCapable = navigator.maxTouchPoints > 1;
  const mobileAgent = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  return mobileAgent || touchCapable || !!coarsePointer;
}

function isEmbeddedPreview() {
  if (typeof window === 'undefined') return false;
  return window.self !== window.top;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function writePendingDownloadWindow(targetWindow: Window, downloadUrl: string, filename: string, mimeType: string) {
  const escapedFilename = escapeHtml(filename);
  const preview = mimeType.startsWith('image/')
    ? `<img src="${downloadUrl}" alt="${escapedFilename}" style="max-width:100%;height:auto;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.15)" />`
    : `<p style="margin:0;color:#475569">Your file is ready.</p>`;

  targetWindow.document.open();
  targetWindow.document.write(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Save download</title>
      </head>
      <body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;">
        <div style="max-width:560px;width:100%;background:white;border-radius:24px;padding:24px;box-shadow:0 20px 60px rgba(15,23,42,.12);text-align:center;">
          <h1 style="margin:0 0 8px;font-size:24px;">Your file is ready</h1>
          <p style="margin:0 0 20px;color:#475569;line-height:1.5;">On phone, browsers sometimes block silent downloads. If it doesn't save automatically, tap the button below or long-press the image to save it.</p>
          <div style="margin:0 0 20px;">${preview}</div>
          <a id="save-link" href="${downloadUrl}" download="${escapedFilename}" style="display:inline-block;background:#0f172a;color:white;text-decoration:none;padding:14px 18px;border-radius:999px;font-weight:600;">Save file</a>
        </div>
        <script>
          const link = document.getElementById('save-link');
          setTimeout(() => link && link.click(), 150);
        </script>
      </body>
    </html>
  `);
  targetWindow.document.close();
}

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
  // First try fetching the original URL directly (faster, no proxy overhead)
  try {
    const directRes = await fetch(fallbackUrl, { mode: 'cors', cache: 'no-store' });
    if (directRes.ok) {
      const blob = await directRes.blob();
      return URL.createObjectURL(blob);
    }
  } catch {
    // CORS blocked — fall through to proxy
  }

  // Fallback to serve-image proxy
  const { data: { session } } = await supabase.auth.getSession();
  const baseUrl = import.meta.env.VITE_SUPABASE_URL || `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co`;
  const		proxiedUrl = `${baseUrl}/functions/v1/serve-image?(project_id=${encodeURIComponent(projectId)}&block=${blockIndex}&v=${Date.now()}`;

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

export function prepareDownloadWindow() {
  if (typeof window === 'undefined') return null;
  if (!isLikelyMobileDevice() && !isEmbeddedPreview()) return null;

  try {
    const popup = window.open('', '_blank');
    if (popup) {
      popup.document.write('<!doctype html><title>Preparing download</title><body style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;padding:24px">Preparing your file…</body>');
      popup.document.close();
    }
    return popup;
  } catch {
    return null;
  }
}

export async function triggerBlobDownload(
  blob: Blob,
  filename: string,
  options?: { pendingWindow?: Window | null }
): Promise<BlobDeliveryResult> {
  const downloadUrl = URL.createObjectURL(blob);
  const mimeType = blob.type || 'application/octet-stream';
  const pendingWindow = options?.pendingWindow ?? null;

  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
    share?: (data?: ShareData) => Promise<void>;
  };

  try {
    const file = new File([blob], filename, { type: mimeType });

    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: filename });
        if (pendingWindow && !pendingWindow.closed) pendingWindow.close();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);
        return 'shared';
      } catch {
        // fall through to other delivery methods
      }
    }
  } catch {
    // File constructor/share may fail on older browsers
  }

  if (pendingWindow && !pendingWindow.closed) {
    writePendingDownloadWindow(pendingWindow, downloadUrl, filename, mimeType);
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 60000);
    return 'opened';
  }

  if (isLikelyMobileDevice() || isEmbeddedPreview()) {
    const openedWindow = window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    if (openedWindow) {
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 60000);
      return 'opened';
    }
  }

  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();

  window.setTimeout(() => {
    if (link.parentNode) link.parentNode.removeChild(link);
    URL.revokeObjectURL(downloadUrl);
  }, 3000);

  return 'downloaded';
}
