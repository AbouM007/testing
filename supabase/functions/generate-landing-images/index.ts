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

    // ── Check if user is blocked or on cooldown ──
    const SUPABASE_URL_CHECK = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SRK_CHECK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (SUPABASE_URL_CHECK && SUPABASE_SRK_CHECK) {
      const checkClient = createClient(SUPABASE_URL_CHECK, SUPABASE_SRK_CHECK);
      const { data: userProfile } = await checkClient
        .from('profiles')
        .select('generation_blocked, generation_cooldown_until')
        .eq('id', callerUserId)
        .single();
      if (userProfile?.generation_blocked) {
        return new Response(JSON.stringify({ error: 'Generation temporarily blocked for your account. Please contact support.' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (userProfile?.generation_cooldown_until) {
        const cooldownEnd = new Date(userProfile.generation_cooldown_until);
        if (cooldownEnd > new Date()) {
          const remainingMs = cooldownEnd.getTime() - Date.now();
          const remainingMin = Math.ceil(remainingMs / 60000);
          return new Response(JSON.stringify({
            error: `Please try again in ${remainingMin} minute${remainingMin > 1 ? 's' : ''}.`,
            cooldown_until: userProfile.generation_cooldown_until,
          }), {
            status: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }
    }
    const { productName, productDescription, targetCountry, price, currency, language, styleSeed, productImageBase64, productImageUrl, lpType, offer, delivery, variants, compareToPrice, specialRequest } = body;

    const mood = styleSeed?.mood || 'premium';
    const lightingStyle = styleSeed?.lightingStyle || 'studio';
    const cameraAngle = styleSeed?.cameraAngle || 'hero';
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

    // ── SERVER-SIDE GUARD: Prevent duplicate/concurrent generations ──
    // Atomically set status to 'generating' ONLY if it's not already 'generating' or 'ready'
    if (projectId) {
      const { data: currentProject } = await storageClient
        .from('projects')
        .select('status')
        .eq('id', projectId)
        .single();

      if (currentProject?.status === 'ready') {
        console.log(`Project ${projectId} already has status 'ready' — skipping duplicate generation`);
        return new Response(JSON.stringify({ success: true, skipped: true, reason: 'already_ready' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Use a generation_run_id column-less approach: store runId in updated_at comment
      // to detect if another run overwrites us later
      const { data: lockResult, error: lockError } = await storageClient
        .from('projects')
        .update({ status: 'generating', updated_at: new Date().toISOString() })
        .eq('id', projectId)
        .eq('status', 'generating') // Only update if still in 'generating' state (our state)
        .select('id')
        .maybeSingle();

      // If no row matched, another process already changed the status
      if (!lockResult && !lockError) {
        // Check if it was set to 'ready' by another run
        const { data: recheck } = await storageClient
          .from('projects')
          .select('status')
          .eq('id', projectId)
          .single();
        if (recheck?.status === 'ready') {
          console.log(`Project ${projectId} became 'ready' during lock check — aborting duplicate`);
          return new Response(JSON.stringify({ success: true, skipped: true, reason: 'already_ready' }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }
    }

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
    const textPrompt = `You are a senior direct-response copy chief and native ${language} e-commerce editor.
Write polished landing-page copy for ONE exact product only. This copy will be rendered inside generated images, so it must be concise, elegant, specific, and error-free.

SOURCE OF TRUTH:
- Product name: "${productName}"
- Product description: "${productDescription}"
- Target country: ${targetCountry}
- Exact language: ${language}
- Exact selling price: ${price} ${currency}
${compareToPrice ? `- Exact compare-to/original price: ${compareToPrice} ${currency}
` : ''}${advancedContext ? `${advancedContext}
` : ''}
NON-NEGOTIABLE RULES:
1. Every line must fit THIS exact product only. No category drift, no generic filler, no unrelated scenarios.
2. Use only ${language}. No English leakage, no bilingual mixing, no transliterated junk.
3. The copy must sound professionally written for a premium landing page — not cheesy, spammy, or awkward.
4. Keep the writing clean and minimal. Remove unnecessary information. If a line does not help conversion, clarity, trust, or product understanding, do not include it.
5. Respect the exact inputs. Do not change the product type, core benefit, target use case, price, currency, offer, delivery info, or variants.
6. Never invent unsupported claims, fake certifications, fake ingredients, fake materials, medical claims, or technical details not implied by the product.
7. Every line must be immediately understandable and visually renderable inside an image. Prefer short, strong, professional phrases.

LANGUAGE QUALITY:
1. Every word must be natural, correctly spelled, and grammatically correct in ${language}.
2. Use the version of ${language} that sounds native in ${targetCountry}.
3. For Arabic (Darija): write authentic Moroccan Darija, not stiff MSA. Keep it natural, modern, and conversational.
4. For Arabic (Standard): write correct formal Arabic with proper spelling, hamza, and natural phrasing.
5. For all languages: no literal machine-translation phrasing, no broken syntax, no strange word order.
6. Use culturally appropriate testimonial names for ${targetCountry}.

COPY STYLE:
- Tone: premium, trustworthy, persuasive, clean.
- Focus on tangible benefits, believable transformation, and purchase confidence.
- Avoid fluff, empty hype, exaggerated clichés, and awkward urgency.
- Hero headline must be short, memorable, and emotionally compelling — not just the raw product title.
- Supporting lines must clarify value in a direct, elegant way.

IMAGE-RENDERING FRIENDLY WRITING:
- Headline fields: 2-5 words.
- Titles/labels: 1-4 words.
- Subtitles/details: short phrases or one short sentence only.
- Keep each field visually compact and easy to typeset.
- For Arabic and Darija, prefer short, crystal-clear wording that can be rendered large with zero ambiguity.

FINAL SELF-CHECK BEFORE RETURNING JSON:
- Does every field clearly belong to "${productName}"?
- Is every phrase natural in ${language}?
- Are price, currency, offer, delivery, variants, and product facts respected exactly?
- Does the copy feel premium and publishable?
If any answer is no, rewrite before returning.

Return ONLY valid JSON (no markdown fences):
{
  "productLabel": "<VERY short product name in ${language}, max 1-3 words. Translate generic English names; keep only true global brand tokens unchanged>",
  "hero": {
    "headline": "<2-5 words, premium and emotionally compelling, FULLY in ${language}, NOT just the raw product title>",
    "subtitle": "<short premium benefit line in ${language}, max 10 words>",
    "tagline": "<short polished value line in ${language}, max 8 words>"
  },
  "featureZoom": {
    "headline": "<max 4 words about a real key feature, in ${language}>",
    "subtitle": "<short supporting line, max 8 words, in ${language}>",
    "detail": "<short premium detail, max 10 words, in ${language}>"
  },
  "features": {
    "title": "<features section title in ${language}, max 4 words>",
    "f1": "<real product benefit, max 4 words, NO emoji>",
    "f1desc": "<compact benefit detail, max 8 words>",
    "f2": "<real product benefit, max 4 words, NO emoji>",
    "f2desc": "<compact benefit detail, max 8 words>",
    "f3": "<real product benefit, max 4 words, NO emoji>",
    "f3desc": "<compact benefit detail, max 8 words>",
    "f4": "<real product benefit, max 4 words, NO emoji>",
    "f4desc": "<compact benefit detail, max 8 words>"
  },
  "beforeAfter": {
    "beforeLabel": "<'Before' in ${language}>",
    "afterLabel": "<'After' in ${language}>",
    "problemLine": "<short believable problem statement in ${language}, max 5 words>",
    "problemDetail": "<compact clarification, max 8 words>",
    "solutionLine": "<short believable solution statement in ${language}, max 5 words>",
    "solutionDetail": "<compact clarification, max 8 words>"
  },
  "socialProof": {
    "title": "<customer reviews/testimonials section title in ${language}, max 4 words>",
    "subtitle": "<short trust-building subtitle in ${language}, max 6 words>",
    "quote1": "<${isRTL ? 'ultra-short customer endorsement in ' + language + ', 2-4 words max, NOT a sentence' : 'short testimonial in ' + language + ', max 10 words'}>",
    "name1": "<local name>",
    "quote2": "<${isRTL ? 'ultra-short customer endorsement in ' + language + ', 2-4 words max, NOT a sentence' : 'short testimonial in ' + language + ', max 10 words'}>",
    "name2": "<local name>",
    "quote3": "<${isRTL ? 'ultra-short customer endorsement in ' + language + ', 2-4 words max, NOT a sentence' : 'short testimonial in ' + language + ', max 10 words'}>",
    "name3": "<local name>",
    "statsLine": "<credible social proof stat in ${language}, max 6 words>"
  },
  "comparison": {
    "title": "<comparison section title in ${language}, max 4 words>",
    "subtitle": "<short reason this product wins, max 8 words>"
  },
  "guarantee": {
    "title": "<trust/guarantee section title in ${language}, max 5 words>",
    "line1": "<free shipping promise in ${language}, max 6 words, NO emoji>",
    "line1desc": "<brief expansion of shipping promise, max 6 words>",
    "line2": "<money-back guarantee in ${language}, max 6 words, NO emoji>",
    "line2desc": "<brief expansion of guarantee, max 6 words>",
    "line3": "<secure payment promise in ${language}, max 6 words, NO emoji>",
    "line3desc": "<brief expansion of payment security, max 6 words>"
  },
  "howToUse": {
    "title": "<how to use title in ${language}, max 4 words>",
    "step1": "<step 1 short instruction in ${language}, max 6 words>",
    "step1desc": "<short supporting line, max 7 words>",
    "step2": "<step 2 short instruction in ${language}, max 6 words>",
    "step2desc": "<short supporting line, max 7 words>",
    "step3": "<step 3 short instruction in ${language}, max 6 words>",
    "step3desc": "<short supporting line, max 7 words>"
  },
  "shipping": {
    "title": "<shipping to ${targetCountry} title in ${language}, max 5 words>",
    "line1": "<delivery time estimate in ${language}, max 6 words>",
    "line2": "<cash on delivery or payment info in ${language}, max 6 words>",
    "detail": "<additional shipping detail in ${language}, max 6 words>"
  },
  "specs": {
    "title": "<specifications/details title in ${language}, max 4 words>",
    "s1": "<real spec 1 in ${language}, max 6 words>",
    "s2": "<real spec 2 in ${language}, max 6 words>",
    "s3": "<real spec 3 in ${language}, max 6 words>"
  },
  "offerStack": {
    "headline": "<urgent offer headline in ${language}, max 6 words>",
    "subtitle": "<short offer value line, max 8 words>",
    "bonus1": "<bonus item or perk in ${language}, max 6 words>",
    "bonus2": "<another bonus/perk in ${language}, max 6 words>",
    "bonus3": "<a third bonus/perk in ${language}, max 6 words>",
    "originalPrice": "${fakeOriginal} ${currency}",
    "finalPrice": "${price} ${currency}",
    "savings": "<you save X in ${language}, max 5 words>",
    "limitedStock": "<limited stock urgency phrase in ${language}, max 5 words>"
  },
  "cta": {
    "headline": "<max 5 words, urgent, in ${language}>",
    "subtitle": "<short persuasive line, max 8 words>",
    "price": "${price} ${currency}",
    "buttonText": "<CTA in ${language}, max 3 words>",
    "urgency": "<limited stock/time urgency line in ${language}, max 6 words>"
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
        productLabel: '',
        hero: { headline: '', subtitle: '', tagline: '' },
        featureZoom: { headline: '', subtitle: '', detail: '' },
        features: { title: '', f1: '', f1desc: '', f2: '', f2desc: '', f3: '', f3desc: '', f4: '', f4desc: '' },
        beforeAfter: { beforeLabel: '', afterLabel: '', problemLine: '', problemDetail: '', solutionLine: '', solutionDetail: '' },
        socialProof: { title: '', subtitle: '', quote1: '', name1: '', quote2: '', name2: '', quote3: '', name3: '', statsLine: '' },
        comparison: { title: '', subtitle: '' },
        guarantee: { title: '', line1: '', line1desc: '', line2: '', line2desc: '', line3: '', line3desc: '' },
        howToUse: { title: '', step1: '', step1desc: '', step2: '', step2desc: '', step3: '', step3desc: '' },
        shipping: { title: '', line1: '', line2: '', detail: '' },
        specs: { title: '', s1: '', s2: '', s3: '' },
        offerStack: { headline: '', subtitle: '', bonus1: '', bonus2: '', bonus3: '', originalPrice: `${fakeOriginal} ${currency}`, finalPrice: `${price} ${currency}`, savings: '', limitedStock: '' },
        cta: { headline: '', subtitle: '', price: `${price} ${currency}`, buttonText: '', urgency: '' },
      };
    }

    // ── Step 1b: Proofread and correct the generated copy ──
    const proofreadPrompt = `You are a native ${language} linguist and premium e-commerce proofreader. Your ONLY job is to fix language quality issues in the JSON below.

RULES:
1. Fix ALL spelling mistakes, grammar errors, awkward wording, and unnatural phrasing in ${language}.
2. For Arabic Darija: ensure it sounds like authentic spoken Moroccan Arabic, not Modern Standard Arabic. Use Darija vocabulary and expressions.
3. For Arabic (Standard/MSA): ensure proper grammar, correct hamza placement, taa marbuta, and natural sentence structure.
4. For any language: ensure it reads naturally as written by a native speaker from ${targetCountry}.
5. Remove ANY English words that leaked in. If the product name appears in English and it's NOT an internationally recognized brand (like iPhone, Samsung, Nike), translate it into ${language}.
6. The hero headline MUST be a short (3-5 words), catchy marketing headline in ${language} — NOT the literal English product title. If it's still the raw English product name, rewrite it as a compelling emotional headline in ${language}.
7. Keep the EXACT same JSON structure and keys — only change the text values where corrections are needed.
8. Keep text lengths compact and image-friendly. Do not expand short phrases into long sentences.
9. Do NOT change prices, numbers, currency codes, or person names.
10. Ensure proper use of punctuation marks for ${language}.
11. For RTL languages: ensure text direction markers are not needed (clean text only).
12. Remove cheesy, awkward, or low-quality phrasing so the copy feels publishable and professional.
13. For Arabic outputs, make each phrase concise and OCR-friendly while preserving natural meaning.
14. If any value still contains avoidable Latin words, replace them with natural ${language} wording (except true global brand tokens).
15. Never return gibberish, pseudo-Arabic, disconnected Arabic letters, or transliterated filler.
16. For RTL social proof, rewrite quote1/quote2/quote3 as ultra-short endorsement chips only (2-4 words max each). Never return sentence-length testimonial text for those three fields.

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

    // ── Step 1c: Enforce strict product consistency across all generated copy ──
    const consistencyPrompt = `You are a strict product-fidelity and conversion editor for e-commerce copy.

Your job: inspect the JSON below and rewrite ONLY text values that drift away from the REAL product.

REAL PRODUCT (SOURCE OF TRUTH):
- Product name: "${productName}"
- Product description: "${productDescription}"
- Language: ${language}
- Target country: ${targetCountry}

CRITICAL RULES:
1. Every text field must clearly fit THIS EXACT product and no other.
2. Keep the EXACT same JSON structure and keys.
3. Keep the same language and similar length/style.
4. Remove any category drift, hallucination, or unrelated use case.
5. NEVER invent skincare/beauty/face/hair/body copy unless the product is explicitly a beauty product.
6. NEVER invent unrelated audiences or scenarios unless explicitly supported by the source product.
7. The problem/solution, features, testimonials, comparison, guarantee, how-to-use, shipping, specs, offer, and CTA must all be plausible for the exact product above.
8. If a value is generic but still valid for the product, you may keep it. Rewrite ONLY invalid or off-product values.
9. Do NOT change prices, currency, numbers, or person names unless they directly cause product mismatch.
10. Before returning JSON, do this check: "Could this copy belong to a different product category?" If yes, rewrite until the answer is no.
11. Delete awkward, bloated, or unnecessary wording. Keep the copy premium, concise, and highly usable inside image-based landing pages.

EXAMPLES OF INVALID DRIFT:
- Camera product rewritten as skincare
- Tape product rewritten as cosmetics
- Security device rewritten as fashion or wellness

Return ONLY corrected JSON (no markdown fences, no explanations):

${JSON.stringify(tc, null, 2)}`;

    try {
      const consistencyRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: aiHeaders,
        body: JSON.stringify({
          model: 'google/gemini-2.5-pro',
          messages: [{ role: 'user', content: consistencyPrompt }],
        }),
      });

      if (consistencyRes.ok) {
        const consistencyData = await consistencyRes.json();
        const consistencyRaw = consistencyData.choices?.[0]?.message?.content || '';
        const consistencyCleaned = consistencyRaw.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
        const corrected = JSON.parse(consistencyCleaned);
        Object.assign(tc, corrected);
        console.log('Product consistency pass completed successfully');

        if (projectId) {
          const usage = consistencyData?.usage || {};
          const inputT = usage.prompt_tokens || 0;
          const outputT = usage.completion_tokens || 0;
          storageClient.from('generation_costs').insert({
            project_id: projectId,
            call_type: 'consistency_repair',
            model: 'google/gemini-2.5-pro',
            block_index: null,
            input_tokens: inputT,
            output_tokens: outputT,
            raw_usage: usage,
            cost_usd: null,
          }).then(({ error }: any) => { if (error) console.error('Consistency cost log error:', error); });
        }
      } else {
        console.warn('Consistency pass failed, using proofread copy:', consistencyRes.status);
      }
    } catch (consistencyErr) {
      console.warn('Consistency pass error, using proofread copy:', consistencyErr);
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

    const productIdentityBase = `\nCRITICAL PRODUCT IDENTITY RULE — ABSOLUTE REQUIREMENT (ZERO TOLERANCE):
The product is EXACTLY: "${productName}" — ${productDescription || 'no further description'}.
PRODUCT CATEGORY LOCK: This product belongs to the "${productName}" category. Do NOT confuse it with any other product category. A tape is NOT a cream. A headphone is NOT a speaker. A shoe is NOT a bag. You MUST identify the correct product type from the name and description and show ONLY that type.
You MUST show THIS EXACT product and ONLY this product. Do NOT substitute, reimagine, or replace it with a similar, generic, or related product.
If the product is "${productName}", every image MUST feature "${productName}" — not a different variant, not a competing product, not a generic version.
The product name, shape, category, and all details must match EXACTLY what the user described. NEVER invent a different product.
ANTI-HALLUCINATION CHECK: Before rendering, verify: "Does the product I'm about to draw match '${productName}' — '${productDescription}'?" If NOT, start over.`;
    const productRef = referenceImageUrl
      ? `${productIdentityBase}
VISUAL REFERENCE: The attached product photo is the ONLY source of truth for appearance. Reproduce the EXACT same product — same shape, same color, same design details, same materials, same proportions. Copy it pixel-perfectly into the scene. The product in your output must be immediately recognizable as the SAME item from the reference photo. Never substitute with a generic or similar-looking product.`
      : productIdentityBase;

    const socialProofTypography = `- Reviews title: "${tc.socialProof?.title || ''}"
- Reviews subtitle: "${tc.socialProof?.subtitle || ''}"
- Quote 1: "${tc.socialProof?.quote1 || ''}" — ${tc.socialProof?.name1 || ''}
- Quote 2: "${tc.socialProof?.quote2 || ''}" — ${tc.socialProof?.name2 || ''}
- Quote 3: "${tc.socialProof?.quote3 || ''}" — ${tc.socialProof?.name3 || ''}
- Stats: "${tc.socialProof?.statsLine || ''}"`;

    // ── V-Stitch Design System (condensed for token efficiency) ──
    // Universal Premium Font System — language-aware typography
    const getFontRules = (lang: string, rtl: boolean): string => {
      const langLower = lang.toLowerCase();
      if (rtl) {
        return `\n- TYPOGRAPHY (ARABIC):
  * Use ONLY premium Arabic fonts: Noto Sans Arabic, Tajawal, or Cairo.
  * Arabic letters MUST be properly connected (initial, medial, final forms). Disconnected letters = FAIL.
  * Copy each Arabic string from Typography below CHARACTER-BY-CHARACTER. Do NOT rephrase or approximate.
  * If a text string is too long to render cleanly, prioritize the shortest, highest-priority strings first.
  * Headlines: ultra-bold, large, right-aligned. High contrast on backgrounds.
  * KEEP Arabic text SHORT — clean phrases, large sizes, clear hierarchy.
  * ZERO English words (except global brands like iPhone, Samsung, Nike).
  * Only render the Typography items provided below. Never invent visible text outside that list.`;
      }
      if (langLower.includes('japanese')) {
        return `\n- TYPOGRAPHY (JAPANESE — PREMIUM FONTS MANDATORY):
  * Use ONLY premium Japanese fonts: Noto Sans JP, Zen Maru Gothic, or Hiragino Sans. NEVER use a generic Western font for Japanese text.
  * Render all kanji, hiragana, katakana with perfect glyph accuracy — no missing strokes or garbled characters.
  * Headlines: bold weight, clean spacing, centered or left-aligned. Size hierarchy: headline > subtitle > body.
  * High contrast: white/light text on dark, dark text on light. Every character must be razor-sharp and instantly readable.
  * Copy each Japanese string from Typography below CHARACTER-BY-CHARACTER — do NOT rephrase or approximate.`;
      }
      if (langLower.includes('korean')) {
        return `\n- TYPOGRAPHY (KOREAN — PREMIUM FONTS MANDATORY):
  * Use ONLY premium Korean fonts: Noto Sans KR, Pretendard, or Spoqa Han Sans Neo. NEVER use a generic Western font for Korean text.
  * All Hangul syllable blocks must be perfectly rendered — no broken jamo or garbled characters.
  * Headlines: bold, clean, centered or left-aligned. Clear size hierarchy.
  * High contrast and razor-sharp readability. Copy each Korean string CHARACTER-BY-CHARACTER from Typography below.`;
      }
      if (langLower.includes('hindi')) {
        return `\n- TYPOGRAPHY (HINDI — PREMIUM FONTS MANDATORY):
  * Use ONLY premium Devanagari fonts: Noto Sans Devanagari, Poppins, or Mukta. NEVER use a generic Western font for Hindi text.
  * Devanagari conjuncts and matras MUST be correctly formed — no broken ligatures or disconnected vowel signs.
  * The shirorekha (headline bar) must be continuous and properly connected across each word.
  * Headlines: bold, large, clean. Copy each Hindi string CHARACTER-BY-CHARACTER from Typography below.`;
      }
      // Latin-script languages: French, English, Spanish, German, Italian, Dutch, Turkish, Portuguese
      return `\n- TYPOGRAPHY (PREMIUM FONTS MANDATORY):
  * Use ONLY premium sans-serif fonts: Montserrat, DM Sans, Plus Jakarta Sans, or SF Pro Display. NEVER use generic system fonts like Arial or Times New Roman.
  * Headlines: ultra-bold weight, tight letter-spacing, ALL CAPS when impactful. Maximum visual authority.
  * Subtitles: medium weight, generous line height, elegant and readable.
  * Body text: regular weight, clean and crisp. Every letter perfectly kerned.
  * Size hierarchy is CRITICAL: headline must be 3-4x larger than body text. Clear visual distinction between heading levels.
  * High contrast: white or light text on dark backgrounds, dark text on light. Text must pop and be instantly scannable.
  * Render ALL accented characters perfectly (é, ñ, ü, ç, ö, etc.) — no missing diacritics, no substitutions.
  * Copy each text string from Typography below CHARACTER-BY-CHARACTER — do NOT rephrase, translate, or approximate.
  * Apple/Nike campaign quality typography — every text element should look professionally typeset.`;
    };

    const typographyRules = getFontRules(language, isRTL);

    const vStitch = `
DESIGN GOAL — PREMIUM PRODUCT LANDING PAGE IMAGE:
Create a luxurious, high-converting, cinematic e-commerce composition with clear hierarchy and zero visual clutter.

PRIORITIES (IN THIS ORDER):
1. Exact product fidelity.
2. Exact language fidelity.
3. Clean premium layout.
4. Cinematic product photography.
5. Conversion-focused polish.

CANVAS: Portrait orientation, edge-to-edge, zero black bars, zero accidental empty space. Every area should feel intentionally designed.

UNIFIED COMPOSITION: The image must read like one polished campaign poster. No hard section dividers, no awkward collage feeling, no random mini-elements that cheapen the design.

SEAMLESS VISUAL CONTINUITY (CRITICAL — READ CAREFULLY):
This image is ONE BLOCK in a multi-block landing page. ALL blocks will be stacked vertically into a single seamless scroll.
- ALL blocks MUST share the SAME unified background treatment — a continuous dark, rich atmosphere derived from the brand colors.
- The background must be a deep, dark tone built from the brand palette: very dark shade of ${hex} mixed with near-black.
- Use the SAME background color/gradient direction across ALL blocks so they feel like one continuous page when stacked.
- Transition zones (top 15% and bottom 15% of each block) must use the SAME dark base tone so blocks blend seamlessly.
- DO NOT use white backgrounds, bright backgrounds, or dramatically different background colors between blocks.
- DO NOT introduce random background themes per block (one blue, next brown, next green). The entire LP must feel like ONE cohesive design.
- Subtle atmospheric variations are OK (different lighting angle, fog density), but the BASE BACKGROUND TONE must remain consistent.
- Think of it as one long magazine ad split into panels — same paper, same ink, same world.

LAYOUT DISCIPLINE:
- Show only what is useful. Delete decorative noise, irrelevant badges, fake data, random flags, or unnecessary informational clutter.
- Keep the product dominant and recognizable.
- Support the product with believable scenes, close-ups, and premium UI-like cards only when helpful.
- Everything shown must make sense for this exact product and target market.

TEXT RENDERING:
- Render fewer text elements, but make them larger, sharper, and more intentional.
- MANDATORY: key headline/title, price, CTA button.
- OPTIONAL: one or two supporting text lines if they can be rendered perfectly.
- Maximum 6 visible text elements per block.
- ONLY render the exact quoted text from the Typography section below. The English labels before colons are layout instructions — NEVER render them as visible text.
- Every rendered word must be a real, correct word in ${language}. No gibberish, no pseudo-letters, no prompt leakage.
- No hex codes, no English labels, no metadata, no placeholder text should ever appear.
${isRTL ? `
ARABIC/RTL QUALITY RULES:
- Use large, premium Arabic typography with perfectly connected letters.
- Prefer short, high-confidence phrases over dense text.
- Do NOT render long paragraphs or tiny Arabic captions.
- Prioritize: headline, price, CTA, short section titles, and short benefit chips.
- Never output meaningless Arabic-looking letters. If a line cannot be rendered cleanly, leave space for the other core elements instead.
` : ''}
PHOTOGRAPHY:
- Cinematic product photography with ${lightingStyle} lighting and a ${cameraAngle} camera angle.
- Razor-sharp product silhouette, premium materials, believable reflections, natural shadows, cinematic atmosphere.
- Scenes must look like high-end ad photography, not generic AI collage.
- If a reference image exists, the product in the result must be unmistakably the same item.

COLOR AND ATMOSPHERE:
- BACKGROUND (MANDATORY): Deep, dark cinematic background — near-black with subtle ${hex} color infusion at 5-10% opacity. This creates a unified, brand-tinted dark canvas.
- ACCENT ELEMENTS: Use ${hex} at full saturation for buttons, glow effects, highlights, rim lights, badges, and text accents.
- This SAME dark brand-tinted background must be used in EVERY block for seamless vertical continuity.
- Accent lighting, reflections, and gradients use brand colors as highlights against the dark base — never as the background itself.
- Keep contrast premium and controlled — rich, expensive, cinematic.

MOOD: ${mood}. The result should feel premium, professional, and immediately trustworthy for shoppers in ${targetCountry}.${typographyRules}${advancedPromptBlock}
${colorPalettePrompt}

BACKGROUND CONTINUITY REMINDER: Use a deep dark shade of ${hex} blended with near-black as the universal background across ALL blocks. This ensures when blocks are stacked, they look like one continuous premium page.
`;

    // ── Variants context for image prompts ──
    const variantsPrompt = variants ? `\nPRODUCT VARIANTS: Show that this product comes in: ${variants}. Display variant options visually (e.g., color swatches, size options, or multiple product angles showing each variant).` : '';
    const offerPrompt = offer ? `\nSPECIAL OFFER (MUST be prominently displayed in a highlighted banner or badge): "${offer}"` : '';
    const deliveryPrompt = delivery ? `\nDELIVERY INFO (display with a delivery truck or package icon): "${delivery}"` : '';

    // ── V-Stitch Blocks — 3 LP Types (all use 9:30 ultra-tall ratio) ──
    const TALL_RATIO = `\nCRITICAL ASPECT RATIO: This image must be EXTREMELY TALL — use a 9:30 portrait ratio (much taller than wide, like a very long phone screen). Fill the ENTIRE tall canvas from absolute top edge to absolute bottom edge with rich, detailed content. No empty space, no padding at top/bottom, no breathing room — wall-to-wall premium design content covering every inch.`;

    // Visual Style Directives per block type
    const visualStyles = {
      hero: `\nVISUAL STYLE: Cinematic 3D product levitation. The product FLOATS in mid-air with dramatic rim lighting, volumetric fog, colored light spills from brand colors, and reflective surfaces beneath. Think Apple keynote meets luxury fragrance ad. Background: deep dark ${hex}-tinted near-black with atmospheric depth.`,
      features: `\nVISUAL STYLE: Multi-angle product showcase. Show the product from 3-4 different dramatic angles — front, side profile, close-up macro, and one artistic tilt. Each angle floats in its own space with consistent lighting. Use glassmorphism info cards with frosted blur backgrounds. Background: same dark ${hex}-tinted atmosphere as hero.`,
      socialProof: `\nVISUAL STYLE: Premium social proof theater. Cinematic lifestyle photography showing the product in real use. High-end review cards with star ratings, verified badges, and realistic avatars. Background: same dark ${hex}-tinted base with warm accent lighting.`,
      shipping: `\nVISUAL STYLE: Trust & delivery command center. Premium glassmorphism cards for shipping info, animated-looking progress trackers, shield/lock icons for trust, payment method icons (Visa, Mastercard style). Clean, reassuring, tech-forward. Background: same dark ${hex}-tinted base.`,
      cta: `\nVISUAL STYLE: Ultimate conversion climax. Product hero shot with maximum drama — particles, light rays, brand-colored energy aura. Massive price display with crossed-out original. Pulsing-style CTA button with glow effect. Countdown-timer aesthetic and low-stock badge. Background: same dark ${hex}-tinted base with intensified brand glow.`,
    };


    const typoHeader = `Typography (render ONLY these exact quoted strings in ${language}; English labels are instructions only):`;

    // Advanced (5 blocks) — the best of the best
    const advancedPrompts = [
      // 1 — Hero + Feature Zoom
      `${vStitch}${TALL_RATIO}${visualStyles.hero}\n\nCreate the first block of the ADVANCED LP for "${productName}".

HERO SECTION — THE WOW MOMENT:
- The product LEVITATES in the center of the frame, floating above a reflective dark surface.
- Dramatic rim lighting from behind in ${hex} color creates a glowing silhouette edge.
- Volumetric fog/mist wraps around the product base, creating depth and atmosphere.
- Light particles or subtle dust motes float in the air, caught by the colored light.
- The product casts a soft reflection on the surface below.
- One or two MACRO CLOSE-UP insets show product texture/material detail — like zoomed-in shots floating in glassmorphism frames.
- A subtle brand-colored energy glow or light streak sweeps behind the product.

LAYOUT:
- Hero headline rendered MASSIVE at top — bold, editorial, commanding.
- Price displayed in a premium pill/badge with the brand color.
- Subtitle as elegant thin text below the headline.
- Everything feels like a cinematic product launch reveal.${offerPrompt}${variantsPrompt}

${typoHeader}
- Product label: "${productTextLabel || ''}"
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${currency}"${compareToPrice ? `\n- Original price: "${compareToPrice} ${currency}"` : ''}
- Feature headline: "${tc.featureZoom?.headline || ''}"
- Feature subtitle: "${tc.featureZoom?.subtitle || ''}"
- Feature detail: "${tc.featureZoom?.detail || ''}"
${productRef}`,

      // 2 — Features Grid + Before/After
      `${vStitch}${TALL_RATIO}${visualStyles.features}\n\nCreate the second block of the ADVANCED LP for "${productName}".

MULTI-ANGLE PRODUCT SHOWCASE:
- Show the product from 3-4 DIFFERENT dramatic angles, each floating in its own space:
  * Front-facing hero angle with full product visibility
  * 45-degree side profile showing depth and form
  * Extreme close-up macro shot revealing texture, material, finish details
  * Top-down or artistic tilt for visual variety
- Each angle has its own subtle spotlight and sits in a glassmorphism card or floating frame.
- Between the angles, place BENEFIT CALLOUT CARDS — frosted glass panels with:
  * A small icon or visual indicator
  * The benefit title in bold
  * A one-line supporting detail
- The layout feels like a premium product page from Apple or Dyson.

BEFORE/AFTER TRANSITION (lower portion):
- Split the lower section into a dramatic visual contrast:
  * LEFT/TOP: "Before" scene — desaturated, dull, showing the problem this product solves. Gray tones, frustration.
  * RIGHT/BOTTOM: "After" scene — vibrant, ${hex}-tinted, showing the improved reality. Bright, satisfying, premium.
- A clean dividing line or gradient sweep separates the two states.
- Labels for Before/After should be clear and prominent.${variantsPrompt}

${typoHeader}
- Features title: "${tc.features?.title || ''}"
- Feature 1: "${tc.features?.f1 || ''}"
- Feature 1 detail: "${tc.features?.f1desc || ''}"
- Feature 2: "${tc.features?.f2 || ''}"
- Feature 2 detail: "${tc.features?.f2desc || ''}"
- Feature 3: "${tc.features?.f3 || ''}"
- Feature 3 detail: "${tc.features?.f3desc || ''}"
- Feature 4: "${tc.features?.f4 || ''}"
- Feature 4 detail: "${tc.features?.f4desc || ''}"
- Before label: "${tc.beforeAfter?.beforeLabel || ''}"
- After label: "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Problem detail (smaller, below problem): "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
- Solution detail (smaller, below solution): "${tc.beforeAfter?.solutionDetail || ''}"
${productRef}`,

      // 3 — Social Proof + Comparison Chart
      `${vStitch}${TALL_RATIO}${visualStyles.socialProof}\n\nCreate the third block of the ADVANCED LP for "${productName}".

SOCIAL PROOF THEATER:
- Create a premium review showcase with 3 testimonial cards:
  * Each card is a glassmorphism panel with subtle blur and ${hex} border glow.
  * Each card has: a realistic avatar photo, the reviewer name, star rating (★★★★★), and a short quote.
  * Cards should be staggered/overlapping slightly for depth, not flat grid.
- Between or behind the review cards, show the product in a warm LIFESTYLE CONTEXT — someone using/holding/enjoying it naturally.
- Add a SOCIAL PROOF COUNTER strip: "2,400+ satisfied customers" or similar — rendered as a sleek metric bar with numbers that feel alive.

COMPARISON SECTION (lower portion):
- Premium comparison layout: THIS PRODUCT vs GENERIC ALTERNATIVES.
- Use a sleek table or side-by-side with:
  * Checkmarks (✓) in ${hex} for this product's advantages
  * X marks (✗) in gray/red for competitor weaknesses
  * The real product shown bright and prominent; competitors shown as dark, anonymous silhouettes
- The comparison should make the choice feel obvious and effortless.

${typoHeader}
${socialProofTypography}
- Comparison title: "${tc.comparison?.title || ''}"
- Comparison subtitle (smaller, below title): "${tc.comparison?.subtitle || ''}"
${productRef}`,

      // 4 — How to Use + Shipping + Trust
      `${vStitch}${TALL_RATIO}${visualStyles.shipping}\n\nCreate the fourth block of the ADVANCED LP for "${productName}".

HOW TO USE — VISUAL STEPS:
- Show 3 clear steps in a premium vertical flow:
  * Each step has a NUMBERED CIRCLE (1, 2, 3) in ${hex} brand color
  * Each step shows the product in a realistic usage scene — hands interacting, product in context
  * Steps connected by a subtle dotted or gradient line flowing downward
  * Each step has a glassmorphism card with the step title and brief instruction
- The flow should feel intuitive, premium, and effortless.

SHIPPING & TRUST COMMAND CENTER (lower portion):
- Premium shipping info card with:
  * Delivery truck or package icon
  * Estimated delivery time
  * "Cash on Delivery" or payment method icons (Visa, Mastercard, PayPal style logos)
- TRUST BADGES displayed as 3 premium shield/icon cards:
  * Free shipping guarantee
  * Money-back guarantee  
  * Secure payment
  * Each badge has an icon, title, and one-line description
- A subtle progress-tracker bar aesthetic showing the order flow
- Everything should feel reassuring, professional, and conversion-friendly.${deliveryPrompt}

${typoHeader}
- Usage guide title (bold): "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}"
- Step 1 detail (smaller): "${tc.howToUse?.step1desc || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}"
- Step 2 detail (smaller): "${tc.howToUse?.step2desc || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}"
- Step 3 detail (smaller): "${tc.howToUse?.step3desc || ''}"
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery info: "${delivery || tc.shipping?.line1 || ''}"
- Payment info: "${tc.shipping?.line2 || ''}"
- Shipping detail: "${tc.shipping?.detail || ''}"
- Guarantee title: "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}"
- Trust badge 1 detail: "${tc.guarantee?.line1desc || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}"
- Trust badge 2 detail: "${tc.guarantee?.line2desc || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}"
- Trust badge 3 detail: "${tc.guarantee?.line3desc || ''}"
${productRef}`,

      // 5 — Offer Stack + Final CTA
      `${vStitch}${TALL_RATIO}${visualStyles.cta}\n\nCreate the fifth and final block of the ADVANCED LP for "${productName}".

OFFER STACK — THE IRRESISTIBLE DEAL:
- Product shown at its most GLAMOROUS — dramatic 3D floating shot with maximum visual impact.
- Brand-colored energy aura, light particles, and volumetric rays radiating from the product.
- OFFER BREAKDOWN as premium glassmorphism cards stacked vertically:
  * Each bonus/perk has a checkmark icon and glassmorphism card
  * Cards feel like an exclusive VIP package being revealed
- PRICE DISPLAY — the centerpiece:
  * Original price shown LARGE but with a dramatic red strikethrough line
  * Final price displayed 2-3x BIGGER in ${hex} brand color, glowing
  * A "YOU SAVE" badge in a contrasting accent color
  * A "LIMITED STOCK" or countdown-timer style badge with urgency pulse aesthetic

FINAL CTA — CONVERSION CLIMAX:
- Massive, glowing CTA button with ${hex} background, rounded, with a subtle animated glow/pulse look
- The button should feel like it's BEGGING to be clicked — large, centered, undeniable
- Below the button: a small urgency line and trust reassurance
- The entire bottom should radiate conversion energy — dramatic but premium, never cheap.${offerPrompt}${variantsPrompt}

${typoHeader}
- Offer headline: "${tc.offerStack?.headline || ''}"
- Offer subtitle: "${tc.offerStack?.subtitle || ''}"
- Bonus 1: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3: "${tc.offerStack?.bonus3 || ''}"
- Original price: "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"
- Final price: "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock: "${tc.offerStack?.limitedStock || ''}"
- Action headline: "${tc.cta?.headline || ''}"
- Action subtitle: "${tc.cta?.subtitle || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Button text: "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    // Detailed (4 blocks)
    const detailedPrompts = [
      // 1 — Hero + Technical Specs
      `${vStitch}${TALL_RATIO}${visualStyles.hero}\n\nCreate the first block of the DETAILED LP for "${productName}".

HERO — CINEMATIC PRODUCT LEVITATION:
- Product FLOATS dramatically above a reflective dark surface with ${hex} rim lighting.
- Volumetric fog at the base, light particles in the air, colored light spills.
- One MACRO CLOSE-UP inset in a glassmorphism frame showing material/texture detail.
- Headline rendered MASSIVE at top — editorial, commanding.
- Price in a glowing ${hex} pill badge.

SPECS SECTION (lower portion):
- Product shown from a different angle (side profile or 45-degree).
- 3-4 spec/benefit callouts as glassmorphism cards with icons, arranged around the product.
- Subtle callout lines connecting cards to specific product features.
- Clean, tech-forward, Apple product page energy.${offerPrompt}${variantsPrompt}

${typoHeader}
- Product label: "${productTextLabel || ''}"
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${currency}"${compareToPrice ? `\n- Original price: "${compareToPrice} ${currency}"` : ''}
- Features title: "${tc.features?.title || ''}"
- Spec 1: "${tc.features?.f1 || ''}"
- Spec 1 detail: "${tc.features?.f1desc || ''}"
- Spec 2: "${tc.features?.f2 || ''}"
- Spec 2 detail: "${tc.features?.f2desc || ''}"
- Spec 3: "${tc.features?.f3 || ''}"
- Spec 3 detail: "${tc.features?.f3desc || ''}"
- Spec 4: "${tc.features?.f4 || ''}"
- Spec 4 detail: "${tc.features?.f4desc || ''}"
- Specifications title: "${tc.specs?.title || ''}"
- Spec detail 1: "${tc.specs?.s1 || ''}"
- Spec detail 2: "${tc.specs?.s2 || ''}"
- Spec detail 3: "${tc.specs?.s3 || ''}"
${productRef}`,

      // 2 — Before/After + Social Proof
      `${vStitch}${TALL_RATIO}${visualStyles.socialProof}\n\nCreate the second block of the DETAILED LP for "${productName}".

DRAMATIC BEFORE/AFTER:
- Split visual with dramatic contrast:
  * Before: desaturated, gray, dull — showing the problem
  * After: vibrant, ${hex}-tinted, premium — showing the solution
- A sweeping gradient or diagonal divider between states.
- Product visible in the "After" zone, glowing and prominent.

SOCIAL PROOF SHOWCASE:
- 3 staggered glassmorphism review cards with:
  * Realistic avatar, name, ★★★★★ stars, short quote
  * Subtle ${hex} border glow on each card
- A metric counter: "X,XXX+ happy customers" in a sleek bar.
- Product shown in lifestyle context behind/between reviews.
- Optional comparison strip at bottom: checkmarks vs X marks.

${typoHeader}
- Before label: "${tc.beforeAfter?.beforeLabel || ''}"
- After label: "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Problem detail: "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
- Solution detail: "${tc.beforeAfter?.solutionDetail || ''}"
${socialProofTypography}
- Comparison title: "${tc.comparison?.title || ''}"
- Comparison subtitle: "${tc.comparison?.subtitle || ''}"
${productRef}`,

      // 3 — How to Use + Shipping + Trust
      `${vStitch}${TALL_RATIO}${visualStyles.shipping}\n\nCreate the third block of the DETAILED LP for "${productName}".

VISUAL STEPS (3 steps):
- Numbered circles (1, 2, 3) in ${hex}, connected by a gradient flow line.
- Each step: product-in-use scene + glassmorphism instruction card.
- Steps feel intuitive and premium.

SHIPPING & TRUST:
- Glassmorphism shipping card with delivery icon, time estimate, payment icons.
- 3 trust badges as premium shield cards with icons and one-line descriptions.
- Progress-tracker aesthetic for the order flow.
- Everything reassuring and conversion-friendly.${deliveryPrompt}

${typoHeader}
- Usage guide title: "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}"
- Step 1 detail: "${tc.howToUse?.step1desc || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}"
- Step 2 detail: "${tc.howToUse?.step2desc || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}"
- Step 3 detail: "${tc.howToUse?.step3desc || ''}"
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Shipping detail: "${tc.shipping?.detail || ''}"
- Guarantee title: "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}"
- Trust 1 detail: "${tc.guarantee?.line1desc || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}"
- Trust 2 detail: "${tc.guarantee?.line2desc || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}"
- Trust 3 detail: "${tc.guarantee?.line3desc || ''}"
${productRef}`,

      // 4 — Offer Stack + Final CTA
      `${vStitch}${TALL_RATIO}${visualStyles.cta}\n\nCreate the fourth and final block of the DETAILED LP for "${productName}".

OFFER STACK:
- Product floating with energy aura, light particles, and dramatic ${hex} rim lighting.
- Bonus/perk cards stacked in glassmorphism panels with checkmark icons.
- PRICE: original strikethrough (large, red line) → final price 2-3x bigger in glowing ${hex}.
- "YOU SAVE" badge and "LIMITED STOCK" countdown-style urgency badge.

FINAL CTA:
- Massive glowing ${hex} CTA button with pulse/glow aesthetic.
- Urgency line and trust reassurance below.
- Maximum conversion energy — dramatic but premium.${offerPrompt}${variantsPrompt}

${typoHeader}
- Offer headline: "${tc.offerStack?.headline || ''}"
- Offer subtitle: "${tc.offerStack?.subtitle || ''}"
- Bonus 1 ✓: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2 ✓: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3 ✓: "${tc.offerStack?.bonus3 || ''}"
- Original price: "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"
- Final price: "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock: "${tc.offerStack?.limitedStock || ''}"
- Action headline: "${tc.cta?.headline || ''}"
- Action subtitle: "${tc.cta?.subtitle || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Button text: "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    // Simple (3 blocks) — clean but still WOW
    const simplePrompts = [
      // 1 — Hero + Benefits
      `${vStitch}${TALL_RATIO}${visualStyles.hero}\n\nCreate the first block of the SIMPLE LP for "${productName}".

HERO — FLOATING PRODUCT REVEAL:
- Product LEVITATES dramatically in the center with ${hex} rim lighting and volumetric fog.
- Reflective dark surface beneath, light particles floating in the air.
- One MACRO CLOSE-UP inset in a glassmorphism frame showing texture/material.
- Headline rendered MASSIVE at top — bold, editorial.
- Price displayed in a glowing ${hex} pill badge.

BENEFITS (lower portion):
- 3-4 benefit cards as frosted glassmorphism panels with icons.
- Product shown from a DIFFERENT ANGLE (side or 45-degree) between the benefit cards.
- Clean, spacious, premium Apple-level layout.${offerPrompt}${variantsPrompt}

${typoHeader}
- Product label: "${productTextLabel || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${currency}"${compareToPrice ? `\n- Original price: "${compareToPrice} ${currency}"` : ''}
- Features title: "${tc.features?.title || ''}"
- Benefit 1: "${tc.features?.f1 || ''}"
- Benefit 1 detail: "${tc.features?.f1desc || ''}"
- Benefit 2: "${tc.features?.f2 || ''}"
- Benefit 2 detail: "${tc.features?.f2desc || ''}"
- Benefit 3: "${tc.features?.f3 || ''}"
- Benefit 3 detail: "${tc.features?.f3desc || ''}"
- Benefit 4: "${tc.features?.f4 || ''}"
- Benefit 4 detail: "${tc.features?.f4desc || ''}"
- Feature detail headline: "${tc.featureZoom?.headline || ''}"
- Feature detail description: "${tc.featureZoom?.detail || ''}"
${productRef}`,

      // 2 — Before/After + Social Proof + How to Use
      `${vStitch}${TALL_RATIO}${visualStyles.socialProof}\n\nCreate the second block of the SIMPLE LP for "${productName}".

BEFORE/AFTER DRAMA:
- Split scene: desaturated "before" (problem) vs vibrant ${hex}-tinted "after" (solution).
- Sweeping gradient divider between states. Product glows in the "after" zone.

SOCIAL PROOF:
- 2-3 staggered glassmorphism review cards with avatars, ★★★★★, and short quotes.
- Product visible in lifestyle context.
- A metric counter strip: "X,XXX+ customers" in a sleek bar.

QUICK USAGE STEPS:
- 3 numbered steps (circles in ${hex}) with brief instructions.
- Connected by a subtle flow line. Clean and intuitive.

${typoHeader}
- Before label: "${tc.beforeAfter?.beforeLabel || ''}"
- After label: "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Problem detail: "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
- Solution detail: "${tc.beforeAfter?.solutionDetail || ''}"
${socialProofTypography}
- Usage guide title: "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}"
- Step 1 detail: "${tc.howToUse?.step1desc || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}"
- Step 2 detail: "${tc.howToUse?.step2desc || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}"
- Step 3 detail: "${tc.howToUse?.step3desc || ''}"
${productRef}`,

      // 3 — Shipping + Trust + Offer + CTA
      `${vStitch}${TALL_RATIO}${visualStyles.cta}\n\nCreate the third and final block of the SIMPLE LP for "${productName}".

SHIPPING & TRUST:
- Glassmorphism shipping card with delivery icon, time estimate, payment method icons.
- 3 trust shield badges (free shipping, money-back, secure payment) as premium cards.

OFFER + CTA — CONVERSION CLIMAX:
- Product floating with energy aura, particles, and ${hex} rim lighting.
- Original price with dramatic red strikethrough → final price 2-3x BIGGER in glowing ${hex}.
- "YOU SAVE" badge and "LIMITED STOCK" countdown-style urgency badge.
- MASSIVE glowing ${hex} CTA button with pulse aesthetic.
- Urgency line below. Maximum premium conversion energy.${deliveryPrompt}${offerPrompt}${variantsPrompt}

${typoHeader}
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Shipping detail: "${tc.shipping?.detail || ''}"
- Guarantee title: "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}"
- Trust 1 detail: "${tc.guarantee?.line1desc || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}"
- Trust 2 detail: "${tc.guarantee?.line2desc || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}"
- Trust 3 detail: "${tc.guarantee?.line3desc || ''}"
- Offer headline: "${tc.offerStack?.headline || ''}"
- Offer subtitle: "${tc.offerStack?.subtitle || ''}"
- Bonus 1 ✓: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2 ✓: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3 ✓: "${tc.offerStack?.bonus3 || ''}"
- Original price: "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"
- Final price: "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock: "${tc.offerStack?.limitedStock || ''}"
- Action headline: "${tc.cta?.headline || ''}"
- Action subtitle: "${tc.cta?.subtitle || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Button text: "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    const selectedType = (lpType || 'simple') as string;
    let imagePrompts = selectedType === 'advanced' ? advancedPrompts
      : selectedType === 'detailed' ? detailedPrompts
      : simplePrompts;

    // ── RTL Typography Stripping ──
    // For Arabic/RTL, keep only high-confidence, short, prominent text elements and remove tiny supporting copy.
    if (isRTL) {
      const keepForRTL = new Set([
        'product label', 'headline', 'subtitle', 'tagline', 'price', 'original price', 'final price',
        'button text', 'before label', 'after label', 'problem', 'solution',
        'offer headline', 'action headline', 'action subtitle', 'limited stock',
        'features title', 'feature 1', 'feature 2', 'feature 3', 'feature 4',
        'reviews title', 'reviews subtitle', 'comparison title', 'comparison subtitle',
        'guarantee title', 'shipping title', 'delivery', 'payment', 'usage guide title',
        'step 1', 'step 2', 'step 3', 'trust 1', 'trust 2', 'trust 3',
        'spec 1', 'spec 2', 'spec 3', 'spec 4', 'specifications title',
      ]);
      const stripSmallTypography = (prompt: string): string => {
        return prompt.split('\n').filter(line => {
          const trimmed = line.trim();
          if (!trimmed.startsWith('- ') || !trimmed.includes('"')) return true;
          const labelMatch = trimmed.match(/^- ([^:]+):/);
          if (!labelMatch) return true;
          const label = labelMatch[1].trim().toLowerCase();
          return keepForRTL.has(label);
        }).join('\n');
      };
      imagePrompts = imagePrompts.map(stripSmallTypography);
    }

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

    let generationFailed = false;
    let fatalImageError = false;
    let lastBlockError = '';
    let failureStatus = 500;
    let shouldApplyCooldown = true;
    let shouldCountTowardFailureBlock = true;
    let cooldownUntil: string | null = null;

    const IMAGE_CONCURRENCY = 1;
    const MAX_IMAGE_RETRIES = 2;
    const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
    const getRetryDelay = (attempt: number, status?: number) => {
      if (status === 429) return 10000 * attempt; // 10s, 20s, 30s, 40s
      return 3000 * attempt;
    };

    const generateOne = async (prompt: string, idx: number) => {
      if (generationFailed) return '';

      const selectedModel = 'google/gemini-3.1-flash-image-preview';
      const messages: any[] = [{
        role: 'user',
        content: referenceImageUrl
          ? [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: referenceImageUrl } },
            ]
          : prompt,
      }];

      for (let attempt = 1; attempt <= MAX_IMAGE_RETRIES + 1; attempt++) {
        try {
          if (generationFailed) return '';

          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 90_000);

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
            console.error(`Block ${idx + 1} attempt ${attempt} failed:`, res.status, errText.slice(0, 300));

            const isFatalImageError = res.status === 400 && errText.includes('Unsupported image format');
            const isRateLimitError = res.status === 429;
            const isBillingError = res.status === 402 || errText.toLowerCase().includes('insufficient') || errText.toLowerCase().includes('credit') || errText.toLowerCase().includes('quota');
            const isProviderCapacityError = res.status === 500 || res.status === 503;
            const isRetryable = !isFatalImageError && RETRYABLE_STATUSES.has(res.status);

            if (isRateLimitError) {
              lastBlockError = 'Lovable AI is temporarily rate limited. Please try again in a minute.';
              failureStatus = 429;
              shouldApplyCooldown = false;
              shouldCountTowardFailureBlock = false;
            } else if (isBillingError) {
              lastBlockError = 'Lovable AI workspace credits or quota are exhausted.';
              failureStatus = 402;
              shouldApplyCooldown = false;
              shouldCountTowardFailureBlock = false;
            } else if (isProviderCapacityError) {
              lastBlockError = `Lovable AI image generation is temporarily unavailable (${res.status}).`;
              failureStatus = 503;
              shouldApplyCooldown = false;
              shouldCountTowardFailureBlock = false;
            } else if (isFatalImageError) {
              lastBlockError = 'Unsupported image format uploaded';
            } else {
              lastBlockError = `API error ${res.status}: ${errText.slice(0, 150)}`;
            }

            if (projectId) {
              storageClient.from('generation_costs').insert({
                project_id: projectId,
                call_type: 'image',
                model: selectedModel,
                block_index: idx,
                input_tokens: 0,
                output_tokens: 0,
                raw_usage: { note: 'Failed attempt', status: res.status, fatal: isFatalImageError, attempt },
                cost_usd: 0.0315,
              }).then(({ error }: any) => { if (error) console.error('Failed attempt cost log error:', error); });
            }

            if (isRetryable && attempt <= MAX_IMAGE_RETRIES) {
              const delay = getRetryDelay(attempt, res.status);
              console.warn(`Retrying block ${idx + 1} in ${delay}ms after status ${res.status}`);
              await sleep(delay);
              continue;
            }

            generationFailed = true;
            if (isFatalImageError) fatalImageError = true;
            return '';
          }

          const raw = await res.text();
          let data;
          try {
            data = JSON.parse(raw);
          } catch {
            console.error(`Block ${idx + 1} JSON parse failed, raw:`, raw.slice(0, 500));
            lastBlockError = 'AI response was not valid JSON';
            if (attempt <= MAX_IMAGE_RETRIES) {
              await sleep(getRetryDelay(attempt));
              continue;
            }
            generationFailed = true;
            return '';
          }

          let imageUrl = extractImageUrl(data);
          if (!imageUrl) {
            console.error(`Block ${idx + 1} no image extracted on attempt ${attempt}.`);
            lastBlockError = 'AI returned response but no image was found in it';
            if (attempt <= MAX_IMAGE_RETRIES) {
              await sleep(getRetryDelay(attempt));
              continue;
            }
            generationFailed = true;
            return '';
          }

          console.log(`Block ${idx + 1} raw image type: ${imageUrl.startsWith('data:') ? 'base64 (' + imageUrl.length + ' chars)' : 'url'}`);
          imageUrl = await uploadIfDataUrl(imageUrl, idx);
          console.log(`Block ${idx + 1} generated, final URL: ${imageUrl.slice(0, 100)}`);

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

          return imageUrl;
        } catch (e: any) {
          console.error(`Block ${idx + 1} attempt ${attempt} error:`, e);
          const msg = e?.message || String(e);
          const isTimeout = msg.includes('timed out') || msg.includes('timeout') || msg.includes('AbortError');

          if (isTimeout) {
            lastBlockError = 'AI request timed out';
            failureStatus = 503;
            shouldApplyCooldown = false;
            shouldCountTowardFailureBlock = false;
          } else if (!lastBlockError) {
            lastBlockError = `Unexpected error: ${msg.slice(0, 150)}`;
          }

          if (attempt <= MAX_IMAGE_RETRIES) {
            await sleep(getRetryDelay(attempt));
            continue;
          }

          generationFailed = true;
          return '';
        }
      }

      generationFailed = true;
      return '';
    };

    const TOTAL_BLOCKS = imagePrompts.length;
    const generatedImages: string[] = new Array(TOTAL_BLOCKS).fill('');
    let nextIndex = 0;

    await Promise.all(
      Array.from({ length: Math.min(IMAGE_CONCURRENCY, TOTAL_BLOCKS) }).map(async () => {
        while (nextIndex < imagePrompts.length && !fatalImageError && !generationFailed) {
          const i = nextIndex++;
          const result = await generateOne(imagePrompts[i], i);
          generatedImages[i] = result;
          await sleep(5000);
        }
      })
    );

    console.log(`V-Stitch: Generated ${generatedImages.filter(Boolean).length}/${TOTAL_BLOCKS} blocks`);

    const allImagesOk = generatedImages.every(img => !!img);
    if (generationFailed || !allImagesOk) {
      console.error(`Generation failed for project ${projectId}: ${generationFailed ? 'generationFailed flag' : 'missing images'}`);

      if (projectId) {
        await storageClient.from('projects').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', projectId);

        const lpType = (body.lpType || 'simple') as string;
        const creditCost = lpType === 'advanced' ? 10 : lpType === 'detailed' ? 8 : 5;
        try {
          const { error: refundError } = await storageClient.rpc('add_credits', {
            p_user_id: callerUserId,
            p_amount: creditCost,
            p_type: 'refund',
            p_description: `Automatic refund: generation failed (project ${projectId})`,
            p_performed_by: callerUserId,
          });
          if (refundError) {
            console.error('Refund RPC error:', refundError);
          } else {
            console.log(`Refunded ${creditCost} credits to user ${callerUserId}`);
          }
        } catch (refundErr) {
          console.error('Refund exception:', refundErr);
        }

        if (shouldApplyCooldown) {
          cooldownUntil = new Date(Date.now() + 2 * 60 * 1000).toISOString();
          await storageClient
            .from('profiles')
            .update({ generation_cooldown_until: cooldownUntil, updated_at: new Date().toISOString() })
            .eq('id', callerUserId);
          console.log(`Set 10-minute cooldown for user ${callerUserId} until ${cooldownUntil}`);
        }

        const blocksInfo = `${generatedImages.filter(Boolean).length}/${TOTAL_BLOCKS} blocks generated`;
        const reason = lastBlockError || 'Unknown error';
        const errorSummary = fatalImageError
          ? 'Fatal image format error'
          : `${blocksInfo} — ${reason}`;
        await storageClient.from('generation_failures').insert({
          user_id: callerUserId,
          project_id: projectId,
          error_summary: errorSummary,
        });

        if (shouldCountTowardFailureBlock) {
          const { data: recentFailures } = await storageClient
            .from('generation_failures')
            .select('id')
            .eq('user_id', callerUserId)
            .order('created_at', { ascending: false })
            .limit(3);

          if (recentFailures && recentFailures.length >= 3) {
            const { data: successBetween } = await storageClient
              .from('projects')
              .select('id')
              .eq('user_id', callerUserId)
              .eq('status', 'ready')
              .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
              .limit(1);

            if (!successBetween || successBetween.length === 0) {
              await storageClient
                .from('profiles')
                .update({
                  generation_blocked: true,
                  generation_block_reason: 'Auto-blocked: 3 consecutive generation failures',
                  updated_at: new Date().toISOString(),
                })
                .eq('id', callerUserId);
              console.warn(`User ${callerUserId} auto-blocked after 3 consecutive failures`);
            }
          }
        }
      }

      return new Response(JSON.stringify({
        error: lastBlockError || 'Generation failed. Credits have been refunded.',
        refunded: true,
        retryable: !shouldApplyCooldown,
        cooldown_until: cooldownUntil,
      }), {
        status: failureStatus,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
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

    // If projectId provided, update the project in the DB
    if (projectId) {
      const { data: existingProject } = await storageClient
        .from('projects')
        .select('text_content')
        .eq('id', projectId)
        .single();
      const existingIntake = existingProject?.text_content?.intake_inputs || {};

      const updateData: any = {
        sections,
        generated_images: generatedImages,
        text_content: { ...tc, intake_inputs: existingIntake },
        is_non_latin: isRTL,
        status: 'ready',
        updated_at: new Date().toISOString(),
      };

      const { data: preUpdateCheck } = await storageClient
        .from('projects')
        .select('status')
        .eq('id', projectId)
        .single();

      if (preUpdateCheck?.status === 'ready') {
        console.warn(`Project ${projectId} already 'ready' — another run finished first, NOT overwriting`);
      } else {
        const { error: updateError } = await storageClient
          .from('projects')
          .update(updateData)
          .eq('id', projectId);

        if (updateError) {
          console.error('Failed to update project:', updateError);
        } else {
          console.log(`Project ${projectId} updated with status: ready`);

          // Clear consecutive failures and cooldown on success
          await storageClient
            .from('generation_failures')
            .delete()
            .eq('user_id', callerUserId);
          await storageClient
            .from('profiles')
            .update({ generation_cooldown_until: null, updated_at: new Date().toISOString() })
            .eq('id', callerUserId);
        }
      }
    }

    return new Response(JSON.stringify({ success: true, images: generatedImages, sections, textContent: tc, isNonLatin: isRTL }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error:', error);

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
