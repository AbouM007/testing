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

    // Detect non-Latin scripts (AI image gen can't render these correctly)
    const nonLatinScripts = ['arabic', 'darija', 'japanese', 'korean', 'hindi', 'chinese', 'thai', 'hebrew'];
    const isNonLatin = nonLatinScripts.some(s => language.toLowerCase().includes(s));
    const isRTL = language.toLowerCase().includes('arabic') || language.toLowerCase().includes('darija');
    const textDir = isRTL ? 'right-to-left (RTL)' : 'left-to-right';

    // ── Step 1: Generate copy in target language ──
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

    // ── V-Stitch Design System ──
    const noTextRule = 'DO NOT include ANY text, typography, letters, words, numbers, or characters in the image. PURELY VISUAL — zero text whatsoever.';

    const vStitch = `
MANDATORY DESIGN RULES — PHOTOREALISTIC QUALITY:
- This is a PREMIUM e-commerce product page. Think Apple, Dyson, or Nike level of visual quality.
- Render style: Hyper-realistic 3D product rendering OR cinematic product photography. NOT flat graphics, NOT illustrations, NOT clipart.
- Background: Rich dark environment (#0a0a0a base) with subtle ${hex} ambient glow, volumetric lighting, and depth-of-field blur.
- Seamless vertical tiling: The BOTTOM EDGE and TOP EDGE must be the EXACT SAME dark color so images stack with ZERO visible seam.
- Lighting: Cinematic ${lightingStyle} with dramatic rim lights, ${hex}-tinted accent lights, and volumetric haze.
- Mood: ${mood} — ultra-premium, high-end e-commerce aesthetic.
- Aspect ratio: 9:16 (portrait/vertical for mobile).
${isNonLatin ? `- ${noTextRule}` : '- Integrate text as part of the composition — gorgeous modern typography, white + ' + hex + ' accents, with subtle glow and shadow effects.'}
- NO borders, NO frames, NO white margins. Full-bleed edge-to-edge.
- Quality: 8K render quality, ray-traced reflections, realistic materials and textures.
`;

    // ── 5 V-Stitch Blocks with cinematic prompts ──
    const imagePrompts = [
      `${vStitch}
BLOCK 1 — CINEMATIC HERO:
Create a breathtaking hero shot for "${productName}". 
The product must be the absolute center of attention — rendered in hyper-realistic detail with ${lightingStyle} lighting.
Show the product floating or on a sleek surface with dramatic ${hex}-tinted rim lighting, volumetric fog, and depth-of-field bokeh.
The composition should feel like a Super Bowl ad or an Apple product launch.
${isNonLatin ? noTextRule : `Integrate this text organically into the composition:
- Main headline (massive, cinematic font, white with subtle ${hex} glow): "${tc.hero?.headline || productName}"
- Subtitle (clean, light gray, below headline): "${tc.hero?.subtitle || ''}"
- Price badge (floating ${hex} glass-morphism pill): "${price} ${currency}"`}
Bottom edge: smoothly fades to dark #0a0a0a.${productRef}`,

      `${vStitch}
BLOCK 2 — DRAMATIC DETAIL / TEXTURE ZOOM:
Seamless continuation from above — top edge is dark #0a0a0a.
Create an extreme macro/close-up shot of "${productName}" showing stunning material detail.
Think product photography for a luxury magazine: extreme depth-of-field, every texture visible, ${hex} accent lighting catching edges and surfaces.
Show the craftsmanship, premium materials, or the most compelling physical detail of the product.
${isNonLatin ? noTextRule : `Overlay text:
- Feature headline (bold, ${hex}): "${tc.featureZoom?.headline || 'Premium Quality'}"
- Detail line (white, smaller): "${tc.featureZoom?.subtitle || ''}"`}
Background matches Block 1. Seamless top/bottom edges.${productRef}`,

      `${vStitch}
BLOCK 3 — CINEMATIC BEFORE/AFTER:
Create a visually stunning vertical split-screen comparison for "${productName}".
TOP HALF — "THE PROBLEM": Dark, desaturated, cold-toned. Show a frustrated or struggling scenario. Moody blue/gray lighting, grain, uncomfortable atmosphere.
BOTTOM HALF — "THE SOLUTION": Warm, vibrant, ${hex}-lit. Show the same scenario but transformed — beautiful, successful, glowing with ${hex} accent light. The product prominently featured.
The transition between halves should be a dramatic ${hex} glowing line or smooth gradient — visually stunning, not just a simple split.
${isNonLatin ? noTextRule : `Labels:
- TOP: "${tc.beforeAfter?.beforeLabel || 'Before'}" (faded red/gray)
- BOTTOM: "${tc.beforeAfter?.afterLabel || 'After'}" (glowing ${hex})`}
Seamless top/bottom edges to dark background.${productRef}`,

      `${vStitch}
BLOCK 4 — LIFESTYLE / SOCIAL PROOF:
Create a cinematic lifestyle shot showing real people genuinely enjoying "${productName}" in a ${targetCountry} context.
Show 2 different scenes stacked vertically:
- Scene 1: A person using/holding the product in a beautiful, well-lit environment. Genuine happiness, natural pose. Warm ${hex} accent lighting.
- Scene 2: Another person in a different context, also delighted with the product. Different angle, different setting.
Both scenes should feel like candid editorial photography — NOT stock photos. Shallow depth of field, natural skin tones, cinematic color grading with ${hex} tint.
${isNonLatin ? noTextRule : `Quote overlays with glass-morphism backgrounds:
- "${tc.socialProof?.quote1 || 'Amazing!'}" — ${tc.socialProof?.name1 || 'Customer'}
- "${tc.socialProof?.quote2 || 'Love it!'}" — ${tc.socialProof?.name2 || 'Customer'}`}
Seamless edges.${productRef}`,

      `${vStitch}
BLOCK 5 — THE SHOWSTOPPER CLOSE:
Final image — make this the MOST visually spectacular of all 5 blocks.
"${productName}" in a dramatic hero pose: floating in space with explosive ${hex} light rays, particles, lens flares, and volumetric ${hex} glow emanating from behind.
Think movie poster meets luxury product ad. Maximum drama, maximum desire.
The product should look absolutely irresistible — this is the image that makes people BUY.
${isNonLatin ? noTextRule : `Text with maximum impact:
- Headline (MASSIVE, white + ${hex} gradient): "${tc.cta?.headline || 'Order Now'}"
- Price (large, glowing ${hex}): "${price} ${currency}"
- CTA button visual (large rounded ${hex} pill): "${tc.cta?.buttonText || 'Buy Now'}"`}
Top edge: dark background. Bottom: dramatic ${hex} gradient crescendo.${productRef}`,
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
          const t = setTimeout(() => controller.abort(), 90_000);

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
              model: 'google/gemini-3-pro-image-preview',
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
            console.log(`Block ${idx + 1} generated (attempt=${attempt})`);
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

    const generatedImages: string[] = new Array(5).fill('');
    let nextIndex = 0;

    // Use concurrency of 3 for the pro model to avoid rate limits
    await Promise.all(
      Array.from({ length: 3 }).map(async () => {
        while (nextIndex < imagePrompts.length) {
          const i = nextIndex++;
          generatedImages[i] = await generateOne(imagePrompts[i], i);
          await sleep(500); // Small delay between requests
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

    return new Response(JSON.stringify({ images: generatedImages, sections, isNonLatin, textContent: tc }), {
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
