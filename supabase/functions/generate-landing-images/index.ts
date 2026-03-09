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

    const imagePrompts = [
      // Hero image
      `Cinematic product advertisement for "${productName}". ${productDescription}. ${mood} mood, ${lightingStyle} lighting, ultra-high quality commercial photography. Price: ${price} ${currency}. Target market: ${targetCountry}. Language: ${language}. Full width banner with the product as hero, dramatic ${hex} accent color tones, luxury presentation.`,
      // Lifestyle / in-use image  
      `Lifestyle scene showing "${productName}" being used by a happy customer in ${targetCountry}. ${productDescription}. ${mood} atmosphere, ${lightingStyle} lighting, warm inviting composition, commercial photography style.`,
      // Features visual
      `Detailed close-up product shot of "${productName}" showcasing its best features. ${productDescription}. Clean background, ${lightingStyle} lighting, ${mood} aesthetic, professional product photography.`,
      // CTA / final hero
      `Minimalist luxury product showcase for "${productName}". ${productDescription}. Pure black background, ${hex} accent lighting, ${mood} style, professional e-commerce photography. "Order now" feel.`,
    ];

    const generatedImages: string[] = [];

    for (const prompt of imagePrompts) {
      const messages: any[] = [
        {
          role: 'user',
          content: productImageBase64
            ? [
                { type: 'text', text: prompt + ' Use the provided product image as reference for the product.' },
                { type: 'image_url', image_url: { url: productImageBase64 } },
              ]
            : prompt,
        },
      ];

      const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'google/gemini-3-pro-image-preview',
          messages,
          modalities: ['image', 'text'],
        }),
      });

      if (!response.ok) {
        const err = await response.text();
        console.error('Image generation failed:', err);
        generatedImages.push('');
        continue;
      }

      const data = await response.json();
      const imageUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url || '';
      generatedImages.push(imageUrl);
    }

    return new Response(JSON.stringify({ images: generatedImages }), {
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
