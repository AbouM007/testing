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

    const { url } = await req.json();
    if (!url) throw new Error('URL is required');

    // Fetch the product page HTML
    let pageContent = '';
    try {
      const pageRes = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      const html = await pageRes.text();
      // Strip scripts/styles to reduce token count, keep only text-heavy tags
      pageContent = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .substring(0, 8000);
    } catch (fetchErr) {
      console.error('Page fetch failed:', fetchErr);
      pageContent = `URL provided: ${url}`;
    }

    // Use AI to extract product info
    const aiRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          {
            role: 'user',
            content: `Extract the product information from this web page content and return ONLY a JSON object with these fields:
- productName: string (the product name, max 60 chars)
- productDescription: string (a compelling 2-3 sentence product description)
- imageUrl: string (the main product image URL if you can find an absolute URL, else empty string)

Page content:
${pageContent}

Return ONLY valid JSON, no markdown, no explanation.`,
          },
        ],
      }),
    });

    if (!aiRes.ok) {
      throw new Error(`AI extraction failed: ${await aiRes.text()}`);
    }

    const aiData = await aiRes.json();
    const rawContent = aiData.choices?.[0]?.message?.content || '{}';
    
    // Clean any markdown code blocks if present
    const cleaned = rawContent.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
    
    let product: Record<string, string>;
    try {
      product = JSON.parse(cleaned);
    } catch {
      product = { productName: '', productDescription: '', imageUrl: '' };
    }

    return new Response(JSON.stringify(product), {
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
