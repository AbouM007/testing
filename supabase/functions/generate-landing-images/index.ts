import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY is not configured');

    const { productName, productDescription, targetCountry, price, currency, language, styleSeed, productImageBase64, productImageUrl } = await req.json();

    const mood = styleSeed?.mood || 'premium';
    const lightingStyle = styleSeed?.lightingStyle || 'studio';
    const hex = styleSeed?.hex || '#7C3AED';

    const aiHeaders = {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    };

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('Storage client is not configured');

    const storageClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const runId = crypto.randomUUID();

    const uploadIfDataUrl = async (maybeDataUrl: string, idx: number) => {
      if (!maybeDataUrl?.startsWith('data:image/')) return maybeDataUrl;
      const comma = maybeDataUrl.indexOf(',');
      const header = maybeDataUrl.slice(0, comma);
      const b64 = maybeDataUrl.slice(comma + 1);
      const mimeMatch = header.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/);
      const contentType = mimeMatch?.[1] || 'image/png';
      const ext = contentType.includes('jpeg') ? 'jpg' : contentType.split('/')[1] || 'png';
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const path = `runs/${runId}/section-${idx + 1}.${ext}`;

      const { error: uploadError } = await storageClient.storage.from('landing-images').upload(path, bytes, {
        contentType, upsert: true, cacheControl: '3600',
      });

      if (uploadError) {
        console.error('Storage upload error:', uploadError);
        return maybeDataUrl;
      }
      const { data } = storageClient.storage.from('landing-images').getPublicUrl(path);
      return data.publicUrl;
    };

    // ── Step 1: Generate copy in target language ──
    const isRTL = language.toLowerCase().includes('arabic') || language.toLowerCase().includes('darija');
    const textDir = isRTL ? 'right-to-left (RTL)' : 'left-to-right';

    const textPrompt = `You are a world-class direct-response copywriter for e-commerce.
Create MINIMAL, HIGH-IMPACT copy for a landing page. ALL text in ${language}.

Product: ${productName}
Description: ${productDescription}
Price: ${price} ${currency}
Target: ${targetCountry}

Return ONLY valid JSON (no markdown fences):
{
  "hero": {
    "headline": "<max 6 words, emotional, in ${language}>",
    "subtitle": "<1 sentence benefit, in ${language}>"
  },
  "featureZoom": {
    "headline": "<max 5 words about key feature, in ${language}>",
    "subtitle": "<1 short sentence, in ${language}>"
  },
  "beforeAfter": {
    "beforeLabel": "<'Before' in ${language}>",
    "afterLabel": "<'After' in ${language}>",
    "problemLine": "<short problem statement in ${language}>",
    "solutionLine": "<short solution statement in ${language}>"
  },
  "socialProof": {
    "quote1": "<short testimonial in ${language}, max 12 words>",
    "name1": "<local name>",
    "quote2": "<short testimonial in ${language}, max 12 words>",
    "name2": "<local name>"
  },
  "cta": {
    "headline": "<max 5 words, urgent, in ${language}>",
    "price": "${price} ${currency}",
    "buttonText": "<CTA in ${language}, max 3 words>"
  }
}`;

    const textRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: aiHeaders,
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [{ role: 'user', content: textPrompt }],
      }),
    });

    let tc: any = {};
    try {
      const textData = await textRes.json();
      const raw = textData.choices?.[0]?.message?.content || '{}';
      const cleaned = raw.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
      tc = JSON.parse(cleaned);
    } catch (e) {
      console.error('Text parse error:', e);
      tc = {
        hero: { headline: productName, subtitle: productDescription?.slice(0, 60) || '' },
        featureZoom: { headline: 'Premium Quality', subtitle: 'Built to last' },
        beforeAfter: { beforeLabel: 'Before', afterLabel: 'After', problemLine: 'The old way', solutionLine: 'The new way' },
        socialProof: { quote1: 'Amazing product!', name1: 'Sarah', quote2: 'Changed my life', name2: 'Ahmed' },
        cta: { headline: 'Order Now', price: `${price} ${currency}`, buttonText: 'Buy Now' },
      };
    }

    const referenceImageUrl: string | undefined = productImageBase64 || productImageUrl;
    const productRef = referenceImageUrl
      ? '\nUse the provided product photo as the EXACT visual reference for the product appearance.'
      : '';

    // ── V-Stitch Design System — appended to EVERY prompt ──
    const vStitch = `
MANDATORY V-STITCH RULES (apply to ALL images):
- Background color: EXACTLY ${hex} tinted dark (#0a0a0a base with ${hex} tint/glow). Every image MUST use this IDENTICAL background.
- Seamless vertical transition: The BOTTOM EDGE pixels of this image must be the EXACT SAME COLOR as the TOP EDGE pixels so images tile with ZERO visible seam.
- Cinematic ${lightingStyle} lighting, studio quality, ${mood} mood
- Aspect ratio: 9:16 (portrait/vertical, ultra-tall mobile format)
- Text direction: ${textDir}
- All text baked INTO the image as gorgeous typography — bold modern sans-serif, white + ${hex} accents
- NO borders, NO frames, NO rounded corners, NO white space margins
- The image should look like a section of one continuous, infinitely scrolling mobile page
`;

    // ── 5 V-Stitch Blocks ──
    const imagePrompts = [
      // Block 1: The Hero
      `${vStitch}
BLOCK 1 — THE HERO:
Create a hyper-realistic, full-bleed vertical hero image for "${productName}".
Show the product LARGE and prominent with dramatic ${lightingStyle} lighting.
Bake this text beautifully into the image:
- Headline (very large, bold, white): "${tc.hero?.headline || productName}"
- Subtitle (smaller, light gray): "${tc.hero?.subtitle || ''}"
- Price badge (${hex} pill): "${price} ${currency}"
Keep text minimal. Product is the STAR. Bottom edge fades to dark ${hex}-tinted background.${productRef}`,

      // Block 2: Feature Zoom (seamless transition from hero)
      `${vStitch}
BLOCK 2 — FEATURE ZOOM (seamless continuation from hero):
The TOP of this image must look like a smooth continuation from a dark ${hex}-tinted background.
Show an extreme close-up / texture detail / macro shot of the product "${productName}".
Highlight the product's best physical feature, texture, or material quality.
Bake this text into the image:
- Headline (bold, ${hex} color): "${tc.featureZoom?.headline || 'Premium Quality'}"
- Subtitle (white, smaller): "${tc.featureZoom?.subtitle || ''}"
The transition from Block 1 to this must feel like ONE continuous image. Same background color.${productRef}`,

      // Block 3: Before/After Split
      `${vStitch}
BLOCK 3 — BEFORE/AFTER VERTICAL SPLIT:
Create a tall vertical comparison image for "${productName}".
TOP HALF: The problem (dark, gray, frustrated mood):
- Label "${tc.beforeAfter?.beforeLabel || 'Before'}" in red/gray
- Visual of "${tc.beforeAfter?.problemLine || 'The problem'}" — show struggle/frustration
BOTTOM HALF: The solution (bright, ${hex} glow, happy):
- Label "${tc.beforeAfter?.afterLabel || 'After'}" in ${hex}
- Visual of "${tc.beforeAfter?.solutionLine || 'The solution'}" — show the product solving it
Transition between halves: smooth gradient OR sharp purposeful ${hex} line.
Top and bottom edges: same dark ${hex}-tinted background for seamless tiling.${productRef}`,

      // Block 4: Visual Social Proof
      `${vStitch}
BLOCK 4 — VISUAL TESTIMONIALS:
Generate "Visual Testimonials" — show 2 happy, realistic people (diverse, matching ${targetCountry} context).
Each person in a lifestyle setting, genuinely happy using or holding "${productName}".
Bake quote overlays INTO the image:
- Person 1: Quote "${tc.socialProof?.quote1 || 'Amazing!'}" — Name "${tc.socialProof?.name1 || 'Customer'}" (white text, semi-transparent dark overlay behind text)
- Person 2: Quote "${tc.socialProof?.quote2 || 'Love it!'}" — Name "${tc.socialProof?.name2 || 'Customer'}" (same style)
Layout: stack vertically or side-by-side. ${hex} accent borders/stars.
Top and bottom edges: same dark ${hex}-tinted background.${productRef}`,

      // Block 5: Dynamic Close / Final CTA
      `${vStitch}
BLOCK 5 — THE DYNAMIC CLOSE:
Final high-contrast, dramatic shot of "${productName}" with maximum visual impact.
The product should GLOW with ${hex} accent lighting, floating or dramatically lit.
Bake this text into the image:
- Headline (VERY large, bold, white + ${hex}): "${tc.cta?.headline || 'Order Now'}"
- Price (huge, prominent, ${hex}): "${price} ${currency}"
- CTA button (large ${hex} pill, white text): "${tc.cta?.buttonText || 'Buy Now'}"
This is the FINAL image — make it the most visually striking of all 5. Dramatic shadows, ${hex} glow effects.
Top edge: same dark background. Bottom can have a stronger ${hex} gradient.${productRef}`,
    ];

    // ── Image generation with retry ──
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    const extractImageUrl = (data: any) => {
      const msg = data?.choices?.[0]?.message;
      if (msg?.images?.[0]?.image_url?.url) return msg.images[0].image_url.url as string;
      if (Array.isArray(msg?.content)) {
        const imgPart = msg.content.find((p: any) => p?.type === 'image_url' || p?.image_url);
        if (imgPart?.image_url?.url) return imgPart.image_url.url as string;
      }
      if (msg?.content?.[0]?.inline_data) {
        const d = msg.content[0].inline_data;
        return `data:${d.mime_type};base64,${d.data}`;
      }
      return '';
    };

    const generateOne = async (prompt: string, idx: number) => {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 55_000);

          const messages: any[] = [{
            role: 'user',
            content: referenceImageUrl
              ? [
                  { type: 'text', text: prompt },
                  { type: 'image_url', image_url: { url: referenceImageUrl } },
                ]
              : prompt,
          }];

          const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
            method: 'POST',
            headers: aiHeaders,
            signal: controller.signal,
            body: JSON.stringify({
              model: 'google/gemini-2.5-flash-image',
              messages,
              modalities: ['image', 'text'],
            }),
          });

          clearTimeout(t);

          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            console.error(`Block ${idx + 1} failed (attempt=${attempt}):`, res.status, errText.slice(0, 300));
            await sleep(1000 * attempt);
            continue;
          }

          const raw = await res.text();
          const data = JSON.parse(raw);
          let imageUrl = extractImageUrl(data);
          if (imageUrl) {
            imageUrl = await uploadIfDataUrl(imageUrl, idx);
            console.log(`Block ${idx + 1} generated (attempt=${attempt}), url length: ${imageUrl.length}`);
            return imageUrl;
          }

          console.error(`Block ${idx + 1} no image (attempt=${attempt})`);
          await sleep(1000 * attempt);
        } catch (e) {
          console.error(`Block ${idx + 1} error (attempt=${attempt}):`, e);
          await sleep(1000 * attempt);
        }
      }
      return '';
    };

    // Generate all 5 blocks with concurrency of 5
    const generatedImages: string[] = new Array(5).fill('');
    let nextIndex = 0;

    await Promise.all(
      Array.from({ length: 5 }).map(async () => {
        while (nextIndex < imagePrompts.length) {
          const i = nextIndex++;
          generatedImages[i] = await generateOne(imagePrompts[i], i);
        }
      })
    );

    console.log(`V-Stitch: Generated ${generatedImages.filter(Boolean).length}/5 blocks`);

    const sections = [
      { id: '1', type: 'hero', content: tc.hero || {} },
      { id: '2', type: 'featureZoom', content: tc.featureZoom || {} },
      { id: '3', type: 'beforeAfter', content: tc.beforeAfter || {} },
      { id: '4', type: 'socialProof', content: tc.socialProof || {} },
      { id: '5', type: 'cta', content: tc.cta || {} },
    ];

    return new Response(JSON.stringify({ images: generatedImages, sections }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
