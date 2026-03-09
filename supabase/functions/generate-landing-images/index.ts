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

    const isRTL = language.toLowerCase().includes('arabic') || language.toLowerCase().includes('darija');
    const textDir = isRTL ? 'right-to-left (RTL)' : 'left-to-right';
    const fakeOriginal = Math.round(Number(price) * 1.8);

    // ── Step 1: Generate copy ──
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
  "features": {
    "title": "<features section title in ${language}, max 4 words>",
    "f1": "<feature 1: icon + name + short benefit, in ${language}, max 8 words>",
    "f2": "<feature 2: icon + name + short benefit, in ${language}, max 8 words>",
    "f3": "<feature 3: icon + name + short benefit, in ${language}, max 8 words>",
    "f4": "<feature 4: icon + name + short benefit, in ${language}, max 8 words>"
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
    "name2": "<local name>",
    "quote3": "<short testimonial in ${language}, max 12 words>",
    "name3": "<local name>"
  },
  "guarantee": {
    "title": "<trust/guarantee section title in ${language}, max 5 words>",
    "line1": "<free shipping promise in ${language}, max 8 words>",
    "line2": "<money-back guarantee in ${language}, max 8 words>",
    "line3": "<secure payment promise in ${language}, max 8 words>"
  },
  "offerStack": {
    "headline": "<urgent offer headline in ${language}, max 6 words>",
    "bonus1": "<bonus item or perk in ${language}, max 8 words>",
    "bonus2": "<another bonus/perk in ${language}, max 8 words>",
    "originalPrice": "${fakeOriginal} ${currency}",
    "finalPrice": "${price} ${currency}",
    "savings": "<you save X in ${language}>"
  },
  "cta": {
    "headline": "<max 5 words, urgent, in ${language}>",
    "price": "${price} ${currency}",
    "buttonText": "<CTA in ${language}, max 3 words>",
    "urgency": "<limited stock/time urgency line in ${language}, max 10 words>"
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
        features: { title: 'Key Features', f1: '⚡ Fast & efficient', f2: '🎯 Precise results', f3: '🔒 Safe & secure', f4: '✨ Premium build' },
        beforeAfter: { beforeLabel: 'Before', afterLabel: 'After', problemLine: 'The old way', solutionLine: 'The new way' },
        socialProof: { quote1: 'Amazing product!', name1: 'Sarah', quote2: 'Changed my life', name2: 'Ahmed', quote3: 'Highly recommend', name3: 'Fatima' },
        guarantee: { title: 'Our Promise', line1: '🚚 Free shipping', line2: '💰 30-day money back', line3: '🔒 Secure payment' },
        offerStack: { headline: 'Special Offer', bonus1: 'Free carrying case', bonus2: 'Extra accessories', originalPrice: `${fakeOriginal} ${currency}`, finalPrice: `${price} ${currency}`, savings: `Save ${fakeOriginal - Number(price)} ${currency}` },
        cta: { headline: 'Order Now', price: `${price} ${currency}`, buttonText: 'Buy Now', urgency: 'Limited stock — order today!' },
      };
    }

    const referenceImageUrl: string | undefined = productImageBase64 || productImageUrl;
    const productRef = referenceImageUrl
      ? '\nUse the provided product photo as the EXACT visual reference for the product appearance.'
      : '';

    // ── V-Stitch Design System ──
    const rtlTypo = isRTL
      ? `\n- CRITICAL ARABIC TYPOGRAPHY: All text MUST be in perfect, legible ${language} script using a professional Arabic font. Text flows RIGHT-TO-LEFT. Every character correctly shaped and connected.`
      : '';

    const fontRule = isRTL
      ? `Use "Noto Sans Arabic" or "IBM Plex Arabic" — bold weights for headlines, regular for body.`
      : `Use "Montserrat" for headlines (bold/black weight) and "Inter" or "DM Sans" for body text (regular/medium weight).`;

    const vStitch = `
MANDATORY DESIGN RULES — PHOTOREALISTIC QUALITY:
- THIS IS BLOCK {BLOCK_NUM} OF 8 IN A CONTINUOUS VERTICAL LANDING PAGE. All 8 blocks must feel like ONE unified canvas.
- PREMIUM e-commerce page. Think Apple, Dyson, Nike level quality.
- Hyper-realistic 3D product rendering OR cinematic product photography. NOT flat graphics, NOT illustrations.
- Background: Rich dark (#0a0a0a base) with subtle ${hex} ambient glow, volumetric lighting, depth-of-field.

CRITICAL CONTINUITY RULES:
- ALL 8 blocks must look like they belong to the SAME page designed by the SAME designer.
- CONSISTENT color palette across all blocks: primary accent ${hex}, white text, dark premium background.
- CONSISTENT typography: ${fontRule} SAME font family in EVERY block. ALL text in ${language}.${rtlTypo}
- CONSISTENT lighting direction: ${lightingStyle} lighting from the same direction across all blocks.
- CONSISTENT product appearance: "${productName}" must look IDENTICAL in every block it appears.
- TRANSITION QUALITY: Never use hard separators, bands, or "black tape" between sections.
- Each block top must naturally continue from previous block bottom using matching gradient, texture, and lighting energy.
- NO borders, NO frames, NO white margins. Full-bleed edge-to-edge.
- Mood: ${mood} — ultra-premium, high-end.
- Aspect ratio: 9:16 (portrait/vertical for mobile).
- 8K render quality.
- Visual rhythm: alternate between product-focused and info-focused blocks for variety while keeping the same design DNA.
`;

    const makePrompt = (blockNum: number, prompt: string) =>
      vStitch.replace('{BLOCK_NUM}', String(blockNum)) + '\n' + prompt;

    // ── 8 V-Stitch Blocks ──
    const imagePrompts = [
      // 1 — Hero
      makePrompt(1, `BLOCK 1 — CINEMATIC HERO (this is the FIRST block, sets the visual tone for all others):
Breathtaking hero shot for "${productName}". Product is center of attention with ${lightingStyle} lighting.
Product floating or on sleek surface, dramatic ${hex} rim lighting, volumetric fog, bokeh.
Feels like an Apple product launch.
Professional typography baked in (${fontRule}):
- Headline (massive, white, ${hex} glow): "${tc.hero?.headline || productName}"
- Subtitle (light gray, elegant): "${tc.hero?.subtitle || ''}"
- Price badge (${hex} glass pill): "${price} ${currency}"
Bottom transition must naturally flow into Block 2 with no hard cutoff or dark band.${productRef}`),

      // 2 — Feature Zoom
      makePrompt(2, `BLOCK 2 — TEXTURE / DETAIL ZOOM (must continue directly from Block 1):
Top region must visually inherit the exact gradient/lighting mood from Block 1 bottom.
Extreme macro close-up of "${productName}" — stunning material detail, luxury magazine quality.
Every texture visible, ${hex} accent lighting on edges. SAME product, SAME lighting direction as Block 1.
Typography (SAME font as Block 1, ${fontRule}):
- Headline (bold, ${hex}): "${tc.featureZoom?.headline || 'Premium Quality'}"
- Subtitle (white, smaller): "${tc.featureZoom?.subtitle || ''}"
Bottom transition should blend smoothly into Block 3.${productRef}`),

      // 3 — Features Grid
      makePrompt(3, `BLOCK 3 — FEATURES & BENEFITS GRID (must continue from Block 2):
Top region must visually continue from previous block with no visible seam.
Show the product "${productName}" in the center with 4 key features arranged around it in an elegant grid/infographic layout.
Each feature has a small ${hex}-glowing icon, feature name, and short benefit. Dark glass card backgrounds.
Typography (SAME font family as previous blocks, ${fontRule}):
- Section title (bold, white): "${tc.features?.title || 'Key Features'}"
- Feature 1: "${tc.features?.f1 || '⚡ Fast & efficient'}"
- Feature 2: "${tc.features?.f2 || '🎯 Precise results'}"
- Feature 3: "${tc.features?.f3 || '🔒 Safe & secure'}"
- Feature 4: "${tc.features?.f4 || '✨ Premium build'}"
Bottom transition should blend smoothly into Block 4.${productRef}`),

      // 4 — Before/After
      makePrompt(4, `BLOCK 4 — CINEMATIC BEFORE/AFTER (must continue from Block 3):
Top region must visually continue from previous block with matching tone and light.
Vertical split-screen comparison for "${productName}".
TOP HALF — PROBLEM: Dark, desaturated, cold. Frustrated scenario.
BOTTOM HALF — SOLUTION: Warm, vibrant, ${hex}-lit. Product prominently featured. SAME product appearance as all previous blocks.
Dramatic ${hex} glowing transition line between halves.
Typography (SAME font family, ${fontRule}):
- TOP: "${tc.beforeAfter?.beforeLabel || 'Before'}" (faded red/gray)
- BOTTOM: "${tc.beforeAfter?.afterLabel || 'After'}" (glowing ${hex})
Bottom transition should blend smoothly into Block 5.${productRef}`),

      // 5 — Social Proof / Testimonials
      makePrompt(5, `BLOCK 5 — VISUAL TESTIMONIALS (must continue from Block 4):
Top region must visually continue from previous block with no seam.
3 cinematic lifestyle scenes stacked vertically of real people in ${targetCountry} context.
Each person genuinely happy using "${productName}". Editorial photography, shallow DoF, ${hex} color grading. SAME color palette and mood as all previous blocks.
Glass-morphism quote overlays with SAME font family (${fontRule}):
- "${tc.socialProof?.quote1 || 'Amazing!'}" — ${tc.socialProof?.name1 || 'Customer'}
- "${tc.socialProof?.quote2 || 'Love it!'}" — ${tc.socialProof?.name2 || 'Customer'}
- "${tc.socialProof?.quote3 || 'Recommend!'}" — ${tc.socialProof?.name3 || 'Customer'}
Bottom transition should blend smoothly into Block 6.${productRef}`),

      // 6 — Guarantee / Trust
      makePrompt(6, `BLOCK 6 — TRUST & GUARANTEE (must continue from Block 5):
Top region must visually continue from previous block with matching gradient and lighting.
Premium trust-building section for "${productName}". Show trust badges, shield icons, delivery truck, and secure lock visuals.
Clean dark layout with glowing ${hex} icons and white text. SAME visual language as all previous blocks.
Typography (SAME font family, ${fontRule}):
- Title (bold, white): "${tc.guarantee?.title || 'Our Promise'}"
- Line 1 with truck/shipping icon: "${tc.guarantee?.line1 || '🚚 Free shipping'}"
- Line 2 with money-back icon: "${tc.guarantee?.line2 || '💰 30-day money back'}"
- Line 3 with lock/secure icon: "${tc.guarantee?.line3 || '🔒 Secure payment'}"
Bottom transition should blend smoothly into Block 7.${productRef}`),

      // 7 — Offer Stack / Price Breakdown
      makePrompt(7, `BLOCK 7 — IRRESISTIBLE OFFER STACK (must continue from Block 6):
Top region must visually continue from previous block with no hard seam.
Show "${productName}" with a compelling price breakdown and bonuses. SAME product appearance as all blocks.
Show the product with bonus items/accessories floating around it with ${hex} glow.
Typography (SAME font family, ${fontRule}):
- Headline (bold, white + ${hex}): "${tc.offerStack?.headline || 'Special Offer'}"
- Bonus 1 with checkmark: "${tc.offerStack?.bonus1 || 'Free carrying case'}"
- Bonus 2 with checkmark: "${tc.offerStack?.bonus2 || 'Extra accessories'}"
- Original price (strikethrough, gray): "${tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}"
- Final price (HUGE, glowing ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings badge (${hex} pill): "${tc.offerStack?.savings || 'Save big!'}"
Bottom transition should blend smoothly into Block 8.${productRef}`),

      // 8 — Final CTA Showstopper
      makePrompt(8, `BLOCK 8 — THE SHOWSTOPPER CLOSE (FINAL block, climax of same page):
Top region must visually continue from Block 7 with same gradient and lighting energy.
MOST visually spectacular image of all 8 blocks, but SAME design DNA — same fonts, same ${hex} accent, same product.
"${productName}" floating with explosive ${hex} light rays, particles, lens flares, volumetric glow.
Movie poster meets luxury ad. Maximum drama and desire.
Typography (SAME font family as ALL previous blocks, ${fontRule}):
- Headline (MASSIVE, white + ${hex} gradient): "${tc.cta?.headline || 'Order Now'}"
- Urgency line (amber/yellow, smaller): "${tc.cta?.urgency || 'Limited stock!'}"
- Price (large, glowing ${hex}): "${price} ${currency}"
- CTA button visual (large ${hex} pill, white bold text): "${tc.cta?.buttonText || 'Buy Now'}"
No hard ending band — end with an elegant premium gradient tail.${productRef}`),
    ];

    // ── Image generation ──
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

    const generateOne = async (prompt: string, idx: number, previousImageUrl?: string) => {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 90_000);

          const continuityInstruction = previousImageUrl
            ? `\nCONTINUITY REFERENCE: The attached reference image is BLOCK ${idx} (previous section). Generate BLOCK ${idx + 1} so its TOP visually continues from the BOTTOM of that reference with no hard separator, no black band, and same font/color/lighting DNA.`
            : '';

          const content: any[] = [{
            type: 'text',
            text: `${prompt}${continuityInstruction}`,
          }];

          if (referenceImageUrl) {
            content.push({ type: 'image_url', image_url: { url: referenceImageUrl } });
          }

          if (previousImageUrl) {
            content.push({ type: 'image_url', image_url: { url: previousImageUrl } });
          }

          const messages: any[] = [{ role: 'user', content }];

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

    const TOTAL_BLOCKS = imagePrompts.length;
    const generatedImages: string[] = new Array(TOTAL_BLOCKS).fill('');

    // Sequential generation for stronger visual continuity between blocks
    for (let i = 0; i < imagePrompts.length; i++) {
      const prev = i > 0 ? generatedImages[i - 1] : undefined;
      generatedImages[i] = await generateOne(imagePrompts[i], i, prev);
      await sleep(400);
    }

    console.log(`V-Stitch: Generated ${generatedImages.filter(Boolean).length}/${TOTAL_BLOCKS} blocks`);

    const sections = [
      { id: '1', type: 'hero', content: tc.hero || {} },
      { id: '2', type: 'featureZoom', content: tc.featureZoom || {} },
      { id: '3', type: 'features', content: tc.features || {} },
      { id: '4', type: 'beforeAfter', content: tc.beforeAfter || {} },
      { id: '5', type: 'socialProof', content: tc.socialProof || {} },
      { id: '6', type: 'guarantee', content: tc.guarantee || {} },
      { id: '7', type: 'offerStack', content: tc.offerStack || {} },
      { id: '8', type: 'cta', content: tc.cta || {} },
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
