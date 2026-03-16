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
        ? `\nCOLOR PALETTE (MANDATORY — STRICT ENFORCEMENT):
- Primary brand color: ${hex}. This is the ONLY accent color allowed.
- Use ${hex} for ALL: buttons, glow effects, highlights, rim lights, badges, CTA elements, text accents, decorative elements, light spills, and particle effects.
- DO NOT introduce any other accent color. No random blues, purples, greens, or oranges unless they are ${hex}.
- Neutral colors (black, white, grey) are allowed for backgrounds and text only.
- Every colored element in the image must derive from ${hex} (lighter tints, darker shades, or the exact color).`
        : `\nCOLOR PALETTE (MANDATORY — STRICT ENFORCEMENT):
- Primary brand color: ${hex}. Accent colors: ${accentColors.join(', ')}.
- Use the primary ${hex} for main elements: buttons, headlines, glow effects, CTA, rim lights, primary badges.
- Use accent colors (${accentColors.join(', ')}) for secondary highlights, decorative elements, badges, and supporting visuals.
- DO NOT introduce any color outside this palette. Every colored element must use one of these exact colors or their tints/shades.
- Neutral colors (black, white, grey) are allowed for backgrounds and text only.`;

    const aiHeaders = {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    };

    storageClient = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    // Verify the caller owns this project or is an admin
    if (projectId) {
      const { data: projOwner } = await storageClient
        .from('projects')
        .select('user_id')
        .eq('id', projectId)
        .single();
      if (!projOwner || projOwner.user_id !== callerUserId) {
        // Check if caller is an admin
        const { data: adminRole } = await storageClient
          .from('user_roles')
          .select('id')
          .eq('user_id', callerUserId)
          .eq('role', 'admin')
          .maybeSingle();
        if (!adminRole) {
          return new Response(JSON.stringify({ error: 'Forbidden: you do not own this project' }), {
            status: 403,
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
2. Do NOT mix languages. Zero English words allowed. Even the product name MUST be translated/adapted into ${language} unless it is an internationally recognized brand name (like "iPhone", "Samsung", "Nike"). If the product name is a generic English description (e.g., "Wireless Bluetooth Headphones"), you MUST translate it fully into ${language}.
3. Use natural, fluent ${language} as spoken by native speakers in ${targetCountry}. Avoid robotic or Google-Translate-style phrasing.
4. For Arabic (Darija): Use authentic Moroccan Darija expressions and vocabulary, NOT Modern Standard Arabic (unless MSA is specifically requested). Darija is informal and colloquial.
5. For Arabic (Standard): Use proper Modern Standard Arabic with correct grammar (إعراب), proper hamza placement, and correct taa marbuta usage.
6. Double-check every word for spelling errors, missing diacritical marks where critical, and proper sentence structure.
7. Numbers and currency should follow ${language} conventions (e.g., Arabic: use Eastern Arabic numerals ٫٩٨٧ or Western 987 based on context).
8. Testimonial names must be culturally appropriate for ${targetCountry}.

HERO HEADLINE RULES — CRITICAL:
- The hero headline is the MOST IMPORTANT text on the page. It must be SHORT (3-5 words max), CATCHY, and EMOTIONAL.
- It must be FULLY in ${language} — translate/adapt the product concept, do NOT paste the English product title.
- It should NOT be the literal product name. Instead, create a compelling marketing headline that captures the product's key benefit or emotional appeal.
- Example: For "Wireless Noise Cancelling Headphones" in Arabic → "صوت نقي بلا حدود" (not "سماعات لاسلكية بإلغاء الضوضاء").

The product is: "${productName}". All copy must be specifically about THIS product and no other. Do NOT generalize or substitute with a similar product category.

Product: ${productName}
Description: ${productDescription}
Price: ${price} ${currency}${compareToPrice ? `\nOriginal/Compare-to Price: ${compareToPrice} ${currency}` : ''}
Target: ${targetCountry}${advancedPromptBlock}

Return ONLY valid JSON (no markdown fences):
{
  "productLabel": "<VERY short product name in ${language}, max 1-3 words. Translate generic English names; keep only true global brand tokens unchanged>",
  "hero": {
    "headline": "<3-5 words, SHORT catchy emotional marketing headline, FULLY in ${language}, NOT the product name>",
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
    "title": "<customer reviews/testimonials section title in ${language}, max 4 words>",
    "quote1": "<${isRTL ? 'ultra-short customer endorsement in ' + language + ', 2-4 words max, NOT a sentence' : 'short testimonial in ' + language + ', max 12 words'}>",
    "name1": "<local name>",
    "quote2": "<${isRTL ? 'ultra-short customer endorsement in ' + language + ', 2-4 words max, NOT a sentence' : 'short testimonial in ' + language + ', max 12 words'}>",
    "name2": "<local name>",
    "quote3": "<${isRTL ? 'ultra-short customer endorsement in ' + language + ', 2-4 words max, NOT a sentence' : 'short testimonial in ' + language + ', max 12 words'}>",
    "name3": "<local name>"
  },
  "comparison": {
    "title": "<comparison section title in ${language}, max 4 words, e.g. 'why choose us' or 'the best choice'>"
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
// Fallback: leave text empty to avoid leaking English into generated visuals
      tc = {
        productLabel: '',
        hero: { headline: '', subtitle: '' },
        featureZoom: { headline: '', subtitle: '' },
        features: { title: '', f1: '', f2: '', f3: '', f4: '' },
        beforeAfter: { beforeLabel: '', afterLabel: '', problemLine: '', solutionLine: '' },
        socialProof: { title: '', quote1: '', name1: '', quote2: '', name2: '', quote3: '', name3: '' },
        comparison: { title: '' },
        guarantee: { title: '', line1: '', line2: '', line3: '' },
        howToUse: { title: '', step1: '', step2: '', step3: '' },
        shipping: { title: '', line1: '', line2: '' },
        offerStack: { headline: '', bonus1: '', bonus2: '', originalPrice: `${fakeOriginal} ${currency}`, finalPrice: `${price} ${currency}`, savings: '' },
        cta: { headline: '', price: `${price} ${currency}`, buttonText: '', urgency: '' },
      };
    }

    // ── Step 1b: Proofread and correct the generated copy ──
    const proofreadPrompt = `You are a native ${language} linguist and proofreader. Your ONLY job is to fix language errors in the JSON below.

RULES:
1. Fix ALL spelling mistakes, grammar errors, and unnatural phrasing in ${language}.
2. For Arabic Darija: ensure it sounds like authentic spoken Moroccan Arabic, not Modern Standard Arabic. Use Darija vocabulary and expressions.
3. For Arabic (Standard/MSA): ensure proper grammar, correct hamza placement, taa marbuta, and natural sentence structure.
4. For any language: ensure it reads naturally as written by a native speaker from ${targetCountry}.
5. Remove ANY English words that leaked in. If the product name appears in English and it's NOT an internationally recognized brand (like iPhone, Samsung, Nike), translate it into ${language}.
6. The hero headline MUST be a short (3-5 words), catchy marketing headline in ${language} — NOT the literal English product title. If it's still the raw English product name, rewrite it as a compelling emotional headline in ${language}.
7. Keep the EXACT same JSON structure and keys — only change the text values where corrections are needed.
8. Keep text lengths similar (don't expand short phrases into long sentences).
9. Do NOT change prices, numbers, currency codes, or person names.
10. Ensure proper use of punctuation marks for ${language}.
11. For RTL languages: ensure text direction markers are not needed (clean text only).
12. For Arabic outputs, make each phrase concise and OCR-friendly (prefer 2-4 words where feasible) while preserving meaning.
13. If any value still contains avoidable Latin words, replace them with natural ${language} wording (except true global brand tokens).
14. For RTL social proof, rewrite quote1/quote2/quote3 as ultra-short endorsement chips only (2-4 words max each). Never return sentence-length testimonial text for those three fields.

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
          // Gemini 2.5 Flash: $0.15/1M input, $0.60/1M output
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

    // Convert product image URL to base64 data URL to avoid Gemini "Unsupported image format" errors
    // (Supabase storage URLs sometimes cause issues with Gemini's URL fetcher)
    let referenceImageUrl: string | undefined = productImageBase64;
    if (!referenceImageUrl && productImageUrl) {
      try {
        console.log('Downloading product image for base64 conversion:', productImageUrl.slice(0, 100));
        const imgRes = await fetch(productImageUrl);
        if (imgRes.ok) {
          const imgBuffer = await imgRes.arrayBuffer();
          const imgBytes = new Uint8Array(imgBuffer);
          // Detect actual content type from magic bytes
          let detectedMime = 'image/png';
          if (imgBytes[0] === 0xFF && imgBytes[1] === 0xD8) detectedMime = 'image/jpeg';
          else if (imgBytes[0] === 0x89 && imgBytes[1] === 0x50) detectedMime = 'image/png';
          else if (imgBytes[0] === 0x52 && imgBytes[1] === 0x49) detectedMime = 'image/webp'; // RIFF
          else if (imgBytes[8] === 0x57 && imgBytes[9] === 0x45 && imgBytes[10] === 0x42 && imgBytes[11] === 0x50) detectedMime = 'image/webp';
          else if (imgBytes[0] === 0x47 && imgBytes[1] === 0x49) detectedMime = 'image/gif';
          
          // Convert to base64 data URL
          let binary = '';
          for (let i = 0; i < imgBytes.length; i++) {
            binary += String.fromCharCode(imgBytes[i]);
          }
          referenceImageUrl = `data:${detectedMime};base64,${btoa(binary)}`;
          console.log(`Product image converted to base64 data URL (${detectedMime}, ${imgBytes.length} bytes)`);
        } else {
          console.warn('Failed to download product image:', imgRes.status);
          referenceImageUrl = productImageUrl; // fallback to URL
        }
      } catch (dlErr) {
        console.warn('Product image download error, using URL fallback:', dlErr);
        referenceImageUrl = productImageUrl; // fallback to URL
      }
    }
    const localizedProductLabel = typeof tc?.productLabel === 'string' ? tc.productLabel.trim() : '';
    const productTextLabel = localizedProductLabel || (typeof tc?.hero?.headline === 'string' ? tc.hero.headline.trim() : '');

    // Arabic text is rendered naturally — no special truncation or mutation

    const productIdentityBase = `\nCRITICAL PRODUCT IDENTITY RULE — ABSOLUTE REQUIREMENT:
The product is EXACTLY: "${productName}" — ${productDescription || 'no further description'}.
You MUST show THIS EXACT product and ONLY this product. Do NOT substitute, reimagine, or replace it with a similar, generic, or related product.
If the product is "${productName}", every image MUST feature "${productName}" — not a different variant, not a competing product, not a generic version.
The product name, shape, category, and all details must match EXACTLY what the user described. NEVER invent a different product.`;
    const productRef = referenceImageUrl
      ? `${productIdentityBase}
VISUAL REFERENCE: The attached product photo is the ONLY source of truth for appearance. Reproduce the EXACT same product — same shape, same color, same design details, same materials, same proportions. Copy it pixel-perfectly into the scene. The product in your output must be immediately recognizable as the SAME item from the reference photo. Never substitute with a generic or similar-looking product.`
      : productIdentityBase;

    const socialProofTypography = `- Testimonials section title (bold, centered): "${tc.socialProof?.title || ''}"
- Quote 1: "${tc.socialProof?.quote1 || ''}" — ${tc.socialProof?.name1 || ''}
- Quote 2: "${tc.socialProof?.quote2 || ''}" — ${tc.socialProof?.name2 || ''}
- Quote 3: "${tc.socialProof?.quote3 || ''}" — ${tc.socialProof?.name3 || ''}`;

    // ── V-Stitch Design System (condensed for token efficiency) ──
    const typographyRules = isRTL
      ? `\n- TYPOGRAPHY (CRITICAL FOR ARABIC — READ CAREFULLY):
  * Use ONLY premium Arabic fonts: Noto Sans Arabic, Tajawal, or Cairo. NEVER use a Latin font for Arabic text.
  * Arabic letters MUST be properly connected in their contextual forms (initial, medial, final, isolated). Disconnected Arabic letters = FAIL.
  * Copy each Arabic string from Typography below CHARACTER-BY-CHARACTER. Do NOT retype, rephrase, or approximate — paste the EXACT string.
  * If you cannot render a piece of Arabic text correctly, OMIT it entirely rather than rendering garbled/broken text.
  * Headlines: ultra-bold, large size, right-aligned. Subtitles: medium weight, right-aligned.
  * High contrast: white or light text on dark backgrounds, dark text on light backgrounds. Text must be instantly readable.
  * KEEP Arabic text SHORT — prefer 2-4 word phrases rendered large and clean over long sentences rendered small and messy.
  * DO NOT render any English words except true global brand names (iPhone, Samsung, Nike). Zero tolerance for stray English labels.`
      : `\n- TYPOGRAPHY: Premium sans-serif (Helvetica Neue, SF Pro, Montserrat). Headlines: ultra-bold, tight tracking, ALL CAPS when impactful. Clear hierarchy via size+weight. Apple/Nike campaign quality.`;

    const vStitch = `
DESIGN RULES — PREMIUM E-COMMERCE IMAGE:
Generate a HIGH-CONVERTING e-commerce landing page image. Top-tier creative agency quality.

CANVAS: Portrait orientation, fill edge-to-edge — ZERO black bars/margins. Every pixel intentional. Dark areas need texture (gradients, grain, particles). Layered depth: foreground→mid→background. Rule of thirds.

PHOTOGRAPHY: Cinematic product photography. ${lightingStyle} lighting with ${hex}-tinted rim lights, volumetric rays, atmospheric haze, lens flares. Realistic reflections, specular highlights, material textures. Soft ambient occlusion shadows.

EFFECTS: Floating particles, bokeh, glass-morphism panels (frosted glass, ${hex} border, backdrop blur). Gradient meshes in background. Subtle vignette. ${hex} as dominant accent for all glow/highlights/buttons/badges.

TEXT RULES: All text baked into image. High contrast, immediately readable. Headlines: massive, bold. Price: large, ${hex}. CTA buttons: ${hex} pill, white bold text, shadow. Badges: glass-morphism pills. Clean spacing, never overlapping product.

MOOD: ${mood}. Trigger "I WANT THIS" response. Premium but accessible to ${targetCountry}. Warm highlights, cool shadows.

LANGUAGE RULE (MANDATORY): ALL visible text MUST be in ${language}. ZERO English. Only exception: global brands (iPhone, Samsung, Nike). Use provided copy exactly — character-by-character. Do NOT render any English instructions/labels from this prompt.
FORBIDDEN TOKENS: Never render: "TOP AREA", "MIDDLE AREA", "BOTTOM AREA", "EXCLUSIVE OFFER", "LIMITED OFFER", "LIMITED TIME", "SPECIAL OFFER", "ORDER NOW", "BUY NOW", "SHOP NOW", "BEFORE", "AFTER", "PREMIUM", "FEATURE", "BENEFIT", or any English marketing phrase not in Typography below.
ABSOLUTE RULE: ONLY Typography items below may appear as visible text. Nothing else.${isRTL ? '\nARABIC TEXT QUALITY: If you cannot render an Arabic phrase with properly connected letters, OMIT it entirely. Garbled or disconnected Arabic is worse than no text. Prefer fewer, larger, cleaner Arabic phrases over many small messy ones.' : ''}
MANDATORY TEXT RENDERING: Every non-empty Typography line provided below MUST be rendered as visible text in the image. Do NOT skip or omit any provided text — especially headlines, subtitles, price, and CTA. If a Typography line has content, it MUST appear in the final image.${typographyRules}${advancedPromptBlock}
${colorPalettePrompt}
`;

    // ── Variants context for image prompts ──
    const variantsPrompt = variants ? `\nPRODUCT VARIANTS: Show that this product comes in: ${variants}. Display variant options visually (e.g., color swatches, size options, or multiple product angles showing each variant).` : '';
    const offerPrompt = offer ? `\nSPECIAL OFFER (MUST be prominently displayed in a highlighted banner or badge): "${offer}"` : '';
    const deliveryPrompt = delivery ? `\nDELIVERY INFO (display with a delivery truck or package icon): "${delivery}"` : '';

    // ── V-Stitch Blocks — 3 LP Types (all use 9:60 ultra-tall ratio) ──
    const TALL_RATIO = `\nCRITICAL ASPECT RATIO: This image must be EXTREMELY TALL — use a 9:60 portrait ratio (approximately 6.7× taller than wide, like scrolling through several phone screens). Fill the ENTIRE tall canvas from absolute top edge to absolute bottom edge with rich, detailed content. No empty space, no padding at top/bottom, no breathing room — wall-to-wall premium design content covering every inch.`;

    const typoHeader = `Typography (render ALL text in ${language}):`;

    // Advanced (5 blocks) — maximum detail and visual storytelling
    const advancedPrompts = [
      // 1 — Hero + Feature Zoom
      `${vStitch}${TALL_RATIO}\n\nCreate a breathtaking vertical composition for "${productName}" — the opening image of a premium landing page. This must stop the scroll instantly.

UPPER HALF — PRODUCT HERO:
- The product is THE ABSOLUTE STAR — shot like a $50,000 commercial. ${lightingStyle} lighting sculpts every contour. ${hex}-tinted rim lights carve the silhouette against volumetric fog.
- Environment: the product floats above a reflective obsidian surface. Behind it: slow-moving ${hex} particles, cinematic bokeh orbs at varying depths, and a single dramatic lens flare.
- A small metallic badge showing the flag of ${targetCountry} — premium and subtle.
- The headline text is rendered MASSIVE and bold, positioned to complement (never obscure) the product. Price sits in a frosted glass pill with ${hex} border glow.

LOWER HALF — FEATURE DEEP-DIVE:
- Camera moves in for 2-3 extreme macro shots of the product's most impressive details — material grain, precision engineering, unique textures.
- Each detail has a thin elegant annotation line connecting to a glass-morphism card with the feature name.
- The macro shots feel like a natural continuation of the hero — same lighting, same particles drifting through, same atmospheric depth.
- Between details: subtle ${hex} gradient veils create natural visual breathing room.

The entire image is ONE continuous cinematic descent from dramatic hero to intimate detail exploration. Zero dividers.${offerPrompt}${variantsPrompt}

${typoHeader}
- Product label (short, localized): "${productTextLabel || ''}"
- Headline (MASSIVE, ultra-bold, white with ${hex} glow): "${tc.hero?.headline || ''}"
- Subtitle (elegant, lighter weight): "${tc.hero?.subtitle || ''}"
- Price (${hex} glass pill): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}
- Feature zoom headline: "${tc.featureZoom?.headline || ''}"
- Feature zoom subtitle: "${tc.featureZoom?.subtitle || ''}"
${productRef}`,

      // 2 — Features Grid + Before/After
      `${vStitch}${TALL_RATIO}\n\nCreate a vertical composition for "${productName}" — the second image of a premium landing page.

UPPER HALF — BENEFITS SHOWCASE:
- The section title floats at the top in bold, clean typography.
- Four benefits arranged as floating glass-morphism cards at staggered depths — each card has a clean line-art icon and bold benefit text.
- Cards are connected by ultra-thin luminous ${hex} threads that form an organic constellation pattern.
- The product is visible in the background, slightly out of focus, anchoring the visual context.
- Warm ${hex} ambient particles drift between the cards.

LOWER HALF — TRANSFORMATION STORY:
- A cinematic before/after presented as ONE continuous photograph with two emotional zones:
  * LEFT/TOP zone: desaturated, cold blue-grey tones, slight grain — a person/scene showing the PROBLEM without this product. The "Before" label appears faded.
  * A dramatic diagonal ${hex} luminous sweep separates the two zones — like a blade of light cutting through the gloom.
  * RIGHT/BOTTOM zone: vivid, warm, saturated — the same person/scene THRIVING with the product. The "After" label glows in ${hex}.
- This is NOT two separate boxes — it's one photograph with two emotional states blending through the ${hex} gradient.

${typoHeader}
- Features title (bold, centered): "${tc.features?.title || ''}"
- Feature 1: "${tc.features?.f1 || ''}"
- Feature 2: "${tc.features?.f2 || ''}"
- Feature 3: "${tc.features?.f3 || ''}"
- Feature 4: "${tc.features?.f4 || ''}"
- Before label (faded, desaturated): "${tc.beforeAfter?.beforeLabel || ''}"
- After label (${hex} glow): "${tc.beforeAfter?.afterLabel || ''}"
- Problem line: "${tc.beforeAfter?.problemLine || ''}"
- Solution line: "${tc.beforeAfter?.solutionLine || ''}"
${productRef}`,

      // 3 — Social Proof + Comparison
      `${vStitch}${TALL_RATIO}\n\nCreate a vertical composition for "${productName}" — the third image (trust-building section).

UPPER HALF — CUSTOMER TESTIMONIALS:
- Section title rendered bold and centered at the top.
- Three testimonial cards arranged vertically with slight horizontal offsets for visual dynamism.
- Each card: frosted glass-morphism panel with a realistic portrait circle, 5 gold/amber stars, the quote text, and the customer name.
- Cards float at different depths in ${hex}-tinted ambient light with soft bokeh behind them.
- Portraits should look like real people from ${targetCountry} — authentic, warm, trustworthy.

LOWER HALF — COMPARISON TABLE:
- Section title bold above the table.
- A sleek comparison table: the product's column glows in ${hex} with green checkmarks (✓). Two competitor columns are greyed out with red X marks.
- CRITICAL: Competitor product images must be dark silhouettes, blurred shapes, or question mark placeholders — NEVER the same product image.
- 5-6 comparison rows (quality, price, durability, features, satisfaction, warranty). All labels in ${language}.
- Glass-morphism table styling with rounded corners. The product column visually dominates every row.

${typoHeader}
${socialProofTypography}
- Comparison section title (bold): "${tc.comparison?.title || ''}"
${productRef}`,

      // 4 — How to Use + Shipping + Trust
      `${vStitch}${TALL_RATIO}\n\nCreate a vertical composition for "${productName}" — the fourth image (practical information).

UPPER PORTION — STEP-BY-STEP GUIDE:
- Title rendered bold at the top.
- Three steps flow vertically, each with:
  * A large ${hex} gradient-filled circled number (1, 2, 3) with subtle outer glow
  * A warm lifestyle photograph showing a real person from ${targetCountry} performing that step with the product
  * A glass-morphism card with the step instruction
  * A flowing ${hex} luminous ribbon connecting each step to the next

MIDDLE PORTION — DELIVERY & SHIPPING:
- The flag of ${targetCountry} displayed as a beautiful realistic element (waving flag or premium metallic badge).
- A premium delivery visualization: sleek branded package with ${hex} accents, delivery route or timeline graphic.
- Payment method icons as premium glass badges.

LOWER PORTION — TRUST GUARANTEES:
- Title bold above the badges.
- Three trust badges in a horizontal row: shield icon (security), truck icon (delivery), circular arrow (guarantee).
- Each in a glass-morphism card with ${hex}-colored icons and bold short text below.${deliveryPrompt}

${typoHeader}
- Usage guide title (bold): "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}"
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery info: "${delivery || tc.shipping?.line1 || ''}"
- Payment info: "${tc.shipping?.line2 || ''}"
- Guarantee section title (bold): "${tc.guarantee?.title || ''}"
- Trust badge 1: "${tc.guarantee?.line1 || ''}"
- Trust badge 2: "${tc.guarantee?.line2 || ''}"
- Trust badge 3: "${tc.guarantee?.line3 || ''}"
${productRef}`,

      // 5 — Offer Stack + Final CTA
      `${vStitch}${TALL_RATIO}\n\nCreate the FINAL vertical composition for "${productName}" — this is the grand finale. Maximum visual intensity. This image must trigger the purchase decision.

UPPER HALF — THE IRRESISTIBLE OFFER:
- Offer headline rendered large and commanding at the top.
- The product displayed at its most glamorous angle, bathed in ${hex} light from above.
- Floating bonus chips orbit the product — each is a glass-morphism card with a green ✓ checkmark and bonus text.
- VIP/exclusive atmosphere: golden particles, subtle sparkle effects, premium feel.
- Price comparison display:
  * Original price: large text with a bold red strikethrough line
  * Arrow or swoosh transition effect
  * Final price: ENORMOUS, ${hex} colored, outer glow, impossible to miss
  * Savings badge with sparkle effect

LOWER HALF — CALL TO ACTION:
- Maximum energy: ${hex} light rays burst from behind the product like a supernova. Volumetric beams, lens flares, swirling particles.
- CTA headline rendered MASSIVE with ${hex} gradient text.
- Action button: very large rounded pill, solid ${hex} fill, white bold text, 3D shadow depth, glowing ring around it.
- Urgency element: countdown-style timer or limited-stock badge with warning amber/gold accent.
- The energy of a movie poster meets luxury ad meets Black Friday event.${offerPrompt}${variantsPrompt}

${typoHeader}
- Offer headline (bold, ${hex}): "${tc.offerStack?.headline || ''}"
- Bonus 1 ✓: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2 ✓: "${tc.offerStack?.bonus2 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"
- Final price (GIGANTIC, ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Action headline (very large, bold): "${tc.cta?.headline || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Action button text (${hex} pill): "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    // Detailed (4 blocks) — comprehensive product story
    const detailedPrompts = [
      // 1 — Hero + Features
      `${vStitch}${TALL_RATIO}\n\nCreate a vertical composition for "${productName}" — opening image of a detailed landing page.

UPPER HALF — PRODUCT HERO:
- Magazine-cover quality editorial photography. The product is shot like it costs 10x its price.
- ${lightingStyle} lighting with dramatic shadows, realistic reflections on a glossy surface, ${hex} rim lights.
- Volumetric fog behind the product, floating particles, bokeh, subtle lens flares.
- Flag of ${targetCountry} as a small elegant metallic badge.
- Rich dark gradient background with subtle geometric patterns using ${hex} tones.

LOWER HALF — FEATURE SPECS:
- Engineering blueprint aesthetic meets Apple product page elegance.
- The product shown from a technical angle with thin annotation lines pointing to 4 key specs.
- Each spec has a glass-morphism card with icon + short title.
- Subtle X-ray/cutaway hints revealing internal quality.
- Background transitions from atmospheric hero darkness to a slightly lighter technical zone.${offerPrompt}${variantsPrompt}

${typoHeader}
- Product label (short, localized): "${productTextLabel || ''}"
- Headline (MASSIVE, ultra-bold): "${tc.hero?.headline || ''}"
- Subtitle (elegant): "${tc.hero?.subtitle || ''}"
- Price (${hex} glass pill): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}
- Features title: "${tc.features?.title || ''}"
- Spec 1: "${tc.features?.f1 || ''}"
- Spec 2: "${tc.features?.f2 || ''}"
- Spec 3: "${tc.features?.f3 || ''}"
- Spec 4: "${tc.features?.f4 || ''}"
${productRef}`,

      // 2 — Before/After + Social Proof
      `${vStitch}${TALL_RATIO}\n\nCreate a vertical composition for "${productName}" — the second image.

UPPER HALF — TRANSFORMATION:
- Cinematic before/after as ONE continuous photograph:
  * Before zone: desaturated, cold, blurred — person struggling without product. "Before" label faded.
  * ${hex} luminous diagonal sweep separates the zones.
  * After zone: vibrant, warm, sharp — person thriving WITH the product. "After" label glows ${hex}.

LOWER HALF — SOCIAL PROOF:
- Section title bold and centered.
- Three testimonial glass-morphism cards with realistic portraits of people from ${targetCountry}.
- ${isRTL ? 'Each card: portrait, 5 gold stars, short endorsement chip, name.' : 'Each card: portrait, 5 gold stars, quote, name.'}
- Warm, authentic feel — real satisfied customers.
- Cards at staggered depths with ${hex}-tinted ambient light and bokeh.

${typoHeader}
- Before label (faded): "${tc.beforeAfter?.beforeLabel || ''}"
- After label (${hex} glow): "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
${socialProofTypography}
${productRef}`,

      // 3 — How to Use + Shipping + Trust
      `${vStitch}${TALL_RATIO}\n\nCreate a vertical composition for "${productName}" — the third image.

UPPER PORTION — USAGE GUIDE:
- Title bold at top.
- Three steps flowing vertically: ${hex} circled numbers (1,2,3), lifestyle photos of real person using product in ${targetCountry} setting, glass-morphism instruction cards.
- Flowing ${hex} ribbon connecting steps.

MIDDLE PORTION — DELIVERY:
- ${targetCountry} flag prominently displayed.
- Premium delivery visualization: branded package, timeline graphic, payment method glass badges.

LOWER PORTION — TRUST BADGES:
- Title above. Three badges horizontal: shield, truck, guarantee arrow — glass-morphism cards with ${hex} icons.${deliveryPrompt}

${typoHeader}
- Usage guide title: "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}"
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Guarantee title (bold): "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}"
${productRef}`,

      // 4 — Offer Stack + Final CTA
      `${vStitch}${TALL_RATIO}\n\nCreate the FINAL vertical composition for "${productName}" — the grand finale.

UPPER HALF — OFFER:
- Offer headline prominent. Product glamorously lit with floating bonus chips (✓ checkmarks) in ${hex} glow.
- Price comparison: original price strikethrough → HUGE final price in ${hex} with outer glow. Savings badge.

LOWER HALF — CTA:
- Extreme intensity: ${hex} light rays, particles, lens flares bursting from product.
- Large action button: ${hex} pill, white bold text, 3D shadow, glow ring.
- Urgency: countdown or limited-stock badge. Movie poster meets luxury ad energy.${offerPrompt}${variantsPrompt}

${typoHeader}
- Offer headline (bold, ${hex}): "${tc.offerStack?.headline || ''}"
- Bonus 1 ✓: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2 ✓: "${tc.offerStack?.bonus2 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"
- Final price (GIGANTIC, ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Action headline (very large, bold): "${tc.cta?.headline || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Action button text (${hex} pill): "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    // Simple (3 blocks) — fast, high-impact, great value
    const simplePrompts = [
      // ── BLOCK 1: Hero + Benefits + Feature Zoom ──
      `${vStitch}${TALL_RATIO}\n\nCreate a stunning vertical composition for "${productName}" — this is the FIRST image of a 3-part landing page. It must grab attention instantly and showcase the product's appeal.

UPPER THIRD — HERO IMPACT:
- The product is THE STAR — positioned center-stage with ${lightingStyle} lighting. ${hex}-tinted rim lights sculpt the silhouette against volumetric fog.
- Behind/around the product: floating ${hex} particles, cinematic bokeh orbs, subtle lens flare, atmospheric haze.
- The product sits on or floats above a reflective surface with realistic reflections.
- Flag of ${targetCountry} as a small premium metallic badge — subtle but visible.
- Headline text rendered MASSIVE and bold. Price in a frosted glass pill with ${hex} border.

MIDDLE THIRD — BENEFITS:
- Four key benefits as floating glass-morphism cards (frosted glass, thin ${hex} border glow) with clean line-art icons and bold text.
- Cards staggered at different depths, connected by ultra-thin luminous ${hex} threads forming a constellation.
- Product subtly visible in background maintaining visual context.

LOWER THIRD — FEATURE CLOSE-UP:
- Macro detail shot of the product's most impressive feature — material quality, texture, precision engineering.
- Glass-morphism annotation card with feature headline floating beside the detail.
- Dramatic ${lightingStyle} lighting emphasizes craftsmanship and premium quality.
- Bottom edge fades to deep atmospheric darkness for seamless connection to next image.

CRITICAL: ONE continuous vertical scene — hero drama flows into benefits into intimate detail. Zero dividers, zero borders.${offerPrompt}${variantsPrompt}

${typoHeader}
- Product label (bold, LARGE): "${productTextLabel || ''}"
- Headline (MASSIVE, ultra-bold): "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Price badge (${hex} pill): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}
- Features title: "${tc.features?.title || ''}"
- Benefit 1: "${tc.features?.f1 || ''}"
- Benefit 2: "${tc.features?.f2 || ''}"
- Benefit 3: "${tc.features?.f3 || ''}"
- Benefit 4: "${tc.features?.f4 || ''}"
- Feature headline: "${tc.featureZoom?.headline || ''}"
- Feature subtitle: "${tc.featureZoom?.subtitle || ''}"
${productRef}`,

      // ── BLOCK 2: Before/After + Social Proof + How to Use ──
      `${vStitch}${TALL_RATIO}\n\nThis is the SECOND image of a 3-part landing page for "${productName}". CRITICAL: Maintain the EXACT same dark atmospheric background, ${hex} color palette, ${lightingStyle} lighting style, and premium design language. Top edge starts from atmospheric darkness for seamless connection with the image above.

UPPER THIRD — TRANSFORMATION:
- Cinematic before/after as ONE continuous photograph with two emotional zones (NOT two separate boxes):
  * Before zone: desaturated, cold blue-grey tones, slight grain — a person/scene struggling WITHOUT the product. "Before" label faded and muted.
  * A dramatic diagonal ${hex} luminous sweep cuts through — like a blade of light.
  * After zone: vivid, warm, saturated — the same person/scene THRIVING WITH the product. "After" label glows ${hex}.

MIDDLE THIRD — SOCIAL PROOF:
- Section title bold and centered.
- Three testimonial glass-morphism cards at staggered depths.
- Each card: realistic portrait circle of a person from ${targetCountry}, 5 gold/amber stars, quote text, customer name.
- ${isRTL ? 'Quotes should be ultra-short endorsement chips (2-4 words), not sentences.' : 'Quotes should be concise and impactful.'}
- Cards float in ${hex}-tinted ambient light with soft bokeh. Warm, authentic feel.

LOWER THIRD — HOW TO USE:
- Title bold at top of this zone.
- Three steps flowing vertically: large ${hex} gradient-filled circled numbers (1, 2, 3).
- Each step has a warm lifestyle photo of someone from ${targetCountry} using the product, plus a glass-morphism instruction card.
- A flowing ${hex} luminous ribbon connects the steps.
- Bottom edge fades to darkness for connection to the final image.

${typoHeader}
- Before label (faded): "${tc.beforeAfter?.beforeLabel || ''}"
- After label (${hex} glow): "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
${socialProofTypography}
- Usage title (bold): "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}"
${productRef}`,

      // ── BLOCK 3: Trust/Shipping + Offer Stack + Final CTA ──
      `${vStitch}${TALL_RATIO}\n\nThis is the THIRD and FINAL image of a 3-part landing page for "${productName}". CRITICAL: Same dark atmospheric background, ${hex} palette, ${lightingStyle} lighting. Top edge starts from darkness. This image must CLOSE THE SALE — maximum conversion energy.

UPPER THIRD — TRUST & DELIVERY:
- Three trust badges as glass-morphism cards: shield icon (guarantee), truck icon (fast delivery), circular arrow (returns/refund). ${hex} accent icons with subtle glow.
- Flag of ${targetCountry} displayed prominently — realistic waving flag or premium metallic badge.
- Premium delivery visualization: branded package with ${hex} accents, delivery timeline or speed badge.
- Payment method icons as glass badges.

MIDDLE THIRD — THE OFFER:
- Offer headline rendered large and commanding.
- The product at its most glamorous angle, bathed in ${hex} light from above.
- Floating bonus chips orbit the product — glass-morphism cards with green ✓ checkmarks and bonus text.
- Dramatic price comparison:
  * Original price: large text with bold red strikethrough
  * Final price: ENORMOUS, ${hex} colored, outer glow effect, impossible to miss
  * Savings badge with sparkle effect

LOWER THIRD — FINAL CTA:
- Maximum visual energy: ${hex} light rays burst like a supernova. Volumetric beams, lens flares, swirling particles.
- CTA headline rendered MASSIVE with ${hex} gradient text.
- Action button: very large rounded pill, solid ${hex} fill, white bold text, 3D depth shadow, glowing ring.
- Urgency element: countdown-style timer or limited-stock badge with amber/gold accent.
- This is the ABSOLUTE BOTTOM — end with finality, power, and irresistible energy.${deliveryPrompt}${offerPrompt}${variantsPrompt}

${typoHeader}
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Guarantee title (bold): "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}"
- Offer headline (bold, ${hex}): "${tc.offerStack?.headline || ''}"
- Bonus 1 ✓: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2 ✓: "${tc.offerStack?.bonus2 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"
- Final price (GIGANTIC, ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings: "${tc.offerStack?.savings || ''}"
- CTA headline (MASSIVE, ${hex}): "${tc.cta?.headline || ''}"
- Urgency (amber): "${tc.cta?.urgency || ''}"
- Button text (${hex} pill): "${tc.cta?.buttonText || ''}"
${productRef}`,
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

    const safeJsonParseObject = (raw: string) => {
      const cleaned = raw.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
      try {
        return JSON.parse(cleaned);
      } catch {
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (!match) return null;
        try {
          return JSON.parse(match[0]);
        } catch {
          return null;
        }
      }
    };

    const extractExpectedTypographyFromPrompt = (prompt: string): string[] => {
      const marker = 'Typography (render ALL text in';
      const start = prompt.indexOf(marker);
      const section = start >= 0 ? prompt.slice(start) : prompt;
      return Array.from(section.matchAll(/"([^"]+)"/g))
        .map((m) => m[1].trim())
        .filter((s) => s.length > 0)
        .slice(0, 24);
    };

    type ArabicTextQa = {
      pass: boolean;
      reasons: string[];
      latin_samples: string[];
      typo_samples: string[];
      extra_text_samples: string[];
      notes?: string;
    };

    const validateArabicImageText = async (imageUrl: string, idx: number, expectedTypography: string[]): Promise<ArabicTextQa> => {
      if (!isRTL) {
        return { pass: true, reasons: [], latin_samples: [], typo_samples: [], extra_text_samples: [] };
      }

      const expectedList = expectedTypography.length
        ? expectedTypography.map((line) => `- ${line}`).join('\n')
        : '- (no expected typography provided)';

      const qaPrompt = `You are a strict OCR QA linguist for ${language} ad creatives.
Inspect the attached image and validate visible text quality.

MANDATORY RULES:
1) Visible text must be ${language} only.
2) FAIL if avoidable Latin-script words appear (e.g., "metal texture", "premium", "before", "after").
3) FAIL immediately if any of these structural tokens appear: "TOP AREA", "MIDDLE AREA", "BOTTOM AREA", "TYPOGRAPHY", "LEFT/TOP", "RIGHT/BOTTOM", "ZONE A", "ZONE B", "ZONE C".
4) FAIL if Arabic contains gibberish, malformed words, disconnected letters, or obvious spelling errors.
5) FAIL if extra labels appear that are not in the expected typography list below (except numbers, currency tokens, or true global brand names like iPhone/Samsung/Nike).
6) PASS only when text is clean, readable, and native.

EXPECTED TYPOGRAPHY:
${expectedList}

Return ONLY JSON:
{
  "pass": boolean,
  "reasons": string[],
  "latin_samples": string[],
  "typo_samples": string[],
  "extra_text_samples": string[],
  "notes": string
}`;

      try {
        const qaRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
          method: 'POST',
          headers: aiHeaders,
          body: JSON.stringify({
            model: 'google/gemini-2.5-flash',
            messages: [{
              role: 'user',
              content: [
                { type: 'text', text: qaPrompt },
                { type: 'image_url', image_url: { url: imageUrl } },
              ],
            }],
          }),
        });

        if (!qaRes.ok) {
          const qaErr = await qaRes.text().catch(() => '');
          console.warn(`Block ${idx + 1} OCR QA unavailable:`, qaRes.status, qaErr.slice(0, 250));
          return { pass: true, reasons: [], latin_samples: [], typo_samples: [], extra_text_samples: [], notes: 'qa_unavailable' };
        }

        const qaData = await qaRes.json();
        const qaRaw = qaData?.choices?.[0]?.message?.content || '{}';
        const qaParsed = safeJsonParseObject(typeof qaRaw === 'string' ? qaRaw : JSON.stringify(qaRaw));

        if (!qaParsed || typeof qaParsed.pass !== 'boolean') {
          console.warn(`Block ${idx + 1} OCR QA parse failed; allowing image`);
          return { pass: true, reasons: [], latin_samples: [], typo_samples: [], extra_text_samples: [], notes: 'qa_parse_failed' };
        }

        return {
          pass: Boolean(qaParsed.pass),
          reasons: Array.isArray(qaParsed.reasons) ? qaParsed.reasons.map((r: any) => String(r)) : [],
          latin_samples: Array.isArray(qaParsed.latin_samples) ? qaParsed.latin_samples.map((r: any) => String(r)) : [],
          typo_samples: Array.isArray(qaParsed.typo_samples) ? qaParsed.typo_samples.map((r: any) => String(r)) : [],
          extra_text_samples: Array.isArray(qaParsed.extra_text_samples) ? qaParsed.extra_text_samples.map((r: any) => String(r)) : [],
          notes: typeof qaParsed.notes === 'string' ? qaParsed.notes : '',
        };
      } catch (e) {
        console.warn(`Block ${idx + 1} OCR QA error; allowing image:`, e);
        return { pass: true, reasons: [], latin_samples: [], typo_samples: [], extra_text_samples: [], notes: 'qa_error' };
      }
    };

    const MODELS = [
      'google/gemini-3.1-flash-image-preview',
      'google/gemini-2.5-flash-image',   // fallback
      'google/gemini-3-pro-image-preview', // last resort
    ];

    const generateOne = async (prompt: string, idx: number) => {
      const expectedTypography = extractExpectedTypographyFromPrompt(prompt);
      let retryGuidance = '';
      let lastGoodUrl = '';
      const maxAttempts = 3;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 90_000);

          const promptForAttempt = retryGuidance
            ? `${prompt}\n\nREGENERATION FEEDBACK (MANDATORY):\n${retryGuidance}\nUse ONLY expected Typography text. Remove every extra label or Latin micro-caption.`
            : prompt;

          const messages: any[] = [{
            role: 'user',
            content: referenceImageUrl
              ? [
                  { type: 'text', text: promptForAttempt },
                  { type: 'image_url', image_url: { url: referenceImageUrl } },
                ]
              : promptForAttempt,
          }];

          // Cycle through models on rate limit failures
          const selectedModel = MODELS[Math.min(attempt - 1, MODELS.length - 1)];
          console.log(`Block ${idx + 1} attempt ${attempt}: using model ${selectedModel}`);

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
            const isFatalImageError = res.status === 400 && errText.includes('Unsupported image format');
            const isRateLimited = res.status === 429 || errText.includes('"code":429') || /resource exhausted/i.test(errText);

            console.error(`Block ${idx + 1} failed (attempt=${attempt}, model=${selectedModel}):`, res.status, errText.slice(0, 300));

            if (projectId) {
              storageClient.from('generation_costs').insert({
                project_id: projectId,
                call_type: 'image',
                model: selectedModel,
                block_index: idx,
                input_tokens: 0,
                output_tokens: 0,
                raw_usage: {
                  note: `Failed attempt ${attempt}`,
                  status: res.status,
                  fatal: isFatalImageError,
                  rate_limited: isRateLimited,
                },
                cost_usd: isFatalImageError ? 0 : 0.0315,
              }).then(({ error }: any) => { if (error) console.error('Failed attempt cost log error:', error); });
            }

            if (isFatalImageError) {
              return '__FATAL_IMAGE_ERROR__';
            }

            if (isRateLimited) {
              // Short cooldown then try next model
              const waitMs = 3000 + Math.floor(Math.random() * 2000);
              console.warn(`Block ${idx + 1} hit 429 on ${selectedModel}. Switching to fallback model after ${waitMs}ms.`);
              if (attempt === maxAttempts) {
                return '__PROVIDER_OVERLOADED__';
              }
              await sleep(waitMs);
              continue;
            }

            await sleep(2500 * attempt);
            continue;
          }

          const raw = await res.text();
          let data;
          try {
            data = JSON.parse(raw);
          } catch {
            console.error(`Block ${idx + 1} JSON parse failed, raw:`, raw.slice(0, 500));
            await sleep(2500 * attempt);
            continue;
          }

          let imageUrl = extractImageUrl(data);
          if (!imageUrl) {
            console.error(`Block ${idx + 1} no image extracted (attempt=${attempt}).`);
            await sleep(2500 * attempt);
            continue;
          }

          console.log(`Block ${idx + 1} raw image type: ${imageUrl.startsWith('data:') ? 'base64 (' + imageUrl.length + ' chars)' : 'url'}`);
          imageUrl = await uploadIfDataUrl(imageUrl, idx);
          console.log(`Block ${idx + 1} generated (attempt=${attempt}), final URL: ${imageUrl.slice(0, 100)}`);
          lastGoodUrl = imageUrl;

          if (projectId) {
            const usage = data?.usage || {};
            const inputT = usage.prompt_tokens || 0;
            const outputT = usage.completion_tokens || 0;
            const tokenCost = (inputT / 1_000_000) * 0.10 + (outputT / 1_000_000) * 0.40;
            const costUsd = tokenCost + 0.0315;
            const resHeaders: Record<string, string> = {};
            res.headers.forEach((v: string, k: string) => { resHeaders[k] = v; });
            storageClient.from('generation_costs').insert({
              project_id: projectId,
              call_type: 'image',
              model: selectedModel,
              block_index: idx,
              input_tokens: inputT,
              output_tokens: outputT,
              raw_usage: usage,
              cost_usd: costUsd,
              response_headers: resHeaders,
            }).then(({ error }: any) => { if (error) console.error('Cost log error:', error); });
          }

          if (isRTL && attempt === 1) {
            const qa = await validateArabicImageText(imageUrl, idx, expectedTypography);
            if (!qa.pass) {
              console.warn(`Block ${idx + 1} OCR QA FAILED (attempt 1):`, qa.reasons?.join('; '), 'latin:', qa.latin_samples, 'typos:', qa.typo_samples);
              retryGuidance = [
                qa.latin_samples?.length ? `REMOVE these English words from the image: ${qa.latin_samples.join(', ')}` : '',
                qa.typo_samples?.length ? `FIX these garbled/broken Arabic words: ${qa.typo_samples.join(', ')}` : '',
                qa.extra_text_samples?.length ? `REMOVE these extra labels not in Typography: ${qa.extra_text_samples.join(', ')}` : '',
                'Render Arabic text with properly connected letters. If you cannot render a phrase correctly, omit it.',
              ].filter(Boolean).join('\n');
              await sleep(3000);
              continue;
            }
          }

          return imageUrl;
        } catch (e) {
          const isAbort = e instanceof Error && e.name === 'AbortError';
          console.error(`Block ${idx + 1} error (attempt=${attempt}):`, e);
          if (isAbort && attempt === maxAttempts) {
            return '__PROVIDER_OVERLOADED__';
          }
          await sleep(isAbort ? 10000 * attempt : 2500 * attempt);
        }
      }

      return lastGoodUrl;
    };

    const TOTAL_BLOCKS = imagePrompts.length;

    // Generate all blocks in PARALLEL for maximum speed
    const results = await Promise.all(
      imagePrompts.map((prompt, i) => generateOne(prompt, i))
    );

    const generatedImages = results.map(r =>
      r === '__FATAL_IMAGE_ERROR__' || r === '__PROVIDER_OVERLOADED__' ? '' : r
    );
    const fatalImageError = results.some(r => r === '__FATAL_IMAGE_ERROR__');
    const providerOverloaded = results.some(r => r === '__PROVIDER_OVERLOADED__');

    console.log(`V-Stitch: Generated ${generatedImages.filter(Boolean).length}/${TOTAL_BLOCKS} blocks`);

    const sections = selectedType === 'simple'
      ? [
          { id: '1', type: 'hero', content: { ...tc.hero, ...tc.features, ...tc.featureZoom } },
          { id: '2', type: 'social', content: { ...tc.beforeAfter, ...tc.socialProof, ...tc.howToUse } },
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

      // URL extraction & scrape costs are now logged directly by fetch-product-url edge function
      // No retroactive logging needed here (avoids double-counting on regenerations)

      const hasImages = generatedImages.some(img => !!img);
      const failureReason = providerOverloaded
        ? 'provider_overloaded'
        : fatalImageError
          ? 'invalid_reference_image'
          : null;

      const updateData: any = {
        sections,
        generated_images: generatedImages,
        text_content: { ...tc, intake_inputs: existingIntake, ...(failureReason ? { failure_reason: failureReason } : {}) },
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
