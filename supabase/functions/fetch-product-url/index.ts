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

    const { url, projectId } = await req.json();
    if (!url) throw new Error('URL is required');

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    let serviceClient: any = null;
    if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
      const { createClient } = await import("npm:@supabase/supabase-js@2");
      serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    }

    // Fetch the product page HTML
    let rawHtml = '';
    let pageContent = '';
    let extractedImageUrl = '';
    let extractedTitle = '';
    let extractedDescription = '';

    const resolveUrl = (candidate: string) => {
      try {
        if (!candidate) return '';
        if (candidate.startsWith('data:')) return candidate;
        if (candidate.startsWith('//')) return `https:${candidate}`;
        if (candidate.startsWith('http://') || candidate.startsWith('https://')) return candidate;
        // relative
        return new URL(candidate, url).toString();
      } catch {
        return '';
      }
    };

    const pickMetaContent = (html: string, patterns: RegExp[]): string => {
      for (const pattern of patterns) {
        const match = html.match(pattern);
        if (match?.[1]) return match[1].trim();
      }
      return '';
    };

    const sanitizeText = (value: string, maxLen: number) =>
      value
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);

    try {
      const pageRes = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });

      rawHtml = await pageRes.text();

      // Try to extract main image without AI (much more reliable)
      const metaMatches = [
        rawHtml.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i),
        rawHtml.match(/<meta[^>]+name=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i),
        rawHtml.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["'][^>]*>/i),
        rawHtml.match(/<meta[^>]+property=["']twitter:image["'][^>]+content=["']([^"']+)["'][^>]*>/i),
      ].filter(Boolean) as RegExpMatchArray[];

      if (metaMatches.length > 0) {
        extractedImageUrl = resolveUrl(metaMatches[0][1]);
      }

      if (!extractedImageUrl) {
        // JSON-LD fallback
        const scripts = rawHtml.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
        for (const s of scripts) {
          const jsonText = s
            .replace(/^[\s\S]*?>/i, '')
            .replace(/<\/script>\s*$/i, '')
            .trim();
          try {
            const parsed = JSON.parse(jsonText);
            const candidates = Array.isArray(parsed) ? parsed : [parsed];
            for (const c of candidates) {
              const img = (c?.image && (Array.isArray(c.image) ? c.image[0] : c.image)) || c?.thumbnailUrl;
              const resolved = resolveUrl(img || '');
              if (resolved) {
                extractedImageUrl = resolved;
                break;
              }
            }
          } catch {
            // ignore invalid JSON-LD blocks
          }
          if (extractedImageUrl) break;
        }
      }

      // Heuristic fallback: scan for image URLs in HTML
      if (!extractedImageUrl) {
        const urlRegex = /https?:\/\/[^"'\s>]+\.(?:png|jpe?g|webp)(?:\?[^"'\s>]*)?/gi;
        const candidates = Array.from(rawHtml.matchAll(urlRegex)).map(m => m[0]);
        const filtered = candidates
          .map(resolveUrl)
          .filter(Boolean)
          .filter(u => !/favicon|sprite|logo|icon|svg/i.test(u));
        if (filtered.length > 0) extractedImageUrl = filtered[0];
      }

      const titleTag = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
      extractedTitle = sanitizeText(
        pickMetaContent(rawHtml, [
          /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+name=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        ]) || titleTag,
        90,
      );

      extractedDescription = sanitizeText(
        pickMetaContent(rawHtml, [
          /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        ]),
        280,
      );

      // Strip scripts/styles to reduce token count, keep only text-heavy tags
      pageContent = rawHtml
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/\s+/g, ' ')
        .substring(0, 12000);
    } catch (fetchErr) {
      console.error('Page fetch failed:', fetchErr);
      pageContent = `URL provided: ${url}`;
    }

    // Provide AI a small meta/image hint so it can return a better imageUrl
    const hint = extractedImageUrl ? `\nKnown main image candidate URL: ${extractedImageUrl}` : '';
    const aiPrompt = `Extract the product information from this web page content and return ONLY a JSON object with these fields:
- productName: string (the product name, max 60 chars)
- productDescription: string (a compelling 2-3 sentence product description)
- imageUrl: string (the main product image URL if you can find an absolute URL, else empty string)

Page content:
${pageContent}
${hint}

Return ONLY valid JSON, no markdown, no explanation.`;

    const buildFallbackProduct = (fallbackReason: string = 'metadata_fallback') => ({
      productName: extractedTitle || 'Product Name Not Found',
      productDescription:
        extractedDescription ||
        'Could not automatically extract full product details from this URL. Please edit manually.',
      imageUrl: extractedImageUrl || '',
      fallbackReason,
    });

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
            content: aiPrompt,
          },
        ],
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text().catch(() => '');
      console.error('AI extraction failed:', aiRes.status, errText);

      const fallbackReason = aiRes.status === 402 || /payment_required|Not enough credits/i.test(errText)
        ? 'ai_payment_required'
        : aiRes.status === 429
          ? 'ai_rate_limited'
          : 'ai_unavailable';

      return new Response(JSON.stringify(buildFallbackProduct(fallbackReason)), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const aiData = await aiRes.json();
    const rawContent = aiData.choices?.[0]?.message?.content || '{}';

    // Log cost with full usage data
    if (projectId && serviceClient) {
      const usage = aiData?.usage || {};
      const inputT = usage.prompt_tokens || 0;
      const outputT = usage.completion_tokens || 0;
      // Google Gemini 2.5 Flash: $0.15/1M input, $0.60/1M output
      const costUsd = (inputT / 1_000_000) * 0.15 + (outputT / 1_000_000) * 0.60;
      const resHeaders: Record<string, string> = {};
      aiRes.headers.forEach((v: string, k: string) => { resHeaders[k] = v; });
      serviceClient.from('generation_costs').insert({
        project_id: projectId,
        call_type: 'url_extract',
        model: 'google/gemini-2.5-flash',
        block_index: null,
        input_tokens: inputT,
        output_tokens: outputT,
        raw_usage: usage,
        cost_usd: costUsd,
        response_headers: resHeaders,
      }).then(({ error }: any) => { if (error) console.error('URL extract cost log error:', error); });
    }

    // Clean any markdown code blocks if present
    const cleaned = rawContent.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();

    const product = buildFallbackProduct();
    try {
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;

      if (typeof parsed.productName === 'string' && parsed.productName.trim()) {
        product.productName = sanitizeText(parsed.productName, 90);
      }
      if (typeof parsed.productDescription === 'string' && parsed.productDescription.trim()) {
        product.productDescription = sanitizeText(parsed.productDescription, 280);
      }
      if (typeof parsed.imageUrl === 'string' && parsed.imageUrl.trim()) {
        product.imageUrl = resolveUrl(parsed.imageUrl.trim()) || product.imageUrl;
      }
      product.fallbackReason = 'none';
    } catch {
      // Keep metadata fallback product
    }

    // Prefer deterministic extracted image URL if AI didn't find one
    if ((!product.imageUrl || product.imageUrl.trim() === '') && extractedImageUrl) {
      product.imageUrl = extractedImageUrl;
    }

    // Download the product image and convert to base64 so the AI generation
    // can receive the actual pixel data (many product URLs are not directly
    // accessible by external AI services due to CORS/auth/CDN restrictions).
    let productImageBase64 = '';
    if (product.imageUrl) {
      try {
        const imgRes = await fetch(product.imageUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
            'Referer': url,
          },
        });
        if (imgRes.ok) {
          const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
          const arrayBuf = await imgRes.arrayBuffer();
          const bytes = new Uint8Array(arrayBuf);
          // Only encode if image is under 4MB to avoid bloating the response
          if (bytes.length < 4 * 1024 * 1024) {
            // Manual base64 encoding for Deno
            const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
            let b64 = '';
            for (let i = 0; i < bytes.length; i += 3) {
              const b0 = bytes[i], b1 = bytes[i + 1] ?? 0, b2 = bytes[i + 2] ?? 0;
              b64 += CHARS[b0 >> 2];
              b64 += CHARS[((b0 & 3) << 4) | (b1 >> 4)];
              b64 += i + 1 < bytes.length ? CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
              b64 += i + 2 < bytes.length ? CHARS[b2 & 63] : '=';
            }
            const mime = contentType.split(';')[0].trim();
            productImageBase64 = `data:${mime};base64,${b64}`;
            console.log(`Product image downloaded: ${bytes.length} bytes, mime=${mime}`);
          } else {
            console.warn('Product image too large to encode:', bytes.length);
          }
        } else {
          console.warn('Failed to download product image:', imgRes.status);
        }
      } catch (imgErr) {
        console.warn('Image download error:', imgErr);
      }
    }

    return new Response(JSON.stringify({ ...product, productImageBase64 }), {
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
