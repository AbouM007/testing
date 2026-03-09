import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

    // Generate text content in target language + images in parallel
    const textPrompt = `You are a professional copywriter. Create landing page content for the product below.
CRITICAL: ALL text content must be written ENTIRELY in ${language}. Do not mix languages. Every single word must be in ${language}.

Product: ${productName}
Description: ${productDescription}
Price: ${price} ${currency}
Target Country: ${targetCountry}

Return ONLY valid JSON (no markdown fences, no explanation):
{
  "hero": {
    "headline": "<compelling headline in ${language}>",
    "subheadline": "<subheadline in ${language}>",
    "cta": "<CTA button text in ${language}>"
  },
  "evidence": {
    "sectionLabel": "<'The Numbers' translated to ${language}>",
    "stats": [
      {"label": "<stat label in ${language}>", "value": 98, "suffix": "%"},
      {"label": "<stat label in ${language}>", "value": 12500, "suffix": "+"},
      {"label": "<stat label in ${language}>", "value": 45, "suffix": ""},
      {"label": "<stat label in ${language}>", "value": 4800, "suffix": "+"}
    ]
  },
  "comparison": {
    "title": "<comparison section title in ${language}>",
    "before": {
      "label": "<'without product' label in ${language}>",
      "points": ["<point 1>", "<point 2>", "<point 3>"]
    },
    "after": {
      "label": "<'with product' label in ${language}>",
      "points": ["<point 1>", "<point 2>", "<point 3>"]
    }
  },
  "features": {
    "title": "<features section title in ${language}>",
    "features": [
      {"title": "<feature>", "desc": "<description>"},
      {"title": "<feature>", "desc": "<description>"},
      {"title": "<feature>", "desc": "<description>"},
      {"title": "<feature>", "desc": "<description>"},
      {"title": "<feature>", "desc": "<description>"},
      {"title": "<feature>", "desc": "<description>"}
    ]
  },
  "cta": {
    "headline": "<final CTA headline in ${language}>",
    "subtext": "<supporting text in ${language}>",
    "buttonText": "<button text in ${language}>"
  }
}`;

    const imagePrompts = [
      `Cinematic product advertisement for "${productName}". ${productDescription}. ${mood} mood, ${lightingStyle} lighting, ultra-high quality commercial photography. Target market: ${targetCountry}. Full width banner with the product as hero, dramatic ${hex} accent color tones, luxury presentation.`,
      `Lifestyle scene showing "${productName}" being used by a happy customer in ${targetCountry}. ${productDescription}. ${mood} atmosphere, ${lightingStyle} lighting, warm inviting composition, commercial photography style.`,
      `Detailed close-up product shot of "${productName}" showcasing its best features. ${productDescription}. Clean background, ${lightingStyle} lighting, ${mood} aesthetic, professional product photography.`,
      `Minimalist luxury product showcase for "${productName}". ${productDescription}. Pure black background, ${hex} accent lighting, ${mood} style, professional e-commerce photography.`,
    ];

    const aiHeaders = {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    };

    // Run text + all 4 images in parallel
    const promises: Promise<Response>[] = [
      // Text generation
      fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: aiHeaders,
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash',
          messages: [{ role: 'user', content: textPrompt }],
        }),
      }),
      // Image generations
      ...imagePrompts.map((prompt) => {
        const messages: any[] = [{
          role: 'user',
          content: productImageBase64
            ? [
                { type: 'text', text: prompt + ' Use the provided product image as reference.' },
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
      }),
    ];

    const results = await Promise.all(promises);

    // Parse text content
    let sections: any[] = [];
    try {
      const textData = await results[0].json();
      const rawContent = textData.choices?.[0]?.message?.content || '{}';
      const cleaned = rawContent.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
      const parsed = JSON.parse(cleaned);

      sections = [
        { id: '1', type: 'hero', content: parsed.hero },
        { id: '2', type: 'evidence', content: parsed.evidence },
        { id: '3', type: 'comparison', content: parsed.comparison },
        { id: '4', type: 'features', content: parsed.features },
        { id: '5', type: 'cta', content: parsed.cta },
      ];
    } catch (e) {
      console.error('Text generation parse error:', e);
    }

    // Parse images
    const generatedImages: string[] = [];
    for (let i = 1; i <= 4; i++) {
      try {
        if (!results[i].ok) {
          generatedImages.push('');
          continue;
        }
        const data = await results[i].json();
        const imageUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url || '';
        generatedImages.push(imageUrl);
      } catch {
        generatedImages.push('');
      }
    }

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
