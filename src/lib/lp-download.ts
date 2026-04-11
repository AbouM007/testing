import { supabase } from '@/integrations/supabase/client';

export type DownloadFormat = 'png' | 'jpeg' | 'webp';
export type BlobDeliveryResult = 'downloaded' | 'shared';

const MAX_CANVAS_EDGE = 16384;
const MAX_CANVAS_AREA = 268_000_000;

// ---------- Canvas cache ----------
// Avoids rebuilding (and re-fetching all images) when the user opens the
// format menu (size estimation) and then clicks a format (export).
let _cachedCanvas: HTMLCanvasElement | null = null;
let _cachedCanvasKey = '';
let _cachedCleanups: Array<() => void> = [];

function getCacheKey(imageUrls: string[], projectId?: string) {
  return `${projectId || ''}::${imageUrls.join('|')}`;
}

function invalidateCanvasCache() {
  _cachedCleanups.forEach(fn => fn());
  _cachedCleanups = [];
  _cachedCanvas = null;
  _cachedCanvasKey = '';
}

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

async function buildStitchedCanvas(
  imageUrls: string[],
  projectId?: string,
  onProgress?: (loaded: number, total: number) => void,
): Promise<{ canvas: HTMLCanvasElement; cleanupFns: Array<() => void> }> {
  // Return cached canvas if available
  const key = getCacheKey(imageUrls, projectId);
  if (_cachedCanvas && _cachedCanvasKey === key) {
    return { canvas: _cachedCanvas, cleanupFns: [] }; // don't hand out cleanup — cache owns them
  }

  // Invalidate any stale cache first
  invalidateCanvasCache();

  const cleanupFns: Array<() => void> = [];
  const total = imageUrls.length;
  let loaded = 0;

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

      loaded++;
      onProgress?.(loaded, total);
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

  const scale = baseScale;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(sourceWidth * scale));
  canvas.height = Math.max(1, Math.floor(sourceHeight * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context failed');

  let y = 0;
  for (const img of loadedImages) {
    const imgWidth = img.naturalWidth || img.width;
    const imgHeight = img.naturalHeight || img.height;
    const scaledHeight = imgHeight * (canvas.width / imgWidth);
    ctx.drawImage(img, 0, y, canvas.width, scaledHeight);
    y += scaledHeight;
  }

  // Store in cache
  _cachedCanvas = canvas;
  _cachedCanvasKey = key;
  _cachedCleanups = cleanupFns;

  return { canvas, cleanupFns: [] }; // cache owns cleanups
}

export async function exportLandingPageImage({
  imageUrls,
  projectId,
  format,
  onProgress,
}: {
  imageUrls: string[];
  projectId?: string;
  format: DownloadFormat;
  onProgress?: (loaded: number, total: number) => void;
}) {
  const { canvas } = await buildStitchedCanvas(imageUrls, projectId, onProgress);

  try {
    const mimeType = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';

    let exportedBlob: Blob | null = null;
    let exportedFormat: DownloadFormat = format;

    exportedBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), mimeType, 0.95));

    if (!exportedBlob) {
      exportedBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
      exportedFormat = 'png';
    }

    if (!exportedBlob) throw new Error('Canvas export failed');

    return { blob: exportedBlob, format: exportedFormat };
  } catch (err) {
    throw err;
  } 
}

/** Pre-compute file sizes for all 3 formats by stitching canvas once */
export async function estimateFormatSizes(
  imageUrls: string[],
  projectId?: string,
): Promise<Record<DownloadFormat, number>> {
  const { canvas } = await buildStitchedCanvas(imageUrls, projectId);

  try {
    const formats: DownloadFormat[] = ['webp', 'jpeg', 'png'];
    const mimes: Record<DownloadFormat, string> = {
      webp: 'image/webp',
      jpeg: 'image/jpeg',
      png: 'image/png',
    };

    const sizes: Record<string, number> = { webp: 0, jpeg: 0, png: 0 };

    await Promise.all(
      formats.map(async (fmt) => {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), mimes[fmt], 0.95)
        );
        sizes[fmt] = blob?.size || 0;
      })
    );

    return sizes as Record<DownloadFormat, number>;
  } catch (err) {
    throw err;
  } 
}

export function prepareDownloadWindow() {
  const isMobile = isLikelyMobileDevice();
  const isIOS = typeof navigator !== 'undefined' && (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );

  if (!isMobile || !isIOS || typeof window === 'undefined') return null;

  try {
    const helperWindow = window.open('', '_blank');
    if (!helperWindow) return null;

    helperWindow.document.open();
    helperWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Preparing download</title>
        </head>
        <body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;">
          <div style="max-width:560px;width:100%;background:white;border-radius:24px;padding:24px;box-shadow:0 20px 60px rgba(15,23,42,.12);text-align:center;">
            <h1 style="margin:0 0 8px;font-size:24px;">Preparing your file</h1>
            <p style="margin:0;color:#475569;line-height:1.5;">Please wait while we prepare your download. This page will update automatically.</p>
          </div>
        </body>
      </html>
    `);
    helperWindow.document.close();
    return helperWindow;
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
  const pendingWindow = options?.pendingWindow ?? null;

  // Blob-based download — works cross-origin, no redirect
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();

  // On iOS Safari, <a download> on blob URLs may silently fail.
  // Detect this and fall back to opening a helper page where the user can
  // long-press the image or tap "Save file" to persist it to their device.
  const isMobile = isLikelyMobileDevice();
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (isMobile && isIOS) {
    const helperWindow = pendingWindow && !pendingWindow.closed ? pendingWindow : null;
    if (helperWindow) {
      writePendingDownloadWindow(helperWindow, downloadUrl, filename, blob.type || 'application/octet-stream');
      window.setTimeout(() => {
        if (link.parentNode) link.parentNode.removeChild(link);
      }, 500);
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 120_000);
    } else {
      // Fallback if no user-initiated helper tab was opened
      const fallbackWindow = window.open('', '_blank');
      if (fallbackWindow) {
        writePendingDownloadWindow(fallbackWindow, downloadUrl, filename, blob.type || 'application/octet-stream');
        window.setTimeout(() => {
          if (link.parentNode) link.parentNode.removeChild(link);
        }, 500);
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 120_000);
      } else {
        window.setTimeout(() => {
          if (link.parentNode) link.parentNode.removeChild(link);
          URL.revokeObjectURL(downloadUrl);
        }, 3000);
      }
    }
  } else {
    window.setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
      URL.revokeObjectURL(downloadUrl);
    }, 3000);
  }

  return 'downloaded';
}
