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

    // Use service role to look up the image URL (never exposed to client)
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

    // Free user — bake watermark into pixels using ImageScript
    const imageBytes = new Uint8Array(await imageRes.arrayBuffer());
    const { Image } = await import("https://deno.land/x/imagescript@1.3.0/mod.ts");

    const img = await Image.decode(imageBytes);
    const w = img.width;
    const h = img.height;

    // Draw repeating diagonal semi-transparent white bands
    const BAND_WIDTH = Math.max(4, Math.round(w * 0.005));
    const BAND_SPACING = Math.max(60, Math.round(w * 0.07));
    const ALPHA = 0.20;

    // Diagonal bands going top-left to bottom-right
    for (let offset = -h; offset < w + h; offset += BAND_SPACING) {
      for (let b = 0; b < BAND_WIDTH; b++) {
        for (let y = 1; y <= h; y++) {
          const x = offset + b + y;
          if (x >= 1 && x <= w) {
            const existing = img.getPixelAt(x, y);
            const er = (existing >> 24) & 0xFF;
            const eg = (existing >> 16) & 0xFF;
            const eb = (existing >> 8) & 0xFF;
            const nr = Math.round(er + (255 - er) * ALPHA);
            const ng = Math.round(eg + (255 - eg) * ALPHA);
            const nb = Math.round(eb + (255 - eb) * ALPHA);
            img.setPixelAt(x, y, (nr << 24) | (ng << 16) | (nb << 8) | 0xFF);
          }
        }
      }
    }

    // Also draw perpendicular diagonal bands for a crosshatch effect
    for (let offset = -h; offset < w + h; offset += BAND_SPACING) {
      for (let b = 0; b < BAND_WIDTH; b++) {
        for (let y = 1; y <= h; y++) {
          const x = offset + b + (h - y);
          if (x >= 1 && x <= w) {
            const existing = img.getPixelAt(x, y);
            const er = (existing >> 24) & 0xFF;
            const eg = (existing >> 16) & 0xFF;
            const eb = (existing >> 8) & 0xFF;
            const nr = Math.round(er + (255 - er) * ALPHA * 0.7);
            const ng = Math.round(eg + (255 - eg) * ALPHA * 0.7);
            const nb = Math.round(eb + (255 - eb) * ALPHA * 0.7);
            img.setPixelAt(x, y, (nr << 24) | (ng << 16) | (nb << 8) | 0xFF);
          }
        }
      }
    }

    // Add small dots at intersections for extra marking
    const DOT_R = Math.max(8, Math.round(w * 0.012));
    for (let gy = DOT_R; gy < h; gy += BAND_SPACING * 2) {
      for (let gx = DOT_R; gx < w; gx += BAND_SPACING * 2) {
        for (let dy = -DOT_R; dy <= DOT_R; dy++) {
          for (let dx = -DOT_R; dx <= DOT_R; dx++) {
            if (dx * dx + dy * dy <= DOT_R * DOT_R) {
              const px = gx + dx;
              const py = gy + dy;
              if (px >= 1 && px <= w && py >= 1 && py <= h) {
                const existing = img.getPixelAt(px, py);
                const er = (existing >> 24) & 0xFF;
                const eg = (existing >> 16) & 0xFF;
                const eb = (existing >> 8) & 0xFF;
                const nr = Math.round(er + (255 - er) * 0.25);
                const ng = Math.round(eg + (255 - eg) * 0.25);
                const nb = Math.round(eb + (255 - eb) * 0.25);
                img.setPixelAt(px, py, (nr << 24) | (ng << 16) | (nb << 8) | 0xFF);
              }
            }
          }
        }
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
