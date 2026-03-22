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
    const textPrompt = `You are a world-class direct-response copywriter AND native ${language} linguist for e-commerce.
Create MINIMAL, HIGH-IMPACT copy for a landing page. ALL text MUST be in ${language}.

ABSOLUTE LANGUAGE ACCURACY RULES:
1. Every single word, phrase, and sentence MUST be grammatically correct ${language}. No exceptions.
2. Do NOT mix languages. Zero English words allowed. Even the product name MUST be translated/adapted into ${language} unless it is an internationally recognized brand name (like "iPhone", "Samsung", "Nike"). If the product name is a generic English description (e.g., "Wireless Bluetooth Headphones"), you MUST translate it fully into ${language}.
3. Use natural, fluent ${language} as spoken by native speakers in ${targetCountry}. Avoid robotic or Google-Translate-style phrasing.
4. For Arabic (Darija): Use authentic Moroccan Darija expressions and vocabulary, NOT Modern Standard Arabic. Darija is informal and colloquial — think how a young Moroccan influencer would talk. Examples of good Darija: "هاد المنتوج غادي يغير حياتك", "جربو و ماغاديش تندم", "الجودة لي كتستاهل". Avoid stiff MSA phrasing.
5. For Arabic (Standard): Use proper Modern Standard Arabic with correct grammar (إعراب), proper hamza placement, and correct taa marbuta usage.
6. Double-check every word for spelling errors, missing diacritical marks where critical, and proper sentence structure.
7. Numbers and currency should follow ${language} conventions (e.g., Arabic: use Eastern Arabic numerals ٫٩٨٧ or Western 987 based on context).
8. Testimonial names must be culturally appropriate for ${targetCountry}.

HERO HEADLINE RULES — CRITICAL:
- The hero headline is the MOST IMPORTANT text on the page. It must be SHORT (3-5 words max), CATCHY, and EMOTIONAL.
- It must capture a FEELING or TRANSFORMATION, not describe the product. Think: desire, aspiration, relief, excitement.
- It must be FULLY in ${language} — translate/adapt the product concept, do NOT paste the English product title.
- It should NOT be the literal product name. Instead, create a compelling marketing headline that captures the product's key benefit or emotional appeal.
- Think like a top copywriter: What would make someone STOP SCROLLING? What's the #1 dream/fear this product addresses?
- Example: For "Wireless Noise Cancelling Headphones" in Arabic → "صوت نقي بلا حدود" (not "سماعات لاسلكية بإلغاء الضوضاء").
- Example: For a skincare product in French → "Révélez Votre Éclat" (not "Crème Hydratante Pour Le Visage").

COPYWRITING STYLE:
- Write like the best direct-response copywriters: emotional, specific, benefit-driven.
- Every line should either: build desire, remove objection, or create urgency.
- Use power words: exclusive, proven, instant, transform, secret, limited, guaranteed.
- Adapt power words naturally to ${language} — don't just translate English marketing clichés.
- Features must be expressed as BENEFITS: "Waterproof" → "Never worry about rain or spills again".

 PRODUCT FIDELITY — ABSOLUTE REQUIREMENT:
 - The product is EXACTLY: "${productName}" — "${productDescription}".
 - First, internally identify the exact product category in 2-5 words from the product name + description.
 - Then write ALL sections so they stay locked to that same category. Every field in the JSON must describe the SAME exact product.
 - NEVER switch category, use case, audience, body part, or industry. A waterproof tape is NOT a cream. A camera is NOT skincare. A kitchen tool is NOT a fashion item.
 - NEVER invent beauty/skin/face/hair/body-care copy unless the product description explicitly says it is a beauty or personal-care product.
 - NEVER invent a female, male, baby, pet, car, or medical use case unless clearly supported by the product name/description.
 - The problem/solution, features, testimonials, comparison, guarantee, how-to-use, shipping, specs, offer, and CTA must ALL be plausible for this exact product only.
 - If the product is a physical object with a clear visible form (camera, tape, lamp, drill, bottle, chair, etc.), the copy must reflect that real object and what it actually does.
 - Before returning JSON, run this self-check: "Would every line still make sense for '${productName}' and not for a totally different product?" If any line fails, rewrite it.

Product: ${productName}
Description: ${productDescription}
Price: ${price} ${currency}${compareToPrice ? `\nOriginal/Compare-to Price: ${compareToPrice} ${currency}` : ''}
Target: ${targetCountry}${advancedPromptBlock}

Return ONLY valid JSON (no markdown fences):
{
  "productLabel": "<VERY short product name in ${language}, max 1-3 words. Translate generic English names; keep only true global brand tokens unchanged>",
  "hero": {
    "headline": "<3-5 words, SHORT catchy emotional marketing headline, FULLY in ${language}, NOT the product name>",
    "subtitle": "<1 sentence benefit, in ${language}>",
    "tagline": "<short persuasive tagline about the product's unique value, 6-10 words, in ${language}>"
  },
  "featureZoom": {
    "headline": "<max 5 words about key feature, in ${language}>",
    "subtitle": "<1 short sentence, in ${language}>",
    "detail": "<1 sentence explaining what makes this feature special, in ${language}>"
  },
  "features": {
    "title": "<features section title in ${language}, max 4 words>",
    "f1": "<feature 1 short phrase in ${language}, max 5 words, NO emoji>",
    "f1desc": "<1 sentence explaining feature 1 benefit, in ${language}, max 12 words>",
    "f2": "<feature 2 short phrase in ${language}, max 5 words, NO emoji>",
    "f2desc": "<1 sentence explaining feature 2 benefit, in ${language}, max 12 words>",
    "f3": "<feature 3 short phrase in ${language}, max 5 words, NO emoji>",
    "f3desc": "<1 sentence explaining feature 3 benefit, in ${language}, max 12 words>",
    "f4": "<feature 4 short phrase in ${language}, max 5 words, NO emoji>",
    "f4desc": "<1 sentence explaining feature 4 benefit, in ${language}, max 12 words>"
  },
  "beforeAfter": {
    "beforeLabel": "<'Before' in ${language}>",
    "afterLabel": "<'After' in ${language}>",
    "problemLine": "<short problem statement in ${language}>",
    "problemDetail": "<1 sentence expanding on the problem, in ${language}, max 15 words>",
    "solutionLine": "<short solution statement in ${language}>",
    "solutionDetail": "<1 sentence expanding on the solution, in ${language}, max 15 words>"
  },
  "socialProof": {
    "title": "<customer reviews/testimonials section title in ${language}, max 4 words>",
    "subtitle": "<short social proof subtitle, e.g. 'trusted by thousands' in ${language}, max 8 words>",
    "quote1": "<${isRTL ? 'ultra-short customer endorsement in ' + language + ', 2-4 words max, NOT a sentence' : 'short testimonial in ' + language + ', max 15 words'}>",
    "name1": "<local name>",
    "quote2": "<${isRTL ? 'ultra-short customer endorsement in ' + language + ', 2-4 words max, NOT a sentence' : 'short testimonial in ' + language + ', max 15 words'}>",
    "name2": "<local name>",
    "quote3": "<${isRTL ? 'ultra-short customer endorsement in ' + language + ', 2-4 words max, NOT a sentence' : 'short testimonial in ' + language + ', max 15 words'}>",
    "name3": "<local name>",
    "statsLine": "<impressive stat about the product, e.g. '10,000+ happy customers' in ${language}, max 8 words>"
  },
  "comparison": {
    "title": "<comparison section title in ${language}, max 4 words, e.g. 'why choose us' or 'the best choice'>",
    "subtitle": "<1 sentence about why this product beats competition, in ${language}, max 12 words>"
  },
  "guarantee": {
    "title": "<trust/guarantee section title in ${language}, max 5 words>",
    "line1": "<free shipping promise in ${language}, max 6 words, NO emoji>",
    "line1desc": "<brief expansion of shipping promise, in ${language}, max 10 words>",
    "line2": "<money-back guarantee in ${language}, max 6 words, NO emoji>",
    "line2desc": "<brief expansion of guarantee, in ${language}, max 10 words>",
    "line3": "<secure payment promise in ${language}, max 6 words, NO emoji>",
    "line3desc": "<brief expansion of payment security, in ${language}, max 10 words>"
  },
  "howToUse": {
    "title": "<how to use title in ${language}, max 4 words>",
    "step1": "<step 1 short instruction in ${language}, max 6 words>",
    "step1desc": "<1 sentence expanding step 1, in ${language}, max 12 words>",
    "step2": "<step 2 short instruction in ${language}, max 6 words>",
    "step2desc": "<1 sentence expanding step 2, in ${language}, max 12 words>",
    "step3": "<step 3 short instruction in ${language}, max 6 words>",
    "step3desc": "<1 sentence expanding step 3, in ${language}, max 12 words>"
  },
  "shipping": {
    "title": "<shipping to ${targetCountry} title in ${language}, max 5 words>",
    "line1": "<delivery time estimate in ${language}, max 8 words>",
    "line2": "<cash on delivery or payment info in ${language}, max 8 words>",
    "detail": "<additional shipping detail, e.g. 'tracked delivery with updates' in ${language}, max 10 words>"
  },
  "specs": {
    "title": "<specifications/details title in ${language}, max 4 words>",
    "s1": "<spec 1, e.g. material/size/weight, in ${language}, max 8 words>",
    "s2": "<spec 2, e.g. dimensions/capacity/power, in ${language}, max 8 words>",
    "s3": "<spec 3, e.g. compatibility/warranty, in ${language}, max 8 words>"
  },
  "offerStack": {
    "headline": "<urgent offer headline in ${language}, max 6 words>",
    "subtitle": "<1 sentence about the offer value, in ${language}, max 12 words>",
    "bonus1": "<bonus item or perk in ${language}, max 8 words>",
    "bonus2": "<another bonus/perk in ${language}, max 8 words>",
    "bonus3": "<a third bonus/perk in ${language}, max 8 words>",
    "originalPrice": "${fakeOriginal} ${currency}",
    "finalPrice": "${price} ${currency}",
    "savings": "<you save X in ${language}>",
    "limitedStock": "<limited stock urgency phrase in ${language}, max 8 words>"
  },
  "cta": {
    "headline": "<max 5 words, urgent, in ${language}>",
    "subtitle": "<1 persuasive sentence pushing to action, in ${language}, max 12 words>",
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

    // ── Step 1c: Enforce strict product consistency across all generated copy ──
    const consistencyPrompt = `You are a strict product-fidelity editor for e-commerce copy.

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

    const socialProofTypography = `- Testimonials section title (bold, centered): "${tc.socialProof?.title || ''}"
- Social proof subtitle (smaller, below title): "${tc.socialProof?.subtitle || ''}"
- Quote 1: "${tc.socialProof?.quote1 || ''}" — ${tc.socialProof?.name1 || ''}
- Quote 2: "${tc.socialProof?.quote2 || ''}" — ${tc.socialProof?.name2 || ''}
- Quote 3: "${tc.socialProof?.quote3 || ''}" — ${tc.socialProof?.name3 || ''}
- Stats line (prominent badge or banner): "${tc.socialProof?.statsLine || ''}"`;

    // ── V-Stitch Design System (condensed for token efficiency) ──
    // Universal Premium Font System — language-aware typography
    const getFontRules = (lang: string, rtl: boolean): string => {
      const langLower = lang.toLowerCase();
      if (rtl) {
        return `\n- TYPOGRAPHY (CRITICAL FOR ARABIC — READ CAREFULLY):
  * Use ONLY premium Arabic fonts: Noto Sans Arabic, Tajawal, or Cairo. NEVER use a Latin font for Arabic text.
  * Arabic letters MUST be properly connected in their contextual forms (initial, medial, final, isolated). Disconnected Arabic letters = FAIL.
  * Copy each Arabic string from Typography below CHARACTER-BY-CHARACTER. Do NOT retype, rephrase, or approximate — paste the EXACT string.
  * If you cannot render a piece of Arabic text correctly, OMIT it entirely rather than rendering garbled/broken text.
  * Headlines: ultra-bold, large size, right-aligned. Subtitles: medium weight, right-aligned.
  * High contrast: white or light text on dark backgrounds, dark text on light backgrounds. Text must be instantly readable.
  * KEEP Arabic text SHORT — prefer 2-4 word phrases rendered large and clean over long sentences rendered small and messy.
  * DO NOT render any English words except true global brand names (iPhone, Samsung, Nike). Zero tolerance for stray English labels.
  * CRITICAL — SMALL TEXT PROHIBITION: Do NOT render Arabic description text, detail text, or any text labeled "(smaller)" in Typography. ONLY render text labeled "(bold)", "(MASSIVE)", prices, and button text. Skip ALL small/detail/description Arabic text — replace with visual elements instead.
  * If a Typography line says "detail", "desc", "smaller", or "description" — DO NOT RENDER IT. Use an icon or decorative element in its place.`;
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
DESIGN RULES — PREMIUM E-COMMERCE IMAGE:
Generate a HIGH-CONVERTING e-commerce landing page image. Top-tier creative agency quality.

CANVAS: Portrait orientation, fill edge-to-edge — ZERO black bars/margins. Every pixel intentional. Layered depth: foreground→mid→background. Rule of thirds.

SEAMLESS VISUAL CONTINUITY — CRITICAL (NON-NEGOTIABLE):
- This image must look like ONE SINGLE UNIFIED DESIGN, not multiple sections stacked together.
- Use ONE consistent background treatment throughout the ENTIRE image — the same gradient direction, same color temperature, same atmospheric effects from top to bottom.
- DO NOT change backgrounds between content zones. No sudden color shifts, no visible dividers, no "section breaks", no horizontal lines, no color bands that separate areas.
- Content zones within this image must FLOW into each other using shared atmospheric elements: continuous gradients, flowing particles, shared light sources, progressive depth changes.
- Think of it as ONE continuous scene shot by a single camera, not a collage of separate sections pasted together.
- The background must be a SINGLE cohesive gradient or atmospheric treatment that spans the entire canvas height.
- Decorative elements (particles, bokeh, light rays, fog) should span across content zones — NOT be confined to individual sections.
- If there are glass-morphism cards, they should all share the SAME style, border color, blur level, and opacity throughout.
- Typography styling (font, weight, color scheme) must be IDENTICAL across all content areas — same headline style, same body style, same accent color usage.
- FORBIDDEN: Horizontal divider lines, section separators, abrupt background color changes, "band" layouts where each section has its own distinct background color, any visual element that creates a "this is a different section" feeling.
- The viewer should perceive this as a single, beautifully designed poster — not as 3 separate designs stacked vertically.

TEXT DENSITY — "LESS TEXT, BIGGER, CLEANER" (CRITICAL):
- Quality over quantity. Render FEWER text elements but make each one LARGE, BOLD, and PERFECTLY LEGIBLE.
- MANDATORY text (always render): headline, price, CTA button text. These must ALWAYS appear.
- IMPORTANT text (render if clean): subtitle, tagline, feature titles. Render these if you can do it perfectly.
- OPTIONAL text (render only if space allows and quality is perfect): descriptions, details, small labels. If an optional line cannot be rendered EXACTLY and cleanly, OMIT the entire line.
- Maximum visible text elements: Hero blocks = 5-6 items. Other blocks = 8-10 items. Fewer is better.
- Every rendered word MUST be a real word in ${language}. Run a mental spell-check before finalizing.
- Never shrink text into tiny unreadable micro-copy just to fit more words. Use fewer lines, larger sizes, and cleaner spacing.
- If you CANNOT render a text element cleanly and perfectly, OMIT IT ENTIRELY. Bad text is worse than no text.
${isRTL ? `
ARABIC/RTL TEXT RENDERING — EXTRA RULES (CRITICAL):
- Arabic script is EXTREMELY hard to render correctly at small sizes. Therefore:
- ONLY render text you are 100% confident will appear with correct Arabic letter connections (initial/medial/final forms).
- For SMALL text (descriptions, details, sub-labels, feature descriptions, step descriptions, badge details): DEFAULT TO OMITTING THEM. Only render the SHORT BOLD headings/titles.
- Maximum Arabic text elements per block: 3-5 items TOTAL. Prefer headlines + price + CTA only.
- If ANY Arabic word would appear with disconnected letters, misspelled, or garbled — OMIT the entire text element.
- NEVER attempt to render Arabic paragraphs or sentences longer than 5 words. Keep every Arabic text element to 2-5 words MAX.
- Replace omitted small text with MORE visual design elements: icons, graphics, product photos, decorative elements.
- The result should be a VISUALLY DRIVEN image with minimal but PERFECT Arabic text, not a text-heavy design with broken Arabic.
` : ''}

PHOTOGRAPHY: Cinematic product photography. ${lightingStyle} lighting with ${hex}-tinted rim lights, volumetric rays, atmospheric haze, lens flares. Realistic reflections, specular highlights, material textures. Soft ambient occlusion shadows.

EFFECTS: Floating particles, bokeh, glass-morphism panels (frosted glass, ${hex} border, backdrop blur). Gradient meshes in background. Subtle vignette. ${hex} as dominant accent for all glow/highlights/buttons/badges.

TEXT RULES: All text baked into image. High contrast, immediately readable. Headlines: massive, bold. Price: large, accent color. CTA buttons: accent-colored pill, white bold text, shadow. Badges: glass-morphism pills. Clean spacing, never overlapping product.

MOOD: ${mood}. Trigger "I WANT THIS" response. Premium but accessible to ${targetCountry}. Warm highlights, cool shadows.

SCRIPT LOCK (NON-NEGOTIABLE):
- Treat the Typography section below as an EXACT SCRIPT, not inspiration.
- Every visible text string must match one of the provided Typography strings CHARACTER-FOR-CHARACTER.
- Do NOT paraphrase, shorten, expand, respell, re-order, transliterate, or "improve" any provided line.
- This applies to SMALL TEXT TOO: captions, chips, labels, badges, benefit details, and micro-copy must either be EXACT or be omitted entirely.
- If a line is too small to render perfectly, OMIT the full line. Never invent a shorter replacement.
- Never split one provided phrase into multiple altered fragments.

LANGUAGE RULE (MANDATORY): ALL visible text MUST be in ${language}. ZERO English. Only exception: global brands (iPhone, Samsung, Nike). Use provided copy exactly — character-by-character. Do NOT render any English instructions/labels from this prompt.
FORBIDDEN VISIBLE TEXT — NEVER render ANY of these as visible text in the image: "TOP AREA", "MIDDLE AREA", "BOTTOM AREA", "EXCLUSIVE OFFER", "LIMITED OFFER", "LIMITED TIME", "SPECIAL OFFER", "ORDER NOW", "BUY NOW", "SHOP NOW", "BEFORE", "AFTER", "PREMIUM", "FEATURE", "BENEFIT", "Typography", "ZONE", "AREA", "bold", "elegant", "glass pill", "glow", "faded", "strikethrough", "GIGANTIC", "urgent", "amber", "pill", "Product label", "Headline", "Subtitle", "Tagline", "Price badge", "Feature headline", "Feature subtitle", "Feature detail", "CTA", "Action button", "Trust", "Bonus", "Offer headline", "Savings", "Step", "Usage guide", "Shipping title", "Delivery", "Payment", "Guarantee", "Social proof", "Before label", "After label", "Problem", "Solution", "Specs", "Comparison", "Limited stock", any hex color code (like #7C3AED, #FF0000, #000000, or any #XXXXXX pattern), or any English word/phrase not found inside quotation marks in Typography below.
TYPOGRAPHY FORMAT RULE (CRITICAL): The Typography section below uses this format: '- English label (formatting hint): "actual text value"'. ONLY the text INSIDE the quotation marks ("...") may appear as visible text in the image. The English label before the colon (e.g., "Product label", "Feature 1", "Headline") and formatting hints in parentheses (e.g., "(bold)", "(elegant)", "(glass pill)") are internal instructions for layout/styling — they must ABSOLUTELY NEVER be rendered as visible text in the output image.
ABSOLUTE RULE: ONLY the quoted text values from Typography items below may appear as visible text. Nothing else. NEVER render placeholder text, lorem ipsum, prompt instruction fragments, English labels, hex color codes, or formatting descriptions.
TEXT QUALITY GATE: If ANY English word from these prompt instructions appears as visible text in your output (e.g., "Typography", "bold", "elegant", "Product label", "Feature", "Headline", "CTA", "glass pill", "glow", or any hex code like #7C3AED), the generation has FAILED. Every visible word must be real ${language} text copied character-by-character from the quoted values in Typography.${isRTL ? '\nARABIC/RTL STRICTNESS: Arabic script must match the exact provided line character-by-character with properly connected letters. Prefer fewer, larger Arabic phrases over many tiny captions. ABSOLUTELY NO ENGLISH TEXT should appear anywhere — not even small labels, section titles, captions, color codes, formatting hints, or watermarks. If you cannot render an Arabic phrase perfectly, OMIT IT entirely rather than showing garbled or English text.' : ''}
MANDATORY TEXT RENDERING: headline, price, and CTA button text MUST appear. Other Typography items may appear only if you can render them EXACTLY and cleanly.${typographyRules}${advancedPromptBlock}
${colorPalettePrompt}
`;

    // ── Variants context for image prompts ──
    const variantsPrompt = variants ? `\nPRODUCT VARIANTS: Show that this product comes in: ${variants}. Display variant options visually (e.g., color swatches, size options, or multiple product angles showing each variant).` : '';
    const offerPrompt = offer ? `\nSPECIAL OFFER (MUST be prominently displayed in a highlighted banner or badge): "${offer}"` : '';
    const deliveryPrompt = delivery ? `\nDELIVERY INFO (display with a delivery truck or package icon): "${delivery}"` : '';

    // ── V-Stitch Blocks — 3 LP Types (all use 9:30 ultra-tall ratio) ──
    const TALL_RATIO = `\nCRITICAL ASPECT RATIO: This image must be EXTREMELY TALL — use a 9:30 portrait ratio (much taller than wide, like a very long phone screen). Fill the ENTIRE tall canvas from absolute top edge to absolute bottom edge with rich, detailed content. No empty space, no padding at top/bottom, no breathing room — wall-to-wall premium design content covering every inch.`;

    // Visual Style Directives per block type — each enforces ONE unified background
    const visualStyles = {
      hero: `\nVISUAL STYLE — CINEMATIC HERO: Use ONE continuous dark gradient background from top to bottom (e.g., deep charcoal to near-black). ${lightingStyle} lighting at its most dramatic. All content zones share the SAME atmospheric depth — particles, fog, and ${hex} light spills flow continuously across the entire image. No background changes between hero area and feature area. One unified cinematic poster.`,
      features: `\nVISUAL STYLE — EDITORIAL/MAGAZINE: ONE consistent dark-to-medium gradient background spanning the entire image. Apple product-page aesthetic with clean lines and precise layout. The background gradient should be subtle and continuous — never shifting abruptly between content zones. Glass-morphism cards float on this single unified backdrop. Particles and atmospheric effects flow from top to bottom without interruption.`,
      socialProof: `\nVISUAL STYLE — WARM & TRUSTWORTHY: ONE warm-toned gradient background that flows continuously from top to bottom. Warm dark tones (deep amber-grey to charcoal) with ${hex} accent lighting throughout. Natural, inviting feel. The SAME atmospheric treatment (warm particles, soft bokeh) spans all content areas — testimonials and comparison should feel like parts of one warm, cohesive scene, not separate sections.`,
      shipping: `\nVISUAL STYLE — CLEAN INFOGRAPHIC: ONE clean, professional dark gradient background throughout. All content (usage steps, shipping info, trust badges) sits on this SINGLE backdrop. No color band changes between zones. Sharp iconography with clear visual hierarchy. Professional and reassuring. Consistent ${hex} accent usage from top to bottom.`,
      cta: `\nVISUAL STYLE — EXPLOSIVE FINALE: ONE intense gradient background building from dark to ${hex}-infused throughout. Maximum visual energy with ${hex} light rays, particles, and lens flares flowing across the ENTIRE image. The offer section and CTA section share the same explosive atmosphere — it's one continuous climactic scene, not two stacked sections.`,
    };


    const typoHeader = `Typography (render ALL text in ${language}):`;

    // Advanced (5 blocks) — the best of the best
    const advancedPrompts = [
      // 1 — Hero + Feature Zoom
      `${vStitch}${TALL_RATIO}${visualStyles.hero}\n\nCreate a single cohesive vertical composition for "${productName}" — this is the first image of a premium landing page. This must be the MOST VISUALLY STUNNING product hero image imaginable.

Starting at the top of the composition, seamlessly integrate a product hero:
- The product is THE STAR — positioned prominently with ${lightingStyle} lighting creating dramatic shadows and ${hex}-tinted rim lights.
- Behind/around the product: volumetric fog, floating particles catching light, subtle bokeh circles, and ${hex} light rays emanating from the product.
- The product should appear to be floating on an invisible surface or emerging from atmospheric mist.
- Add realistic reflections below the product on a glossy surface.
- The flag of ${targetCountry} appears as a small, elegant metallic badge or holographic sticker — premium, not cheap-looking.
- Background: rich dark gradient with subtle geometric patterns or mesh gradients using ${hex} tones.

Flowing naturally downward (same background, no dividers), include feature close-ups:
- Seamlessly transitioning from the hero, show 2-3 extreme macro close-up details of the product revealing:
  * Material quality and texture (grain of metal, weave of fabric, precision of components)
  * Key differentiating features with elegant annotation lines pointing to specific areas
  * Premium craftsmanship details that justify the price
- These close-ups should feel like they're part of the same visual world — connected through shared lighting, particles, and ${hex} accent glow.
- Between close-ups, use glass-morphism info cards with feature callouts.

The entire image flows as one scene — the hero drama at top naturally dissolves into intimate product exploration below. No dividers, no sections, just a cinematic vertical journey.${offerPrompt}${variantsPrompt}

${typoHeader}
- Product label (short, localized): "${productTextLabel || ''}"
- Headline (MASSIVE, ultra-bold, white with subtle accent glow shadow): "${tc.hero?.headline || ''}"
- Subtitle (elegant, lighter weight, slightly transparent white): "${tc.hero?.subtitle || ''}"
- Tagline (medium weight, positioned below subtitle): "${tc.hero?.tagline || ''}"
- Price badge (floating glass-morphism pill with accent border): "${price} ${currency}"${compareToPrice ? `\n- Original price (smaller, with clear strikethrough line): "${compareToPrice} ${currency}"` : ''}
- Feature headline (bold, clean, accent color): "${tc.featureZoom?.headline || ''}"
- Feature subtitle (small, clean): "${tc.featureZoom?.subtitle || ''}"
- Feature detail (small text below subtitle): "${tc.featureZoom?.detail || ''}"
${productRef}`,

      // 2 — Features Grid + Before/After
      `${vStitch}${TALL_RATIO}${visualStyles.features}\n\nCreate a single cohesive vertical composition for "${productName}" — this is the second image of a premium landing page.

Starting from the top, seamlessly integrate a features showcase:
- Display the features section title (from Typography below) prominently at the top.
- The product centered with 4 key features radiating outward as elegant callout cards.
- Each feature has: a minimal line/icon, short bold title, and the product shown at an angle that highlights that specific feature.
- Use thin elegant annotation lines connecting from the product to each feature card (like Apple's product pages).
- Feature cards use glass-morphism styling: frosted glass background, subtle ${hex} border, rounded corners, soft shadow.
- Add subtle X-ray or cutaway view elements showing internal quality/technology where relevant.
- Background: dark with ${hex} gradient glow behind the product, geometric grid lines fading into the background.

Flowing naturally downward (same background, no dividers), include a before/after transformation:
- Split into two contrasting scenes that flow naturally from the features section above:
  * The "before" side (use the before label from Typography): desaturated, cool-toned, slightly blurred/grainy. Show the problem the product solves. A person or scene looking frustrated/struggling. Muted, flat, lifeless colors.
  * The "after" side (use the after label from Typography): vibrant, warm, sharp, glowing. Show the solution with the product in use. Happy, confident, successful. Rich ${hex} color grading, warm highlights.
- The transition between before/after should be a dramatic ${hex} luminous dividing line or gradient sweep — not a simple hard line.
- Both scenes must feel cinematically lit — this is editorial photography, not stock photos.

Features flow naturally into the before/after — perhaps the product at center serves as the visual bridge between the two zones.${variantsPrompt}

${typoHeader}
- Features title (bold, centered): "${tc.features?.title || ''}"
- Feature 1 (glass card, bold title): "${tc.features?.f1 || ''}"
- Feature 1 description (smaller text below): "${tc.features?.f1desc || ''}"
- Feature 2 (glass card, bold title): "${tc.features?.f2 || ''}"
- Feature 2 description (smaller text below): "${tc.features?.f2desc || ''}"
- Feature 3 (glass card, bold title): "${tc.features?.f3 || ''}"
- Feature 3 description (smaller text below): "${tc.features?.f3desc || ''}"
- Feature 4 (glass card, bold title): "${tc.features?.f4 || ''}"
- Feature 4 description (smaller text below): "${tc.features?.f4desc || ''}"
- Before label (faded, desaturated): "${tc.beforeAfter?.beforeLabel || ''}"
- After label (glowing, accent color): "${tc.beforeAfter?.afterLabel || ''}"
- Problem statement (muted text): "${tc.beforeAfter?.problemLine || ''}"
- Problem detail (smaller, below problem): "${tc.beforeAfter?.problemDetail || ''}"
- Solution statement (bright, accent color): "${tc.beforeAfter?.solutionLine || ''}"
- Solution detail (smaller, below solution): "${tc.beforeAfter?.solutionDetail || ''}"
${productRef}`,

      // 3 — Social Proof + Comparison Chart
      `${vStitch}${TALL_RATIO}${visualStyles.socialProof}\n\nCreate a single cohesive vertical composition for "${productName}" — this is the third image of a premium landing page.

Starting from the top, seamlessly integrate a customer reviews section:
- Display a section title (from Typography below) prominently at the top of this zone.
- 3 customer testimonial cards arranged in an elegant editorial layout (staggered, slightly overlapping for depth).
- Each testimonial card features:
  * A realistic portrait photo of a person from ${targetCountry} (diverse ages, natural expressions of satisfaction)
  * Glass-morphism card with frosted background, subtle ${hex} border glow
  * Star rating (5 gold/yellow stars)
  * ${isRTL ? 'NO paragraph quote. Show only one short endorsement chip (2-4 Arabic words max) plus the customer name.' : 'Quote text in elegant typography'}
  * ${isRTL ? 'Customer name as the main readable text element inside the card.' : 'Customer name below the quote'}
- Between testimonial cards, show subtle lifestyle shots of the product being used in real ${targetCountry} settings.
- Background: warm, inviting gradient with floating particles and soft ${hex} glow.

Flowing naturally downward (same background, no dividers), include a comparison table:
- Display the comparison section title (from Typography below) above the table.
- A sleek, modern comparison table showing this product vs 2 generic competitors.
- CRITICAL — COMPETITOR IMAGES: Do NOT show the same product photo for competitors. Instead:
  * Show competitors as dark silhouettes, blurred outlines, or question mark placeholders.
  * Or show generic unbranded products in the same category but with clearly different, inferior designs.
  * The competitors must look anonymous and inferior — they should NOT be recognizable as the same product.
- The product column GLOWS — it has a ${hex} header, ${hex} border/highlight, and green checkmarks (✓) for every feature.
- Competitor columns are greyed out, muted, with red X marks (✗) for features they lack.
- 5-6 comparison points (relevant to the product category): quality, price value, durability, features, customer satisfaction, warranty. All comparison row labels must be in ${language}.
- The table uses glass-morphism styling with rounded corners, subtle grid lines, and premium typography.
- The product clearly WINS every comparison point — visual dominance through color and layout.

Testimonials above naturally lead to the comparison below — the social proof builds trust, then the comparison seals the deal.

${typoHeader}
${socialProofTypography}
- Comparison section title (bold): "${tc.comparison?.title || ''}"
- Comparison subtitle (smaller, below title): "${tc.comparison?.subtitle || ''}"
${productRef}`,

      // 4 — How to Use + Shipping + Trust
      `${vStitch}${TALL_RATIO}${visualStyles.shipping}\n\nCreate a single cohesive vertical composition for "${productName}" — this is the fourth image of a premium landing page.

Starting from the top, seamlessly integrate a step-by-step usage guide:
- Display the usage guide title (from Typography below) prominently.
- Three numbered steps arranged vertically, each step in its own visual zone but flowing as one continuous scene.
- Each step features:
  * A large circled number (1, 2, 3) with ${hex} gradient fill and subtle glow
  * A lifestyle photograph showing a real person using the product at that step
  * A glass-morphism info card with the step title
  * Subtle connecting lines or gradient flow between steps showing progression
- The photography should be warm, inviting, and show the product in a real-life ${targetCountry} home/environment.
- Steps flow naturally top-to-bottom — the person/setting evolves from preparation to enjoyment.

Continuing seamlessly downward (same background), integrate delivery information:
- The flag of ${targetCountry} displayed prominently — a beautiful, realistic waving flag or elegant badge.
- A premium delivery visualization: sleek package box with ${hex} branding, delivery route animation/illustration.
- Timeline graphic showing delivery speed with dates.
- Cash on delivery or payment method icons styled as premium glass badges.

Further down in the same continuous scene, integrate trust badges:
- Display the guarantee section title (from Typography below) above the badges.
- 3 trust badges in a horizontal row, each with:
  * A premium icon (shield for security, truck for shipping, circular arrow for guarantee)
  * Short bold text below
  * Glass-morphism card styling with ${hex} icon color
- Background: warm gradient transitioning from the lifestyle tones above to a professional, trustworthy darker tone below.${deliveryPrompt}

${typoHeader}
- Usage guide title (bold): "${tc.howToUse?.title || ''}"
- Step 1 (bold): "${tc.howToUse?.step1 || ''}"
- Step 1 detail (smaller): "${tc.howToUse?.step1desc || ''}"
- Step 2 (bold): "${tc.howToUse?.step2 || ''}"
- Step 2 detail (smaller): "${tc.howToUse?.step2desc || ''}"
- Step 3 (bold): "${tc.howToUse?.step3 || ''}"
- Step 3 detail (smaller): "${tc.howToUse?.step3desc || ''}"
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery info: "${delivery || tc.shipping?.line1 || ''}"
- Payment info: "${tc.shipping?.line2 || ''}"
- Shipping detail: "${tc.shipping?.detail || ''}"
- Guarantee section title (bold): "${tc.guarantee?.title || ''}"
- Trust badge 1 (bold): "${tc.guarantee?.line1 || ''}"
- Trust badge 1 detail: "${tc.guarantee?.line1desc || ''}"
- Trust badge 2 (bold): "${tc.guarantee?.line2 || ''}"
- Trust badge 2 detail: "${tc.guarantee?.line2desc || ''}"
- Trust badge 3 (bold): "${tc.guarantee?.line3 || ''}"
- Trust badge 3 detail: "${tc.guarantee?.line3desc || ''}"
${productRef}`,

      // 5 — Offer Stack + Final CTA
      `${vStitch}${TALL_RATIO}${visualStyles.cta}\n\nCreate a single cohesive vertical composition for "${productName}" — this is the fifth and final image of the landing page. This must be the MOST VISUALLY EXPLOSIVE and CONVERSION-DRIVING image of the entire set.

Starting from the top, seamlessly integrate the exclusive offer section:
- Display the offer headline (from Typography below) prominently at the top.
- The product displayed at its most glamorous angle, surrounded by bonus items/accessories floating in ${hex}-tinted glow.
- Each bonus/perk listed as a floating glass-morphism card with a green checkmark (✓) and short text.
- The entire offer zone has an exclusive, VIP, limited-edition feel — golden/premium particles, subtle sparkle effects.
- A dramatic price comparison display:
  * Original price: large, with a bold red/dark strikethrough line crossing it out
  * Arrow or transition effect pointing down to the final price
  * Final price: ENORMOUS, ${hex} colored, glowing, impossible to miss
  * Savings amount displayed in a badge

Further down in the same continuous scene, integrate the call-to-action:
- This is the climax of the entire landing page — extreme visual intensity:
  * Intense ${hex} light rays bursting from behind/around the product
  * Floating particles, lens flares, volumetric light beams, energy effects
  * The product appears to radiate power and desirability
- A very large action button: rounded pill shape, solid ${hex} fill, bold white text, 3D depth with shadow, subtle pulse/glow effect.
- Urgency indicators: countdown-style element, limited-stock badge with warning icon, fire/hot emoji-style visual elements.
- Movie poster meets luxury advertisement meets Black Friday sale energy.${offerPrompt}${variantsPrompt}

${typoHeader}
- Offer headline (bold, accent color, commanding): "${tc.offerStack?.headline || ''}"
- Offer subtitle (medium, below headline): "${tc.offerStack?.subtitle || ''}"
- Bonus 1 (with ✓): "${tc.offerStack?.bonus1 || ''}"
- Bonus 2 (with ✓): "${tc.offerStack?.bonus2 || ''}"
- Bonus 3 (with ✓): "${tc.offerStack?.bonus3 || ''}"
- Original price (strikethrough, large): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"
- Final price (GIGANTIC, accent color, glowing): "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings badge: "${tc.offerStack?.savings || ''}"
- Limited stock (urgent badge): "${tc.offerStack?.limitedStock || ''}"
- Action headline (very large, bold, gradient accent): "${tc.cta?.headline || ''}"
- Action subtitle (persuasive line below): "${tc.cta?.subtitle || ''}"
- Urgency line (amber/yellow, pulsing feel): "${tc.cta?.urgency || ''}"
- Action button text (large accent pill, white bold text): "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    // Detailed (4 blocks) — rich detail, all product info
    const detailedPrompts = [
      // 1 — Hero + Technical Specs
      `${vStitch}${TALL_RATIO}${visualStyles.hero}\n\nCreate a single cohesive vertical composition for "${productName}" — the first image of a detailed landing page.

Starting from the top, seamlessly integrate a product hero:
- The product as the undeniable hero — magazine-cover quality editorial photography.
- ${lightingStyle} lighting with dramatic shadows, realistic reflections on a glossy surface, and ${hex} color-tinted rim lights.
- Volumetric fog/haze behind the product, floating particles, bokeh circles, subtle lens flares.
- The flag of ${targetCountry} as a small elegant metallic badge.
- Background: rich dark gradient with subtle geometric patterns, mesh gradients using ${hex} tones.
- The product should look like it costs 10x its actual price — pure luxury presentation.

Flowing naturally downward (same background, no dividers), include technical specifications:
- Engineering blueprint aesthetic meets premium Apple product page.
- The product shown from a technical angle with thin, elegant annotation lines pointing to 4 key specs/features.
- Each spec has a glass-morphism card with icon + title (no long descriptions).
- Subtle X-ray/cutaway hints revealing internal quality and precision engineering.
- Background transitions from the hero's atmospheric darkness to a slightly lighter technical zone with grid/blueprint patterns.${offerPrompt}${variantsPrompt}

${typoHeader}
- Product label (short, localized): "${productTextLabel || ''}"
- Headline (MASSIVE, ultra-bold): "${tc.hero?.headline || ''}"
- Subtitle (elegant, lighter): "${tc.hero?.subtitle || ''}"
- Tagline (medium, below subtitle): "${tc.hero?.tagline || ''}"
- Price (accent glass pill): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}
- Features title: "${tc.features?.title || ''}"
- Spec 1 (bold): "${tc.features?.f1 || ''}"
- Spec 1 detail: "${tc.features?.f1desc || ''}"
- Spec 2 (bold): "${tc.features?.f2 || ''}"
- Spec 2 detail: "${tc.features?.f2desc || ''}"
- Spec 3 (bold): "${tc.features?.f3 || ''}"
- Spec 3 detail: "${tc.features?.f3desc || ''}"
- Spec 4 (bold): "${tc.features?.f4 || ''}"
- Spec 4 detail: "${tc.features?.f4desc || ''}"
- Specifications title: "${tc.specs?.title || ''}"
- Spec detail 1: "${tc.specs?.s1 || ''}"
- Spec detail 2: "${tc.specs?.s2 || ''}"
- Spec detail 3: "${tc.specs?.s3 || ''}"
${productRef}`,

      // 2 — Before/After + Social Proof + Comparison
      `${vStitch}${TALL_RATIO}${visualStyles.socialProof}\n\nCreate a single cohesive vertical composition for "${productName}" — the second image of a detailed landing page.

Starting from the top, seamlessly integrate a before/after transformation:
- A dramatic split showing the problem vs. solution:
  * Before zone (use the before label from Typography): desaturated, cold, blurred/grainy — a person/scene struggling without the product. Muted, lifeless.
  * After zone (use the after label from Typography): vibrant, warm, sharp — the same person/scene thriving WITH the product. Rich ${hex} color grading.
- The transition is a dramatic ${hex} luminous sweep or gradient — cinematic and impactful.

Continuing seamlessly downward (same background), integrate customer reviews:
- Display the testimonials section title (from Typography below) prominently.
- 3 testimonial cards with editorial-quality portraits of people from ${targetCountry}.
- ${isRTL ? 'Glass-morphism cards with 5-star ratings, customer names, and one short endorsement chip only.' : 'Glass-morphism quote cards with 5-star ratings, customer quotes, and names.'}
- Warm, authentic feel — these should look like real satisfied customers.

Further down in the same continuous scene, integrate a comparison table:
- Display the comparison section title (from Typography below) above the table.
- Sleek table: the product column glowing in ${hex} with green checkmarks vs. grey competitor columns with red X marks.
- CRITICAL — COMPETITOR IMAGES: Do NOT show the same product photo for competitors. Instead use dark silhouettes, blurred outlines, or question mark placeholders. Competitors must look anonymous and inferior.
- 5-6 comparison points. All row labels must be in ${language}. The product clearly dominates every row.
- Premium glass-morphism table styling.

${typoHeader}
- Before label (faded): "${tc.beforeAfter?.beforeLabel || ''}"
- After label (accent glow): "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Problem detail: "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
- Solution detail: "${tc.beforeAfter?.solutionDetail || ''}"
${socialProofTypography}
- Comparison section title (bold): "${tc.comparison?.title || ''}"
- Comparison subtitle: "${tc.comparison?.subtitle || ''}"
${productRef}`,

      // 3 — How to Use + Shipping + Trust
      `${vStitch}${TALL_RATIO}${visualStyles.shipping}\n\nCreate a single cohesive vertical composition for "${productName}" — the third image of a detailed landing page.

Starting from the top, seamlessly integrate a step-by-step usage guide:
- Display the usage guide title (from Typography below) prominently.
- Three numbered steps flowing vertically, each with:
  * Large circled number (1, 2, 3) with ${hex} gradient fill
  * Lifestyle photo of a real person using the product at that step (warm, inviting, ${targetCountry} setting)
  * Glass-morphism card with step instruction
  * Connecting lines/gradient flow between steps

Continuing seamlessly downward (same background), integrate delivery information:
- ${targetCountry} flag displayed prominently (realistic waving flag or premium badge).
- Delivery visualization: sleek package, route illustration, timeline graphic.
- Payment method icons as glass badges.

Further down in the same continuous scene, integrate trust badges:
- Display the guarantee section title (from Typography below) above the badges.
- 3 premium trust badges (shield icon, truck icon, guarantee icon) in glass-morphism cards with ${hex} accents.${deliveryPrompt}

${typoHeader}
- Usage guide title: "${tc.howToUse?.title || ''}"
- Step 1 (bold): "${tc.howToUse?.step1 || ''}"
- Step 1 detail: "${tc.howToUse?.step1desc || ''}"
- Step 2 (bold): "${tc.howToUse?.step2 || ''}"
- Step 2 detail: "${tc.howToUse?.step2desc || ''}"
- Step 3 (bold): "${tc.howToUse?.step3 || ''}"
- Step 3 detail: "${tc.howToUse?.step3desc || ''}"
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Shipping detail: "${tc.shipping?.detail || ''}"
- Guarantee section title (bold): "${tc.guarantee?.title || ''}"
- Trust 1 (bold): "${tc.guarantee?.line1 || ''}"
- Trust 1 detail: "${tc.guarantee?.line1desc || ''}"
- Trust 2 (bold): "${tc.guarantee?.line2 || ''}"
- Trust 2 detail: "${tc.guarantee?.line2desc || ''}"
- Trust 3 (bold): "${tc.guarantee?.line3 || ''}"
- Trust 3 detail: "${tc.guarantee?.line3desc || ''}"
${productRef}`,

      // 4 — Offer Stack + Final CTA
      `${vStitch}${TALL_RATIO}${visualStyles.cta}\n\nCreate a single cohesive vertical composition for "${productName}" — the fourth and final image, the grand finale.

Starting from the top, seamlessly integrate the exclusive offer:
- Display the offer headline (from Typography below) prominently.
- Product surrounded by floating bonus items in ${hex} glow, sparkle particles, VIP exclusive feel.
- Each bonus as a glass card with green checkmark.
- Dramatic price comparison: original price with bold strikethrough → HUGE final price in ${hex} glow.
- Savings badge prominently displayed.

Further down in the same continuous scene, integrate the call-to-action:
- Extreme visual intensity: ${hex} light rays, particles, lens flares, volumetric glow bursting from the product.
- Very large action button: ${hex} pill, bold white text, 3D shadow, pulsing glow effect.
- Urgency: countdown-style element, limited-stock badge, warning/fire visuals.
- Movie poster meets luxury ad meets Black Friday energy.${offerPrompt}${variantsPrompt}

${typoHeader}
- Offer headline (bold, accent color): "${tc.offerStack?.headline || ''}"
- Offer subtitle: "${tc.offerStack?.subtitle || ''}"
- Bonus 1 ✓: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2 ✓: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3 ✓: "${tc.offerStack?.bonus3 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"
- Final price (GIGANTIC, accent color): "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock (urgent badge): "${tc.offerStack?.limitedStock || ''}"
- Action headline (very large, bold): "${tc.cta?.headline || ''}"
- Action subtitle: "${tc.cta?.subtitle || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Action button text (accent pill): "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    // Simple (3 blocks) — clean, effective, all essentials
    const simplePrompts = [
      // 1 — Hero + Benefits + Feature Zoom
      `${vStitch}${TALL_RATIO}${visualStyles.hero}\n\nCreate a single cohesive vertical composition for "${productName}" — the first image of a clean, high-converting landing page.

Starting from the top, seamlessly integrate the product hero:
- The product commands the frame with stunning ${lightingStyle} lighting, dramatic ${hex} rim lights, reflections on a glossy dark surface, volumetric fog, and bokeh.
- This must look like a professional product photoshoot — Apple keynote presentation quality.
- The flag of ${targetCountry} as an elegant small metallic badge.
- The product should look irresistible, premium, and worth every penny.

Continuing seamlessly downward (same background), integrate 4 key benefits:
- Display the features section title (from Typography below) if provided.
- Four benefit callouts arranged elegantly around or below the product.
- Each benefit has: a small premium icon (line-art style), and a short bold text phrase.
- Glass-morphism cards or subtle floating labels connected to the product with thin elegant lines.
- The benefits should feel like they're orbiting the product — part of its aura.

Further down in the same continuous scene, integrate a feature close-up:
- Extreme macro close-up of the product's key differentiating feature.
- Show material quality, texture detail, precision craftsmanship.
- Glass-morphism info card highlighting the feature name.
- Seamless transition from the benefits section above.${offerPrompt}${variantsPrompt}

${typoHeader}
- Product label (bold, LARGE, localized): "${productTextLabel || ''}"
- Subtitle (elegant): "${tc.hero?.subtitle || ''}"
- Tagline (medium, below subtitle): "${tc.hero?.tagline || ''}"
- Price badge (accent glass pill): "${price} ${currency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${currency}"` : ''}
- Features title: "${tc.features?.title || ''}"
- Benefit 1 (bold): "${tc.features?.f1 || ''}"
- Benefit 1 detail: "${tc.features?.f1desc || ''}"
- Benefit 2 (bold): "${tc.features?.f2 || ''}"
- Benefit 2 detail: "${tc.features?.f2desc || ''}"
- Benefit 3 (bold): "${tc.features?.f3 || ''}"
- Benefit 3 detail: "${tc.features?.f3desc || ''}"
- Benefit 4 (bold): "${tc.features?.f4 || ''}"
- Benefit 4 detail: "${tc.features?.f4desc || ''}"
- Feature detail headline: "${tc.featureZoom?.headline || ''}"
- Feature detail description: "${tc.featureZoom?.detail || ''}"
${productRef}`,

      // 2 — Before/After + Social Proof + How to Use
      `${vStitch}${TALL_RATIO}${visualStyles.socialProof}\n\nCreate a single cohesive vertical composition for "${productName}" — the second image of a clean landing page.

Starting from the top, seamlessly integrate a before/after transformation:
- Dramatic split composition showing the problem (desaturated, cold, blurred) vs. the solution (vibrant, warm, ${hex}-tinted).
- Before (use the before label from Typography): a person struggling without the product — muted, frustrating, lifeless.
- After (use the after label from Typography): same person thriving with the product — warm, happy, glowing.
- The transition is a dramatic ${hex} luminous sweep between the two halves.
- Editorial photography quality — cinematic lighting in both scenes.

Continuing seamlessly downward (same background), integrate customer reviews:
- Display the testimonials section title (from Typography below) prominently.
- Three glass-morphism testimonial cards staggered for depth.
- Each card: realistic portrait of a person from ${targetCountry}, 5 gold stars, quote text and customer name.
- Warm, authentic, trustworthy feel. Diverse ages and expressions of genuine satisfaction.

Further down in the same continuous scene, integrate step-by-step usage:
- Display the usage guide title (from Typography below).
- Three numbered steps arranged vertically with connecting flow lines.
- Each step: large ${hex} circled number, lifestyle photo of product in use, glass card with instruction.
- Warm, inviting photography in a ${targetCountry} home setting.

${typoHeader}
- Before label (faded): "${tc.beforeAfter?.beforeLabel || ''}"
- After label (accent glow): "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Problem detail: "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
- Solution detail: "${tc.beforeAfter?.solutionDetail || ''}"
${socialProofTypography}
- Usage guide title: "${tc.howToUse?.title || ''}"
- Step 1 (bold): "${tc.howToUse?.step1 || ''}"
- Step 1 detail: "${tc.howToUse?.step1desc || ''}"
- Step 2 (bold): "${tc.howToUse?.step2 || ''}"
- Step 2 detail: "${tc.howToUse?.step2desc || ''}"
- Step 3 (bold): "${tc.howToUse?.step3 || ''}"
- Step 3 detail: "${tc.howToUse?.step3desc || ''}"
${productRef}`,

      // 3 — Shipping + Trust + Offer + CTA
      `${vStitch}${TALL_RATIO}${visualStyles.cta}\n\nCreate a single cohesive vertical composition for "${productName}" — the third and final image. This must be the most visually explosive and conversion-driving image of the set.

Starting from the top, seamlessly integrate delivery and trust:
- The flag of ${targetCountry} displayed prominently — realistic waving flag or premium holographic badge.
- Premium delivery visualization: sleek branded package, delivery timeline graphic, route illustration.
- Display the guarantee section title (from Typography below) above the badges.
- 3 trust badges in a row: shield (security), truck (free shipping), circular arrow (money-back guarantee).
- Each badge in a glass-morphism card with ${hex} icon color.

Continuing seamlessly downward (same background), integrate the exclusive offer:
- Display the offer headline (from Typography below) prominently.
- The product surrounded by bonus items floating in ${hex} glow with sparkle particles.
- Each bonus listed as a floating glass card with green checkmark ✓.
- Dramatic price comparison:
  * Original price: large with bold red strikethrough
  * Final price: ENORMOUS, ${hex} colored, glowing, impossible to miss
  * Savings badge displayed prominently

Further down in the same continuous scene, integrate the call-to-action:
- Extreme visual intensity: ${hex} light rays bursting from the product, particles, lens flares, volumetric glow.
- Very large action button: ${hex} pill, bold white text, 3D depth with shadow.
- Urgency: limited-stock badge, countdown-style element, fire/warning visuals.${deliveryPrompt}${offerPrompt}${variantsPrompt}

${typoHeader}
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Shipping detail: "${tc.shipping?.detail || ''}"
- Guarantee section title (bold): "${tc.guarantee?.title || ''}"
- Trust 1 (bold): "${tc.guarantee?.line1 || ''}"
- Trust 1 detail: "${tc.guarantee?.line1desc || ''}"
- Trust 2 (bold): "${tc.guarantee?.line2 || ''}"
- Trust 2 detail: "${tc.guarantee?.line2desc || ''}"
- Trust 3 (bold): "${tc.guarantee?.line3 || ''}"
- Trust 3 detail: "${tc.guarantee?.line3desc || ''}"
- Offer headline: "${tc.offerStack?.headline || ''}"
- Offer subtitle: "${tc.offerStack?.subtitle || ''}"
- Bonus 1 ✓: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2 ✓: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3 ✓: "${tc.offerStack?.bonus3 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + currency}${compareToPrice ? ' ' + currency : ''}"
- Final price (GIGANTIC, accent color): "${tc.offerStack?.finalPrice || price + ' ' + currency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock (urgent): "${tc.offerStack?.limitedStock || ''}"
- Action headline (very large, bold): "${tc.cta?.headline || ''}"
- Action subtitle: "${tc.cta?.subtitle || ''}"
- Urgency (amber): "${tc.cta?.urgency || ''}"
- Action button text (accent pill): "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    const selectedType = (lpType || 'simple') as string;
    let imagePrompts = selectedType === 'advanced' ? advancedPrompts
      : selectedType === 'detailed' ? detailedPrompts
      : simplePrompts;

    // ── RTL Typography Stripping ──
    // For Arabic/RTL, remove all "detail", "description", "smaller", "subtitle" Typography lines
    // so the image model never attempts to render small Arabic text (which it garbles).
    // Only keep bold headlines, prices, button text, and short labels.
    if (isRTL) {
      const stripSmallTypography = (prompt: string): string => {
        return prompt.split('\n').filter(line => {
          // Only filter Typography lines (lines starting with "- " that contain a quoted value)
          const trimmed = line.trim();
          if (!trimmed.startsWith('- ') || !trimmed.includes('"')) return true;
          // Keep lines with bold/MASSIVE/GIGANTIC/accent/price/button/pill/strikethrough/urgent
          const lower = trimmed.toLowerCase();
          if (lower.includes('(bold') || lower.includes('massive') || lower.includes('gigantic') || 
              lower.includes('price') || lower.includes('button') || lower.includes('pill') || 
              lower.includes('strikethrough') || lower.includes('urgent') || lower.includes('accent') ||
              lower.includes('product label') || lower.includes('headline') || lower.includes('title') ||
              lower.includes('before label') || lower.includes('after label') ||
              lower.includes('bonus') || lower.includes('savings') || lower.includes('limited stock') ||
              lower.includes('stats line')) return true;
          // Remove lines with detail/description/smaller/subtitle/elegant/medium/muted/faded/small
          if (lower.includes('detail') || lower.includes('desc') || lower.includes('smaller') || 
              lower.includes('subtitle') || lower.includes('elegant') || lower.includes('medium') ||
              lower.includes('muted') || lower.includes('faded') || lower.includes('small') ||
              lower.includes('quote') || lower.includes('payment') || lower.includes('delivery info') ||
              lower.includes('shipping detail')) return false;
          return true;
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
