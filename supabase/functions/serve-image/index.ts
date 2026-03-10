import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

// 5x7 bitmap font for "UPGRADE PLAN" characters
const FONT: Record<string, number[]> = {
  U: [0b10001,0b10001,0b10001,0b10001,0b10001,0b10001,0b01110],
  P: [0b11110,0b10001,0b10001,0b11110,0b10000,0b10000,0b10000],
  G: [0b01110,0b10001,0b10000,0b10111,0b10001,0b10001,0b01110],
  R: [0b11110,0b10001,0b10001,0b11110,0b10100,0b10010,0b10001],
  A: [0b01110,0b10001,0b10001,0b11111,0b10001,0b10001,0b10001],
  D: [0b11100,0b10010,0b10001,0b10001,0b10001,0b10010,0b11100],
  E: [0b11111,0b10000,0b10000,0b11110,0b10000,0b10000,0b11111],
  L: [0b10000,0b10000,0b10000,0b10000,0b10000,0b10000,0b11111],
  N: [0b10001,0b11001,0b10101,0b10011,0b10001,0b10001,0b10001],
  ' ': [0b00000,0b00000,0b00000,0b00000,0b00000,0b00000,0b00000],
  // Arabic glyphs (simplified isolated forms for watermark)
  '\u0642': [0b01100,0b00010,0b00010,0b11110,0b10001,0b10001,0b01110], // ق
  '\u0645': [0b00000,0b00000,0b01100,0b10010,0b10001,0b10001,0b11111], // م
  '\u0628': [0b00000,0b00000,0b00000,0b11111,0b00001,0b00100,0b00000], // ب
  '\u0627': [0b10000,0b10000,0b10000,0b10000,0b10000,0b10000,0b10000], // ا
  '\u0644': [0b10000,0b10000,0b10000,0b10000,0b10000,0b10001,0b01110], // ل
  '\u0634': [0b01010,0b00000,0b11111,0b00001,0b00001,0b00001,0b11110], // ش
  '\u062A': [0b01010,0b00000,0b11111,0b00001,0b00001,0b00010,0b00000], // ت
  '\u0631': [0b00000,0b00000,0b00000,0b00010,0b00010,0b00010,0b00110], // ر
  '\u0643': [0b00010,0b00100,0b01000,0b11110,0b01001,0b01001,0b11110], // ك
};

function drawText(img: any, text: string, startX: number, startY: number, scale: number, w: number, h: number) {
  let cx = startX;
  for (const ch of text) {
    const glyph = FONT[ch];
    if (!glyph) { cx += 4 * scale; continue; }
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row] & (1 << (4 - col))) {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const px = cx + col * scale + sx;
              const py = startY + row * scale + sy;
              if (px >= 1 && px <= w && py >= 1 && py <= h) {
                const existing = img.getPixelAt(px, py);
                const er = (existing >> 24) & 0xFF;
                const eg = (existing >> 16) & 0xFF;
                const eb = (existing >> 8) & 0xFF;
                const alpha = 0.55;
                const nr = Math.round(er + (255 - er) * alpha);
                const ng = Math.round(eg + (255 - eg) * alpha);
                const nb = Math.round(eb + (255 - eb) * alpha);
                img.setPixelAt(px, py, (nr << 24) | (ng << 16) | (nb << 8) | 0xFF);
              }
            }
          }
        }
      }
    }
    cx += 6 * scale;
  }
  return cx - startX;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const projectId = url.searchParams.get('project_id');
    const blockStr = url.searchParams.get('block');

    if (!projectId || blockStr === null) {
      return new Response('Missing project_id or block', { status: 400, headers: corsHeaders });
    }

    const blockIndex = parseInt(blockStr, 10);
    if (isNaN(blockIndex) || blockIndex < 0 || blockIndex > 20) {
      return new Response('Invalid block index', { status: 400, headers: corsHeaders });
    }

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const authHeader = req.headers.get('authorization');
    let isFree = true;

    if (authHeader) {
      const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!;
      const userClient = createClient(SUPABASE_URL, ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user } } = await userClient.auth.getUser();
      if (user) {
        const { data: profile } = await adminClient
          .from('profiles')
          .select('plan')
          .eq('id', user.id)
          .single();
        if (profile && profile.plan !== 'free') {
          isFree = false;
        }
      }
    }

    const { data: project, error } = await adminClient
      .from('projects')
      .select('generated_images')
      .eq('id', projectId)
      .single();

    if (error || !project) {
      return new Response('Project not found', { status: 404, headers: corsHeaders });
    }

    const images = (project.generated_images as string[]) || [];
    const imageUrl = images[blockIndex];
    if (!imageUrl) {
      return new Response('Block not found', { status: 404, headers: corsHeaders });
    }

    const imageRes = await fetch(imageUrl);
    if (!imageRes.ok) {
      return new Response('Failed to fetch image', { status: 502, headers: corsHeaders });
    }

    // Paid user — return original
    if (!isFree) {
      const body = await imageRes.arrayBuffer();
      return new Response(body, {
        headers: {
          ...corsHeaders,
          'Content-Type': imageRes.headers.get('Content-Type') || 'image/png',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    // Free user — bake watermark into pixels (no font/WASM dependencies)
    const imageBytes = new Uint8Array(await imageRes.arrayBuffer());
    const { Image } = await import("https://deno.land/x/imagescript@1.3.0/mod.ts");

    const img = await Image.decode(imageBytes);
    const w = img.width;
    const h = img.height;

    // 1) Darken by 35%
    for (let y = 1; y <= h; y++) {
      for (let x = 1; x <= w; x++) {
        const existing = img.getPixelAt(x, y);
        const er = (existing >> 24) & 0xFF;
        const eg = (existing >> 16) & 0xFF;
        const eb = (existing >> 8) & 0xFF;
        const nr = Math.round(er * 0.65);
        const ng = Math.round(eg * 0.65);
        const nb = Math.round(eb * 0.65);
        img.setPixelAt(x, y, (nr << 24) | (ng << 16) | (nb << 8) | 0xFF);
      }
    }

    // 2) Diagonal crosshatch lines
    const BAND_WIDTH = Math.max(3, Math.round(w * 0.005));
    const BAND_SPACING = Math.max(40, Math.round(w * 0.06));

    for (let offset = -h; offset < w + h; offset += BAND_SPACING) {
      for (let b = 0; b < BAND_WIDTH; b++) {
        for (let y = 1; y <= h; y++) {
          const x = offset + b + y;
          if (x >= 1 && x <= w) {
            const existing = img.getPixelAt(x, y);
            const er = (existing >> 24) & 0xFF;
            const eg = (existing >> 16) & 0xFF;
            const eb = (existing >> 8) & 0xFF;
            const nr = Math.round(er + (255 - er) * 0.3);
            const ng = Math.round(eg + (255 - eg) * 0.3);
            const nb = Math.round(eb + (255 - eb) * 0.3);
            img.setPixelAt(x, y, (nr << 24) | (ng << 16) | (nb << 8) | 0xFF);
          }
        }
      }
    }

    // 3) Tile "UPGRADE PLAN" text using bitmap font (no WASM/font dependencies)
    const TEXTS = ["UPGRADE PLAN", "\u0642\u0645 \u0628\u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643"];
    const scale = Math.max(3, Math.round(w * 0.008));
    const longestText = TEXTS.reduce((a, b) => a.length > b.length ? a : b);
    const textBlockW = longestText.length * 6 * scale;
    const textBlockH = 7 * scale;
    const spacingX = textBlockW + Math.round(w * 0.22);
    const spacingY = textBlockH + Math.round(h * 0.16);

    let textIdx = 0;
    for (let row = 0; row * spacingY < h + textBlockH; row++) {
      const yPos = row * spacingY + 1;
      const xOffset = (row % 2) * Math.round(spacingX / 2);
      for (let col = -1; col * spacingX < w + textBlockW; col++) {
        const xPos = col * spacingX + xOffset + 1;
        const txt = TEXTS[textIdx % TEXTS.length];
        drawText(img, txt, xPos, yPos, scale, w, h);
        textIdx++;
      }
    }

    const watermarked = await img.encode();

    return new Response(watermarked, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store, no-cache',
        'Content-Disposition': 'inline',
      },
    });
  } catch (e) {
    console.error('serve-image error:', e);
    return new Response('Internal error', { status: 500, headers: corsHeaders });
  }
});
