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
    const hex = styleSeed?.hex || '#7C3AED';

    const aiHeaders = {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    };

    storageClient = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    // Verify the caller owns this project
    if (projectId) {
      const { data: projOwner } = await storageClient
        .from('projects')
        .select('user_id')
        .eq('id', projectId)
        .single();
      if (!projOwner || projOwner.user_id !== callerUserId) {
        return new Response(JSON.stringify({ error: 'Forbidden: you do not own this project' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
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
    const textPrompt = `You are a world-class direct-response copywriter for e-commerce.
Create MINIMAL, HIGH-IMPACT copy for a landing page. ALL text in ${language}.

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

    const referenceImageUrl: string | undefined = productImageBase64 || productImageUrl;
    const productIdentityBase = `\nCRITICAL PRODUCT IDENTITY RULE — ABSOLUTE REQUIREMENT:
The product is EXACTLY: "${productName}" — ${productDescription || 'no further description'}.
You MUST show THIS EXACT product and ONLY this product. Do NOT substitute, reimagine, or replace it with a similar, generic, or related product.
If the product is "${productName}", every image MUST feature "${productName}" — not a different variant, not a competing product, not a generic version.
The product name, shape, category, and all details must match EXACTLY what the user described. NEVER invent a different product.`;
    const productRef = referenceImageUrl
      ? `${productIdentityBase}
VISUAL REFERENCE: The attached product photo is the ONLY source of truth for appearance. Reproduce the EXACT same product — same shape, same color, same design details, same materials, same proportions. Copy it pixel-perfectly into the scene. The product in your output must be immediately recognizable as the SAME item from the reference photo. Never substitute with a generic or similar-looking product.`
      : productIdentityBase;

    // ── V-Stitch Design System ──
    const rtlTypo = isRTL
      ? `\n- ARABIC TEXT ACCURACY MODE (MANDATORY):
- Use EXACT provided Arabic copy verbatim. Never invent characters. Never output pseudo-Arabic glyphs.
- Render clearly readable Modern Arabic with proper connected letters and RTL shaping.
- High legibility only: bold headline, medium body, strong contrast, generous spacing.
- Avoid decorative/calligraphic distortion, avoid tiny text, avoid warped text on curved surfaces.
- If a line is too long, wrap it cleanly into 2 lines without changing words.`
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
`;

    // ── Variants context for image prompts ──
    const variantsPrompt = variants ? `\nPRODUCT VARIANTS: Show that this product comes in: ${variants}. Display variant options visually where appropriate.` : '';
    const offerPrompt = offer ? `\nSPECIAL OFFER (MUST be prominently displayed): "${offer}"` : '';
    const deliveryPrompt = delivery ? `\nDELIVERY INFO: "${delivery}"` : '';

    // ── V-Stitch Blocks — 3 LP Types ──
    // Advanced (10 blocks) — the complete package
    const advancedPrompts = [
      // 1 — Hero
      `${vStitch}\nCINEMATIC HERO for "${productName}". Product center of attention with ${lightingStyle} lighting.\nProduct floating or on sleek surface, dramatic ${hex} rim lighting, volumetric fog, bokeh.\nFeels like an Apple product launch.\nInclude the flag of ${targetCountry} as a small elegant badge or ribbon in the top corner.${offerPrompt}${variantsPrompt}\nTypography baked in:\n- Headline (massive, white, ${hex} glow): "${tc.hero?.headline || productName}"\n- Subtitle (light gray, elegant): "${tc.hero?.subtitle || ''}"\n- Price badge (${hex} glass pill): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}\n${productRef}`,
      // 2 — Feature Zoom
      `${vStitch}\nTEXTURE / DETAIL ZOOM of "${productName}" — extreme macro close-up, stunning material detail, luxury magazine quality.\nEvery texture visible, ${hex} accent lighting on edges.\nTypography:\n- Headline (bold, ${hex}): "${tc.featureZoom?.headline || 'Premium Quality'}"\n- Subtitle (white, smaller): "${tc.featureZoom?.subtitle || ''}"\n${productRef}`,
      // 3 — Features Grid
      `${vStitch}\nFEATURES & BENEFITS layout for "${productName}" — show the product in the center with 4 key features around it.\nUse elegant icons and short readable lines only.${variantsPrompt}\nTypography:\n- Section title (bold, white): "${tc.features?.title || 'Key Features'}"\n- Feature 1: "${tc.features?.f1 || 'Fast and efficient'}"\n- Feature 2: "${tc.features?.f2 || 'Precise performance'}"\n- Feature 3: "${tc.features?.f3 || 'Safe use'}"\n- Feature 4: "${tc.features?.f4 || 'Premium build'}"\n${productRef}`,
      // 4 — Before/After
      `${vStitch}\nBEFORE/AFTER comparison for "${productName}".\nSplit-screen: TOP = problem (desaturated, frustrated scenario), BOTTOM = solution (warm, ${hex}-lit, product featured).\nDramatic ${hex} glowing transition line between halves.\nTypography:\n- TOP: "${tc.beforeAfter?.beforeLabel || 'Before'}" (faded)\n- BOTTOM: "${tc.beforeAfter?.afterLabel || 'After'}" (glowing ${hex})\n${productRef}`,
      // 5 — Social Proof
      `${vStitch}\nTESTIMONIALS section — 3 cinematic lifestyle scenes of real people in ${targetCountry} using "${productName}".\nEditorial photography, shallow DoF, ${hex} color grading.\nGlass-morphism quote overlays:\n- "${tc.socialProof?.quote1 || 'Amazing!'}" — ${tc.socialProof?.name1 || 'Customer'}\n- "${tc.socialProof?.quote2 || 'Love it!'}" — ${tc.socialProof?.name2 || 'Customer'}\n- "${tc.socialProof?.quote3 || 'Recommend!'}" — ${tc.socialProof?.name3 || 'Customer'}\n${productRef}`,
      // 6 — Guarantee
      `${vStitch}\nTRUST & GUARANTEE section for "${productName}" with refined badges and clean iconography.\nTypography:\n- Title (bold, white): "${tc.guarantee?.title || 'Our Promise'}"\n- Line 1: "${tc.guarantee?.line1 || 'Free shipping'}"\n- Line 2: "${tc.guarantee?.line2 || 'Money-back guarantee'}"\n- Line 3: "${tc.guarantee?.line3 || 'Secure payment'}"\n${productRef}`,
      // 7 — How to Use
      `${vStitch}\nHOW TO USE guide for "${productName}" — 3 numbered steps with product-in-action imagery.\nTypography:\n- Title (bold, white): "${tc.howToUse?.title || 'How to Use'}"\n- Step 1: "${tc.howToUse?.step1 || 'Charge the device'}"\n- Step 2: "${tc.howToUse?.step2 || 'Turn on and glide'}"\n- Step 3: "${tc.howToUse?.step3 || 'Enjoy smooth skin'}"\n${productRef}`,
      // 8 — Shipping
      `${vStitch}\nSHIPPING TO ${targetCountry.toUpperCase()} — show the flag of ${targetCountry} prominently.\nInclude a delivery visual (package, truck, or map of ${targetCountry}).${deliveryPrompt}\nTypography:\n- Title (bold, white): "${tc.shipping?.title || 'Ships to ' + targetCountry}"\n- Line 1: "${delivery || tc.shipping?.line1 || 'Fast delivery 3-5 days'}"\n- Line 2: "${tc.shipping?.line2 || 'Cash on delivery available'}"\n${productRef}`,
      // 9 — Offer Stack
      `${vStitch}\nIRRESISTIBLE OFFER for "${productName}" — price breakdown with bonuses.${offerPrompt}${variantsPrompt}\nProduct with bonus items floating around it with ${hex} glow.\nTypography:\n- Headline (bold, ${hex}): "${tc.offerStack?.headline || 'Special Offer'}"\n- Bonus 1 ✓: "${tc.offerStack?.bonus1 || 'Free carrying case'}"\n- Bonus 2 ✓: "${tc.offerStack?.bonus2 || 'Extra accessories'}"\n- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"\n- Final price (HUGE, ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"\n- Savings: "${tc.offerStack?.savings || 'Save big!'}"\n${productRef}`,
      // 10 — Final CTA
      `${vStitch}\nSHOWSTOPPER FINALE for "${productName}" — most visually spectacular image.\nProduct floating with explosive ${hex} light rays, particles, lens flares, volumetric glow.\nMovie poster meets luxury ad. Maximum drama.\nTypography:\n- Headline (MASSIVE, ${hex} gradient): "${tc.cta?.headline || 'Order Now'}"\n- Urgency (amber/yellow): "${tc.cta?.urgency || 'Limited stock!'}"\n- Price (large, ${hex}): "${price} ${currency}"\n- CTA button (${hex} pill): "${tc.cta?.buttonText || 'Buy Now'}"\n${productRef}`,
    ];

    // Detailed (8 blocks) — more info, comparisons, trust
    const detailedPrompts = [
      // 1 — Hero with extended product story
      `${vStitch}\nPREMIUM EDITORIAL HERO for "${productName}". Magazine-cover quality, cinematic ${lightingStyle} lighting.\nProduct hero shot with dramatic shadows and reflections. ${hex} color accents throughout.\nInclude the flag of ${targetCountry} subtly.${offerPrompt}${variantsPrompt}\nTypography baked in:\n- Headline (massive, bold): "${tc.hero?.headline || productName}"\n- Subtitle (elegant): "${tc.hero?.subtitle || ''}"\n- Price (${hex} pill): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}\n- A 2-line product description excerpt below the subtitle: "${(productDescription || '').slice(0, 80)}"\n${productRef}`,
      // 2 — Technical Specs & Features
      `${vStitch}\nTECHNICAL SPECIFICATIONS for "${productName}" — engineering blueprint style with premium finish.\nProduct exploded view or X-ray style showing internal quality and materials.\nDetailed callouts with lines pointing to different parts of the product.${variantsPrompt}\nTypography:\n- Title: "${tc.features?.title || 'Built Different'}"\n- Spec 1: "${tc.features?.f1 || 'Premium materials'}"\n- Spec 2: "${tc.features?.f2 || 'Advanced technology'}"\n- Spec 3: "${tc.features?.f3 || 'Durable construction'}"\n- Spec 4: "${tc.features?.f4 || 'Precision engineered'}"\n${productRef}`,
      // 3 — Before/After Problem-Solution
      `${vStitch}\nBEFORE/AFTER comparison for "${productName}".\nSplit-screen: TOP = problem (desaturated, frustrated scenario with problem text), BOTTOM = solution (warm, ${hex}-lit, product featured).\nDramatic ${hex} glowing transition line between halves.\nTypography:\n- Problem: "${tc.beforeAfter?.problemLine || 'The struggle is real'}"\n- Solution: "${tc.beforeAfter?.solutionLine || 'The solution'}"\n- "${tc.beforeAfter?.beforeLabel || 'Before'}" / "${tc.beforeAfter?.afterLabel || 'After'}"\n${productRef}`,
      // 4 — In-Depth Testimonials
      `${vStitch}\nDETAILED CUSTOMER STORIES for "${productName}" — 3 real-looking testimonial cards with longer quotes.\nEach card has a photo, name, location in ${targetCountry}, star rating, and a detailed testimonial.\nEditorial photography style, warm ${hex} tones.\n- Card 1: "${tc.socialProof?.quote1 || 'Amazing product!'}" — ${tc.socialProof?.name1 || 'Customer'}\n- Card 2: "${tc.socialProof?.quote2 || 'Changed my routine!'}" — ${tc.socialProof?.name2 || 'Customer'}\n- Card 3: "${tc.socialProof?.quote3 || 'Highly recommend!'}" — ${tc.socialProof?.name3 || 'Customer'}\n${productRef}`,
      // 5 — Comparison Chart
      `${vStitch}\nCOMPARISON CHART for "${productName}" vs competitors — side-by-side table showing why this product wins.\nClean data visualization with checkmarks and X marks.\n"${productName}" column highlighted in ${hex}. Competitors greyed out.\nShow 5-6 comparison points: quality, price, features, warranty, shipping.\nTypography clean, readable, data-focused.\n${productRef}`,
      // 6 — Step-by-Step Guide
      `${vStitch}\nDETAILED USAGE GUIDE for "${productName}" — 3 large numbered panels, each with a photo of the product in use.\nEach step has a title AND a descriptive paragraph.\n- Step 1: "${tc.howToUse?.step1 || 'Unbox and prepare'}" + detailed instruction\n- Step 2: "${tc.howToUse?.step2 || 'Use the product'}" + detailed instruction\n- Step 3: "${tc.howToUse?.step3 || 'Enjoy the results'}" + detailed instruction\nPremium lifestyle photography for each step.\n${productRef}`,
      // 7 — Shipping, Trust & Guarantees
      `${vStitch}\nSHIPPING & TRUST for ${targetCountry.toUpperCase()} — comprehensive trust section.\nFlag of ${targetCountry} prominent. Show delivery timeline infographic.${deliveryPrompt}\nTypography:\n- Title: "${tc.shipping?.title || 'Ships to ' + targetCountry}"\n- Delivery: "${delivery || tc.shipping?.line1 || 'Fast delivery 3-5 days'}"\n- Payment: "${tc.shipping?.line2 || 'Cash on delivery'}"\n- Guarantee 1: "${tc.guarantee?.line1 || 'Free shipping'}"\n- Guarantee 2: "${tc.guarantee?.line2 || 'Money-back guarantee'}"\n- Guarantee 3: "${tc.guarantee?.line3 || 'Secure payment'}"\nTrust badges and security icons.\n${productRef}`,
      // 8 — Offer + Final CTA
      `${vStitch}\nFINAL CONVERSION SECTION for "${productName}" — dramatic product shot with offer breakdown and urgent CTA.${offerPrompt}${variantsPrompt}\nProduct with bonus items, price breakdown, and bold call to action.\nTypography:\n- Offer headline: "${tc.offerStack?.headline || 'Special Offer'}"\n- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"\n- Final price (HUGE, ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"\n- Savings: "${tc.offerStack?.savings || 'Save big!'}"\n- CTA headline (MASSIVE): "${tc.cta?.headline || 'Order Now'}"\n- Urgency: "${tc.cta?.urgency || 'Limited stock!'}"\n- CTA button: "${tc.cta?.buttonText || 'Buy Now'}"\n${productRef}`,
    ];

    // Simple (4 blocks, taller 9:20) — rich, content-dense, seamless flow
    const simplePrompts = [
      // 1 — Hero + Benefits (seamless flow)
      `${vStitch}\nIMPORTANT: This image must be TALLER than standard — use a 9:20 portrait ratio (significantly taller than wide). Fill the entire tall canvas with content.\n\nPREMIUM PRODUCT SHOWCASE for "${productName}". This is a single, tall, continuous composition — NOT two separate sections.\nStart with a cinematic hero shot of the product at the top with ${lightingStyle} lighting, dramatic ${hex} accents, and the flag of ${targetCountry} as a subtle badge.\nAs the eye moves down, the composition naturally flows into 4 key product benefits with elegant icons and short text lines, all woven into the same visual scene.\nThe product remains present throughout — either repeated smaller near the benefits or with visual connection lines.\nNo harsh dividers — one seamless, premium, content-rich vertical image.${offerPrompt}${variantsPrompt}\n\nTypography (all baked into the image):\n- Product name (bold, large): "${productName}"\n- Subtitle: "${tc.hero?.subtitle || ''}"\n- Price badge (${hex}): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}\n- Benefit 1: "${tc.features?.f1 || 'Easy to use'}"\n- Benefit 2: "${tc.features?.f2 || 'Long lasting'}"\n- Benefit 3: "${tc.features?.f3 || 'Safe & reliable'}"\n- Benefit 4: "${tc.features?.f4 || 'Premium quality'}"\n${productRef}`,

      // 2 — Before/After + Social Proof (seamless flow)
      `${vStitch}\nIMPORTANT: This image must be TALLER than standard — use a 9:20 portrait ratio (significantly taller than wide). Fill the entire tall canvas with content.\n\nPROBLEM-TO-SOLUTION STORY for "${productName}". This is a single, tall, continuous composition — NOT two stacked sections.\nThe image tells a visual story: it opens with a desaturated, muted scene showing the problem/frustration (without the product), then through a smooth ${hex}-colored gradient transition, the scene transforms into a warm, vibrant solution scene featuring the product.\nAs the composition continues downward, it flows naturally into real customer testimonials — 3 editorial-style portraits of people from ${targetCountry} with glass-morphism quote cards overlaid.\nThe whole image feels like one cinematic narrative from problem → solution → proof.\n\nTypography:\n- Problem label: "${tc.beforeAfter?.beforeLabel || 'Before'}" (faded)\n- Solution label: "${tc.beforeAfter?.afterLabel || 'After'}" (glowing ${hex})\n- Problem line: "${tc.beforeAfter?.problemLine || 'The old way'}"\n- Solution line: "${tc.beforeAfter?.solutionLine || 'The new way'}"\n- Quote 1: "${tc.socialProof?.quote1 || 'Amazing!'}" — ${tc.socialProof?.name1 || 'Customer'}\n- Quote 2: "${tc.socialProof?.quote2 || 'Love it!'}" — ${tc.socialProof?.name2 || 'Customer'}\n- Quote 3: "${tc.socialProof?.quote3 || 'Recommend!'}" — ${tc.socialProof?.name3 || 'Customer'}\n${productRef}`,

      // 3 — Shipping + Trust + Guarantee (seamless flow)
      `${vStitch}\nIMPORTANT: This image must be TALLER than standard — use a 9:20 portrait ratio (significantly taller than wide). Fill the entire tall canvas with content.\n\nCOMPLETE TRUST & DELIVERY section for "${productName}". This is a single, tall, continuous composition.\nThe image opens with a visual showing delivery to ${targetCountry} — a stylish package, delivery truck, or map visualization with the flag of ${targetCountry} prominently featured.\nFlowing downward, the composition transitions into a rich trust section with premium badges, shield icons, and guarantee seals — all woven into one cohesive dark premium layout with ${hex} accent lighting.\nThe product appears subtly in the background or alongside trust elements.${deliveryPrompt}\n\nTypography:\n- Shipping title: "${tc.shipping?.title || 'Ships to ' + targetCountry}"\n- Delivery info: "${delivery || tc.shipping?.line1 || 'Delivered in 3-5 days'}"\n- Payment info: "${tc.shipping?.line2 || 'Pay on delivery'}"\n- Trust 1: "${tc.guarantee?.line1 || 'Free shipping'}"\n- Trust 2: "${tc.guarantee?.line2 || 'Money-back guarantee'}"\n- Trust 3: "${tc.guarantee?.line3 || 'Secure payment'}"\n${productRef}`,

      // 4 — Offer + CTA (seamless flow)
      `${vStitch}\nIMPORTANT: This image must be TALLER than standard — use a 9:20 portrait ratio (significantly taller than wide). Fill the entire tall canvas with content.\n\nSHOWSTOPPER FINALE for "${productName}". This is a single, tall, continuous composition — the grand finale.\nThe image opens with an irresistible offer breakdown — the product surrounded by bonus items with ${hex} glow, floating particles, and a dramatic price comparison (original vs final price).\nFlowing seamlessly downward, the composition builds to a massive, urgent call-to-action with explosive ${hex} light rays, lens flares, and a prominent CTA button.\nMaximum visual drama — movie poster meets luxury ad meets conversion machine.${offerPrompt}${variantsPrompt}\n\nTypography:\n- Offer headline: "${tc.offerStack?.headline || 'Special Offer'}"\n- Bonus 1: "${tc.offerStack?.bonus1 || 'Free carrying case'}"\n- Bonus 2: "${tc.offerStack?.bonus2 || 'Extra accessories'}"\n- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"\n- Final price (HUGE, ${hex}): "${tc.offerStack?.finalPrice || price + ' ' + currency}"\n- Savings: "${tc.offerStack?.savings || 'Save big!'}"\n- CTA headline (MASSIVE): "${tc.cta?.headline || 'Order Now'}"\n- Urgency: "${tc.cta?.urgency || 'Limited stock!'}"\n- CTA button (${hex}): "${tc.cta?.buttonText || 'Buy Now'}"\n${productRef}`,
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

    const sections = selectedType === 'simple'
      ? [
          { id: '1', type: 'hero', content: tc.hero || {} },
          { id: '2', type: 'features', content: tc.features || {} },
          { id: '3', type: 'beforeAfter', content: tc.beforeAfter || {} },
          { id: '4', type: 'socialProof', content: tc.socialProof || {} },
          { id: '5', type: 'shipping', content: { ...tc.shipping, ...tc.guarantee } },
          { id: '6', type: 'cta', content: { ...tc.cta, ...tc.offerStack } },
        ]
      : selectedType === 'detailed'
      ? [
          { id: '1', type: 'hero', content: tc.hero || {} },
          { id: '2', type: 'features', content: tc.features || {} },
          { id: '3', type: 'beforeAfter', content: tc.beforeAfter || {} },
          { id: '4', type: 'socialProof', content: tc.socialProof || {} },
          { id: '5', type: 'comparison', content: {} },
          { id: '6', type: 'howToUse', content: tc.howToUse || {} },
          { id: '7', type: 'shipping', content: { ...tc.shipping, ...tc.guarantee } },
          { id: '8', type: 'cta', content: { ...tc.cta, ...tc.offerStack } },
        ]
      : [
          { id: '1', type: 'hero', content: tc.hero || {} },
          { id: '2', type: 'featureZoom', content: tc.featureZoom || {} },
          { id: '3', type: 'features', content: tc.features || {} },
          { id: '4', type: 'beforeAfter', content: tc.beforeAfter || {} },
          { id: '5', type: 'socialProof', content: tc.socialProof || {} },
          { id: '6', type: 'guarantee', content: tc.guarantee || {} },
          { id: '7', type: 'howToUse', content: tc.howToUse || {} },
          { id: '8', type: 'shipping', content: tc.shipping || {} },
          { id: '9', type: 'offerStack', content: tc.offerStack || {} },
          { id: '10', type: 'cta', content: tc.cta || {} },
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
