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

    // Use the *final resolved URL* (after redirects/short-links) as the base for resolving relative assets.
    let baseUrlForResolve = url;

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
        return new URL(candidate, baseUrlForResolve).toString();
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

    const pickBestImageCandidate = (urls: string[]) => {
      const cleaned = urls
        .map((u) => u.trim())
        .filter(Boolean)
        .filter((u) => !/favicon|sprite|logo|icon|svg/i.test(u));
      if (cleaned.length === 0) return '';

      // Prefer original (no _WxH) then largest _WxH, then longest URL.
      const score = (u: string) => {
        const sizeMatch = u.match(/_(\d{2,4})x(\d{2,4})\./);
        if (!sizeMatch) return 10_000_000_000; // treat as original/highest
        const w = Number(sizeMatch[1]) || 0;
        const h = Number(sizeMatch[2]) || 0;
        return w * h;
      };

      return cleaned.sort((a, b) => score(b) - score(a) || b.length - a.length)[0];
    };

    const findAlibabaImageCandidates = (html: string) => {
      // Alibaba product pages commonly host product/gallery images on alicdn.com/kf/ and s.alicdn.com/@scxx/kf/
      const re = /(https?:\/\/(?:[^"'\s>]*alicdn\.com\/(?:@sc\d+\/)?kf\/[^"'\s>]+\.(?:png|jpe?g|webp)(?:\?[^"'\s>]*)?))|(?:\/\/(?:[^"'\s>]*alicdn\.com\/(?:@sc\d+\/)?kf\/[^"'\s>]+\.(?:png|jpe?g|webp)(?:\?[^"'\s>]*)?))/gi;
      const matches = Array.from(html.matchAll(re)).map((m) => m[0]);
      return matches.map((m) => (m.startsWith('//') ? `https:${m}` : m));
    };

    const findMarkdownImageCandidates = (markdown: string) => {
      const re = /!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/gi;
      return Array.from(markdown.matchAll(re)).map((m) => m[1]);
    };

    const pickAlibabaMainImageFromMarkdown = (markdown: string) => {
      if (!markdown) return '';

      const lines = markdown.split('\n');
      const firstBoundary = lines.findIndex((line) => /^(##\s+attributes|##\s+other recommendations)/i.test(line.trim()));
      const primaryZone = firstBoundary > 0 ? lines.slice(0, firstBoundary).join('\n') : markdown;

      const candidates = findMarkdownImageCandidates(primaryZone)
        .map((u) => u.trim())
        .filter(Boolean)
        .map(resolveUrl)
        .filter(Boolean)
        .filter((u) => /alicdn\.com/i.test(u))
        .filter((u) => !/logo|icon|flag|avatar|company|_80x80|\.svg/i.test(u));

      // Firecrawl markdown preserves the product gallery order.
      // We intentionally take the first valid gallery image to lock the selected variant.
      return candidates[0] || '';
    };

    const extractFromHtml = (html: string) => {
      const metaMatches = [
        html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i),
        html.match(/<meta[^>]+name=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i),
        html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["'][^>]*>/i),
        html.match(/<meta[^>]+property=["']twitter:image["'][^>]+content=["']([^"']+)["'][^>]*>/i),
      ].filter(Boolean) as RegExpMatchArray[];

      if (metaMatches.length > 0) {
        extractedImageUrl = resolveUrl(metaMatches[0][1]);
      }

      if (!extractedImageUrl) {
        const scripts = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
        for (const s of scripts) {
          const jsonText = s.replace(/^[\s\S]*?>/i, '').replace(/<\/script>\s*$/i, '').trim();
          try {
            const parsed = JSON.parse(jsonText);
            const candidates = Array.isArray(parsed) ? parsed : [parsed];
            for (const c of candidates) {
              const img = (c?.image && (Array.isArray(c.image) ? c.image[0] : c.image)) || c?.thumbnailUrl;
              const resolved = resolveUrl(img || '');
              if (resolved) { extractedImageUrl = resolved; break; }
            }
          } catch { /* ignore */ }
          if (extractedImageUrl) break;
        }
      }

      // Alibaba-specific: prefer main alicdn product images when present (more reliable than generic og:image).
      const isAlibaba = /(^|\.)alibaba\.com/i.test(baseUrlForResolve);
      if (isAlibaba) {
        const bestAlibaba = pickBestImageCandidate(
          findAlibabaImageCandidates(html).map(resolveUrl).filter(Boolean)
        );
        if (bestAlibaba) extractedImageUrl = bestAlibaba;
      }

      if (!extractedImageUrl) {
        const urlRegex = /https?:\/\/[^"'\s>]+\.(?:png|jpe?g|webp)(?:\?[^"'\s>]*)?/gi;
        const candidates = Array.from(html.matchAll(urlRegex)).map(m => m[0]);
        const filtered = candidates.map(resolveUrl).filter(Boolean).filter(u => !/favicon|sprite|logo|icon|svg/i.test(u));
        if (filtered.length > 0) extractedImageUrl = filtered[0];
      }

      const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
      extractedTitle = sanitizeText(
        pickMetaContent(html, [
          /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+name=["']og:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        ]) || titleTag,
        90,
      );

      extractedDescription = sanitizeText(
        pickMetaContent(html, [
          /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
          /<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
        ]),
        280,
      );

      return html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/\s+/g, ' ').substring(0, 12000);
    };

    // Step 1: Try normal fetch
    try {
      const pageRes = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      // Followed redirects? Use the final URL for resolving relative assets.
      baseUrlForResolve = (pageRes as any)?.url || baseUrlForResolve;
      rawHtml = await pageRes.text();
      pageContent = extractFromHtml(rawHtml);
    } catch (fetchErr) {
      console.error('Page fetch failed:', fetchErr);
      pageContent = `URL provided: ${url}`;
    }

    // Step 2: If normal fetch yielded no useful product data, try Firecrawl as fallback
    // A generic site title (e.g. "Alibaba.com") does NOT count as useful product data
    const isGenericTitle = (t: string) => {
      if (!t) return true;
      const lower = t.toLowerCase().trim();
      if (lower.length < 4) return true;
      // Just a domain name or brand name without product info
      if (/^[a-z0-9.-]+\.(com|net|org|co|io|dev|cn)$/i.test(lower)) return true;
      // Common generic titles from JS-heavy sites that block scraping
      const genericPatterns = ['alibaba', 'aliexpress', 'sign in', 'login', 'error', 'page not found', '403', '404', 'access denied', 'just a moment', 'weblite'];
      if (genericPatterns.some(p => lower.includes(p) && lower.length < 60)) return true;
      return false;
    };
    // Image URL alone is NOT enough — we need actual text content to confirm it's a real product page
    const hasUsefulData = (!isGenericTitle(extractedTitle) && extractedTitle.length > 5) || 
                          (extractedDescription && extractedDescription.length > 20);
    if (!hasUsefulData) {
      const FIRECRAWL_API_KEY = Deno.env.get('FIRECRAWL_API_KEY');
      if (FIRECRAWL_API_KEY) {
        console.log('Normal fetch found no useful product data, trying Firecrawl for:', url);
        
        // Detect JS-heavy e-commerce sites that need longer wait times
        const isHeavySite = /alibaba|aliexpress|amazon|jumia|temu|shein/i.test(url);
        const waitTime = isHeavySite ? 10000 : 5000;
        
        try {
          const fcRes = await fetch('https://api.firecrawl.dev/v1/scrape', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${FIRECRAWL_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              url,
              formats: ['html', 'markdown'],
              onlyMainContent: true,
              waitFor: waitTime,
            }),
          });
          if (fcRes.ok) {
            const fcData = await fcRes.json();
            const fcHtml = fcData?.data?.html || fcData?.html || '';
            const fcMarkdown = fcData?.data?.markdown || fcData?.markdown || '';
            const fcMeta = fcData?.data?.metadata || fcData?.metadata || {};

            const fcSource = fcMeta?.sourceURL || fcMeta?.sourceUrl || fcMeta?.url;
            if (fcSource && typeof fcSource === 'string') baseUrlForResolve = fcSource;

            console.log('Firecrawl response - meta title:', fcMeta.title, ', markdown length:', fcMarkdown.length, ', html length:', fcHtml.length);

            if (fcHtml) {
              extractFromHtml(fcHtml);
            }

            // Alibaba-specific hard lock: use the FIRST main gallery image from Firecrawl markdown.
            // This avoids picking recommendation/related-product images from raw HTML.
            if (fcMarkdown && /(^|\.)alibaba\.com/i.test(baseUrlForResolve)) {
              const markdownMainImage = pickAlibabaMainImageFromMarkdown(fcMarkdown);
              if (markdownMainImage) {
                extractedImageUrl = markdownMainImage;
                console.log('Alibaba markdown main image selected:', extractedImageUrl);
              }
            }

            // Use Firecrawl metadata if we still have nothing
            if ((!extractedTitle || isGenericTitle(extractedTitle)) && fcMeta.title && !isGenericTitle(fcMeta.title)) {
              extractedTitle = sanitizeText(fcMeta.title, 90);
            }
            if (!extractedDescription && fcMeta.description) extractedDescription = sanitizeText(fcMeta.description, 280);
            if (!extractedImageUrl && fcMeta.ogImage) extractedImageUrl = resolveUrl(fcMeta.ogImage);

            // Use markdown for AI if available (much richer than stripped HTML)
            if (fcMarkdown && fcMarkdown.length > 100) {
              pageContent = fcMarkdown.substring(0, 15000);
            } else if (fcHtml) {
              pageContent = fcHtml.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/\s+/g, ' ').substring(0, 15000);
            }
            console.log('Firecrawl fallback succeeded, title:', extractedTitle, ', pageContent length:', pageContent.length);

            // Log Firecrawl cost (~$0.0063 per scrape based on standard plan $19/3000 credits)
            if (projectId && serviceClient) {
              serviceClient.from('generation_costs').insert({
                project_id: projectId,
                call_type: 'firecrawl_scrape',
                model: 'firecrawl/v1-scrape',
                block_index: null,
                input_tokens: 0,
                output_tokens: 0,
                raw_usage: { url, credits_used: 1 },
                cost_usd: 0.0063,
                response_headers: {},
              }).then(({ error }: any) => { if (error) console.error('Firecrawl cost log error:', error); });
            }
          } else {
            console.error('Firecrawl failed:', fcRes.status, await fcRes.text().catch(() => ''));
          }
        } catch (fcErr) {
          console.error('Firecrawl error:', fcErr);
        }
      } else {
        console.log('FIRECRAWL_API_KEY not set, skipping fallback');
      }
    }

    // Provide AI a small meta/image hint so it can return a better imageUrl
    const hint = extractedImageUrl ? `\nKnown main image candidate URL: ${extractedImageUrl}` : '';
    const aiPrompt = `You are a product data extraction expert. Extract the MAIN PRODUCT information from this e-commerce page.

Return ONLY a JSON object with these fields:
- productName: string (the main product title, max 90 chars)
- productDescription: string (a compelling 2-3 sentence product description)
- imageUrl: string (the main product image URL, or empty string)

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
      // IMPORTANT: Do NOT let the AI override the deterministic image URL
      // we extracted from HTML metadata / Firecrawl. This keeps the visual
      // product aligned with the actual page instead of a guessed variant.
      product.fallbackReason = 'none';
    } catch {
      // Keep metadata fallback product
    }

    // Prefer deterministic extracted image URL if AI didn't find one
    if ((!product.imageUrl || product.imageUrl.trim() === '') && extractedImageUrl) {
      product.imageUrl = extractedImageUrl;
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
