/**
 * Extract dominant colors from an image URL or base64 string using Canvas.
 * Returns 1-3 hex colors sorted by frequency.
 */
export async function extractDominantColors(imageSource: string, count = 3): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        // Sample at a small size for performance
        const size = 64;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(['#1A1A2E']); return; }

        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        // Quantize colors into buckets
        const buckets: Record<string, { r: number; g: number; b: number; count: number }> = {};

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
          if (a < 128) continue; // skip transparent

          // Skip near-white and near-black (backgrounds)
          const brightness = (r + g + b) / 3;
          if (brightness > 240 || brightness < 15) continue;

          // Skip very desaturated (grays)
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          const saturation = max === 0 ? 0 : (max - min) / max;
          if (saturation < 0.15 && brightness > 50) continue;

          // Quantize to reduce noise (round to nearest 32)
          const qr = Math.round(r / 32) * 32;
          const qg = Math.round(g / 32) * 32;
          const qb = Math.round(b / 32) * 32;
          const key = `${qr},${qg},${qb}`;

          if (!buckets[key]) buckets[key] = { r: qr, g: qg, b: qb, count: 0 };
          buckets[key].count++;
        }

        // Sort by frequency and pick top colors
        const sorted = Object.values(buckets).sort((a, b) => b.count - a.count);

        // Filter out colors too similar to each other
        const results: string[] = [];
        for (const bucket of sorted) {
          if (results.length >= count) break;
          const hex = rgbToHex(
            Math.min(255, bucket.r),
            Math.min(255, bucket.g),
            Math.min(255, bucket.b)
          );
          // Check it's not too close to already picked colors
          const tooClose = results.some(existing => colorDistance(hexToRgb(existing), bucket) < 80);
          if (!tooClose) results.push(hex);
        }

        resolve(results.length > 0 ? results : ['#1A1A2E']);
      } catch {
        resolve(['#1A1A2E']);
      }
    };

    img.onerror = () => resolve(['#1A1A2E']);

    // Set timeout to avoid hanging
    setTimeout(() => resolve(['#1A1A2E']), 5000);

    img.src = imageSource;
  });
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const match = hex.replace('#', '').match(/.{2}/g);
  if (!match) return { r: 0, g: 0, b: 0 };
  return { r: parseInt(match[0], 16), g: parseInt(match[1], 16), b: parseInt(match[2], 16) };
}

function colorDistance(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }): number {
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
}
