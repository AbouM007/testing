import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  let projectId: string | undefined;
  let storageClient: any;

  try {
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY is not configured');

    // Verify the caller is authenticated
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('Storage client is not configured');

    const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const callerUserId = userData.user.id;

    const body = await req.json();
    projectId = body.projectId;
    const { productName, productDescription, targetCountry, price, currency, language, styleSeed, productImageBase64, productImageUrl, lpType, offer, delivery, variants, compareToPrice, specialRequest } = body;

    const mood = styleSeed?.mood || 'premium';
    const lightingStyle = styleSeed?.lightingStyle || 'studio';
    // Support both legacy single hex string and new array format
    const rawHex = styleSeed?.hex;
    const hexArray: string[] = Array.isArray(rawHex) ? rawHex : (rawHex ? [rawHex] : []);
    const hex = hexArray[0] || '#7C3AED';
    const accentColors = hexArray.slice(1);
    const colorPalettePrompt = hexArray.length === 0
      ? '\nCOLOR PALETTE: Choose the best color palette for this product — the AI has full creative freedom.'
      : hexArray.length === 1
        ? `\nCOLOR PALETTE: Primary brand color is ${hex}. Use it for accents, buttons, glow effects, highlights, and key UI elements.`
        : `\nCOLOR PALETTE: Primary brand color is ${hex}. Accent colors: ${accentColors.join(', ')}. Use the primary for main elements (buttons, headlines, glow) and accents for secondary highlights, badges, and decorative elements.`;

    const aiHeaders = {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    };

    storageClient = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    // Verify the caller owns this project
    if (projectId) {
      const { data: projData } = await storageClient
        .from('projects')
        .select('user_id, status')
        .eq('id', projectId)
        .single();
      if (!projData || projData.user_id !== callerUserId) {
        return new Response(JSON.stringify({ error: 'Forbidden: you do not own this project' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Prevent duplicate concurrent generation for the same project
      if (projData.status === 'generating') {
        const { count } = await storageClient
          .from('generation_costs')
          .select('id', { count: 'exact', head: true })
          .eq('project_id', projectId);
        if (count && count > 0) {
          console.log('Duplicate generation blocked for project:', projectId);
          return new Response(JSON.stringify({ error: 'Generation already in progress for this project' }), {
            status: 409,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }
    }

    const runId = crypto.randomUUID();

    // ── Black-bar trimming using ImageScript ──
    const { Image } = await import("https://deno.land/x/imagescript@1.3.0/mod.ts");

    const fixBlackBars = async (pngBytes: Uint8Array, idx: number): Promise<Uint8Array> => {
      try {
        const img = await Image.decode(pngBytes);
        const w = img.width;
        const h = img.height;
        const THRESHOLD = 35;
        const DARK_RATIO = 0.95;
        const MIN_BAR = 2;

        const isRowDark = (y: number): boolean => {
          let darkCount = 0;
          for (let x = 1; x <= w; x++) {
            const pixel = img.getPixelAt(x, y);
            const r = (pixel >> 24) & 0xFF;
            const g = (pixel >> 16) & 0xFF;
            const b = (pixel >> 8) & 0xFF;
            if (r < THRESHOLD && g < THRESHOLD && b < THRESHOLD) darkCount++;
          }
          return (darkCount / w) >= DARK_RATIO;
        };

        const isColDark = (x: number, yStart: number, yEnd: number): boolean => {
          let darkCount = 0;
          const total = yEnd - yStart + 1;
          for (let y = yStart; y <= yEnd; y++) {
            const pixel = img.getPixelAt(x, y);
            const r = (pixel >> 24) & 0xFF;
            const g = (pixel >> 16) & 0xFF;
            const b = (pixel >> 8) & 0xFF;
            if (r < THRESHOLD && g < THRESHOLD && b < THRESHOLD) darkCount++;
          }
          return (darkCount / total) >= DARK_RATIO;
        };

        // Sample the average color from a row to use as fill
        const sampleRowColor = (y: number): number => {
          let totalR = 0, totalG = 0, totalB = 0, count = 0;
          // Sample every 4th pixel for speed
          for (let x = 1; x <= w; x += 4) {
            const pixel = img.getPixelAt(x, y);
            totalR += (pixel >> 24) & 0xFF;
            totalG += (pixel >> 16) & 0xFF;
            totalB += (pixel >> 8) & 0xFF;
            count++;
          }
          const r = Math.round(totalR / count);
          const g = Math.round(totalG / count);
          const b = Math.round(totalB / count);
          return (r << 24) | (g << 16) | (b << 8) | 0xFF;
        };

        // Sample the average color from a column to use as fill
        const sampleColColor = (x: number, yStart: number, yEnd: number): number => {
          let totalR = 0, totalG = 0, totalB = 0, count = 0;
          for (let y = yStart; y <= yEnd; y += 4) {
            const pixel = img.getPixelAt(x, y);
            totalR += (pixel >> 24) & 0xFF;
            totalG += (pixel >> 16) & 0xFF;
            totalB += (pixel >> 8) & 0xFF;
            count++;
          }
          const r = Math.round(totalR / count);
          const g = Math.round(totalG / count);
          const b = Math.round(totalB / count);
          return (r << 24) | (g << 16) | (b << 8) | 0xFF;
        };

        let topBar = 0;
        for (let y = 1; y <= h; y++) { if (isRowDark(y)) topBar++; else break; }

        let bottomBar = 0;
        for (let y = h; y >= 1; y--) { if (isRowDark(y)) bottomBar++; else break; }

        const cYS = topBar + 1, cYE = h - bottomBar;
        let leftBar = 0, rightBar = 0;
        if (cYE > cYS) {
          for (let x = 1; x <= w; x++) { if (isColDark(x, cYS, cYE)) leftBar++; else break; }
          for (let x = w; x >= 1; x--) { if (isColDark(x, cYS, cYE)) rightBar++; else break; }
        }

        if (topBar < MIN_BAR) topBar = 0;
        if (bottomBar < MIN_BAR) bottomBar = 0;
        if (leftBar < MIN_BAR) leftBar = 0;
        if (rightBar < MIN_BAR) rightBar = 0;

        if (topBar + bottomBar + leftBar + rightBar === 0) {
          console.log(`Block ${idx + 1} bars: none detected`);
          return pngBytes;
        }

        // Sample fill colors from the first/last content rows/cols (the edge of actual content)
        const topFillPixel = topBar > 0 && topBar + 1 <= h ? sampleRowColor(topBar + 1) : 0x141416FF;
        const bottomFillPixel = bottomBar > 0 && h - bottomBar >= 1 ? sampleRowColor(h - bottomBar) : 0x141416FF;
        const leftFillPixel = leftBar > 0 && leftBar + 1 <= w ? sampleColColor(leftBar + 1, cYS, cYE) : 0x141416FF;
        const rightFillPixel = rightBar > 0 && w - rightBar >= 1 ? sampleColColor(w - rightBar, cYS, cYE) : 0x141416FF;

        const pxToHex = (p: number) => {
          const r = (p >> 24) & 0xFF, g = (p >> 16) & 0xFF, b = (p >> 8) & 0xFF;
          return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
        };
        console.log(`Block ${idx + 1} bars: top=${topBar}(${pxToHex(topFillPixel)}) bot=${bottomBar}(${pxToHex(bottomFillPixel)}) left=${leftBar}(${pxToHex(leftFillPixel)}) right=${rightBar}(${pxToHex(rightFillPixel)})`);

        // Fill top bar with color sampled from first content row
        for (let y = 1; y <= topBar; y++) {
          for (let x = 1; x <= w; x++) {
            img.setPixelAt(x, y, topFillPixel);
          }
        }

        // Fill bottom bar with color sampled from last content row
        for (let y = h - bottomBar + 1; y <= h; y++) {
          for (let x = 1; x <= w; x++) {
            img.setPixelAt(x, y, bottomFillPixel);
          }
        }

        // Fill left bar
        for (let x = 1; x <= leftBar; x++) {
          for (let y = 1; y <= h; y++) {
            img.setPixelAt(x, y, leftFillPixel);
          }
        }

        // Fill right bar
        for (let x = w - rightBar + 1; x <= w; x++) {
          for (let y = 1; y <= h; y++) {
            img.setPixelAt(x, y, rightFillPixel);
          }
        }

        return await img.encode();
      } catch (e) {
        console.error(`Block ${idx + 1} bar-fill error:`, e);
        return pngBytes;
      }
    };

    const uploadIfDataUrl = async (maybeDataUrl: string, idx: number) => {
      if (!maybeDataUrl?.startsWith('data:image/')) return maybeDataUrl;
      const comma = maybeDataUrl.indexOf(',');
      const header = maybeDataUrl.slice(0, comma);
      const b64 = maybeDataUrl.slice(comma + 1).replace(/[\s\r\n]/g, '');
      const mimeMatch = header.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/);
      const contentType = mimeMatch?.[1] || 'image/png';
      const ext = contentType.includes('jpeg') ? 'jpg' : contentType.split('/')[1] || 'png';

      const binaryStr = atob(b64);
      const len = binaryStr.length;
      let bytes = new Uint8Array(len);
      for (let j = 0; j < len; j++) {
        bytes[j] = binaryStr.charCodeAt(j);
      }

      // Fix black bars by filling with unified background color
      bytes = await fixBlackBars(bytes, idx);

      const path = `runs/${runId}/section-${idx + 1}.${ext}`;
      console.log(`Upload block ${idx + 1}: ${bytes.length} bytes, path=${path}, contentType=${contentType}`);

      const { error: uploadError } = await storageClient.storage.from('landing-images').upload(path, bytes.buffer, {
        contentType, upsert: true, cacheControl: '3600',
      });

      if (uploadError) {
        console.error('Storage upload error:', uploadError);
        return maybeDataUrl;
      }
      const { data } = storageClient.storage.from('landing-images').getPublicUrl(path);
      console.log(`Upload block ${idx + 1} success: ${data.publicUrl.slice(0, 80)}`);
      return data.publicUrl;
    };

    const isRTL = language.toLowerCase().includes('arabic') || language.toLowerCase().includes('darija');
    const textDir = isRTL ? 'right-to-left (RTL)' : 'left-to-right';
    const fakeOriginal = compareToPrice ? Number(compareToPrice) : Math.round(Number(price) * 1.8);

    // Build advanced context string for prompts
    const advancedContext = [
      offer ? `SPECIAL OFFER (MUST appear prominently): ${offer}` : '',
      delivery ? `DELIVERY INFO (MUST be shown): ${delivery}` : '',
      variants ? `PRODUCT VARIANTS (MUST be displayed): ${variants}` : '',
      compareToPrice ? `COMPARE-TO PRICE (use as original/crossed-out price): ${compareToPrice} ${currency}` : '',
      specialRequest ? `SPECIAL REQUEST FROM USER (MUST be respected): ${specialRequest}` : '',
    ].filter(Boolean).join('\n');
    const advancedPromptBlock = advancedContext ? `\n\nUSER-PROVIDED DETAILS (MANDATORY — override defaults when applicable):\n${advancedContext}` : '';

    // ── Step 1: Generate copy ──
    const textPrompt = `You are a world-class direct-response copywriter AND native ${language} linguist for e-commerce.
Create MINIMAL, HIGH-IMPACT copy for a landing page. ALL text MUST be in ${language}.

ABSOLUTE LANGUAGE ACCURACY RULES:
1. Every single word, phrase, and sentence MUST be grammatically correct ${language}. No exceptions.
2. Do NOT mix languages. Zero English words allowed (except the product name "${productName}" if it's a brand name).
3. Use natural, fluent ${language} as spoken by native speakers in ${targetCountry}. Avoid robotic or Google-Translate-style phrasing.
4. For Arabic (Darija): Use authentic Moroccan Darija expressions and vocabulary, NOT Modern Standard Arabic (unless MSA is specifically requested). Darija is informal and colloquial.
5. For Arabic (Standard): Use proper Modern Standard Arabic with correct grammar (إعراب), proper hamza placement, and correct taa marbuta usage.
6. Double-check every word for spelling errors, missing diacritical marks where critical, and proper sentence structure.
7. Numbers and currency should follow ${language} conventions (e.g., Arabic: use Eastern Arabic numerals ٫٩٨٧ or Western 987 based on context).
8. Testimonial names must be culturally appropriate for ${targetCountry}.

CRITICAL: The product is EXACTLY "${productName}". All copy must be specifically about THIS product and no other. Do NOT generalize or substitute with a similar product category.

Product: ${productName}
Description: ${productDescription}
Price: ${price} ${currency}${compareToPrice ? `\nOriginal/Compare-to Price: ${compareToPrice} ${currency}` : ''}
Target: ${targetCountry}${advancedPromptBlock}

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
    "f1": "<feature 1 short phrase in ${language}, max 5 words, NO emoji>",
    "f2": "<feature 2 short phrase in ${language}, max 5 words, NO emoji>",
    "f3": "<feature 3 short phrase in ${language}, max 5 words, NO emoji>",
    "f4": "<feature 4 short phrase in ${language}, max 5 words, NO emoji>"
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
    "line1": "<free shipping promise in ${language}, max 6 words, NO emoji>",
    "line2": "<money-back guarantee in ${language}, max 6 words, NO emoji>",
    "line3": "<secure payment promise in ${language}, max 6 words, NO emoji>"
  },
  "howToUse": {
    "title": "<how to use title in ${language}, max 4 words>",
    "step1": "<step 1 short instruction in ${language}, max 6 words>",
    "step2": "<step 2 short instruction in ${language}, max 6 words>",
    "step3": "<step 3 short instruction in ${language}, max 6 words>"
  },
  "shipping": {
    "title": "<shipping to ${targetCountry} title in ${language}, max 5 words>",
    "line1": "<delivery time estimate in ${language}, max 8 words>",
    "line2": "<cash on delivery or payment info in ${language}, max 8 words>"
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

      // Log text generation cost with full usage data
      if (projectId) {
        const usage = textData?.usage || {};
        const inputT = usage.prompt_tokens || 0;
        const outputT = usage.completion_tokens || 0;
        // Google Gemini 2.5 Flash: $0.15/1M input, $0.60/1M output
        const costUsd = (inputT / 1_000_000) * 0.15 + (outputT / 1_000_000) * 0.60;
        const resHeaders: Record<string, string> = {};
        textRes.headers.forEach((v: string, k: string) => { resHeaders[k] = v; });
        storageClient.from('generation_costs').insert({
          project_id: projectId,
          call_type: 'text',
          model: 'google/gemini-2.5-flash',
          block_index: null,
          input_tokens: inputT,
          output_tokens: outputT,
          raw_usage: usage,
          cost_usd: costUsd,
          response_headers: resHeaders,
        }).then(({ error }: any) => { if (error) console.error('Text cost log error:', error); });
      }
    } catch (e) {
      console.error('Text parse error:', e);
      tc = {
        hero: { headline: productName, subtitle: productDescription?.slice(0, 60) || '' },
        featureZoom: { headline: 'Premium Quality', subtitle: 'Built to last' },
        features: { title: 'Key Features', f1: 'Fast and efficient', f2: 'Precise performance', f3: 'Safe use', f4: 'Premium build' },
        beforeAfter: { beforeLabel: 'Before', afterLabel: 'After', problemLine: 'The old way', solutionLine: 'The new way' },
        socialProof: { quote1: 'Amazing product!', name1: 'Sarah', quote2: 'Changed my life', name2: 'Ahmed', quote3: 'Highly recommend', name3: 'Fatima' },
        guarantee: { title: 'Our Promise', line1: 'Free shipping', line2: '30-day money back', line3: 'Secure payment' },
        howToUse: { title: 'How to Use', step1: 'Charge the device', step2: 'Turn on and glide', step3: 'Enjoy smooth skin' },
        shipping: { title: `Ships to ${targetCountry}`, line1: 'Fast delivery 3-5 days', line2: 'Cash on delivery available' },
        offerStack: { headline: 'Special Offer', bonus1: 'Free carrying case', bonus2: 'Extra accessories', originalPrice: `${fakeOriginal} ${currency}`, finalPrice: `${price} ${currency}`, savings: `Save ${fakeOriginal - Number(price)} ${currency}` },
        cta: { headline: 'Order Now', price: `${price} ${currency}`, buttonText: 'Buy Now', urgency: 'Limited stock — order today!' },
      };
    }

    // ── Step 1b: Proofread and correct the generated copy ──
    const proofreadPrompt = `You are a native ${language} linguist and proofreader. Your ONLY job is to fix language errors in the JSON below.

RULES:
1. Fix ALL spelling mistakes, grammar errors, and unnatural phrasing in ${language}.
2. For Arabic Darija: ensure it sounds like authentic spoken Moroccan Arabic, not Modern Standard Arabic. Use Darija vocabulary and expressions.
3. For Arabic (Standard/MSA): ensure proper grammar, correct hamza placement, taa marbuta, and natural sentence structure.
4. For any language: ensure it reads naturally as written by a native speaker from ${targetCountry}.
5. Remove ANY English words that leaked in (except brand name "${productName}" if applicable).
6. Keep the EXACT same JSON structure and keys — only change the text values where corrections are needed.
7. Keep text lengths similar (don't expand short phrases into long sentences).
8. Do NOT change prices, numbers, currency codes, or person names.
9. Ensure proper use of punctuation marks for ${language}.
10. For RTL languages: ensure text direction markers are not needed (clean text only).

Return ONLY the corrected JSON (no markdown fences, no explanations):

${JSON.stringify(tc, null, 2)}`;

    try {
      const proofRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: aiHeaders,
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash',
          messages: [{ role: 'user', content: proofreadPrompt }],
        }),
      });

      if (proofRes.ok) {
        const proofData = await proofRes.json();
        const proofRaw = proofData.choices?.[0]?.message?.content || '';
        const proofCleaned = proofRaw.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
        const proofed = JSON.parse(proofCleaned);
        Object.assign(tc, proofed);
        console.log('Proofreading pass completed successfully');

        if (projectId) {
          const usage = proofData?.usage || {};
          const inputT = usage.prompt_tokens || 0;
          const outputT = usage.completion_tokens || 0;
          const costUsd = (inputT / 1_000_000) * 0.15 + (outputT / 1_000_000) * 0.60;
          storageClient.from('generation_costs').insert({
            project_id: projectId,
            call_type: 'proofread',
            model: 'google/gemini-2.5-flash',
            block_index: null,
            input_tokens: inputT,
            output_tokens: outputT,
            raw_usage: usage,
            cost_usd: costUsd,
          }).then(({ error }: any) => { if (error) console.error('Proofread cost log error:', error); });
        }
      } else {
        console.warn('Proofreading request failed, using original copy:', proofRes.status);
      }
    } catch (proofErr) {
      console.warn('Proofreading error, using original copy:', proofErr);
    }

    const referenceImageUrl: string | undefined = productImageBase64 || productImageUrl;
    const productIdentityBase = `\nCRITICAL PRODUCT IDENTITY RULE — ABSOLUTE REQUIREMENT:
The product is EXACTLY: "${productName}" — ${productDescription || 'no further description'}.
You MUST show THIS EXACT product and ONLY this product. Do NOT substitute, reimagine, or replace it with a similar, generic, or related product.
If the product is "${productName}", every image MUST feature "${productName}" — not a different variant, not a competing product, not a generic version.
The product name, shape, category, and all details must match EXACTLY what the user described. NEVER invent a different product.`;
    const productRef = referenceImageUrl
      ? `${productIdentityBase}

VISUAL REFERENCE — THIS IS THE MOST IMPORTANT INSTRUCTION:
A reference photo of the REAL product is attached. This photo is the ABSOLUTE source of truth.
1. COPY the product EXACTLY as it appears in the reference photo — same shape, same proportions, same color, same materials, same design details, same buttons/switches/labels, same texture.
2. Do NOT reimagine, stylize, or "improve" the product's appearance. The product must look IDENTICAL to the reference.
3. If the reference shows a specific color (e.g., black, white, pink), the product in your output MUST be that EXACT color.
4. If the reference shows specific features (handles, logos, displays, nozzles, etc.), ALL of them must appear in your output.
5. The product should be PHOTOGRAPHICALLY REALISTIC — as if the real product was placed in your scene and photographed.
6. Scale the product appropriately — it should be the dominant visual element, large and clearly visible.
7. NEVER substitute with a generic, similar-looking, or competing product. If you cannot faithfully reproduce this specific product, show it smaller rather than wrong.
8. Think of it as a PHOTO COMPOSITE: take the exact product from the reference and place it into your designed scene.`
      : productIdentityBase;

    // ── V-Stitch Design System ──
    const rtlTypo = isRTL
      ? `\n- ARABIC / RTL TEXT RENDERING — CRITICAL MANDATORY RULES:
- TEXT SOURCE: Use ONLY the exact Arabic text provided in the "Typography" section below. These texts have been professionally proofread. Do NOT rephrase, re-translate, simplify, or modify ANY word.
- CHARACTER ACCURACY: Copy each Arabic word exactly letter-by-letter. Arabic letters MUST be properly connected (e.g., ب + ا + ب = باب). Never output disconnected Arabic letters, reversed text, or meaningless character sequences.
- FORBIDDEN: Never generate pseudo-Arabic (random squiggles that look like Arabic but aren't real words). Never use placeholder Arabic text. Never mix Arabic with Latin characters in the same word.
- TEXT RENDERING APPROACH: Use LARGE, BOLD, SIMPLE Arabic text. Prefer Noto Sans Arabic, Tajawal, or Cairo-style clean modern Arabic fonts. Minimum font size equivalent to 48pt for headlines, 24pt for body text.
- LAYOUT: Arabic text flows RIGHT-TO-LEFT. Align all Arabic text to the right side. Numbers can remain in Western format (123) or Eastern (١٢٣).
- MINIMIZE TEXT: For Arabic, use FEWER words with BIGGER sizes. Short phrases (2-4 words max per line) render much more accurately than long sentences. If a phrase is longer than 4 words, split it across multiple lines.
- LEGIBILITY: White or very light text on dark backgrounds, or dark text on light backgrounds. Minimum contrast ratio of 7:1. No text on busy/textured backgrounds without a solid or semi-transparent backing panel.
- NO DECORATIVE TEXT: No calligraphic styles, no curved text paths, no text on angles, no warped text, no text with heavy effects that reduce readability.
- GLASS PANELS: Place Arabic text inside clean glass-morphism or solid-color panels/cards to ensure maximum readability.
- FALLBACK: If you cannot render a specific Arabic phrase accurately, OMIT it entirely rather than rendering it incorrectly. A beautiful image with less text is better than an image with garbled text.`
      : `\n- LATIN-SCRIPT TYPOGRAPHY (MANDATORY):
- Use modern, premium sans-serif typography — think Helvetica Neue, SF Pro, Montserrat, or similar clean geometric fonts.
- Headlines: Ultra-bold/Black weight, tight tracking, large impactful sizes. Use ALL CAPS for short headlines when it enhances impact.
- Body text: Medium weight, generous line-height, excellent readability.
- Hierarchy: Create clear visual contrast between headline, subtitle, and body with size + weight differences.
- Letter-spacing: Tight on headlines (-0.02em feel), relaxed on body text.
- Avoid thin/light font weights for headlines — always bold or heavier.
- Text should look like a premium brand campaign (Apple, Nike, Samsung level).
- Use elegant text effects where appropriate: subtle gradients on text, glass-morphism text containers, or neon glow on key words.`;

    const vStitch = `
DESIGN RULES — PREMIUM E-COMMERCE CAMPAIGN IMAGE:
- Portrait orientation (taller than wide).
- Fill the entire canvas edge-to-edge with content. No black bars, no empty margins, no letterboxing.
- Dark areas should have visible texture (gradient, grain, particles, glow) — avoid flat solid black.
- HIGH-END direct-response e-commerce visual — cinematic product photography with layered depth, reflections, textures, particles, light beams.
- Art-directed composition: asymmetry, strong hierarchy, premium magazine-ad quality.
- Lighting: Cinematic ${lightingStyle}, dramatic rim lights, ${hex}-tinted highlights, soft haze.
- Mood: ${mood} — ultra-premium, conversion-focused.
- TYPOGRAPHY: Baked directly into image, high contrast, big readable sizes, clean spacing.
- Photoreal quality with premium post-production look.

ABSOLUTE LANGUAGE RULE (MANDATORY — NO EXCEPTIONS):
- EVERY single piece of visible text in this image MUST be written in ${language}. 
- This includes headlines, subtitles, labels, button text, badge text, captions, testimonial quotes, feature names, step instructions — ALL of it.
- Do NOT use English or any other language. ONLY ${language}.
- If the provided copy below is already in ${language}, use it EXACTLY as given.
- If any fallback text appears in English, translate it to ${language} before rendering.
- Zero tolerance: if even ONE word is in the wrong language, the image is rejected.${rtlTypo}${advancedPromptBlock}
${colorPalettePrompt}
`;

    // ── Variants context for image prompts ──
    const variantsPrompt = variants ? `\nPRODUCT VARIANTS: Show that this product comes in: ${variants}. Display variant options visually where appropriate.` : '';
    const offerPrompt = offer ? `\nSPECIAL OFFER (MUST be prominently displayed): "${offer}"` : '';
    const deliveryPrompt = delivery ? `\nDELIVERY INFO: "${delivery}"` : '';

    // ── V-Stitch Blocks — 3 LP Types (all use 9:30 ultra-tall ratio) ──
    const TALL_RATIO = `\nIMPORTANT: This image must be EXTREMELY TALL — use a 9:30 portrait ratio (much taller than wide). Fill the ENTIRE tall canvas edge-to-edge with rich content. No empty space, no padding at top/bottom.`;

    // Advanced (5 blocks) — the best of the best
    const advancedPrompts = [
      // 1 — Hero + Feature Zoom
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — a cinematic product showcase that feels like one continuous editorial scene. The product commands attention with ${lightingStyle} lighting, dramatic ${hex} rim lights, volumetric fog, bokeh, and lens flares. Apple product launch quality. The flag of ${targetCountry} appears as an elegant badge. Woven organically into the same scene, extreme macro close-ups reveal material quality, texture details, and premium craftsmanship. The entire image is one unified visual narrative — no sections, no dividers, just a rich vertical journey from hero drama to intimate detail.${offerPrompt}${variantsPrompt}\n\nTypography:\n- Headline (massive, white, ${hex} glow): "${tc.hero?.headline || productName}"\n- Subtitle (elegant): "${tc.hero?.subtitle || ''}"\n- Price badge (${hex} glass pill): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}\n- Feature headline (bold, ${hex}): "${tc.featureZoom?.headline || 'Premium Quality'}"\n- Feature subtitle: "${tc.featureZoom?.subtitle || ''}"\n${productRef}`,

      // 2 — Features Grid + Before/After
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — a technical showcase merging seamlessly with a transformation story. The product sits at the heart of an engineering-inspired layout with 4 key features as elegant callouts with icons, detailed annotations, and exploded/X-ray views revealing internal quality. This same visual world organically evolves into a dramatic transformation narrative — a desaturated problem reality giving way through a ${hex} luminous shift to a warm, vibrant solution scene where the product shines. One continuous visual flow, no boundaries.${variantsPrompt}\n\nTypography:\n- Features title: "${tc.features?.title || 'Key Features'}"\n- Feature 1: "${tc.features?.f1 || 'Fast and efficient'}"\n- Feature 2: "${tc.features?.f2 || 'Precise performance'}"\n- Feature 3: "${tc.features?.f3 || 'Safe use'}"\n- Feature 4: "${tc.features?.f4 || 'Premium build'}"\n- Problem: "${tc.beforeAfter?.problemLine || 'The old way'}"\n- Solution: "${tc.beforeAfter?.solutionLine || 'The new way'}"\n- "${tc.beforeAfter?.beforeLabel || 'Before'}" / "${tc.beforeAfter?.afterLabel || 'After'}"\n${productRef}`,

      // 3 — Social Proof + Comparison Chart
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — a trust-building visual narrative combining real customer stories with competitive proof. Editorial-quality lifestyle photography of real people in ${targetCountry} using the product — shallow DoF, ${hex} color grading, glass-morphism quote cards with testimonials. Interwoven naturally, a sleek comparison chart positions "${productName}" against competitors — the product column glows in ${hex} with checkmarks while competitors are greyed with X marks. 5-6 comparison points. One organic scene, no separation.\n\nTypography:\n- Quote 1: "${tc.socialProof?.quote1 || 'Amazing!'}" — ${tc.socialProof?.name1 || 'Customer'}\n- Quote 2: "${tc.socialProof?.quote2 || 'Love it!'}" — ${tc.socialProof?.name2 || 'Customer'}\n- Quote 3: "${tc.socialProof?.quote3 || 'Recommend!'}" — ${tc.socialProof?.name3 || 'Customer'}\n${productRef}`,

      // 4 — How to Use + Shipping + Trust
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — a practical guide woven together with delivery confidence and trust signals. Three numbered usage steps with lifestyle photography of the product in action, each with a title and description. Organically integrated, shipping and delivery visuals feature the flag of ${targetCountry} prominently, package imagery, and a delivery timeline. Premium trust badges, shield icons, and guarantee seals complete the scene. Everything exists in one continuous visual world.${deliveryPrompt}\n\nTypography:\n- How to use title: "${tc.howToUse?.title || 'How to Use'}"\n- Step 1: "${tc.howToUse?.step1 || 'Prepare'}"\n- Step 2: "${tc.howToUse?.step2 || 'Use'}"\n- Step 3: "${tc.howToUse?.step3 || 'Enjoy'}"\n- Shipping title: "${tc.shipping?.title || 'Ships to ' + targetCountry}"\n- Delivery: "${delivery || tc.shipping?.line1 || 'Fast delivery 3-5 days'}"\n- Payment: "${tc.shipping?.line2 || 'Cash on delivery'}"\n- Trust 1: "${tc.guarantee?.line1 || 'Free shipping'}"\n- Trust 2: "${tc.guarantee?.line2 || 'Money-back guarantee'}"\n- Trust 3: "${tc.guarantee?.line3 || 'Secure payment'}"\n${productRef}`,

      // 5 — Offer Stack + Final CTA
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — the most visually spectacular image of the entire landing page. An irresistible offer presentation with the product surrounded by bonus items in ${hex} glow, floating particles, dramatic price comparison with crossed-out original and huge final price. This same explosive scene builds to a cinematic climax — ${hex} light rays, particles, lens flares, volumetric glow. Movie poster meets luxury ad. Maximum drama, maximum urgency, one continuous showstopper.${offerPrompt}${variantsPrompt}\n\nTypography:\n- Offer headline (bold, ${hex}): "${tc.offerStack?.headline || 'Special Offer'}"\n- Bonus 1 ✓: "${tc.offerStack?.bonus1 || 'Free carrying case'}"\n- Bonus 2 ✓: "${tc.offerStack?.bonus2 || 'Extra accessories'}"\n- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"\n- Final price (HUGE, ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"\n- Savings: "${tc.offerStack?.savings || 'Save big!'}"\n- CTA headline (MASSIVE, ${hex} gradient): "${tc.cta?.headline || 'Order Now'}"\n- Urgency (amber): "${tc.cta?.urgency || 'Limited stock!'}"\n- CTA button (${hex} pill): "${tc.cta?.buttonText || 'Buy Now'}"\n${productRef}`,
    ];

    // Detailed (4 blocks) — rich detail, all product info
    const detailedPrompts = [
      // 1 — Hero + Technical Specs
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — a magazine-cover quality editorial scene. The product commands the frame with cinematic ${lightingStyle} lighting, dramatic shadows, reflections, and ${hex} color accents. The flag of ${targetCountry} appears subtly. Woven into the same visual world, technical specifications emerge as engineering-blueprint-style callouts with premium finish — exploded views or X-ray details revealing internal quality and craftsmanship. One continuous editorial narrative.${offerPrompt}${variantsPrompt}\n\nTypography:\n- Headline (massive, bold): "${tc.hero?.headline || productName}"\n- Subtitle (elegant): "${tc.hero?.subtitle || ''}"\n- Price (${hex} pill): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}\n- Features title: "${tc.features?.title || 'Built Different'}"\n- Spec 1: "${tc.features?.f1 || 'Premium materials'}"\n- Spec 2: "${tc.features?.f2 || 'Advanced technology'}"\n- Spec 3: "${tc.features?.f3 || 'Durable construction'}"\n- Spec 4: "${tc.features?.f4 || 'Precision engineered'}"\n${productRef}`,

      // 2 — Before/After + Social Proof + Comparison
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — a transformation story enriched with real proof and competitive advantage. A before/after narrative where a desaturated problem scene gives way through a ${hex} luminous transition to a warm solution scene with the product. Woven into the same visual world, 3 customer testimonials with editorial portraits of people from ${targetCountry}, glass-morphism quote cards, star ratings. Organically integrated, a comparison chart positions "${productName}" (${hex}-highlighted with checkmarks) against greyed-out competitors with X marks. One continuous scene.\n\nTypography:\n- Problem: "${tc.beforeAfter?.problemLine || 'The struggle'}"\n- Solution: "${tc.beforeAfter?.solutionLine || 'The solution'}"\n- "${tc.beforeAfter?.beforeLabel || 'Before'}" / "${tc.beforeAfter?.afterLabel || 'After'}"\n- Quote 1: "${tc.socialProof?.quote1 || 'Amazing!'}" — ${tc.socialProof?.name1 || 'Customer'}\n- Quote 2: "${tc.socialProof?.quote2 || 'Changed my routine!'}" — ${tc.socialProof?.name2 || 'Customer'}\n- Quote 3: "${tc.socialProof?.quote3 || 'Highly recommend!'}" — ${tc.socialProof?.name3 || 'Customer'}\n${productRef}`,

      // 3 — How to Use + Shipping + Trust
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — a practical guide merged with delivery confidence and trust signals. Three numbered usage steps with lifestyle photography of the product in action, each with title and instruction. Organically integrated, shipping and delivery visuals feature the flag of ${targetCountry}, delivery timeline, and package visualization. Premium trust badges, shield icons, and guarantee seals complete the unified scene.${deliveryPrompt}\n\nTypography:\n- How to use title: "${tc.howToUse?.title || 'How to Use'}"\n- Step 1: "${tc.howToUse?.step1 || 'Unbox and prepare'}"\n- Step 2: "${tc.howToUse?.step2 || 'Use the product'}"\n- Step 3: "${tc.howToUse?.step3 || 'Enjoy the results'}"\n- Shipping title: "${tc.shipping?.title || 'Ships to ' + targetCountry}"\n- Delivery: "${delivery || tc.shipping?.line1 || 'Fast delivery 3-5 days'}"\n- Payment: "${tc.shipping?.line2 || 'Cash on delivery'}"\n- Trust 1: "${tc.guarantee?.line1 || 'Free shipping'}"\n- Trust 2: "${tc.guarantee?.line2 || 'Money-back guarantee'}"\n- Trust 3: "${tc.guarantee?.line3 || 'Secure payment'}"\n${productRef}`,

      // 4 — Offer Stack + Final CTA
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — an irresistible finale. The product with bonus items in ${hex} glow, floating particles, dramatic price comparison (original crossed out, final price huge). This same explosive world builds to a massive, urgent call-to-action — ${hex} light rays, particles, lens flares, maximum drama. One continuous showstopper scene.${offerPrompt}${variantsPrompt}\n\nTypography:\n- Offer headline (bold, ${hex}): "${tc.offerStack?.headline || 'Special Offer'}"\n- Bonus 1 ✓: "${tc.offerStack?.bonus1 || 'Free carrying case'}"\n- Bonus 2 ✓: "${tc.offerStack?.bonus2 || 'Extra accessories'}"\n- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"\n- Final price (HUGE, ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"\n- Savings: "${tc.offerStack?.savings || 'Save big!'}"\n- CTA headline (MASSIVE): "${tc.cta?.headline || 'Order Now'}"\n- Urgency: "${tc.cta?.urgency || 'Limited stock!'}"\n- CTA button (${hex}): "${tc.cta?.buttonText || 'Buy Now'}"\n${productRef}`,
    ];

    // Simple (3 blocks) — clean, effective, all essentials
    const simplePrompts = [
      // 1 — Hero + Benefits + Feature Zoom
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — a cinematic product showcase that is one continuous editorial scene. The product commands attention with ${lightingStyle} lighting, dramatic ${hex} accents, bokeh, and reflections. The flag of ${targetCountry} appears as a subtle badge. Woven organically into the same visual world, 4 key product benefits with elegant icons and short text surround the product. Extreme close-up details reveal material quality and craftsmanship. No sections, no dividers — one rich vertical journey.${offerPrompt}${variantsPrompt}\n\nTypography:\n- Product name (bold, large): "${productName}"\n- Subtitle: "${tc.hero?.subtitle || ''}"\n- Price badge (${hex}): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}\n- Benefit 1: "${tc.features?.f1 || 'Easy to use'}"\n- Benefit 2: "${tc.features?.f2 || 'Long lasting'}"\n- Benefit 3: "${tc.features?.f3 || 'Safe & reliable'}"\n- Benefit 4: "${tc.features?.f4 || 'Premium quality'}"\n- Feature detail headline: "${tc.featureZoom?.headline || 'Premium Quality'}"\n${productRef}`,

      // 2 — Before/After + Social Proof + How to Use
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — a transformation story woven with real proof and a practical guide. A before/after narrative where a desaturated problem reality gives way through a ${hex} luminous shift to a warm, vibrant solution scene with the product. Interwoven naturally, 3 customer testimonials with editorial portraits of people from ${targetCountry} and glass-morphism quote cards. Organically integrated, a 3-step usage guide shows the product in action with numbered steps. One continuous visual flow.\n\nTypography:\n- "${tc.beforeAfter?.beforeLabel || 'Before'}" (faded) / "${tc.beforeAfter?.afterLabel || 'After'}" (glowing ${hex})\n- Problem: "${tc.beforeAfter?.problemLine || 'The old way'}"\n- Solution: "${tc.beforeAfter?.solutionLine || 'The new way'}"\n- Quote 1: "${tc.socialProof?.quote1 || 'Amazing!'}" — ${tc.socialProof?.name1 || 'Customer'}\n- Quote 2: "${tc.socialProof?.quote2 || 'Love it!'}" — ${tc.socialProof?.name2 || 'Customer'}\n- Quote 3: "${tc.socialProof?.quote3 || 'Recommend!'}" — ${tc.socialProof?.name3 || 'Customer'}\n- How to use: "${tc.howToUse?.title || 'How to Use'}"\n- Step 1: "${tc.howToUse?.step1 || 'Prepare'}"\n- Step 2: "${tc.howToUse?.step2 || 'Use'}"\n- Step 3: "${tc.howToUse?.step3 || 'Enjoy'}"\n${productRef}`,

      // 3 — Shipping + Trust + Offer + CTA
      `${vStitch}${TALL_RATIO}\n\nA single cohesive vertical composition for "${productName}" — the grand finale combining trust, value, and urgency in one continuous scene. Shipping and delivery visuals for ${targetCountry} with the flag prominently featured, package imagery, and delivery timeline. Premium trust badges, shield icons, and guarantee seals. An irresistible offer breakdown with the product, bonuses, and dramatic price comparison. The scene climaxes with an explosive call-to-action — ${hex} light rays, particles, urgency, bold CTA button. One unified showstopper.${deliveryPrompt}${offerPrompt}${variantsPrompt}\n\nTypography:\n- Shipping title: "${tc.shipping?.title || 'Ships to ' + targetCountry}"\n- Delivery: "${delivery || tc.shipping?.line1 || 'Delivered in 3-5 days'}"\n- Payment: "${tc.shipping?.line2 || 'Pay on delivery'}"\n- Trust 1: "${tc.guarantee?.line1 || 'Free shipping'}"\n- Trust 2: "${tc.guarantee?.line2 || 'Money-back guarantee'}"\n- Trust 3: "${tc.guarantee?.line3 || 'Secure payment'}"\n- Offer headline: "${tc.offerStack?.headline || 'Special Offer'}"\n- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"\n- Final price (HUGE, ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"\n- Savings: "${tc.offerStack?.savings || 'Save big!'}"\n- CTA headline (MASSIVE): "${tc.cta?.headline || 'Order Now'}"\n- Urgency: "${tc.cta?.urgency || 'Limited stock!'}"\n- CTA button (${hex}): "${tc.cta?.buttonText || 'Buy Now'}"\n${productRef}`,
    ];

    const selectedType = (lpType || 'simple') as string;
    const imagePrompts = selectedType === 'advanced' ? advancedPrompts
      : selectedType === 'detailed' ? detailedPrompts
      : simplePrompts;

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

          const selectedModel = 'google/gemini-3.1-flash-image-preview';

          const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
            method: 'POST',
            headers: aiHeaders,
            signal: controller.signal,
            body: JSON.stringify({
              model: selectedModel,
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
          let data;
          try { data = JSON.parse(raw); } catch { console.error(`Block ${idx+1} JSON parse failed, raw:`, raw.slice(0, 500)); continue; }
          let imageUrl = extractImageUrl(data);
          if (!imageUrl) {
            console.error(`Block ${idx + 1} no image extracted (attempt=${attempt}). Keys:`, JSON.stringify(Object.keys(data?.choices?.[0]?.message || {})));
            console.error(`Block ${idx + 1} message snippet:`, JSON.stringify(data?.choices?.[0]?.message).slice(0, 500));
            await sleep(1000 * attempt);
            continue;
          }
          console.log(`Block ${idx + 1} raw image type: ${imageUrl.startsWith('data:') ? 'base64 (' + imageUrl.length + ' chars)' : 'url'}`);
          imageUrl = await uploadIfDataUrl(imageUrl, idx);
          console.log(`Block ${idx + 1} generated (attempt=${attempt}), final URL: ${imageUrl.slice(0, 100)}`);

          // Log cost with full usage data
          if (projectId) {
            const usage = data?.usage || {};
            const inputT = usage.prompt_tokens || 0;
            const outputT = usage.completion_tokens || 0;
            // Gemini 3.1 Flash Image: $0.10/1M input, $0.40/1M output + $0.0315/image
            const tokenCost = (inputT / 1_000_000) * 0.10 + (outputT / 1_000_000) * 0.40;
            const costUsd = tokenCost + 0.0315; // per-image charge
            const resHeaders: Record<string, string> = {};
            res.headers.forEach((v: string, k: string) => { resHeaders[k] = v; });
            storageClient.from('generation_costs').insert({
              project_id: projectId,
              call_type: 'image',
              model: 'google/gemini-3.1-flash-image-preview',
              block_index: idx,
              input_tokens: inputT,
              output_tokens: outputT,
              raw_usage: usage,
              cost_usd: costUsd,
              response_headers: resHeaders,
            }).then(({ error }: any) => { if (error) console.error('Cost log error:', error); });
          }

          return imageUrl;
        } catch (e) {
          console.error(`Block ${idx + 1} error (attempt=${attempt}):`, e);
          await sleep(1000 * attempt);
        }
      }
      return '';
    };

    const TOTAL_BLOCKS = imagePrompts.length;
    const generatedImages: string[] = new Array(TOTAL_BLOCKS).fill('');
    let nextIndex = 0;

    // Concurrency of 4 for speed
    await Promise.all(
      Array.from({ length: 4 }).map(async () => {
        while (nextIndex < imagePrompts.length) {
          const i = nextIndex++;
          generatedImages[i] = await generateOne(imagePrompts[i], i);
          await sleep(300);
        }
      })
    );

    console.log(`V-Stitch: Generated ${generatedImages.filter(Boolean).length}/${TOTAL_BLOCKS} blocks`);

    // ── Product photo refinement pass on hero block (block 0) ──
    // If we have a reference product image, refine the hero to match the real product more closely
    if (referenceImageUrl && generatedImages[0]) {
      try {
        console.log('Starting product refinement pass on hero block...');
        const heroImageUrl = generatedImages[0];

        const refinementPrompt = `You are an expert photo compositor. Your ONLY job is to fix the product appearance in this landing page image.

INSTRUCTIONS:
1. The FIRST image is the generated landing page hero block — keep ALL of its design, typography, layout, colors, lighting, and background EXACTLY as they are.
2. The SECOND image is the REAL product photo — this is what the product ACTUALLY looks like.
3. REPLACE the product shown in the hero image with the EXACT product from the real photo.
4. Match the real product's shape, color, proportions, details, texture, and features PRECISELY.
5. Blend the real product naturally into the scene — match the lighting, shadows, reflections, and perspective of the hero image.
6. Do NOT change ANY text, typography, layout, background, or decorative elements in the hero image.
7. Do NOT crop, resize, or change the aspect ratio of the image.
8. The output should look like the original hero image but with the CORRECT product composited in.

Keep EVERYTHING else identical — only fix the product appearance to match the reference photo.`;

        const refineMessages = [{
          role: 'user',
          content: [
            { type: 'text', text: refinementPrompt },
            { type: 'image_url', image_url: { url: heroImageUrl } },
            { type: 'image_url', image_url: { url: referenceImageUrl } },
          ],
        }];

        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 90_000);

        const refRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
          method: 'POST',
          headers: aiHeaders,
          signal: controller.signal,
          body: JSON.stringify({
            model: 'google/gemini-3.1-flash-image-preview',
            messages: refineMessages,
            modalities: ['image', 'text'],
          }),
        });

        clearTimeout(t);

        if (refRes.ok) {
          const refData = await refRes.json();
          let refinedUrl = extractImageUrl(refData);
          if (refinedUrl) {
            // Upload the refined image (use a different index to avoid overwriting)
            const comma = refinedUrl.indexOf(',');
            if (refinedUrl.startsWith('data:image/')) {
              const header = refinedUrl.slice(0, comma);
              const b64 = refinedUrl.slice(comma + 1).replace(/[\s\r\n]/g, '');
              const mimeMatch = header.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/);
              const contentType = mimeMatch?.[1] || 'image/png';
              const ext = contentType.includes('jpeg') ? 'jpg' : contentType.split('/')[1] || 'png';
              const binaryStr = atob(b64);
              const len = binaryStr.length;
              let bytes = new Uint8Array(len);
              for (let j = 0; j < len; j++) { bytes[j] = binaryStr.charCodeAt(j); }
              bytes = await fixBlackBars(bytes, 0);
              const path = `runs/${runId}/section-1-refined.${ext}`;
              const { error: upErr } = await storageClient.storage.from('landing-images').upload(path, bytes.buffer, {
                contentType, upsert: true, cacheControl: '3600',
              });
              if (!upErr) {
                const { data: pubData } = storageClient.storage.from('landing-images').getPublicUrl(path);
                generatedImages[0] = pubData.publicUrl;
                console.log('Hero block refined successfully with real product photo');
              } else {
                console.warn('Refined image upload failed:', upErr);
              }
            } else {
              generatedImages[0] = refinedUrl;
              console.log('Hero block refined (URL)');
            }

            // Log refinement cost
            if (projectId) {
              const usage = refData?.usage || {};
              const inputT = usage.prompt_tokens || 0;
              const outputT = usage.completion_tokens || 0;
              const costUsd = (inputT / 1_000_000) * 0.10 + (outputT / 1_000_000) * 0.40 + 0.0315;
              storageClient.from('generation_costs').insert({
                project_id: projectId,
                call_type: 'image_refine',
                model: 'google/gemini-3.1-flash-image-preview',
                block_index: 0,
                input_tokens: inputT,
                output_tokens: outputT,
                raw_usage: usage,
                cost_usd: costUsd,
              }).then(({ error }: any) => { if (error) console.error('Refine cost log error:', error); });
            }
          } else {
            console.warn('Refinement pass returned no image, keeping original hero');
          }
        } else {
          console.warn('Refinement pass failed:', refRes.status, await refRes.text().catch(() => ''));
        }
      } catch (refErr) {
        console.warn('Refinement pass error, keeping original hero:', refErr);
      }
    }

    const sections = selectedType === 'simple'
      ? [
          { id: '1', type: 'hero', content: { ...tc.hero, ...tc.features, ...tc.featureZoom } },
          { id: '2', type: 'beforeAfter', content: { ...tc.beforeAfter, ...tc.socialProof, ...tc.howToUse } },
          { id: '3', type: 'cta', content: { ...tc.shipping, ...tc.guarantee, ...tc.offerStack, ...tc.cta } },
        ]
      : selectedType === 'detailed'
      ? [
          { id: '1', type: 'hero', content: { ...tc.hero, ...tc.features } },
          { id: '2', type: 'beforeAfter', content: { ...tc.beforeAfter, ...tc.socialProof } },
          { id: '3', type: 'shipping', content: { ...tc.howToUse, ...tc.shipping, ...tc.guarantee } },
          { id: '4', type: 'cta', content: { ...tc.offerStack, ...tc.cta } },
        ]
      : [
          { id: '1', type: 'hero', content: { ...tc.hero, ...tc.featureZoom } },
          { id: '2', type: 'features', content: { ...tc.features, ...tc.beforeAfter } },
          { id: '3', type: 'socialProof', content: { ...tc.socialProof } },
          { id: '4', type: 'shipping', content: { ...tc.howToUse, ...tc.shipping, ...tc.guarantee } },
          { id: '5', type: 'cta', content: { ...tc.offerStack, ...tc.cta } },
        ];

    // If projectId provided, update the project in the DB (async pattern)
    if (projectId) {
      // Preserve intake_inputs from the original text_content
      const { data: existingProject } = await storageClient
        .from('projects')
        .select('text_content')
        .eq('id', projectId)
        .single();
      const existingIntake = existingProject?.text_content?.intake_inputs || {};

      const hasImages = generatedImages.some(img => !!img);
      const updateData: any = {
        sections,
        generated_images: generatedImages,
        text_content: { ...tc, intake_inputs: existingIntake },
        is_non_latin: isRTL,
        status: hasImages ? 'ready' : 'failed',
        updated_at: new Date().toISOString(),
      };

      const { error: updateError } = await storageClient
        .from('projects')
        .update(updateData)
        .eq('id', projectId);

      if (updateError) {
        console.error('Failed to update project:', updateError);
      } else {
        console.log(`Project ${projectId} updated with status: ${updateData.status}`);
      }
    }

    return new Response(JSON.stringify({ success: true, images: generatedImages, sections, textContent: tc, isNonLatin: isRTL }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error:', error);

    // If projectId was parsed, mark project as failed
    if (typeof projectId === 'string' && projectId && storageClient) {
      try {
        await storageClient.from('projects').update({ status: 'failed' }).eq('id', projectId);
        console.log(`Project ${projectId} marked as failed`);
      } catch (e) {
        console.error('Failed to mark project as failed:', e);
      }
    }

    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
