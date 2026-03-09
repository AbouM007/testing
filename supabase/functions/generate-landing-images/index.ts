import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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

    const { productName, productDescription, targetCountry, price, currency, language, styleSeed, productImageBase64 } = await req.json();

    const mood = styleSeed?.mood || 'premium';
    const lightingStyle = styleSeed?.lightingStyle || 'studio';
    const hex = styleSeed?.hex || '#7C3AED';

    const aiHeaders = {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    };

    // ── Step 1: Generate text content in the target language ──
    const textPrompt = `You are a professional copywriter. Create landing page content for the product below.
CRITICAL: ALL text content must be written ENTIRELY in ${language}. Do not mix languages. Every single word must be in ${language}.

Product: ${productName}
Description: ${productDescription}
Price: ${price} ${currency}
Target Country: ${targetCountry}

Return ONLY valid JSON (no markdown fences, no explanation):
{
  "hero": {
    "headline": "<compelling headline in ${language}, max 8 words>",
    "subheadline": "<subheadline in ${language}, max 15 words>",
    "cta": "<CTA button text in ${language}, max 3 words>"
  },
  "features": {
    "title": "<features section title in ${language}>",
    "items": ["<benefit 1>", "<benefit 2>", "<benefit 3>", "<benefit 4>"]
  },
  "stats": {
    "line1": "<impressive stat with number in ${language}>",
    "line2": "<second stat with number in ${language}>",
    "line3": "<third stat with number in ${language}>"
  },
  "cta": {
    "headline": "<final CTA headline in ${language}, max 8 words>",
    "subtext": "<supporting text in ${language}, max 12 words>"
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

    let textContent: any = {};
    try {
      const textData = await textRes.json();
      const raw = textData.choices?.[0]?.message?.content || '{}';
      const cleaned = raw.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
      textContent = JSON.parse(cleaned);
    } catch (e) {
      console.error('Text parse error:', e);
      textContent = {
        hero: { headline: productName, subheadline: productDescription?.slice(0, 80) || '', cta: 'Buy Now' },
        features: { title: 'Features', items: ['Quality', 'Fast', 'Reliable', 'Modern'] },
        stats: { line1: '98% satisfaction', line2: '12,500+ sold', line3: '45 countries' },
        cta: { headline: 'Order Now', subtext: `Get ${productName} today` },
      };
    }

    // ── Step 2: Generate 4 images WITH text baked in using AI ──
    const isRTL = language.toLowerCase().includes('arabic') || language.toLowerCase().includes('darija');
    const textDirection = isRTL ? 'right-to-left (RTL) text direction' : 'left-to-right text direction';
    const fontInstruction = 'Use bold, modern, premium typography with clean sans-serif fonts. The text must be sharp, perfectly readable, and beautifully integrated into the design.';

    const imagePrompts = [
      // 1 — Hero banner
      `Design a premium full-width hero banner for a landing page. 
Product: "${productName}".
The image MUST contain this exact text rendered beautifully with large bold typography:
Headline: "${textContent.hero?.headline || productName}"
Subheadline: "${textContent.hero?.subheadline || ''}"
Price: "${price} ${currency}"
${fontInstruction}
${textDirection}. Accent color: ${hex}. ${mood} mood, ${lightingStyle} lighting. 
Show the product prominently. Cinematic commercial quality, 16:9 aspect ratio.
The text must be the focal point with dramatic, professional layout. No placeholder text.`,

      // 2 — Features / benefits
      `Design a premium features section image for a product landing page.
Product: "${productName}".
The image MUST contain this exact text rendered with clean modern typography:
Title: "${textContent.features?.title || 'Features'}"
• ${textContent.features?.items?.[0] || ''}
• ${textContent.features?.items?.[1] || ''}
• ${textContent.features?.items?.[2] || ''}
• ${textContent.features?.items?.[3] || ''}
${fontInstruction}
${textDirection}. Background: clean gradient using ${hex} accent tones. ${mood} aesthetic.
Include subtle product imagery. Professional marketing design, 16:9 aspect ratio.`,

      // 3 — Social proof / stats
      `Design a premium social proof / statistics section for a product landing page.
Product: "${productName}".
The image MUST contain this exact text rendered with bold impactful typography:
"${textContent.stats?.line1 || ''}"
"${textContent.stats?.line2 || ''}"
"${textContent.stats?.line3 || ''}"
${fontInstruction}
${textDirection}. Use ${hex} as accent color. ${mood} style, dark premium background.
Large numbers with a striking visual hierarchy. Professional marketing design, 16:9 aspect ratio.`,

      // 4 — Final CTA
      `Design a premium call-to-action section for a product landing page.
Product: "${productName}".
The image MUST contain this exact text rendered with powerful bold typography:
Headline: "${textContent.cta?.headline || 'Order Now'}"
Subtext: "${textContent.cta?.subtext || ''}"
Price: "${price} ${currency}"
${fontInstruction}
${textDirection}. Dramatic ${hex} accent color, ${lightingStyle} lighting, ${mood} atmosphere.
Include the product with a luxurious presentation. Professional commercial design, 16:9 aspect ratio.`,
    ];

    const imagePromises = imagePrompts.map((prompt) => {
      const messages: any[] = [{
        role: 'user',
        content: productImageBase64
          ? [
              { type: 'text', text: prompt + '\nUse the provided product photo as reference for the product appearance.' },
              { type: 'image_url', image_url: { url: productImageBase64 } },
            ]
          : prompt,
      }];
      return fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: aiHeaders,
        body: JSON.stringify({
          model: 'google/gemini-3-pro-image-preview',
          messages,
          modalities: ['image', 'text'],
        }),
      });
    });

    const imageResults = await Promise.all(imagePromises);

    const generatedImages: string[] = [];
    for (const res of imageResults) {
      try {
        if (!res.ok) {
          console.error('Image gen failed:', res.status, await res.text());
          generatedImages.push('');
          continue;
        }
        const data = await res.json();
        const imageUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url || '';
        generatedImages.push(imageUrl);
      } catch {
        generatedImages.push('');
      }
    }

    // Build sections for the frontend
    const sections = [
      { id: '1', type: 'hero', content: textContent.hero || {} },
      { id: '2', type: 'features', content: textContent.features || {} },
      { id: '3', type: 'evidence', content: textContent.stats || {} },
      { id: '4', type: 'cta', content: textContent.cta || {} },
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
