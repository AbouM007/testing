import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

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

    // Check user plan via their auth token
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

    // Look up project's generated_images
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

    // Fetch the original image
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

    // Free user — bake heavy watermark into pixels
    const imageBytes = new Uint8Array(await imageRes.arrayBuffer());
    const { Image, TextLayout } = await import("https://deno.land/x/imagescript@1.3.0/mod.ts");

    const img = await Image.decode(imageBytes);
    const w = img.width;
    const h = img.height;

    // --- 1) Semi-transparent dark overlay to degrade quality ---
    for (let y = 1; y <= h; y++) {
      for (let x = 1; x <= w; x++) {
        const existing = img.getPixelAt(x, y);
        const er = (existing >> 24) & 0xFF;
        const eg = (existing >> 16) & 0xFF;
        const eb = (existing >> 8) & 0xFF;
        // Darken by 30%
        const nr = Math.round(er * 0.7);
        const ng = Math.round(eg * 0.7);
        const nb = Math.round(eb * 0.7);
        img.setPixelAt(x, y, (nr << 24) | (ng << 16) | (nb << 8) | 0xFF);
      }
    }

    // --- 2) Diagonal crosshatch lines ---
    const BAND_WIDTH = Math.max(3, Math.round(w * 0.004));
    const BAND_SPACING = Math.max(40, Math.round(w * 0.05));
    const LINE_ALPHA = 0.35;

    for (let offset = -h; offset < w + h; offset += BAND_SPACING) {
      for (let b = 0; b < BAND_WIDTH; b++) {
        for (let y = 1; y <= h; y++) {
          const x = offset + b + y;
          if (x >= 1 && x <= w) {
            const existing = img.getPixelAt(x, y);
            const er = (existing >> 24) & 0xFF;
            const eg = (existing >> 16) & 0xFF;
            const eb = (existing >> 8) & 0xFF;
            const nr = Math.round(er + (255 - er) * LINE_ALPHA);
            const ng = Math.round(eg + (255 - eg) * LINE_ALPHA);
            const nb = Math.round(eb + (255 - eb) * LINE_ALPHA);
            img.setPixelAt(x, y, (nr << 24) | (ng << 16) | (nb << 8) | 0xFF);
          }
        }
      }
    }

    for (let offset = -h; offset < w + h; offset += BAND_SPACING) {
      for (let b = 0; b < BAND_WIDTH; b++) {
        for (let y = 1; y <= h; y++) {
          const x = offset + b + (h - y);
          if (x >= 1 && x <= w) {
            const existing = img.getPixelAt(x, y);
            const er = (existing >> 24) & 0xFF;
            const eg = (existing >> 16) & 0xFF;
            const eb = (existing >> 8) & 0xFF;
            const nr = Math.round(er + (255 - er) * LINE_ALPHA * 0.6);
            const ng = Math.round(eg + (255 - eg) * LINE_ALPHA * 0.6);
            const nb = Math.round(eb + (255 - eb) * LINE_ALPHA * 0.6);
            img.setPixelAt(x, y, (nr << 24) | (ng << 16) | (nb << 8) | 0xFF);
          }
        }
      }
    }

    // --- 3) Render repeated "UPGRADE PLAN" text across the image ---
    const TEXT = "UPGRADE PLAN";
    const FONT_SIZE = Math.max(28, Math.round(w * 0.06));
    const TEXT_SPACING_Y = Math.max(80, Math.round(h * 0.08));
    const TEXT_SPACING_X = Math.max(200, Math.round(w * 0.35));

    // Use TextLayout to render text
    const textLayout = new TextLayout();
    
    // Create a text stamp at the desired size
    const sampleText = await Image.renderText(
      undefined, // use built-in font
      FONT_SIZE,
      TEXT,
      0xFFFFFFB0 // white with ~69% alpha
    );

    const textW = sampleText.width;
    const textH = sampleText.height;

    // Tile the text across the entire image in a staggered grid
    for (let row = 0; row * TEXT_SPACING_Y < h + textH; row++) {
      const yPos = row * TEXT_SPACING_Y;
      const xOffset = (row % 2) * (TEXT_SPACING_X / 2); // stagger every other row
      for (let col = -1; col * TEXT_SPACING_X < w + textW; col++) {
        const xPos = col * TEXT_SPACING_X + xOffset;
        // Composite the text onto the image
        img.composite(sampleText, Math.round(xPos), Math.round(yPos));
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
