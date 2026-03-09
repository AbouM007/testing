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
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY is not configured');
    }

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
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Storage client is not configured');
    }

    // Use service role on the backend to upload generated images to storage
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

      const { error: uploadError } = await storageClient
        .storage
        .from('landing-images')
        .upload(path, bytes, {
          contentType,
          upsert: true,
          cacheControl: '3600',
        });

      if (uploadError) {
        console.error('Storage upload error:', uploadError);
        // Fallback to returning the data URL
        return maybeDataUrl;
      }

      const { data } = storageClient.storage.from('landing-images').getPublicUrl(path);
      return data.publicUrl;
    };

    // ── Step 1: Generate rich text content in the target language ──
    const textPrompt = `You are a world-class direct-response copywriter specializing in e-commerce landing pages.
Create compelling landing page content for the product below.
CRITICAL: ALL text must be written ENTIRELY in ${language}. Every single word must be in ${language}.

Product: ${productName}
Description: ${productDescription}
Price: ${price} ${currency}
Target Country: ${targetCountry}

Return ONLY valid JSON (no markdown fences, no explanation):
{
  "hero": {
    "headline": "<powerful emotional headline in ${language}, max 8 words>",
    "subheadline": "<benefit-driven subheadline in ${language}, max 15 words>",
    "cta": "<CTA button text in ${language}, max 3 words>",
    "tagline": "<short punchy tagline in ${language}, max 5 words>"
  },
  "problem": {
    "title": "<problem/solution section title in ${language}>",
    "painPoint1": "<pain point customers feel, in ${language}>",
    "painPoint2": "<another pain point, in ${language}>",
    "solution": "<how this product solves it, in ${language}, max 20 words>"
  },
  "stats": {
    "title": "<stats section title in ${language}>",
    "stat1": { "number": "<big number like 94%>", "label": "<what it means in ${language}>" },
    "stat2": { "number": "<big number like 12,500+>", "label": "<what it means in ${language}>" },
    "stat3": { "number": "<big number like 4.9/5>", "label": "<what it means in ${language}>" },
    "stat4": { "number": "<big number like 30 days>", "label": "<what it means in ${language}>" }
  },
  "beforeAfter": {
    "title": "<before/after section title in ${language}>",
    "beforeLabel": "<'Before' word in ${language}>",
    "afterLabel": "<'After' word in ${language}>",
    "beforePoints": ["<negative situation 1 in ${language}>", "<negative situation 2 in ${language}>", "<negative situation 3 in ${language}>"],
    "afterPoints": ["<positive result 1 in ${language}>", "<positive result 2 in ${language}>", "<positive result 3 in ${language}>"]
  },
  "features": {
    "title": "<features/benefits section title in ${language}>",
    "items": [
      { "icon": "⚡", "title": "<feature 1 short title in ${language}>", "desc": "<feature 1 description in ${language}, max 10 words>" },
      { "icon": "🎯", "title": "<feature 2 short title in ${language}>", "desc": "<feature 2 description in ${language}, max 10 words>" },
      { "icon": "🔒", "title": "<feature 3 short title in ${language}>", "desc": "<feature 3 description in ${language}, max 10 words>" },
      { "icon": "✨", "title": "<feature 4 short title in ${language}>", "desc": "<feature 4 description in ${language}, max 10 words>" }
    ]
  },
  "cta": {
    "headline": "<final urgent CTA headline in ${language}, max 8 words>",
    "subtext": "<scarcity/urgency supporting text in ${language}, max 12 words>",
    "buttonText": "<CTA button text in ${language}, max 4 words>",
    "guarantee": "<guarantee text in ${language}, max 10 words>"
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
        hero: { headline: productName, subheadline: productDescription?.slice(0, 80) || '', cta: 'Buy Now', tagline: 'Premium Quality' },
        problem: { title: 'Why You Need This', painPoint1: 'Struggling with the old way?', painPoint2: 'Wasting time and money?', solution: `${productName} solves this problem instantly.` },
        stats: { title: 'The Numbers', stat1: { number: '94%', label: 'Customer satisfaction' }, stat2: { number: '12,500+', label: 'Happy customers' }, stat3: { number: '4.9/5', label: 'Average rating' }, stat4: { number: '30 days', label: 'Money-back guarantee' } },
        beforeAfter: { title: 'See the Difference', beforeLabel: 'Before', afterLabel: 'After', beforePoints: ['Frustrated', 'Wasting money', 'No results'], afterPoints: ['Confident', 'Saving money', 'Amazing results'] },
        features: { title: 'Why Choose Us', items: [{ icon: '⚡', title: 'Fast', desc: 'Works immediately' }, { icon: '🎯', title: 'Precise', desc: 'Exactly what you need' }, { icon: '🔒', title: 'Guaranteed', desc: 'Risk-free purchase' }, { icon: '✨', title: 'Premium', desc: 'Top quality materials' }] },
        cta: { headline: 'Order Now', subtext: 'Limited stock available', buttonText: 'Get Yours Now', guarantee: '30-day money-back guarantee' },
      };
    }

    // ── Step 2: Define design system for visual continuity ──
    const isRTL = language.toLowerCase().includes('arabic') || language.toLowerCase().includes('darija');
    const textDir = isRTL ? 'right-to-left (RTL)' : 'left-to-right';

    // Shared design system that ALL images must follow
    const designSystem = `
DESIGN SYSTEM (apply identically across ALL sections for visual continuity):
- Primary accent color: ${hex}
- Background: Very dark near-black (e.g. #0a0a0a or #080810) with very subtle ${hex} glow/gradient
- Typography: Bold modern sans-serif (like Montserrat or Inter), white text, ${hex} accent highlights
- Layout: Clean, structured, premium e-commerce aesthetic, ${mood} mood
- Text direction: ${textDir}
- Lighting: ${lightingStyle} style
- CRITICAL FOR CONTINUITY: The BOTTOM EDGE of this image must seamlessly blend into the NEXT image's TOP EDGE. Use the same dark background color fading at edges so images tile perfectly with zero visible seam.
- Image dimensions: Wide landscape banner (16:9 ratio)
- No borders, no frames, no rounded corners on the image itself
- Consistent font size hierarchy, consistent spacing
`;

    const referenceImageUrl: string | undefined = productImageBase64 || productImageUrl;

    const productRef = referenceImageUrl
      ? '\nUse the provided product photo as the visual reference for the product appearance throughout.'
      : '';

    // ── 6 Section prompts ──
    const imagePrompts = [
      // 1 — Hero
      `${designSystem}
SECTION 1 — HERO BANNER:
Design a stunning hero section for an e-commerce landing page.
Product: "${productName}"

Bake this exact text beautifully into the design:
- Tagline (small, ${hex} color, uppercase): "${tc.hero?.tagline || ''}"
- Main Headline (very large, bold, white): "${tc.hero?.headline || productName}"
- Subheadline (medium, light gray): "${tc.hero?.subheadline || ''}"
- Price badge (prominent, ${hex} background): "${price} ${currency}"
- CTA Button (${hex} color, rounded pill): "${tc.hero?.cta || 'Buy Now'}"

Show the product hero-shot prominently (large, center or left). Cinematic lighting on product.
Bottom edge: fade smoothly to the same dark background color so the next section tiles seamlessly.${productRef}`,

      // 2 — Problem / Why
      `${designSystem}
SECTION 2 — PROBLEM & SOLUTION:
Design a problem/solution section that creates empathy and positions the product as the answer.
Product: "${productName}"

Bake this exact text into the design:
- Section title (${hex}, medium): "${tc.problem?.title || 'Why You Need This'}"
- Pain point 1 with ❌ icon: "${tc.problem?.painPoint1 || ''}"
- Pain point 2 with ❌ icon: "${tc.problem?.painPoint2 || ''}"
- Solution statement (white, larger text): "${tc.problem?.solution || ''}"

Visual style: Split or flowing layout. Left side shows a pain/problem visual (dark, frustrated mood), right side shows the product as the bright solution with ${hex} glow. 
Top edge: same dark background as previous section. Bottom edge: fade to same dark background.${productRef}`,

      // 3 — Stats / Social proof numbers
      `${designSystem}
SECTION 3 — STATISTICS & SOCIAL PROOF:
Design an impressive statistics section with large impactful numbers.
Product: "${productName}"

Bake this exact text into the design:
- Section title: "${tc.stats?.title || 'The Numbers'}"
- Stat 1: Number "${tc.stats?.stat1?.number || '94%'}" with label "${tc.stats?.stat1?.label || 'satisfaction'}"
- Stat 2: Number "${tc.stats?.stat2?.number || '12,500+'}" with label "${tc.stats?.stat2?.label || 'customers'}"
- Stat 3: Number "${tc.stats?.stat3?.number || '4.9/5'}" with label "${tc.stats?.stat3?.label || 'rating'}"
- Stat 4: Number "${tc.stats?.stat4?.number || '30 days'}" with label "${tc.stats?.stat4?.label || 'guarantee'}"

Visual style: Large bold numbers in ${hex} color, labels in white, arranged in a 2x2 or 4-column grid. Dark premium background. Subtle circular or bar chart decorative elements. Very impactful typography.
Top edge: same dark background. Bottom edge: fade to same dark background.`,

      // 4 — Before / After
      `${designSystem}
SECTION 4 — BEFORE & AFTER:
Design a compelling before/after split comparison section.
Product: "${productName}"

Bake this exact text into the design:
- Section title: "${tc.beforeAfter?.title || 'See the Difference'}"
- LEFT side labeled: "${tc.beforeAfter?.beforeLabel || 'Before'}" (dark, grayish, showing problems):
  • "${tc.beforeAfter?.beforePoints?.[0] || ''}"
  • "${tc.beforeAfter?.beforePoints?.[1] || ''}"
  • "${tc.beforeAfter?.beforePoints?.[2] || ''}"
- RIGHT side labeled: "${tc.beforeAfter?.afterLabel || 'After'}" (bright, ${hex} glow, showing results):
  • "${tc.beforeAfter?.afterPoints?.[0] || ''}"
  • "${tc.beforeAfter?.afterPoints?.[1] || ''}"
  • "${tc.beforeAfter?.afterPoints?.[2] || ''}"

Visual style: Strong vertical split with a glowing ${hex} divider line in the center. Left = cold/dark/gray tone. Right = warm/${hex} glow, vibrant. Show product on the right side glowing.
Top edge: same dark background. Bottom edge: fade to same dark background.${productRef}`,

      // 5 — Features grid
      `${designSystem}
SECTION 5 — FEATURES & BENEFITS:
Design a clean features grid showcasing the product's key benefits.
Product: "${productName}"

Bake this exact text into the design:
- Section title: "${tc.features?.title || 'Why Choose Us'}"
- Feature 1: Icon ${tc.features?.items?.[0]?.icon || '⚡'} | Title: "${tc.features?.items?.[0]?.title || ''}" | Desc: "${tc.features?.items?.[0]?.desc || ''}"
- Feature 2: Icon ${tc.features?.items?.[1]?.icon || '🎯'} | Title: "${tc.features?.items?.[1]?.title || ''}" | Desc: "${tc.features?.items?.[1]?.desc || ''}"
- Feature 3: Icon ${tc.features?.items?.[2]?.icon || '🔒'} | Title: "${tc.features?.items?.[2]?.title || ''}" | Desc: "${tc.features?.items?.[2]?.desc || ''}"
- Feature 4: Icon ${tc.features?.items?.[3]?.icon || '✨'} | Title: "${tc.features?.items?.[3]?.title || ''}" | Desc: "${tc.features?.items?.[3]?.desc || ''}"

Visual style: 2x2 card grid on dark background. Each card has a glowing ${hex} icon/border accent, white title, gray description. Subtle card backgrounds slightly lighter than page bg. Clean and spacious.
Top edge: same dark background. Bottom edge: fade to same dark background.`,

      // 6 — Final CTA
      `${designSystem}
SECTION 6 — FINAL CALL TO ACTION:
Design a powerful, urgent final CTA section that drives purchase.
Product: "${productName}"

Bake this exact text into the design:
- Main headline (very large, bold, white + ${hex} highlight): "${tc.cta?.headline || 'Order Now'}"
- Urgency text (smaller, amber/yellow): "${tc.cta?.subtext || 'Limited stock available'}"
- Price (very prominent, ${hex}): "${price} ${currency}"
- CTA Button (large, ${hex} background, white text, pill shape): "${tc.cta?.buttonText || 'Order Now'}"
- Guarantee badge: "${tc.cta?.guarantee || '30-day guarantee'}"

Visual style: Dramatic full-bleed gradient using ${hex}. Show the product in hero presentation with beautiful lighting. Strong visual hierarchy leading the eye to the button. Premium, high-converting feel.
Top edge: same dark background fading into ${hex} gradient at bottom.${productRef}`,
    ];

    // ── Generate images sequentially with retries (more reliable than parallel) ──
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    const extractImageUrl = (data: any) => {
      const msg = data?.choices?.[0]?.message;
      // Path 1: images array
      if (msg?.images?.[0]?.image_url?.url) return msg.images[0].image_url.url as string;
      // Path 2: content parts
      if (Array.isArray(msg?.content)) {
        const imgPart = msg.content.find((p: any) => p?.type === 'image_url' || p?.image_url);
        if (imgPart?.image_url?.url) return imgPart.image_url.url as string;
      }
      // Path 3: inline_data
      if (msg?.content?.[0]?.inline_data) {
        const d = msg.content[0].inline_data;
        return `data:${d.mime_type};base64,${d.data}`;
      }
      return '';
    };

    const generateOne = async (prompt: string, idx: number) => {
      const models = ['google/gemini-2.5-flash-image', 'google/gemini-3-pro-image-preview'];

      for (const model of models) {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const controller = new AbortController();
            const t = setTimeout(() => controller.abort(), 70_000);

            const messages: any[] = [{
              role: 'user',
              content: referenceImageUrl
                ? [
                    { type: 'text', text: prompt + '\n' + productRef },
                    { type: 'image_url', image_url: { url: referenceImageUrl } },
                  ]
                : prompt,
            }];

            const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
              method: 'POST',
              headers: aiHeaders,
              signal: controller.signal,
              body: JSON.stringify({
                model,
                messages,
                modalities: ['image', 'text'],
              }),
            });

            clearTimeout(t);

            if (!res.ok) {
              const errText = await res.text().catch(() => '');
              console.error(`Image ${idx + 1} gen failed (model=${model}, attempt=${attempt}):`, res.status, errText.slice(0, 300));
              await sleep(600 * attempt);
              continue;
            }

            // Using res.text() then JSON.parse is sometimes more resilient than res.json() in edge runtime
            const raw = await res.text();
            const data = JSON.parse(raw);

            let imageUrl = extractImageUrl(data);
            if (imageUrl) {
              imageUrl = await uploadIfDataUrl(imageUrl, idx);
              console.log(`Image ${idx + 1} extracted successfully (model=${model}), length: ${imageUrl.length}`);
              return imageUrl;
            }

            console.error(`Image ${idx + 1} no URL (model=${model}, attempt=${attempt}).`);
            await sleep(600 * attempt);
          } catch (e) {
            console.error(`Image ${idx + 1} error (model=${model}, attempt=${attempt}):`, e);
            await sleep(600 * attempt);
          }
        }
      }

      return '';
    };

    const generatedImages: string[] = new Array(imagePrompts.length).fill('');

    // Limited concurrency so it finishes within runtime limits
    const concurrency = 3;
    let nextIndex = 0;

    await Promise.all(
      Array.from({ length: Math.min(concurrency, imagePrompts.length) }).map(async () => {
        while (nextIndex < imagePrompts.length) {
          const i = nextIndex++;
          generatedImages[i] = await generateOne(imagePrompts[i], i);
        }
      })
    );

    console.log(`Generated ${generatedImages.filter(Boolean).length}/${generatedImages.length} images successfully`);

    const sections = [
      { id: '1', type: 'hero', content: tc.hero || {} },
      { id: '2', type: 'problem', content: tc.problem || {} },
      { id: '3', type: 'evidence', content: tc.stats || {} },
      { id: '4', type: 'beforeAfter', content: tc.beforeAfter || {} },
      { id: '5', type: 'features', content: tc.features || {} },
      { id: '6', type: 'cta', content: tc.cta || {} },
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
