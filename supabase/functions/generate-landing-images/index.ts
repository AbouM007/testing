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
    const { productName, productDescription, targetCountry, price, currency, language, styleSeed, productImageBase64, productImageUrl, lpType, offer, delivery, variants, compareToPrice, specialRequest, generationFlow } = body;
    const useKieAi = generationFlow === 'test_lp';

    const mood = styleSeed?.mood || 'premium';
    const lightingStyle = styleSeed?.lightingStyle || 'studio';
    const cameraAngle = styleSeed?.cameraAngle || 'hero';
    // Support both legacy single hex string and new array format
    const rawHex = styleSeed?.hex;
    const hexArray: string[] = Array.isArray(rawHex) ? rawHex : (rawHex ? [rawHex] : []);
    const hex = hexArray[0] || '#7C3AED';
    const accentColors = hexArray.slice(1);
    console.log(`Brand colors: hex=${hex}, accentColors=[${accentColors.join(', ')}], rawHex=${JSON.stringify(rawHex)}, hexArray=[${hexArray.join(', ')}]`);
    if (useKieAi) console.log(`🧪 TEST LP MODE: Using Kie.ai Nano Banana 2 for image generation`);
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

    const isRTL = (() => {
      const l = language.toLowerCase();
      return l.includes('arabic') || l.includes('darija') || l.includes('hebrew') 
        || l.includes('persian') || l.includes('farsi') || l.includes('dari') 
        || l.includes('urdu') || l.includes('pashto');
    })();
    const textDir = isRTL ? 'right-to-left (RTL)' : 'left-to-right';
    const fakeOriginal = compareToPrice ? Number(compareToPrice) : Math.round(Number(price) * 1.8);

    // ── Localized currency display ──
    const CURRENCY_LOCALIZED: Record<string, Record<string, string>> = {
      MAD: { ar: 'د.م', fr: 'DH', en: 'MAD', default: 'د.م' },
      USD: { ar: 'دولار', fr: '$', en: '$', es: '$', de: '$', default: '$' },
      EUR: { ar: 'يورو', fr: '€', en: '€', es: '€', de: '€', default: '€' },
      GBP: { ar: 'جنيه', fr: '£', en: '£', default: '£' },
      JPY: { ar: 'ين', ja: '円', en: '¥', default: '¥' },
      CAD: { ar: 'دولار كندي', fr: '$ CA', en: 'C$', default: 'C$' },
      AUD: { ar: 'دولار أسترالي', en: 'A$', default: 'A$' },
      NZD: { en: 'NZ$', default: 'NZ$' },
      BRL: { ar: 'ريال', pt: 'R$', en: 'R$', default: 'R$' },
      INR: { ar: 'روبية', hi: '₹', en: '₹', default: '₹' },
      PKR: { ar: 'روپیہ', ur: '₨', en: '₨', default: '₨' },
      BDT: { en: '৳', default: '৳' },
      MXN: { ar: 'بيسو', es: '$', en: 'MXN', default: 'MXN' },
      COP: { es: '$', en: 'COP', default: '$' },
      ARS: { es: '$', en: 'ARS', default: '$' },
      CLP: { es: '$', en: 'CLP', default: '$' },
      PEN: { es: 'S/', en: 'S/', default: 'S/' },
      SAR: { ar: 'ر.س', en: 'SAR', default: 'ر.س' },
      AED: { ar: 'د.إ', en: 'AED', default: 'د.إ' },
      QAR: { ar: 'ر.ق', en: 'QAR', default: 'ر.ق' },
      KWD: { ar: 'د.ك', en: 'KWD', default: 'د.ك' },
      BHD: { ar: 'د.ب', en: 'BHD', default: 'د.ب' },
      OMR: { ar: 'ر.ع', en: 'OMR', default: 'ر.ع' },
      JOD: { ar: 'د.أ', en: 'JOD', default: 'د.أ' },
      LBP: { ar: 'ل.ل', en: 'LBP', default: 'ل.ل' },
      IQD: { ar: 'د.ع', en: 'IQD', default: 'د.ع' },
      SYP: { ar: 'ل.س', en: 'SYP', default: 'ل.س' },
      LYD: { ar: 'د.ل', en: 'LYD', default: 'د.ل' },
      SDG: { ar: 'ج.س', en: 'SDG', default: 'ج.س' },
      YER: { ar: 'ر.ي', en: 'YER', default: 'ر.ي' },
      EGP: { ar: 'ج.م', en: 'E£', default: 'ج.م' },
      TRY: { ar: 'ليرة', tr: '₺', en: '₺', default: '₺' },
      KRW: { ar: 'وون', ko: '₩', en: '₩', default: '₩' },
      DZD: { ar: 'د.ج', fr: 'DA', en: 'DZD', default: 'د.ج' },
      TND: { ar: 'د.ت', fr: 'DT', en: 'TND', default: 'د.ت' },
      MRU: { ar: 'أ.م', fr: 'MRU', en: 'MRU', default: 'أ.م' },
      CNY: { en: '¥', zh: '元', default: '¥' },
      TWD: { en: 'NT$', zh: 'NT$', default: 'NT$' },
      THB: { en: '฿', default: '฿' },
      VND: { en: '₫', default: '₫' },
      IDR: { en: 'Rp', default: 'Rp' },
      MYR: { en: 'RM', default: 'RM' },
      PHP: { en: '₱', default: '₱' },
      SGD: { en: 'S$', default: 'S$' },
      ILS: { ar: '₪', he: '₪', en: '₪', default: '₪' },
      IRR: { fa: 'ریال', ar: 'ریال', en: 'IRR', default: 'ریال' },
      NGN: { en: '₦', default: '₦' },
      GHS: { en: 'GH₵', default: 'GH₵' },
      KES: { en: 'KSh', default: 'KSh' },
      ZAR: { en: 'R', default: 'R' },
      CHF: { fr: 'CHF', de: 'Fr.', en: 'CHF', default: 'CHF' },
      SEK: { en: 'kr', default: 'kr' },
      NOK: { en: 'kr', default: 'kr' },
      DKK: { en: 'kr', default: 'kr' },
      PLN: { en: 'zł', default: 'zł' },
      CZK: { en: 'Kč', default: 'Kč' },
      HUF: { en: 'Ft', default: 'Ft' },
      RON: { en: 'lei', default: 'lei' },
      RUB: { ru: '₽', en: '₽', default: '₽' },
      UAH: { uk: '₴', en: '₴', default: '₴' },
      XOF: { fr: 'CFA', en: 'CFA', default: 'CFA' },
      XAF: { fr: 'FCFA', en: 'FCFA', default: 'FCFA' },
      SOS: { en: 'Sh', default: 'Sh' },
      ETB: { en: 'Br', default: 'Br' },
      TZS: { en: 'TSh', default: 'TSh' },
      UGX: { en: 'USh', default: 'USh' },
    };
    const langKey = (() => {
      const l = language.toLowerCase();
      if (l.includes('arabic') || l.includes('darija')) return 'ar';
      if (l.includes('french')) return 'fr';
      if (l.includes('english')) return 'en';
      if (l.includes('spanish')) return 'es';
      if (l.includes('german') || l.includes('deutsch') || l.includes('schweizer')) return 'de';
      if (l.includes('japanese')) return 'ja';
      if (l.includes('portuguese')) return 'pt';
      if (l.includes('hindi')) return 'hi';
      if (l.includes('korean')) return 'ko';
      if (l.includes('turkish')) return 'tr';
      if (l.includes('italian')) return 'it';
      if (l.includes('dutch')) return 'nl';
      if (l.includes('persian') || l.includes('farsi') || l.includes('dari')) return 'fa';
      if (l.includes('hebrew')) return 'he';
      if (l.includes('urdu')) return 'ur';
      if (l.includes('russian')) return 'ru';
      if (l.includes('chinese') || l.includes('mandarin')) return 'zh';
      if (l.includes('ukrainian')) return 'uk';
      return 'en';
    })();
    const localizedCurrency = CURRENCY_LOCALIZED[currency]?.[langKey] || CURRENCY_LOCALIZED[currency]?.default || currency;
    console.log(`Currency localized: ${currency} → ${localizedCurrency} (lang: ${langKey}, dialect: ${language})`);

    // ── Localized micro-trust labels (for image prompts) ──
    const MICRO_TRUST: Record<string, { moneyBack: string; fastShip: string; cod: string; secure: string; topRated: string; verified: string; satisfaction: string }> = {
      ar: { moneyBack: '🔄 استرجاع مضمون', fastShip: '🚚 توصيل سريع', cod: '💵 الدفع عند الاستلام', secure: '🔒 دفع آمن', topRated: '⭐ الأعلى تقييماً', verified: '✅ موثّق', satisfaction: '💯 رضا تام' },
      fr: { moneyBack: '🔄 Satisfait ou remboursé', fastShip: '🚚 Livraison rapide', cod: '💵 Paiement à la livraison', secure: '🔒 Paiement sécurisé', topRated: '⭐ Mieux noté', verified: '✅ Vérifié', satisfaction: '💯 Satisfaction garantie' },
      es: { moneyBack: '🔄 Devolución garantizada', fastShip: '🚚 Envío rápido', cod: '💵 Pago contra entrega', secure: '🔒 Pago seguro', topRated: '⭐ Mejor valorado', verified: '✅ Verificado', satisfaction: '💯 Satisfacción garantizada' },
      de: { moneyBack: '🔄 Geld-zurück-Garantie', fastShip: '🚚 Schneller Versand', cod: '💵 Nachnahme', secure: '🔒 Sichere Zahlung', topRated: '⭐ Bestbewertet', verified: '✅ Verifiziert', satisfaction: '💯 Zufriedenheitsgarantie' },
      ja: { moneyBack: '🔄 返金保証', fastShip: '🚚 迅速配送', cod: '💵 代引き可', secure: '🔒 安全決済', topRated: '⭐ 最高評価', verified: '✅ 認証済み', satisfaction: '💯 満足保証' },
      pt: { moneyBack: '🔄 Garantia de devolução', fastShip: '🚚 Entrega rápida', cod: '💵 Pagamento na entrega', secure: '🔒 Pagamento seguro', topRated: '⭐ Mais bem avaliado', verified: '✅ Verificado', satisfaction: '💯 Satisfação garantida' },
      ko: { moneyBack: '🔄 환불 보장', fastShip: '🚚 빠른 배송', cod: '💵 착불 가능', secure: '🔒 안전 결제', topRated: '⭐ 최고 평점', verified: '✅ 인증됨', satisfaction: '💯 만족 보장' },
      hi: { moneyBack: '🔄 वापसी गारंटी', fastShip: '🚚 तेज़ डिलीवरी', cod: '💵 कैश ऑन डिलीवरी', secure: '🔒 सुरक्षित भुगतान', topRated: '⭐ सर्वोच्च रेटिंग', verified: '✅ सत्यापित', satisfaction: '💯 संतुष्टि गारंटी' },
      tr: { moneyBack: '🔄 Para iade garantisi', fastShip: '🚚 Hızlı kargo', cod: '💵 Kapıda ödeme', secure: '🔒 Güvenli ödeme', topRated: '⭐ En çok beğenilen', verified: '✅ Onaylı', satisfaction: '💯 Memnuniyet garantisi' },
      it: { moneyBack: '🔄 Reso garantito', fastShip: '🚚 Spedizione rapida', cod: '💵 Pagamento alla consegna', secure: '🔒 Pagamento sicuro', topRated: '⭐ Il più votato', verified: '✅ Verificato', satisfaction: '💯 Soddisfazione garantita' },
      nl: { moneyBack: '🔄 Geld-terug-garantie', fastShip: '🚚 Snelle verzending', cod: '💵 Betaling bij levering', secure: '🔒 Veilige betaling', topRated: '⭐ Best beoordeeld', verified: '✅ Geverifieerd', satisfaction: '💯 Tevredenheidsgarantie' },
      en: { moneyBack: '🔄 Money-back guarantee', fastShip: '🚚 Fast shipping', cod: '💵 Cash on delivery', secure: '🔒 Secure payment', topRated: '⭐ Top rated', verified: '✅ Verified', satisfaction: '💯 100% Satisfaction' },
    };
    const trust = MICRO_TRUST[langKey] || MICRO_TRUST.en;
    const trustPills4 = `${trust.moneyBack} | ${trust.fastShip} | ${trust.cod} | ${trust.secure}`;
    const trustPills5 = `${trustPills4} | ${trust.topRated}`;
    const trustPills6 = `${trustPills5} | ${trust.verified}`;

    // ── Localized section labels for image prompts ──
    const SECTION_LABELS: Record<string, { whyChooseUs: string; faq: string; specs: string; ourPromise: string; trustedBy: string; joinCustomers: string; premiumPackage: string; qualityLabel: string; sustainLabel: string; customerFirst: string }> = {
      ar: { whyChooseUs: '🏆 لماذا نحن الأفضل', faq: '❓ أسئلة شائعة', specs: '📐 المواصفات التقنية', ourPromise: '🌟 وعدنا', trustedBy: '✅ موثوق من طرف', joinCustomers: '💬 انضم إلى', premiumPackage: '🎁 باقة متكاملة', qualityLabel: '🎯 جودة عالية', sustainLabel: '💚 منتج أصلي', customerFirst: '🤝 العميل أولاً' },
      fr: { whyChooseUs: '🏆 Pourquoi nous choisir', faq: '❓ Questions fréquentes', specs: '📐 Spécifications techniques', ourPromise: '🌟 Notre promesse', trustedBy: '✅ Fait confiance par', joinCustomers: '💬 Rejoignez', premiumPackage: '🎁 Pack premium inclus', qualityLabel: '🎯 Qualité', sustainLabel: '💚 Authenticité', customerFirst: '🤝 Client d\'abord' },
      es: { whyChooseUs: '🏆 Por qué elegirnos', faq: '❓ Preguntas frecuentes', specs: '📐 Especificaciones', ourPromise: '🌟 Nuestra promesa', trustedBy: '✅ Confiado por', joinCustomers: '💬 Únete a', premiumPackage: '🎁 Paquete premium incluido', qualityLabel: '🎯 Calidad', sustainLabel: '💚 Autenticidad', customerFirst: '🤝 Cliente primero' },
      de: { whyChooseUs: '🏆 Warum wir', faq: '❓ Häufige Fragen', specs: '📐 Technische Daten', ourPromise: '🌟 Unser Versprechen', trustedBy: '✅ Vertraut von', joinCustomers: '💬 Schließen Sie sich an', premiumPackage: '🎁 Premium-Paket inklusive', qualityLabel: '🎯 Qualität', sustainLabel: '💚 Authentizität', customerFirst: '🤝 Kunde zuerst' },
      ja: { whyChooseUs: '🏆 選ばれる理由', faq: '❓ よくある質問', specs: '📐 仕様', ourPromise: '🌟 私たちの約束', trustedBy: '✅ 信頼の実績', joinCustomers: '💬 ご愛用者', premiumPackage: '🎁 プレミアムパッケージ付き', qualityLabel: '🎯 高品質', sustainLabel: '💚 本物', customerFirst: '🤝 お客様第一' },
      pt: { whyChooseUs: '🏆 Por que nos escolher', faq: '❓ Perguntas frequentes', specs: '📐 Especificações', ourPromise: '🌟 Nossa promessa', trustedBy: '✅ Confiado por', joinCustomers: '💬 Junte-se a', premiumPackage: '🎁 Pacote premium incluído', qualityLabel: '🎯 Qualidade', sustainLabel: '💚 Autenticidade', customerFirst: '🤝 Cliente em primeiro' },
      ko: { whyChooseUs: '🏆 선택하는 이유', faq: '❓ 자주 묻는 질문', specs: '📐 사양', ourPromise: '🌟 우리의 약속', trustedBy: '✅ 신뢰받는', joinCustomers: '💬 함께하는', premiumPackage: '🎁 프리미엄 패키지 포함', qualityLabel: '🎯 품질', sustainLabel: '💚 정품', customerFirst: '🤝 고객 우선' },
      hi: { whyChooseUs: '🏆 हमें क्यों चुनें', faq: '❓ अक्सर पूछे जाने वाले सवाल', specs: '📐 विशेषताएं', ourPromise: '🌟 हमारा वादा', trustedBy: '✅ विश्वसनीय', joinCustomers: '💬 हमसे जुड़ें', premiumPackage: '🎁 प्रीमियम पैकेज शामिल', qualityLabel: '🎯 गुणवत्ता', sustainLabel: '💚 प्रामाणिक', customerFirst: '🤝 ग्राहक पहले' },
      tr: { whyChooseUs: '🏆 Neden bizi seçmelisiniz', faq: '❓ Sık sorulan sorular', specs: '📐 Teknik özellikler', ourPromise: '🌟 Vaadimiz', trustedBy: '✅ Güvenilen', joinCustomers: '💬 Katılın', premiumPackage: '🎁 Premium paket dahil', qualityLabel: '🎯 Kalite', sustainLabel: '💚 Özgünlük', customerFirst: '🤝 Müşteri öncelikli' },
      it: { whyChooseUs: '🏆 Perché sceglierci', faq: '❓ Domande frequenti', specs: '📐 Specifiche tecniche', ourPromise: '🌟 La nostra promessa', trustedBy: '✅ Scelto da', joinCustomers: '💬 Unisciti a', premiumPackage: '🎁 Pacchetto premium incluso', qualityLabel: '🎯 Qualità', sustainLabel: '💚 Autenticità', customerFirst: '🤝 Cliente al primo posto' },
      nl: { whyChooseUs: '🏆 Waarom ons kiezen', faq: '❓ Veelgestelde vragen', specs: '📐 Specificaties', ourPromise: '🌟 Onze belofte', trustedBy: '✅ Vertrouwd door', joinCustomers: '💬 Sluit u aan bij', premiumPackage: '🎁 Premium pakket inbegrepen', qualityLabel: '🎯 Kwaliteit', sustainLabel: '💚 Authenticiteit', customerFirst: '🤝 Klant eerst' },
      en: { whyChooseUs: '🏆 Why Choose Us', faq: '❓ Common Questions', specs: '📐 Technical Specifications', ourPromise: '🌟 Our Promise', trustedBy: '✅ Trusted by', joinCustomers: '💬 Join', premiumPackage: '🎁 Premium Package Included', qualityLabel: '🎯 Quality', sustainLabel: '💚 Sustainability', customerFirst: '🤝 Customer First' },
    };
    const labels = SECTION_LABELS[langKey] || SECTION_LABELS.en;

    // Build advanced context string for prompts
    const advancedContext = [
      offer ? `offer_value: ${offer}` : '',
      delivery ? `delivery_value: ${delivery}` : '',
      variants ? `variants_value: ${variants}` : '',
      compareToPrice ? `compare_to_price: ${compareToPrice} ${localizedCurrency}` : '',
      specialRequest ? `special_request: ${specialRequest}` : '',
    ].filter(Boolean).join('\n');
    const advancedPromptBlock = advancedContext ? `\n\nINTERNAL INPUT DATA (never render field names as text; use values only):\n${advancedContext}` : '';

    // ── Step 1: Generate copy ──
    // ── Dialect guidance ──
    const dialectExamples = (() => {
      const l = language.toLowerCase();
      if (l.includes('darija') || (l.includes('arabic') && l.includes('morocc'))) {
        return `
DIALECT LOCK — MOROCCAN DARIJA (CRITICAL):
You MUST write in authentic Moroccan Darija — NOT Modern Standard Arabic (MSA/Fusha), NOT Gulf Arabic, NOT Egyptian Arabic, NOT Levantine Arabic.
Darija vocabulary examples (USE THESE, not MSA equivalents):
- "بزاف" NOT "كثيراً" (a lot) | "مزيان" NOT "جيد" (good) | "شري" NOT "اشتري" (buy) | "خدام" NOT "يعمل" (works)
- "كيعجبني" NOT "يعجبني" (I like) | "فلوس" NOT "أموال" (money) | "غادي توصلك" NOT "ستصلك" (will reach you)
- "ماشي" NOT "ليس" (not) | "واخا" NOT "حسناً" (okay) | "ديال" NOT "الخاص بـ" (of) | "هاد" NOT "هذا" (this)
Sentence structure: casual, modern, conversational Moroccan. Think how a young Moroccan influencer writes — not a news anchor.`;
      }
      if (l.includes('egyptian')) {
        return `
DIALECT LOCK — EGYPTIAN ARABIC (MASRI):
Write in authentic Egyptian Arabic — NOT MSA, NOT Gulf, NOT Levantine.
Examples: "كويس" NOT "جيد" | "عايز" NOT "أريد" | "حاجة" NOT "شيء" | "كتير" NOT "كثيراً" | "دلوقتي" NOT "الآن" | "إيه" NOT "ماذا" | "ليه" NOT "لماذا" | "بتاع" NOT "الخاص بـ"
Tone: conversational, warm, relatable Egyptian.`;
      }
      if (l.includes('saudi') || l.includes('khaliji') || l.includes('gulf')) {
        return `
DIALECT LOCK — GULF/KHALIJI ARABIC:
Write in Gulf Arabic dialect. Examples: "وايد" NOT "كثيراً" | "زين" NOT "جيد" | "أبي/أبغى" NOT "أريد" | "شلون" NOT "كيف" | "يمكن" for maybe | "حلو" for nice
Tone: confident, modern Gulf style.`;
      }
      if (l.includes('levantine')) {
        return `
DIALECT LOCK — LEVANTINE ARABIC:
Write in Levantine Arabic. Examples: "كتير" NOT "كثيراً" | "منيح" NOT "جيد" | "بدي" NOT "أريد" | "شو" NOT "ماذا" | "هلق/هلأ" NOT "الآن" | "كيف" for how
Tone: warm, approachable Levantine.`;
      }
      if (l.includes('algerian')) {
        return `
DIALECT LOCK — ALGERIAN ARABIC:
Write in Algerian Derja. Mix Arabic + French naturally as Algerians do. "بزاف" for a lot | "واش" for what | "كاين" for there is | "نتاع" for of
Tone: casual, modern Algerian.`;
      }
      if (l.includes('tunisian')) {
        return `
DIALECT LOCK — TUNISIAN ARABIC:
Write in Tunisian Derja. "برشا" for a lot | "باهي" for good | "شنوة" for what | "فما" for there is | Mix Arabic + French naturally.
Tone: casual, modern Tunisian.`;
      }
      if (l.includes('iraqi')) {
        return `
DIALECT LOCK — IRAQI ARABIC:
Write in Iraqi Arabic. "هواية" for a lot | "زين" for good | "شلون" for how | "أريد" is OK | "شكو ماكو" for what's up
Tone: direct, confident Iraqi.`;
      }
      if (l.includes('modern standard arabic')) {
        return `
LANGUAGE LOCK — MODERN STANDARD ARABIC (FUSHA):
Write in formal, correct Modern Standard Arabic. Proper grammar, hamza, tashkeel optional but accuracy mandatory. No dialect mixing.`;
      }
      return '';
    })();

    const textPrompt = `You are a senior direct-response copy chief and native ${language} e-commerce editor.
Write polished landing-page copy for ONE exact product only. This copy will be rendered inside generated images, so it must be concise, elegant, specific, and error-free.
${dialectExamples}

SOURCE OF TRUTH:
- Product name: "${productName}"
- Product description: "${productDescription}"
- Target country: ${targetCountry}
- Exact language: ${language}
- Exact selling price: ${price} ${localizedCurrency}
- Currency display format: Always write the price as "${price} ${localizedCurrency}" — use "${localizedCurrency}" NOT "${currency}" for the currency symbol/name in all price fields.
${compareToPrice ? `- Exact compare-to/original price: ${compareToPrice} ${localizedCurrency}
` : ''}${advancedContext ? `${advancedContext}
` : ''}
NON-NEGOTIABLE RULES:
1. Every line must fit THIS exact product only. No category drift, no generic filler, no unrelated scenarios.
2. Use only ${language}. No English leakage, no bilingual mixing, no transliterated junk. Translate ALL product feature names, technical terms, and brand descriptors into ${language} — never leave English words like model names, feature labels, or marketing terms untranslated.
3. The copy must sound professionally written for a premium landing page — not cheesy, spammy, or awkward.
4. Keep the writing clean and minimal. Remove unnecessary information. If a line does not help conversion, clarity, trust, or product understanding, do not include it.
5. Respect the exact inputs. Do not change the product type, core benefit, target use case, price, currency, offer, delivery info, or variants.
6. Never invent unsupported claims, fake certifications, fake ingredients, fake materials, medical claims, or technical details not implied by the product.
7. Every line must be immediately understandable and visually renderable inside an image. Prefer short, strong, professional phrases.

LANGUAGE QUALITY:
1. Every word must be natural, correctly spelled, and grammatically correct in ${language}.
2. Use the version of ${language} that sounds native in ${targetCountry}.
3. For Arabic (Darija): write authentic Moroccan Darija, not stiff MSA. Keep it natural, modern, and conversational. See DIALECT LOCK above.
4. For Arabic (Standard): write correct formal Arabic with proper spelling, hamza, and natural phrasing.
5. For all languages: no literal machine-translation phrasing, no broken syntax, no strange word order.
6. Use culturally appropriate testimonial names for ${targetCountry}.
7. If the selected language is Arabic in any form, EVERY visible string must be 100% correct Arabic for that variant. If a phrase feels uncertain, overly fancy, or error-prone, rewrite it into shorter, simpler, fully correct Arabic.

COPY STYLE:
- Tone: premium, trustworthy, persuasive, clean.
- Focus on tangible benefits, believable transformation, and purchase confidence.
- Avoid fluff, empty hype, exaggerated clichés, and awkward urgency.
- Hero headline must be short, memorable, and emotionally compelling — not just the raw product title.
- Supporting lines must clarify value in a direct, elegant way.

IMAGE-RENDERING FRIENDLY WRITING:
- Keep each field visually compact and easy to typeset.
- For Arabic and Darija:
  * Use ONLY common, high-frequency Arabic/Darija words. No rare, literary, or formal vocabulary.
  * Write natural, well-formed Arabic — no artificial truncation. Quality over brevity.
  * If a phrase sounds clunky, rewrite it more naturally — don't just shorten it.
  * ZERO English words anywhere. Every single visible string must be 100% Arabic/Darija.

FINAL SELF-CHECK BEFORE RETURNING JSON:
- Does every field clearly belong to "${productName}"?
- Is every phrase natural in ${language}?${dialectExamples ? '\n- Does every phrase sound like Moroccan Darija (NOT MSA)?' : ''}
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
    "quote1": "<short natural customer endorsement in ${language}, clear and error-free>",
    "name1": "<local name>",
    "quote2": "<short natural customer endorsement in ${language}, clear and error-free>",
    "name2": "<local name>",
    "quote3": "<short natural customer endorsement in ${language}, clear and error-free>",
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
    "line3": "<cash on delivery trust promise in ${language}, max 6 words, NO emoji>",
    "line3desc": "<brief expansion of COD convenience, max 6 words>"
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
  "stats": {
    "userCount": "<believable large user count, e.g. '50,000+' or '12,500+'>",
    "satisfactionRate": "<high satisfaction percentage, e.g. '98%' or '97.5%'>",
    "rating": "<rating with star, e.g. '4.9★' or '4.8★'>",
    "reviewCount": "<believable review count, e.g. '3,200+' or '8,500+'>",
    "userCountLabel": "<'users' or 'satisfied customers' in ${language}, max 3 words>",
    "satisfactionLabel": "<'satisfaction rate' in ${language}, max 3 words>",
    "ratingLabel": "<'average rating' in ${language}, max 3 words>",
    "trendingBadge": "<'Best Seller' or 'Trending' in ${language}, max 2 words>",
    "topRatedBadge": "<'Top Rated' or 'Editor Pick' in ${language}, max 2 words>"
  },
  "offerStack": {
    "headline": "<urgent offer headline in ${language}, max 6 words>",
    "subtitle": "<short offer value line, max 8 words>",
    "bonus1": "<bonus item or perk in ${language}, max 6 words>",
    "bonus2": "<another bonus/perk in ${language}, max 6 words>",
    "bonus3": "<a third bonus/perk in ${language}, max 6 words>",
    "originalPrice": "${fakeOriginal} ${localizedCurrency}",
    "finalPrice": "${price} ${localizedCurrency}",
    "savings": "<you save X in ${language}, max 5 words>",
    "limitedStock": "<limited stock urgency phrase in ${language}, max 5 words>"
  },
  "cta": {
    "headline": "<max 5 words, urgent, in ${language}>",
    "subtitle": "<short persuasive line, max 8 words>",
    "price": "${price} ${localizedCurrency}",
    "buttonText": "<CTA in ${language}, max 3 words>",
    "urgency": "<limited stock/time urgency line in ${language}, max 6 words>"
  }
}`;

    // Use flash for initial draft (cheap), pro only for QA pass (quality)
    const textModel = 'google/gemini-2.5-flash';
    const textModelCostIn = 0.15;
    const textModelCostOut = 0.60;
    const textRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: aiHeaders,
      body: JSON.stringify({
        model: textModel,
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
        const costUsd = (inputT / 1_000_000) * textModelCostIn + (outputT / 1_000_000) * textModelCostOut;
        const resHeaders: Record<string, string> = {};
        textRes.headers.forEach((v: string, k: string) => { resHeaders[k] = v; });
        storageClient.from('generation_costs').insert({
          project_id: projectId,
          call_type: 'text',
          model: textModel,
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
        offerStack: { headline: '', subtitle: '', bonus1: '', bonus2: '', bonus3: '', originalPrice: `${fakeOriginal} ${localizedCurrency}`, finalPrice: `${price} ${localizedCurrency}`, savings: '', limitedStock: '' },
        cta: { headline: '', subtitle: '', price: `${price} ${localizedCurrency}`, buttonText: '', urgency: '' },
      };
    }

    // ── Step 1b: Deterministic pre-cleanup (fast, free, predictable) ──
    if (isRTL) {
      console.log('Running deterministic RTL pre-cleanup...');
      const maxLengths: Record<string, number> = {
        headline: 30, subtitle: 50, tagline: 40, title: 25,
        f1: 25, f2: 25, f3: 25, f4: 25,
        f1desc: 40, f2desc: 40, f3desc: 40, f4desc: 40,
        quote1: 20, quote2: 20, quote3: 20,
        step1: 30, step2: 30, step3: 30,
        buttonText: 15, trendingBadge: 12, topRatedBadge: 12,
        userCountLabel: 15, satisfactionLabel: 15, ratingLabel: 15,
        limitedStock: 25, savings: 25,
      };
      const truncateRTLFields = (obj: any, prefix = '') => {
        if (!obj || typeof obj !== 'object') return;
        for (const [k, v] of Object.entries(obj)) {
          if (typeof v === 'string') {
            const max = maxLengths[k];
            if (max && v.length > max * 2) {
              const cut = v.slice(0, max * 2);
              const lastSpace = cut.lastIndexOf(' ');
              obj[k] = lastSpace > max ? cut.slice(0, lastSpace) : cut;
              console.log(`Truncated ${prefix}${k}: ${v.length} → ${obj[k].length} chars`);
            }
          } else if (typeof v === 'object' && v !== null) {
            truncateRTLFields(v, k + '.');
          }
        }
      };
      truncateRTLFields(tc);
    }

    // ── Step 1c: COMBINED QA pass (proofread + consistency + cleanup) ──
    // Build compact payload with only visible fields to reduce token cost
    const visibleFields: any = {
      productLabel: tc.productLabel,
      hero: tc.hero,
      featureZoom: tc.featureZoom,
      features: tc.features,
      beforeAfter: tc.beforeAfter,
      socialProof: tc.socialProof,
      comparison: tc.comparison,
      guarantee: tc.guarantee,
      howToUse: tc.howToUse,
      shipping: tc.shipping,
      specs: tc.specs,
      stats: tc.stats,
      offerStack: { ...tc.offerStack },
      cta: { ...tc.cta },
    };
    // Protect price fields from QA modification
    delete visibleFields.offerStack?.originalPrice;
    delete visibleFields.offerStack?.finalPrice;
    delete visibleFields.cta?.price;

    const combinedQaPrompt = `You are a trilingual copy QA editor for premium e-commerce landing pages. Perform THREE jobs in ONE pass.
RETURN ONLY the corrected JSON — no markdown fences, no explanations, no extra keys. Keep it COMPACT (no pretty-printing).

JOB 1 — PROOFREAD (${language}):
${dialectExamples}
- Fix ALL spelling, grammar, awkward wording in ${language}.
${isRTL ? `- If unnatural or has grammar errors, REWRITE completely in natural ${language}.
- For Darija: authentic spoken Moroccan Arabic, not MSA. Darija vocabulary only.
- Every string must be 100% correct Arabic. If broken, rewrite naturally.
- Use common, high-frequency Arabic words. Replace literary or uncommon words with simpler synonyms.
- Write natural-length phrases — no artificial truncation. Quality and correctness over brevity.
- ZERO English words (except brand tokens, currency codes MAD/USD/EUR, numbers).` : `- Natural native speaker phrasing for ${targetCountry}.`}
- Hero headline: short (3-5 words), catchy — NOT the literal product name.

JOB 2 — PRODUCT CONSISTENCY:
Product: "${productName}" — ${productDescription}.
- ALL copy about THIS product only. Rewrite anything that could belong to a different product.

JOB 3 — CLEANUP:
- Remove English layout words (ZONE, STEP, CTA, HERO, BLOCK, SECTION, OFFER, TRUST, PROOF).
- Remove hex codes, font names, technical terms, design instructions.
- Keep EXACT same JSON keys.

${JSON.stringify(visibleFields)}`;

    // Use Flash for QA by default — cheap and fast
    const qaModel = 'google/gemini-2.5-flash';
    const qaModelCostIn = 0.15;
    const qaModelCostOut = 0.60;

    const protectedPrices = {
      originalPrice: tc.offerStack?.originalPrice,
      finalPrice: tc.offerStack?.finalPrice,
      ctaPrice: tc.cta?.price,
    };

    try {
      const qaRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: aiHeaders,
        body: JSON.stringify({
          model: qaModel,
          messages: [{ role: 'user', content: combinedQaPrompt }],
        }),
      });

      if (qaRes.ok) {
        const qaData = await qaRes.json();
        const qaRaw = qaData.choices?.[0]?.message?.content || '';
        const qaCleaned = qaRaw.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
        const qaCorrected = JSON.parse(qaCleaned);
        Object.assign(tc, qaCorrected);
        // Restore protected price fields
        if (tc.offerStack) {
          tc.offerStack.originalPrice = protectedPrices.originalPrice;
          tc.offerStack.finalPrice = protectedPrices.finalPrice;
        }
        if (tc.cta) tc.cta.price = protectedPrices.ctaPrice;
        console.log(`Combined QA pass completed (model: ${qaModel})`);

        if (projectId) {
          const usage = qaData?.usage || {};
          const inputT = usage.prompt_tokens || 0;
          const outputT = usage.completion_tokens || 0;
          const costUsd = (inputT / 1_000_000) * qaModelCostIn + (outputT / 1_000_000) * qaModelCostOut;
          storageClient.from('generation_costs').insert({
            project_id: projectId,
            call_type: 'combined_qa',
            model: qaModel,
            block_index: null,
            input_tokens: inputT,
            output_tokens: outputT,
            raw_usage: usage,
            cost_usd: costUsd,
          }).then(({ error }: any) => { if (error) console.error('Combined QA cost log error:', error); });
        }

        // ── Gated Pro escalation: only if Flash QA left Latin leaks in RTL ──
        if (isRTL) {
          const hasLatinLeak = (s: string): boolean => {
            const cleaned = s
              .replace(/\d+[%.,]?\d*/g, '')
              .replace(/\b[A-Z]{2,3}\b/g, '')
              .replace(/\b(HD|TV|USB|LED|LCD|WiFi|GPS|UV|SPF|pH)\b/gi, '');
            return /[a-zA-Z]{3,}/.test(cleaned);
          };
          let needsProEscalation = false;
          const checkObj = (obj: any) => {
            if (!obj || typeof obj !== 'object') return;
            for (const v of Object.values(obj)) {
              if (typeof v === 'string' && v.length > 0 && hasLatinLeak(v)) {
                needsProEscalation = true;
                console.log(`Pro escalation triggered by Latin leak: "${(v as string).slice(0, 40)}"`);
                return;
              }
              if (typeof v === 'object') checkObj(v);
            }
          };
          checkObj(tc);

          if (needsProEscalation) {
            console.log('Escalating to Pro model for Arabic cleanup...');
            const proQaPrompt = `Fix ALL English leakage in this Arabic e-commerce copy. Replace every English word with proper ${language}. Return ONLY corrected compact JSON, no markdown.
${dialectExamples}
${JSON.stringify(visibleFields)}`;
            try {
              const proRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
                method: 'POST',
                headers: aiHeaders,
                body: JSON.stringify({
                  model: 'google/gemini-2.5-pro',
                  messages: [{ role: 'user', content: proQaPrompt }],
                }),
              });
              if (proRes.ok) {
                const proData = await proRes.json();
                const proRaw = proData.choices?.[0]?.message?.content || '';
                const proCleaned = proRaw.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
                const proCorrected = JSON.parse(proCleaned);
                Object.assign(tc, proCorrected);
                if (tc.offerStack) {
                  tc.offerStack.originalPrice = protectedPrices.originalPrice;
                  tc.offerStack.finalPrice = protectedPrices.finalPrice;
                }
                if (tc.cta) tc.cta.price = protectedPrices.ctaPrice;
                console.log('Pro escalation QA completed');

                if (projectId) {
                  const usage = proData?.usage || {};
                  const inputT = usage.prompt_tokens || 0;
                  const outputT = usage.completion_tokens || 0;
                  const costUsd = (inputT / 1_000_000) * 1.25 + (outputT / 1_000_000) * 10.0;
                  storageClient.from('generation_costs').insert({
                    project_id: projectId,
                    call_type: 'pro_escalation_qa',
                    model: 'google/gemini-2.5-pro',
                    block_index: null,
                    input_tokens: inputT,
                    output_tokens: outputT,
                    raw_usage: usage,
                    cost_usd: costUsd,
                  }).then(({ error }: any) => { if (error) console.error('Pro QA cost log error:', error); });
                }
              }
            } catch (proErr) {
              console.warn('Pro escalation failed, continuing with Flash QA result:', proErr);
            }
          }
        }
      } else {
        console.warn('Combined QA pass failed, using original copy:', qaRes.status);
      }
    } catch (qaErr) {
      console.warn('Combined QA error, using original copy:', qaErr);
    }

    // ── Programmatic Arabic Sanitization ──
    // After QA, strip any remaining English words
    if (isRTL) {
      console.log('Running programmatic Arabic sanitization...');
      const hasEnglishWords = (s: string): boolean => {
        const cleaned = s
          .replace(/\d+[%.,]?\d*/g, '')
          .replace(/\b[A-Z]{2,3}\b/g, '')
          .replace(/\b(HD|TV|USB|LED|LCD|WiFi|GPS|UV|SPF|pH)\b/gi, '');
        return /[a-zA-Z]{3,}/.test(cleaned);
      };

      const sanitizeValue = (val: any, key = ''): any => {
        if (typeof val === 'string') {
          if (hasEnglishWords(val)) {
            console.log(`Stripped English-contaminated field: "${val.slice(0, 50)}..."`);
            return '';
          }
          return val;
        }
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          const result: any = {};
          for (const [k, v] of Object.entries(val)) {
            result[k] = sanitizeValue(v, k);
          }
          return result;
        }
        return val;
      };

      const protectedKeys = new Set(['price', 'originalPrice', 'finalPrice', 'currency', 'productName']);
      for (const [key, value] of Object.entries(tc)) {
        if (protectedKeys.has(key)) continue;
        if (typeof value === 'string') {
          if (hasEnglishWords(value)) {
            console.log(`Arabic sanitizer: cleared field "${key}" containing English: "${(value as string).slice(0, 40)}"`);
            (tc as any)[key] = '';
          } else {
            // No truncation — keep natural Arabic text
          }
        } else if (value && typeof value === 'object') {
          (tc as any)[key] = sanitizeValue(value);
        }
      }
      console.log('Arabic sanitization complete');
    }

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

    const socialProofTypography = isRTL
      ? `- Reviews title: "${tc.socialProof?.title || ''}"
- Stats: "${tc.socialProof?.statsLine || ''}"
- Quote 1: "${tc.socialProof?.quote1 || ''}" — ${tc.socialProof?.name1 || ''}
- Quote 2: "${tc.socialProof?.quote2 || ''}" — ${tc.socialProof?.name2 || ''}
- Quote 3: "${tc.socialProof?.quote3 || ''}" — ${tc.socialProof?.name3 || ''}`
      : `- Reviews title: "${tc.socialProof?.title || ''}"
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
  * The quoted strings below are the ONLY text to render. Everything outside quotes is an invisible layout instruction — NEVER render it as visible text.
  * If you see English words outside quotes, they are NOT text to display — ignore them completely.
  * Use ONLY premium Arabic fonts: Noto Sans Arabic, Tajawal, or Cairo.
  * Arabic letters MUST be properly connected (initial, medial, final forms). Disconnected letters = FAIL.
  * Copy each Arabic string from Typography below CHARACTER-BY-CHARACTER. Do NOT rephrase or approximate.
  * Headlines: ultra-bold, large, right-aligned. High contrast on backgrounds.
  * Render ALL Arabic text elements provided — do not skip any. Use large bold text with generous spacing between elements.
  * ZERO English words in the rendered image (except global brands like iPhone, Samsung, Nike).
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

    // ── Compute exact derived color values from user's hex for background consistency ──
    const hexToRgb = (h: string): [number, number, number] => {
      const c = h.replace('#', '');
      return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
    };
    const rgbToHex = (r: number, g: number, b: number): string =>
      '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
    const mixColor = (hex1: string, hex2: string, ratio: number): string => {
      const [r1, g1, b1] = hexToRgb(hex1);
      const [r2, g2, b2] = hexToRgb(hex2);
      return rgbToHex(r1 + (r2 - r1) * ratio, g1 + (g2 - g1) * ratio, b1 + (b2 - b1) * ratio);
    };
    const darkTintHex = mixColor('#0a0a0c', hex, 0.12); // 12% brand tint into near-black
    const smokeTintHex = mixColor('#1a1a1e', hex, 0.15); // smoke catches brand light
    const particleGlowHex = mixColor('#000000', hex, 0.6); // particles glow in brand color
    const accentSplashHex = mixColor('#0a0a0c', hex, 0.25); // nebula/splash accent

    const isTestLpSingleBlock = false; // Test LP now uses same flow as standard LP
    const isSimpleProModel = false;
    const vStitchAspect = '9:30';
    const vStitch = `You are an elite advertising art director at a top-tier agency (Wieden+Kennedy / AKQA level). You're creating ONE ultra-tall (${vStitchAspect} ratio) image block for a premium e-commerce landing page that looks like it cost $50,000 to produce.

OUTPUT REQUIREMENTS:
- Aspect ratio: ${vStitchAspect} (extremely tall portrait). Fill EVERY pixel with rich, layered, cinematic content.
- Edge-to-edge design. Zero black bars, zero empty margins, zero wasted space.
- This block is part of a vertical stack — top/bottom edges use the SAME background so blocks seamlessly merge.
${colorPalettePrompt}

COLOR CHECK (ENFORCED AT EVERY STEP): Every accent, glow, rim light, button, badge, CTA, and decorative element MUST use ${hex}. If you used any other accent color, you have FAILED. The ONLY allowed colors are: ${hex} (and its tints/shades), neutrals (black, white, grey), and gold for stars/ratings.

CINEMATIC BACKGROUND SYSTEM (CRITICAL — ALL BLOCKS MUST USE THESE EXACT COLORS):
Every block uses this EXACT multi-layered background recipe with PRECISE color values:
- BASE LAYER: Gradient from #0a0a0c (near-black) to ${darkTintHex}. NOT a flat color — a living, breathing gradient tinted with the brand color.
- SMOKE LAYER: Soft volumetric smoke/fog wisps. Smoke color: ${smokeTintHex}. Think concert stage fog under ${hex}-colored spotlights.
- PARTICLE LAYER: Floating luminous micro-particles glowing in ${particleGlowHex}. Some bokeh circles (large, soft, ~4% opacity) in ${hex} floating at random depths.
- LIGHT SPILL LAYER: Dramatic directional light beams in ${hex}. Volumetric god-rays creating depth and cinema.
- ACCENT LAYER: Subtle ${accentSplashHex} color splashes/nebula effects — organic, like watercolor dropped in water.
- TEXTURE: Ultra-fine film grain across everything.
- ALL blocks MUST share this IDENTICAL atmosphere with these EXACT color values. Same gradient (${darkTintHex}), same smoke (${smokeTintHex}), same particles (${particleGlowHex}), same color temperature. Scrolling must feel like ONE continuous cinematic world.

PRODUCT PHOTOGRAPHY STANDARD (THE STAR):
- ${lightingStyle} lighting. ${cameraAngle} angle.
- The product must look PHOTOREALISTIC — razor-sharp focus, accurate materials, natural micro-shadows, realistic surface reflections.
- THREE-POINT CINEMATIC LIGHTING: (1) Strong key light from upper-right creating crisp specular highlights. (2) Soft fill light reducing harsh shadows. (3) Dramatic ${hex}-colored rim/edge light from behind — this creates a glowing contour that lifts the product off the background like a movie poster.
- Product sits on or floats above a glossy obsidian-like reflective surface showing a mirror reflection underneath.
- HERO PRODUCT SHOTS should feel like they belong in an Apple keynote or Nike campaign — that level of polish.

TEXT RENDERING:
- Render ONLY exact strings from Typography. Labels before colons (like "Headline:") are INVISIBLE instructions.
- Maximum 4-5 text elements per section zone. Make them LARGE, BOLD, and BEAUTIFUL.
- Every character perfectly formed in ${language}. Zero gibberish, zero broken letters, zero placeholder text.
- TEXT STYLING: Headlines should have subtle text shadows or very faint outer glow for depth. Price text should POP with ${hex} color and slight glow. CTA buttons must be rendered as actual button shapes (rounded rectangle, filled ${hex}, white bold text inside).

EXACT TEXT MATCH (CRITICAL — EVERY TEXT ELEMENT):
- Every text string from Typography below must be copied EXACTLY — character by character, letter by letter.
- This includes SMALL texts: review quotes, subtitles, feature descriptions, step details, badge labels.
- Do NOT paraphrase, rearrange, abbreviate, or approximate ANY text. If the Typography says "منتج رائع بزاف", render EXACTLY "منتج رائع بزاف" — not a similar phrase.
- Small text is NOT filler — it is precise copy that must match exactly.
- If you cannot render a small text perfectly, show ONLY stars/icons instead — never show garbled or approximate text.
${isRTL ? `
ARABIC TEXT RENDERING (CRITICAL):
- Premium Arabic display fonts (these are INVISIBLE rendering instructions, NEVER show font names as text).
- Arabic letters MUST connect properly (initial/medial/final forms). Disconnected = FAILED.
- RIGHT-TO-LEFT mandatory.
- Render ALL text elements from Typography below at LARGE, BOLD sizes with generous spacing.
- Use generous spacing between text elements — well-separated text renders more accurately.
- For reviews/testimonials: show ★★★★★ gold stars + customer first name + avatar + the EXACT review quote from Typography rendered cleanly. If the quote cannot render perfectly, show only stars + name + avatar — never garbled text.
- Visible text must be Arabic script only, except numbers, currency, and true global brand tokens. No English scaffold words, no mixed-script fragments, no broken Arabic.
- If Arabic can't be rendered PERFECTLY for any text element, REPLACE it with a visual design element (icon, graphic, badge) instead. Never show broken/garbled Arabic.
` : ''}${typographyRules}

CONTENT DENSITY (BALANCED — EDITORIAL MAGAZINE FEEL):
- Aim for a 60% VISUAL / 40% TEXT balance. The image should feel like a premium magazine editorial — spacious yet intentional.
- Leave BREATHING ROOM between text elements. White space is premium, not wasted. Cluttered text kills readability and conversions.
- DENSITY ELEMENTS (use selectively, max 3-4 per block):
  * STATS COUNTERS: Large bold numbers with units — "50,000+", "98%", "4.9★". Place in small glassmorphism badges sparingly.
  * 3D-STYLE ICONS: Use colorful, rendered 3D-style icons (NOT text emoji) — checkmarks, stars, shields. Rendered as polished 3D objects matching ${hex}.
  * PRODUCT DETAIL INSETS: Small floating rounded frames showing close-ups of the product — material texture, mechanism, surface finish. Use 1-2 per block.
  * LIFESTYLE MICRO-SHOTS: Small circular inset photos showing the product in real-life use — adds relatability.
  * DECORATIVE FILLS: Subtle smoke, particles, light layered into background — prevents areas from feeling barren without adding text clutter.
- DO NOT use: progress bars, comparison micro-graphics, mini info strips, or badge clusters. These create visual noise.
- Each section should have clear visual hierarchy: ONE focal point, supporting elements around it, generous padding between zones.

DESIGN ELEMENTS VOCABULARY (use these throughout):
- Frosted translucent cards for feature cards, trust badges, review cards, and step cards.
- Rounded luminous badges for prices, discounts, and labels.
- Small accent icon circles for features and trust signals.
- Subtle horizontal separators or soft glow bars between content zones.
- Some UI elements (badges, small product shots) should appear to float with soft drop shadows, creating layered depth.

MOOD: ${mood}. Target market: ${targetCountry}.${advancedPromptBlock}

CONTINUITY REMINDER: This block is part of ONE seamless design. Background gradient to ${darkTintHex}, smoke in ${smokeTintHex}, particles in ${particleGlowHex}. ALL accents in ${hex}. ZERO deviations from these exact colors.
`;

    // ── Variants context for image prompts ──
    const variantsPrompt = variants ? `\nInternal variant data: ${variants}. Show variant options visually using swatches, labels, or multiple product shots, but never render the internal label text itself.` : '';
    const offerPrompt = offer ? `\nInternal offer data: "${offer}". Show it as a prominent localized badge/banner only if it can be rendered in the target language.` : '';
    const deliveryPrompt = delivery ? `\nInternal delivery data: "${delivery}". Show with a delivery icon only if it can be rendered fully in the target language.` : '';

    const typoHeader = isRTL
      ? `\nLocalized render strings (Copy each line below EXACTLY as written — zero rephrasing, zero approximation — never render any English labels or section names):`
      : `\nTypography (Copy each line below EXACTLY as written — zero rephrasing, zero approximation. Render ONLY these exact quoted strings in ${language}; English labels are layout instructions — NEVER render them):`;

    // ══════════════════════════════════════════════
    //  ADVANCED LP — 5 BLOCKS (the ultimate experience)
    // ══════════════════════════════════════════════
    const advancedPrompts = [

      // ── BLOCK 1: HERO — Cinematic Product Reveal ──
      `${vStitch}

BLOCK 1 of 5 — CINEMATIC HERO REVEAL for "${productName}"

Think: Apple product launch × Nike campaign × luxury perfume ad. This first impression must make jaws drop.

SCENE COMPOSITION (top to bottom):

▸ THE HEADLINE (top 10%):
- The headline text rendered MASSIVE — it should span nearly the full width. Think movie title card energy.
- Bold weight, tight letter-spacing. Slight text shadow for depth against the smoky background.
- Below it, one elegant subtitle line in thinner weight, slightly smaller. Breathing room between them.
- FLOATING BADGES at top corners: use short localized badge text from Typography only. Small but visible.

▸ THE HERO PRODUCT (10%-48%):
- The product LEVITATES above a glossy obsidian reflective surface. Its mirror reflection is visible below, gradually fading.
- DRAMATIC LIGHTING: A powerful ${hex}-colored backlight creates a radiant aura/halo BEHIND the product — like a sunrise behind a mountain. Volumetric god-rays pierce through smoke around the product edges.
- Three-point studio lighting: bright key light (upper-right), soft fill (left), strong ${hex} rim light for glowing contour edge.
- Floating ember-like particles drift around the product, caught in the light beams.
- 2 MACRO DETAIL INSETS floating near the product: small rounded frames (thin ${hex} border) showing EXTREME close-ups of the product's most interesting details (texture, mechanism, material, label). Connected to main product with subtle thin lines.
- 3D EMOJI-STYLE ICONS floating around the product: rendered as small polished 3D objects (⚡ lightning bolt, ★ star, 🛡️ shield) with subtle shadows — NOT text emoji. 3-4 of these scattered around the product adding energy and visual interest.
- A small "${tc.stats?.trendingBadge || ''}" pill badge floats near the top-left of the product area.

▸ STATS STRIP (48%-55%):
- A horizontal strip with 3-4 STATS COUNTERS in glassmorphism pill badges, evenly spaced:
  * "${tc.stats?.userCount || '50,000+'}" + "${tc.stats?.userCountLabel || ''}" 
  * "${tc.stats?.rating || '4.9★'}" + "${tc.stats?.ratingLabel || ''}"
  * "${tc.stats?.satisfactionRate || '98%'}" + "${tc.stats?.satisfactionLabel || ''}"
- Each stat: LARGE bold number in ${hex} + small label text below. Inside frosted glass pills.
- A thin gradient divider line below the strip.

▸ PRICE & VALUE (55%-72%):
- A prominent price display: the selling price rendered in LARGE bold ${hex} text with a subtle outer glow.
- If there's a compare-to/original price, show it nearby with a bold red diagonal strikethrough line through it, slightly smaller and faded.
- The price sits inside or near a premium glassmorphism card/badge — frosted glass effect, thin bright border, subtle inner glow.
- A small savings badge (bright accent like gold or green on dark) showing discount percentage or amount.
- AROUND the price card: scattered small trust badges (🛡️ Guarantee, 🚚 Free Shipping icons as small 3D rendered elements).

▸ TAGLINE & TRUST (72%-100%):
- The tagline rendered in clean, elegant typography. Premium feel.
- Below: a thin horizontal gradient divider line (fading from transparent → ${hex} → transparent).
- A MINI LIFESTYLE INSET: small rounded photo showing the product being used in a real-world context. Adds relatability.
- A ROW of 3 small trust micro-badges at the bottom: each a tiny glassmorphism card with icon + 2-word label (guarantee, shipping, COD). These fill the bottom edge.
- Product detail micro-shots in corners for visual interest.${offerPrompt}${variantsPrompt}

${typoHeader}
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${localizedCurrency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${localizedCurrency}"` : ''}
- Product label: "${productTextLabel || ''}"
- User count: "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}"
- Rating: "${tc.stats?.rating || '4.9★'} ${tc.stats?.ratingLabel || ''}"
- Satisfaction: "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"
- Trending badge: "${tc.stats?.trendingBadge || ''}"
- Top rated badge: "${tc.stats?.topRatedBadge || ''}"
${productRef}`,

      // ── BLOCK 2: FEATURES + BEFORE/AFTER ──
      `${vStitch}

BLOCK 2 of 5 — PRODUCT DEEP DIVE for "${productName}"

This block is like opening a luxury product's editorial spread in a high-end magazine. Every detail matters.

SCENE COMPOSITION (top to bottom):

▸ MULTI-ANGLE PRODUCT SHOWCASE (top 35%):
- THREE product renders arranged in an asymmetric editorial layout:
  1. MAIN SHOT (largest, ~45% of width, left or center): The product from a clean 3/4 front angle on a small floating platform/pedestal. Sharp, detailed, the "hero catalog shot."
  2. PROFILE VIEW (smaller, floating right): The product rotated ~60° showing its side/depth. Dramatic side-lighting reveals form factor and build quality.
  3. MACRO DETAIL (small floating frame, bottom-center of this zone): An extreme close-up of the product's most interesting physical detail — texture grain, mechanism, button, material weave, LED indicator, logo emboss. This shot screams "quality."
- Each shot has subtle drop shadows making them feel layered/floating. Thin ${hex} accent lines or glow traces connect them subtly.
- A small feature-zoom headline near the macro shot.

▸ FEATURES GRID (35%-70%):
- Section title at top of zone, bold and clean.
- 4 FEATURE CARDS in a 2×2 grid layout:
  * Each card: GLASSMORPHISM rectangle (frosted semi-transparent background, thin bright border, rounded corners ~12px).
  * LEFT EDGE of each card: a small solid ${hex} circle containing a white line icon relevant to that feature (⚡ lightning, 🛡️ shield, 💎 diamond, 🎯 target — rendered as clean vector-style icons, NOT emoji).
  * Card content: BOLD feature title + one short description line below in lighter weight.
  * Cards have subtle inner glow and slight elevation shadow — they look like frosted glass floating above the background.
- Between each card row, a thin subtle ${hex} horizontal line or gradient divider.

▸ BEFORE/AFTER TRANSFORMATION (70%-100%):
- A dramatic horizontal split composition:
  * LEFT HALF ("Before"): Desaturated, cold-toned, slightly blurred. Shows a relevant problem scene (relevant to what this product solves). A translucent dark overlay makes it feel gloomy. The Before label sits in a dark rounded badge.
  * RIGHT HALF ("After"): Vibrant, warm, ${hex}-tinted highlights. Shows the problem SOLVED with the product visible. Bright, optimistic, sharp focus. The After label sits in a ${hex} rounded badge.
  * DIVIDER: A dramatic diagonal gradient line (or lightning-bolt shaped cut) separates the two halves, with ${hex} glow along the edge.
  * Problem text below left half, solution text below right half — short and impactful.${variantsPrompt}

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
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
- Feature zoom headline: "${tc.featureZoom?.headline || ''}"
- Feature zoom detail: "${tc.featureZoom?.detail || ''}"
${productRef}`,

      // ── BLOCK 3: SOCIAL PROOF — Trust & Reviews ──
      `${vStitch}

BLOCK 3 of 5 — SOCIAL PROOF & CREDIBILITY for "${productName}"

This block makes the viewer think: "Everyone loves this — I need it too." Build overwhelming social proof.

SCENE COMPOSITION (top to bottom):

▸ LIFESTYLE PHOTOGRAPHY (top 35%):
- A CINEMATIC lifestyle scene showing the product IN USE in a real-world context. NOT a studio shot — this is aspirational photography:
  * A person's hands naturally holding/using the product in a relevant, beautiful setting. The setting matches the target market (${targetCountry}).
  * CINEMATIC LIGHTING: Golden hour warmth OR dramatic indoor mood lighting. Shallow depth of field — product in razor-sharp focus, background beautifully blurred with bokeh.
  * The scene tells a STORY — "this is what your life looks like with this product."
  * Color grading: warm tones with ${hex} accent highlights. Think Instagram-influencer-level photography but MORE polished.
  * The product must be clearly recognizable as "${productName}."

▸ CUSTOMER REVIEWS (35%-70%):
- Section title: bold, centered, with a subtle line or glow accent beneath it.
- 3 REVIEW CARDS arranged with slight rotation and overlap (like scattered premium postcards):
  * Each card: white/cream frosted glassmorphism background, rounded corners (~16px), subtle drop shadow creating depth.
  * Inside each card:
    - A CIRCULAR avatar (photorealistic face illustration — diverse, friendly, trustworthy) with thin ${hex} border ring.
    - Customer name below avatar, small and elegant.
    - A row of 5 GOLD ★ stars (filled, bright yellow-gold).
    - ${isRTL ? 'The EXACT review quote from Typography below the stars — rendered cleanly, character by character. If it cannot render perfectly, omit the text entirely.' : 'A short quote in elegant italic or lighter weight text.'}
  * The "featured" review card (center) is slightly larger and more prominent than the two flanking it.
  * Behind the cards: a subtle stats strip showing the metric (★ 4.9/5 — customer count).

▸ COMPARISON TABLE (70%-100%):
- Clean side-by-side comparison layout:
  * LEFT COLUMN "${productName}": Well-lit product shot, 4-5 rows with ✓ checkmarks in ${hex} circles. Each row: a short advantage text + checkmark. The column has a subtle ${hex} glow/border indicating "winner."
  * RIGHT COLUMN "Others": Dark silhouette of a generic competing product. Same rows but with ✗ marks in red/gray circles. Muted, less appealing.
  * A section title above the comparison, and a subtitle explaining why this product wins.
  * The visual weight clearly favors the left column — the viewer's eye should be drawn to YOUR product.

${typoHeader}
${socialProofTypography}
- Comparison title: "${tc.comparison?.title || ''}"
- Comparison subtitle: "${tc.comparison?.subtitle || ''}"
${productRef}`,

      // ── BLOCK 4: HOW TO USE + TRUST SIGNALS ──
      `${vStitch}

BLOCK 4 of 5 — USAGE GUIDE + SHIPPING + TRUST for "${productName}"

This block eliminates every remaining objection. "It's easy, it ships to me, and I'm fully protected."

SCENE COMPOSITION (top to bottom):

▸ 3-STEP USAGE GUIDE (top 40%):
- Section title at top: bold, clean, with a small icon (like a numbered list icon in a ${hex} circle).
- THREE STEPS arranged vertically, each step is a mini-scene:
  * STEP 1: A photorealistic vignette (small rounded frame) showing the FIRST action — unboxing, setup, or preparation. The product looks fresh and new. A LARGE circled "1" in solid ${hex} (bold number inside circle) floats to the left. Bold step title + one instruction line to the right.
  * STEP 2: Similar vignette showing the product being ACTIVELY USED — hands interacting, the key action happening. Circled "2" in ${hex}. Bold title + instruction.
  * STEP 3: The RESULT — the satisfied end state, the outcome. Circled "3" in ${hex}. Bold title + instruction.
  * CONNECTING FLOW: A subtle dotted line or gradient flow line connects step 1 → 2 → 3 vertically, creating visual continuity.
  * Each step vignette has a thin ${hex} border and subtle drop shadow, floating above the smoky background.

▸ SHIPPING INFO (40%-65%):
- A PREMIUM INFO CARD (large glassmorphism rectangle, centered):
  * TOP: A delivery truck icon or package icon in ${hex}, slightly oversized.
  * CONTENT: Shipping title bold and centered. Below: delivery time estimate to ${targetCountry}.
  * BOTTOM OF CARD: A prominent Cash on Delivery badge — clean, recognizable, trust-building.
  * If targeting Morocco/Arab countries: include a small Moroccan flag icon or country-specific delivery badge.
  * The card has a thin ${hex} top border accent and subtle inner glow.${deliveryPrompt}

▸ TRUST BADGES (65%-100%):
- Section title: guarantee/trust heading, bold.
- THREE TRUST CARDS in a horizontal row:
  * Card 1 (Free Shipping): Shield/truck icon in ${hex} circle, bold title, one-line description. Glassmorphism card.
  * Card 2 (Money-Back): Refund/arrow-back icon in ${hex} circle, bold title, one-line description. Glassmorphism card.
  * Card 3 (Cash on Delivery): Package/handshake icon in ${hex} circle, bold title, one-line description. Glassmorphism card.
  * Each card has rounded corners, frosted glass effect, subtle elevation shadow, and a thin ${hex} left or top border accent.
  * The three cards together should look like a premium "confidence strip" — professional and reassuring.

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

      // ── BLOCK 5: OFFER STACK + FINAL CTA ──
      `${vStitch}

BLOCK 5 of 5 — FINAL OFFER & CTA CLIMAX for "${productName}"

This is the CRESCENDO. Everything has built to this moment. The viewer must feel COMPELLED to act NOW. Maximum drama, maximum urgency, maximum desire.

SCENE COMPOSITION (top to bottom):

▸ THE ULTIMATE PRODUCT SHOT (top 30%):
- The product at PEAK GLAMOUR — the most dramatic presentation possible:
  * INTENSIFIED ${hex} BACKLIGHT: A powerful radiant aura/explosion of light behind the product — like a supernova. God-rays and light streaks pierce through the smoke.
  * ENERGY PARTICLES: More intense than previous blocks — glowing ember particles, light sparks, energy wisps swirling around the product. The product feels ALIVE with energy.
  * The product seems to be EMERGING from light itself — almost divine presentation.
  * Below the product: 3 BONUS VALUE CARDS stacked vertically with slight spacing:
    - Each card: a rounded ${hex} checkmark circle on the left + bonus text on the right. Glassmorphism background.
    - These bonus items make the offer feel like incredible value.

▸ THE PRICE SHOWDOWN (30%-60%):
- This is the centerpiece — the pricing drama must be INTENSE:
  * ORIGINAL PRICE: Rendered LARGE in white/gray text. A bold, thick DIAGONAL RED LINE slashes through it — a dramatic strikethrough that feels almost violent. The old price should feel "destroyed."
  * FINAL PRICE: Displayed 3-4x BIGGER than the original price. Rendered in BOLD ${hex} with a strong outer glow effect — it literally shines. This price should DOMINATE the visual space.
  * SAVINGS BADGE: A bright accent badge (gold/green/yellow on dark) floating near the prices showing the discount amount. Slight rotation for dynamism.
  * URGENCY BADGE: A dark badge with ${hex} text and a small pulsing dot (⏱ style) showing limited stock/time urgency. Creates FOMO.
  * Between these elements: subtle glassmorphism card or panel grouping them together as one "offer unit."

▸ THE MEGA CTA (60%-100%):
- CTA headline: BOLD, large, urgent — fills the width. Slight text glow.
- CTA subtitle: slightly smaller, supporting urgency line.
- THE BUTTON: A MASSIVE rounded rectangle (pill shape) in solid ${hex}. White bold text inside (the CTA button text). The button should be the LARGEST UI element in this entire zone — unmissable, centered, powerful.
  * BUTTON EFFECTS: A soft ${hex} glow/shadow radiating beneath and around the button, making it feel 3D and "pressable." Subtle gradient on the button surface (lighter ${hex} at top, darker at bottom) for dimension.
- Below button: A small reassurance line (free shipping + guarantee icon) — thin, elegant, confidence-boosting.
- Below that: final urgency text — small, ${hex} colored, with a ⚡ or 🔥 energy feel.
- The entire bottom zone should SCREAM "click me NOW" — impossible to ignore.${offerPrompt}${variantsPrompt}

${typoHeader}
- Offer headline: "${tc.offerStack?.headline || ''}"
- Offer subtitle: "${tc.offerStack?.subtitle || ''}"
- Bonus 1: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3: "${tc.offerStack?.bonus3 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + localizedCurrency}${compareToPrice ? ' ' + localizedCurrency : ''}"
- Final price: "${tc.offerStack?.finalPrice || price + ' ' + localizedCurrency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock: "${tc.offerStack?.limitedStock || ''}"
- CTA headline: "${tc.cta?.headline || ''}"
- CTA subtitle: "${tc.cta?.subtitle || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Button text: "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    // ══════════════════════════════════════════════
    //  DETAILED LP — 4 BLOCKS
    // ══════════════════════════════════════════════
    const detailedPrompts = [

      // ── BLOCK 1: HERO + FEATURES ──
      `${vStitch}

BLOCK 1 of 4 — CINEMATIC HERO + FEATURES for "${productName}"

SCENE COMPOSITION (top to bottom):

▸ HERO (top 55%):
- HEADLINE: Rendered MASSIVE at the top — movie title card energy. Bold, tight letter-spacing, slight text shadow.
- PRODUCT: Levitating above a glossy obsidian reflective surface. Mirror reflection visible below, gradually fading.
- DRAMATIC LIGHTING: Powerful ${hex} backlight creating a radiant aura behind the product. Volumetric god-rays through smoke. Three-point studio lighting: key light (upper-right) for crisp highlights, soft fill (left), strong ${hex} rim light for glowing contour edge.
- Floating ember particles in the light beams. Product looks photorealistic and premium.
- PRICE: In a glassmorphism badge (frosted glass, thin border, inner glow) near the product. Bold ${hex} text.
- If compare-to price exists: shown with bold red diagonal strikethrough nearby.
- One MACRO INSET (small floating rounded frame) showing extreme close-up of product detail.

▸ FEATURES (55%-100%):
- Features section title: bold, clean.
- Product from a DIFFERENT angle (side/45°) floating smaller.
- 4 FEATURE CARDS in 2×2 grid: each is a glassmorphism rectangle (frosted background, thin bright border, rounded corners). Left edge: small ${hex} circle with white line icon. Bold title + one description line. Cards have inner glow and elevation shadow.${offerPrompt}${variantsPrompt}

${typoHeader}
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${localizedCurrency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${localizedCurrency}"` : ''}
- Product label: "${productTextLabel || ''}"
- Features title: "${tc.features?.title || ''}"
- Feature 1: "${tc.features?.f1 || ''}"
- Feature 1 detail: "${tc.features?.f1desc || ''}"
- Feature 2: "${tc.features?.f2 || ''}"
- Feature 2 detail: "${tc.features?.f2desc || ''}"
- Feature 3: "${tc.features?.f3 || ''}"
- Feature 3 detail: "${tc.features?.f3desc || ''}"
- Feature 4: "${tc.features?.f4 || ''}"
- Feature 4 detail: "${tc.features?.f4desc || ''}"
${productRef}`,

      // ── BLOCK 2: BEFORE/AFTER + REVIEWS ──
      `${vStitch}

BLOCK 2 of 4 — TRANSFORMATION + SOCIAL PROOF for "${productName}"

SCENE COMPOSITION (top to bottom):

▸ BEFORE/AFTER TRANSFORMATION (top 45%):
- Dramatic horizontal split:
  * LEFT ("Before"): Desaturated, cold, slightly blurred problem scene. Dark overlay for gloomy feel. Before label in dark badge.
  * RIGHT ("After"): Vibrant, warm, ${hex}-tinted highlights. Product visible solving the problem. Sharp focus, optimistic. After label in ${hex} badge.
  * DIVIDER: Dramatic diagonal gradient line with ${hex} glow along the edge.
- Problem text below left, solution text below right — short, impactful.

▸ CUSTOMER REVIEWS (45%-100%):
- Section title: bold, centered, subtle glow accent beneath.
- 3 REVIEW CARDS with slight rotation and overlap (scattered premium postcards):
  * Each card: frosted glassmorphism, rounded corners (~16px), drop shadow.
  * Inside: circular avatar with ${hex} border ring, customer name, 5 GOLD ★ stars.
  * ${isRTL ? 'One ultra-short review chip (2-4 words max from Typography) below the stars. Keep tiny and clean.' : 'Short quote in elegant lighter weight text.'}
  * Center card slightly larger (featured review).
- Behind cards: subtle stats strip with metric (★ 4.9/5 — customer count).

${typoHeader}
- Before label: "${tc.beforeAfter?.beforeLabel || ''}"
- After label: "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Problem detail: "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
- Solution detail: "${tc.beforeAfter?.solutionDetail || ''}"
${socialProofTypography}
${productRef}`,

      // ── BLOCK 3: HOW TO USE + SHIPPING + TRUST ──
      `${vStitch}

BLOCK 3 of 4 — USAGE GUIDE + SHIPPING + TRUST for "${productName}"

SCENE COMPOSITION (top to bottom):

▸ 3-STEP USAGE GUIDE (top 40%):
- Section title with small numbered-list icon in ${hex} circle.
- THREE STEPS vertically arranged:
  * Each step: photorealistic vignette (small rounded frame, thin ${hex} border, drop shadow) showing usage stage.
  * LARGE circled number (1, 2, 3) in solid ${hex} beside each vignette. Bold step title + instruction line.
  * Connecting dotted/gradient flow line between steps.

▸ SHIPPING INFO (40%-65%):
- PREMIUM GLASSMORPHISM CARD (large, centered):
  * Delivery truck/package icon in ${hex}. Shipping title bold. Delivery time to ${targetCountry}.
  * Bottom of card: prominent Cash on Delivery badge. Clean, recognizable.
  * Thin ${hex} top border, subtle inner glow.${deliveryPrompt}

▸ TRUST BADGES (65%-100%):
- Guarantee heading: bold.
- THREE TRUST CARDS in horizontal row:
  * Each: glassmorphism card, rounded corners, ${hex} icon circle (shield/truck/lock), bold title, one-line description.
  * Cards together form a "confidence strip" — professional and reassuring.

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
- Guarantee title: "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}"
- Trust 1 detail: "${tc.guarantee?.line1desc || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}"
- Trust 2 detail: "${tc.guarantee?.line2desc || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}"
- Trust 3 detail: "${tc.guarantee?.line3desc || ''}"
${productRef}`,

      // ── BLOCK 4: OFFER + CTA ──
      `${vStitch}

BLOCK 4 of 4 — FINAL OFFER & CTA CLIMAX for "${productName}"

SCENE COMPOSITION (top to bottom):

▸ GLAMOUR PRODUCT + VALUE (top 35%):
- Product at PEAK DRAMA: intensified ${hex} backlight supernova aura, god-rays through smoke, intense energy particles swirling around product.
- Below product: 3 BONUS VALUE CARDS stacked vertically. Each: rounded ${hex} checkmark circle + bonus text. Glassmorphism background.

▸ PRICE SHOWDOWN (35%-65%):
- ORIGINAL PRICE: Large white/gray text with thick DIAGONAL RED strikethrough — feels "destroyed."
- FINAL PRICE: 3-4x BIGGER, BOLD ${hex} with strong outer glow — literally shines. Dominates visual space.
- SAVINGS BADGE: Bright accent badge (gold/green) showing discount. Slight rotation for dynamism.
- URGENCY BADGE: Dark badge, ${hex} text, pulsing dot. Creates FOMO.

▸ MEGA CTA (65%-100%):
- CTA headline: BOLD, large, urgent, fills width. Text glow.
- THE BUTTON: MASSIVE pill shape in solid ${hex}. White bold text. The LARGEST UI element — unmissable.
  * Soft ${hex} glow/shadow radiating beneath. Subtle gradient surface for 3D feel.
- Below: reassurance line (shipping + guarantee icon) — thin, elegant.
- Below: final urgency text, small, ${hex} colored. IMPOSSIBLE to ignore.${offerPrompt}${variantsPrompt}

${typoHeader}
- Offer headline: "${tc.offerStack?.headline || ''}"
- Offer subtitle: "${tc.offerStack?.subtitle || ''}"
- Bonus 1: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3: "${tc.offerStack?.bonus3 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + localizedCurrency}${compareToPrice ? ' ' + localizedCurrency : ''}"
- Final price: "${tc.offerStack?.finalPrice || price + ' ' + localizedCurrency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock: "${tc.offerStack?.limitedStock || ''}"
- CTA headline: "${tc.cta?.headline || ''}"
- CTA subtitle: "${tc.cta?.subtitle || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Button text: "${tc.cta?.buttonText || ''}"
${productRef}`,
    ];

    // ══════════════════════════════════════════════
    //  SIMPLE LP — 3 BLOCKS
    // ══════════════════════════════════════════════
    const simplePrompts = [

      // ── BLOCK 1: HERO + BENEFITS ──
      `${vStitch}

BLOCK 1 of 3 — CINEMATIC HERO + BENEFITS for "${productName}"

SCENE COMPOSITION (top to bottom):

▸ HERO (top 48%):
- HEADLINE: MASSIVE at the top — movie title card energy. Bold, tight spacing, text shadow for depth.
- FLOATING BADGES at top corners: "${tc.stats?.trendingBadge || ''}" pill badge on one side, "${tc.stats?.topRatedBadge || ''}" on the other. Bright accent colors.
- PRODUCT: Levitating above a glossy obsidian reflective surface with mirror reflection fading below.
- DRAMATIC LIGHTING: Powerful ${hex} backlight aura behind product. Volumetric god-rays through smoke. Three-point cinematic lighting. Floating ember particles.
- 2 MACRO DETAIL INSETS: small floating rounded frames showing extreme close-ups of product details (texture, mechanism, material). Connected with thin lines.
- 3D EMOJI-STYLE ICONS floating around product: rendered as polished 3D objects (⚡, ★, 🛡️) with shadows and ${hex} glow. NOT text emoji.
- PRICE: Glassmorphism badge near product — frosted glass, thin border, ${hex} bold text with glow.
${compareToPrice ? `- Original price: shown with bold red diagonal strikethrough nearby.` : ''}

▸ STATS STRIP (48%-55%):
- Horizontal strip with 3 STATS COUNTERS in glassmorphism pills:
  * "${tc.stats?.userCount || '50,000+'}" + "${tc.stats?.userCountLabel || ''}"
  * "${tc.stats?.rating || '4.9★'}" + "${tc.stats?.ratingLabel || ''}"  
  * "${tc.stats?.satisfactionRate || '98%'}" + "${tc.stats?.satisfactionLabel || ''}"
- LARGE bold numbers in ${hex} + small labels. Thin gradient divider below.

▸ BENEFITS (55%-100%):
- Features title: bold, clean.
- Product from a DIFFERENT angle (side view), floating smaller with another MACRO INSET showing a different detail.
- 4 FEATURE CARDS in 2×2 grid: glassmorphism rectangles, ${hex} icon circles with white 3D-style line icons, bold title + one description line per card. Inner glow, elevation shadows.
- MINI INFO STRIP at the very bottom: icon + short text badges (🚚 shipping, 🛡️ guarantee, 🔒 secure) in a row — fills bottom edge.${offerPrompt}${variantsPrompt}

${typoHeader}
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${localizedCurrency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${localizedCurrency}"` : ''}
- Product label: "${productTextLabel || ''}"
- User count: "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}"
- Rating: "${tc.stats?.rating || '4.9★'} ${tc.stats?.ratingLabel || ''}"
- Satisfaction: "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"
- Trending badge: "${tc.stats?.trendingBadge || ''}"
- Top rated badge: "${tc.stats?.topRatedBadge || ''}"
- Features title: "${tc.features?.title || ''}"
- Feature 1: "${tc.features?.f1 || ''}"
- Feature 1 detail: "${tc.features?.f1desc || ''}"
- Feature 2: "${tc.features?.f2 || ''}"
- Feature 2 detail: "${tc.features?.f2desc || ''}"
- Feature 3: "${tc.features?.f3 || ''}"
- Feature 3 detail: "${tc.features?.f3desc || ''}"
- Feature 4: "${tc.features?.f4 || ''}"
- Feature 4 detail: "${tc.features?.f4desc || ''}"
${productRef}`,

      // ── BLOCK 2: SOCIAL PROOF + BEFORE/AFTER + USAGE ──
      `${vStitch}

BLOCK 2 of 3 — TRANSFORMATION + SOCIAL PROOF + USAGE for "${productName}"

SCENE COMPOSITION (top to bottom):

▸ BEFORE/AFTER (top 28%):
- Dramatic horizontal split: LEFT desaturated/cold "Before" problem scene with dark overlay + Before label in dark badge. RIGHT vibrant ${hex}-tinted "After" solution with product visible + After label in ${hex} badge.
- Diagonal gradient divider with ${hex} glow edge.
- SMALL STATS BADGE overlapping the divider: a pill showing satisfaction rate (e.g. "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"). Adds credibility.

▸ REVIEWS (28%-60%):
- Reviews section title: bold, with small rendered 3D star icons flanking it.
- 3 REVIEW CARDS with slight rotation and overlap:
  * Each: frosted glassmorphism, circular avatar with ${hex} border, name, 5 GOLD ★ stars.
  * ${isRTL ? 'One ultra-short review chip (2-4 words max from Typography) below the stars. Keep tiny and clean.' : 'Short quote in lighter weight text.'}
  * Center card slightly larger.
- STATS STRIP below cards: a horizontal bar with "${tc.stats?.rating || '4.9★'}" + "${tc.stats?.reviewCount || '3,200+'}" reviews count in glassmorphism pills.
- PRODUCT MICRO-SHOT: A small floating product image beside the reviews, showing it from a new angle. Fills what would be empty space.

▸ QUICK USAGE GUIDE (60%-100%):
- Usage title with small numbered-list 3D icon.
- 3 steps vertically: each with LARGE circled number in ${hex}, bold title, instruction line. Photorealistic vignettes showing each usage stage. Connected by gradient flow line.
- MICRO DETAIL INSETS: 1-2 small rounded frames showing product detail close-ups scattered in margins/corners.
- BOTTOM EDGE: A mini info strip with 3D emoji-style icons (⚡🛡️✓) + short trust labels filling the last pixels.

${typoHeader}
- Before label: "${tc.beforeAfter?.beforeLabel || ''}"
- After label: "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
- Satisfaction: "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"
- Rating: "${tc.stats?.rating || '4.9★'}"
- Review count: "${tc.stats?.reviewCount || '3,200+'}"
${socialProofTypography}
- Usage guide title: "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}"
${productRef}`,

      // ── BLOCK 3: SHIPPING + TRUST + OFFER + CTA ──
      `${vStitch}

BLOCK 3 of 3 — TRUST + OFFER + CTA CLIMAX for "${productName}"

SCENE COMPOSITION (top to bottom):

▸ SHIPPING & TRUST (top 28%):
- SHIPPING CARD: Large glassmorphism card. Rendered 3D delivery truck icon in ${hex}, shipping title, delivery time, Cash on Delivery badge.${deliveryPrompt}
- 3 TRUST BADGES below in horizontal row: glassmorphism cards, ${hex} icon circles with 3D-rendered icons (shield/truck/package), bold titles. Confidence strip.
- STATS MICRO-STRIP between shipping and trust: "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}" in a small glassmorphism pill.

▸ OFFER + PRICE (28%-62%):
- Product at PEAK DRAMA: intensified ${hex} backlight aura, god-rays, energy particles.
- 2 MACRO DETAIL INSETS floating near the product showing different close-up details.
- 3 bonus cards with ${hex} checkmarks showing value.
- PRICE SHOWDOWN: Original price with thick red diagonal strikethrough. Final price 3-4x BIGGER in glowing ${hex}. Savings badge (gold/green). Urgency badge (dark, pulsing dot).
- Small "${tc.stats?.trendingBadge || ''}" pill badge near the product.

▸ MEGA CTA (62%-100%):
- CTA headline: BOLD, fills width, text glow.
- MASSIVE pill button in solid ${hex}, white bold text — the LARGEST element. Soft ${hex} glow beneath for 3D pressable feel.
- BELOW BUTTON: a row of 3 micro-trust-badges (3D rendered icons: guarantee, free shipping, COD) in small glassmorphism pills.
- STATS FOOTER: "${tc.stats?.rating || '4.9★'} — ${tc.stats?.reviewCount || '3,200+'}" in elegant small text.
- Final urgency text. IMPOSSIBLE to scroll past without clicking.${offerPrompt}${variantsPrompt}

${typoHeader}
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Guarantee title: "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}"
- Offer headline: "${tc.offerStack?.headline || ''}"
- Bonus 1: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3: "${tc.offerStack?.bonus3 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + localizedCurrency}${compareToPrice ? ' ' + localizedCurrency : ''}"
- Final price: "${tc.offerStack?.finalPrice || price + ' ' + localizedCurrency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock: "${tc.offerStack?.limitedStock || ''}"
- CTA headline: "${tc.cta?.headline || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Button text: "${tc.cta?.buttonText || ''}"
- User count: "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}"
- Rating: "${tc.stats?.rating || '4.9★'}"
- Review count: "${tc.stats?.reviewCount || '3,200+'}"
- Trending badge: "${tc.stats?.trendingBadge || ''}"
${productRef}`,
    ];

    // ══════════════════════════════════════════════
    //  TEST LP SIMPLE — 1 BLOCK (1:8 aspect ratio, Kie.ai only)
    // ══════════════════════════════════════════════
    const testLpSimplePrompt = [
      `${vStitch}

YOU ARE AN AWARD-WINNING CINEMATIC E-COMMERCE DESIGNER. Create a SINGLE ultra-tall 1:8 landing page image for "${productName}" at 2K resolution.

⚠️ LANGUAGE & DIRECTION (ABSOLUTE — NON-NEGOTIABLE):
- ALL visible text MUST be in ${language} ONLY. ZERO English words (except brand name "${productName}", numbers, and currency "${localizedCurrency}").
- Text direction: ${textDir}. ${isRTL ? 'ALL text must be RIGHT-ALIGNED, reading RIGHT-TO-LEFT.' : ''}
- Currency display: Always show prices as "${price} ${localizedCurrency}" — NEVER use "${currency}" code.
- If ${language} is a dialect (e.g., Moroccan Darija), write in THAT EXACT DIALECT — not formal/standard language.
- Section headers, trust badges, micro-trust pills — ALL must be in ${language}. No English section names.

THIS IS NOT A BASIC DESIGN. This is a $50,000 premium brand campaign. Think Apple product launches + Nike editorial + luxury fashion magazines. Every pixel must scream PREMIUM QUALITY.

═══════════════════════════════════════════════════════════
🎬 CINEMATIC DESIGN SYSTEM (NON-NEGOTIABLE)
═══════════════════════════════════════════════════════════

🎨 VISUAL AESTHETIC:
- DARK LUXURY THEME: Deep black/charcoal (#0a0a0f to #1a1a2e) base with rich ${hex} accent lighting
- GLASSMORPHISM EVERYWHERE: Every card, badge, and panel uses frosted glass (rgba blur + border glow + inner light)
- DEPTH & LAYERS: Minimum 4-5 visual depth layers — background particles → mid-ground glows → cards → product → floating elements
- CINEMATIC LIGHTING: Three-point lighting on EVERY product shot. ${hex} rim light + cool fill + warm key. Volumetric god-rays piercing through composition
- REFLECTIONS: Glossy obsidian surfaces with mirror reflections under products. Wet-floor effect.
- PARTICLE SYSTEMS: Constant floating elements — bokeh orbs, ember particles, light dust, sparkle trails in ${hex} tones
- GRADIENT MESH: Complex multi-stop gradients as backgrounds — NOT flat solid colors. Use radial + linear combos.

🔤 TYPOGRAPHY RULES (CRITICAL — THIS IS THE #1 PRIORITY):
- HEADLINES: Extremely BOLD, THICK, HEAVY weight. Condensed tracking. MASSIVE size — headlines should dominate their zone. Use UPPERCASE for impact.
- FONT CONTRAST: Headlines must be 4-5x larger than body text. Create dramatic size hierarchy.
- TEXT EFFECTS: Headlines get ${hex} text glow/shadow. Important text gets subtle outer glow.
- BODY TEXT: Clean, readable, medium weight. Always WHITE or near-white on dark backgrounds.
- NUMBERS & STATS: Extra-bold, oversized, ${hex} colored with glow. Numbers are visual anchors.
- EVERY text string from Typography section MUST be rendered — LARGE and READABLE. No tiny unreadable text.
- If text is in Arabic/RTL: use proper RTL rendering, thick Arabic display fonts, right-aligned.

📐 LAYOUT DENSITY:
- ZERO empty space. Not 5% empty. Not 1% empty. ZERO. Every pixel is designed.
- Sections OVERLAP with 30-50px bleed zones using gradient transitions
- Fill ALL gaps with: product macro shots, floating 3D emojis, stat counters, trust badges, particle effects, glassmorphism decorative strips
- Background is NEVER just a flat color — always gradient mesh + bokeh + particles + light streaks
- Cards sit on TOP of product photos. Elements LAYER and INTERLEAVE for maximum density.

📸 PRODUCT PHOTOGRAPHY (MINIMUM 10 SHOTS):
- HERO: Massive levitating product with ${hex} backlight halo + mirror reflection + volumetric rays
- MACRO CLOSE-UPS: 3-4 extreme detail shots in rounded frames showing texture, quality, craftsmanship
- ANGLE VARIETY: Front, back, 45°, side profile, top-down flat-lay, in-hand/in-use lifestyle
- CONTEXT SHOTS: Product being used, product in packaging, product with accessories
- EVERY zone must contain at least 1 product image — product is OMNIPRESENT

${colorPalettePrompt}

═══════════════════════════════════════════════════════════
🔴 CONTENT INTEGRITY RULES
═══════════════════════════════════════════════════════════

RULE #1 — ANTI-HALLUCINATION: Render ONLY exact text from Typography section. Labels before colons are instructions — NEVER render them. If you can't render text perfectly, use a visual element instead.

RULE #2 — CTA SATURATION: Place 5 CTA buttons throughout the page. Each: LARGE pill shape, solid ${hex}, white BOLD text, 🛒 icon, heavy drop shadow + glow aura. Text: "${tc.cta?.buttonText || ''}"

RULE #3 — EMOJI DENSITY: Scatter 3D-rendered emojis EVERYWHERE as floating decorative accents: 🔥⭐✨💎🏆✅💯🎯❤️👑🚀💪🛡️📦💰🎁⚡🌟. Every section title has 1-2 emoji accents. Create emoji clouds in transitions between zones.

═══════════════════════════════════════════════════════════
🏗️ SCENE COMPOSITION (9 OVERLAPPING ZONES — TOP TO BOTTOM)
═══════════════════════════════════════════════════════════

▸ ZONE 1 — CINEMATIC HERO (0%-12%):
- 🔥 HEADLINE: "${tc.hero?.headline || ''}" — MASSIVE BOLD UPPERCASE, ${hex} text shadow, takes up 60% of zone width. Flanked by ⭐✨ floating sparkles.
- FLOATING BADGES: "${tc.stats?.trendingBadge || ''}" 🏆 and "${tc.stats?.topRatedBadge || ''}" ⭐ — glassmorphism pills with glow borders.
- HERO PRODUCT: GIANT levitating product — glossy obsidian surface, mirror reflection, dramatic ${hex} backlight aura, volumetric god-rays, floating ember particles.
- 3 MACRO INSETS: Rounded glassmorphism frames with extreme close-up product details + 🔍 magnifier accents.
- 💰 PRICE: "${price} ${localizedCurrency}" — HUGE ${hex} bold with outer glow. ${compareToPrice ? `Original "${compareToPrice} ${localizedCurrency}" with thick RED strikethrough ❌.` : ''}
- SUBTITLE: "${tc.hero?.subtitle || ''}" — elegant, readable, below headline with ✨ accents.
- 🛒 CTA #1: Full-width ${hex} pill button, white bold: "${tc.cta?.buttonText || ''}" + 🛒. Heavy shadow.

▸ ZONE 2 — STATS DASHBOARD (10%-18%):
- 4 STAT CARDS in glassmorphism grid — each with LARGE BOLD ${hex} number + label:
  👥 "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}"
  ⭐ "${tc.stats?.rating || '4.9★'} ${tc.stats?.ratingLabel || ''}" + OVERSIZED 5 gold ★★★★★
  💯 "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"
  🏆 "${tc.stats?.topRatedBadge || ''}"
- MINI PRODUCT GALLERY: 3 product photos from different angles in rounded glassmorphism frames with ${hex} border glow.
- Golden ✨🌟⭐ particles floating between elements.

▸ ZONE 3 — FEATURES SHOWCASE (17%-30%):
- TITLE: "${tc.features?.title || ''}" — BOLD UPPERCASE with ${hex} underline accent + 💎 emoji.
- SPLIT LAYOUT: Left = dramatic product angle shot with ${hex} rim lighting. Right = features grid.
- 4 FEATURE CARDS (2×2 glassmorphism grid), each with LARGE 3D ${hex} icon + BOLD title + description:
  ✅ "${tc.features?.f1 || ''}" — "${tc.features?.f1desc || ''}"
  🎯 "${tc.features?.f2 || ''}" — "${tc.features?.f2desc || ''}"
  💪 "${tc.features?.f3 || ''}" — "${tc.features?.f3desc || ''}"
  🌟 "${tc.features?.f4 || ''}" — "${tc.features?.f4desc || ''}"
- SPECS STRIP: Thin bar with "${tc.specs?.s1 || ''}", "${tc.specs?.s2 || ''}", "${tc.specs?.s3 || ''}" — icon badges.
- 🛒 CTA #2: Full-width ${hex} pill.

▸ ZONE 4 — BEFORE/AFTER (28%-38%):
- DRAMATIC SPLIT: Left = desaturated "Before" ❌😞 (dark, muted) | Right = vibrant ${hex} "After" ✅😍 (product + sparkles).
- ${hex} diagonal glow divider with ⚡ bolt accent.
- Problem: "${tc.beforeAfter?.problemLine || ''}" ❌ — "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}" ✅ — "${tc.beforeAfter?.solutionDetail || ''}"
- 3 mini comparison cards with ❌→✅ iconography.
- LIFESTYLE PRODUCT SHOT: Product in use with warm ${hex} lighting.

▸ ZONE 5 — HOW TO USE (36%-48%):
- TITLE: "${tc.howToUse?.title || ''}" — BOLD with 📋 icon + ${hex} accent.
- 3 LARGE STEPS with circled ${hex} numbers connected by gradient flow line + ✨ particles:
  1️⃣ "${tc.howToUse?.step1 || ''}" — "${tc.howToUse?.step1desc || ''}" + product vignette
  2️⃣ "${tc.howToUse?.step2 || ''}" — "${tc.howToUse?.step2desc || ''}" + product vignette
  3️⃣ "${tc.howToUse?.step3 || ''}" — "${tc.howToUse?.step3desc || ''}" + product vignette
- 2 ADDITIONAL product shots: top-down + extreme macro in glassmorphism frames.
- 🛒 CTA #3: Full-width ${hex} pill.

▸ ZONE 6 — SOCIAL PROOF WALL (46%-62%):
- OVERSIZED 3D gold ⭐⭐⭐⭐⭐ stars header — impossible to miss.
- AGGREGATE BAR: "⭐ 4.9/5" + total reviews + "✅ Verified" badge — glassmorphism.
- 4 REVIEW CARDS (staggered, slightly rotated for depth). Each: avatar with ${hex} border, 👑 crown on top, ★★★★★, FULL review text:
${socialProofTypography}
- Center cards larger/overlapping. Floating ❤️👍⭐✨ in background.
- Product thumbnail beside reviews.

▸ ZONE 7 — SHIPPING & TRUST (60%-72%):
- 📦 SHIPPING CARD: Large glassmorphism with 3D 🚚 truck in ${hex}:
  Title: "${tc.shipping?.title || ''}"
  "${delivery || tc.shipping?.line1 || ''}"
  "${tc.shipping?.line2 || ''}"
  "${tc.shipping?.detail || ''}"${deliveryPrompt}
- 3 TRUST BADGES — OVERSIZED 3D icons with ${hex} glow:
  🛡️ "${tc.guarantee?.title || ''}" — "${tc.guarantee?.line1 || ''}" / "${tc.guarantee?.line1desc || ''}"
  🚚 "${tc.guarantee?.line2 || ''}" — "${tc.guarantee?.line2desc || ''}"
  🔒 "${tc.guarantee?.line3 || ''}" — "${tc.guarantee?.line3desc || ''}"
- "${trust.satisfaction}" banner + ⭐⭐⭐⭐⭐.
- Product in packaging/unboxing context shot.

▸ ZONE 8 — OFFER STACK (70%-86%):
- PEAK DRAMA product: intensified ${hex} backlight, god-rays, fire particles 🔥🔥🔥.
- 4 BONUS CARDS with ✅ checkmarks + 🎁:
  🎁 "${tc.offerStack?.bonus1 || ''}"
  🎁 "${tc.offerStack?.bonus2 || ''}"
  🎁 "${tc.offerStack?.bonus3 || ''}"
  🎁 "${tc.offerStack?.headline || ''}"
- PRICE SHOWDOWN: "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + localizedCurrency}" — RED strikethrough ❌.
- 💰 FINAL PRICE: "${tc.offerStack?.finalPrice || price + ' ' + localizedCurrency}" — 4x BIGGER, BOLD ${hex}, outer glow, ✨🔥 flanking.
- 🏷️ "${tc.offerStack?.savings || ''}" (gold badge). ⏰ "${tc.offerStack?.limitedStock || ''}" (pulsing dot).
- 2 more product shots: detail close-up + with packaging.
- 🛒 CTA #4: Full-width ${hex} pill.

▸ ZONE 9 — MEGA CTA FINALE (84%-100%):
- 🚀 "${tc.cta?.headline || ''}" — MASSIVE BOLD, full width, ${hex} text glow + 🔥⚡ energy.
- "${tc.cta?.urgency || ''}" — pulsing urgency feel.
- 🛒 CTA #5 (THE LARGEST BUTTON ON THE PAGE): Enormous ${hex} pill, white BOLD: "${tc.cta?.buttonText || ''}" + 🛒. Multi-layer shadow + ✨ sparkle burst.
- 4 MICRO-TRUST PILLS: ${trustPills4}
- FINAL HERO PRODUCT: Dramatic angle, ${hex} halo backlight.
- Intensified gradient background + scattered ⭐✨🔥 emoji cloud.${offerPrompt}${variantsPrompt}

═══════════════════════════════════════════════════════════
📝 TYPOGRAPHY (RENDER EVERY STRING — EXACT MATCH — NO CHANGES)
═══════════════════════════════════════════════════════════
${typoHeader}
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${localizedCurrency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${localizedCurrency}"` : ''}
- Product label: "${productTextLabel || ''}"
- User count: "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}"
- Rating: "${tc.stats?.rating || '4.9★'} ${tc.stats?.ratingLabel || ''}"
- Satisfaction: "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"
- Trending badge: "${tc.stats?.trendingBadge || ''}"
- Top rated badge: "${tc.stats?.topRatedBadge || ''}"
- Features title: "${tc.features?.title || ''}"
- Feature 1: "${tc.features?.f1 || ''}" — "${tc.features?.f1desc || ''}"
- Feature 2: "${tc.features?.f2 || ''}" — "${tc.features?.f2desc || ''}"
- Feature 3: "${tc.features?.f3 || ''}" — "${tc.features?.f3desc || ''}"
- Feature 4: "${tc.features?.f4 || ''}" — "${tc.features?.f4desc || ''}"
- Before label: "${tc.beforeAfter?.beforeLabel || ''}"
- After label: "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}"
- Problem detail: "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}"
- Solution detail: "${tc.beforeAfter?.solutionDetail || ''}"
${socialProofTypography}
- Usage guide title: "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}" — "${tc.howToUse?.step1desc || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}" — "${tc.howToUse?.step2desc || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}" — "${tc.howToUse?.step3desc || ''}"
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Shipping detail: "${tc.shipping?.detail || ''}"
- Guarantee title: "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}" — "${tc.guarantee?.line1desc || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}" — "${tc.guarantee?.line2desc || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}" — "${tc.guarantee?.line3desc || ''}"
- Offer headline: "${tc.offerStack?.headline || ''}"
- Bonus 1: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3: "${tc.offerStack?.bonus3 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + localizedCurrency}${compareToPrice ? ' ' + localizedCurrency : ''}"
- Final price: "${tc.offerStack?.finalPrice || price + ' ' + localizedCurrency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock: "${tc.offerStack?.limitedStock || ''}"
- CTA headline: "${tc.cta?.headline || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Button text: "${tc.cta?.buttonText || ''}"

═══════════════════════════════════════════════════════════
⚠️ FINAL QUALITY CHECK — BEFORE OUTPUTTING:
═══════════════════════════════════════════════════════════
1. Is there ANY empty/blank space? → Fill it with product shots, emojis, particles, or glassmorphism elements.
2. Are ALL headlines MASSIVE and BOLD? → If not, increase size 2x.
3. Are there at least 10 product photos? → Add more if needed.
4. Are there 5 CTA buttons? → Count them.
5. Does it look like a $50,000 brand campaign? → If it looks "basic", add more depth layers, glow effects, and glassmorphism.
${productRef}`,
    ];

    // ══════════════════════════════════════════════════════════
    //  TEST LP DETAILED — 2 BLOCKS: Block 1 = 9:16 Hero @ 2K, Block 2 = 1:8 Body @ 2K (Kie.ai only)
    // ══════════════════════════════════════════════════════════

    const langEnforcementBlock = `
⚠️ LANGUAGE & DIRECTION (ABSOLUTE — NON-NEGOTIABLE):
- ALL visible text MUST be in ${language} ONLY. ZERO English words (except brand name "${productName}", numbers, and currency "${localizedCurrency}").
- Text direction: ${textDir}. ${isRTL ? 'ALL text must be RIGHT-ALIGNED, reading RIGHT-TO-LEFT.' : ''}
- Currency display: Always show prices as "${price} ${localizedCurrency}" — NEVER use "${currency}" code.
- If ${language} is a dialect (e.g., Moroccan Darija), write in THAT EXACT DIALECT — not formal/standard language.
- Section headers, trust badges, micro-trust pills — ALL must be in ${language}. No English section names.
`;

    const detailedHeroPreamble = `You are an ELITE e-commerce creative director producing a CINEMATIC HERO IMAGE for a premium landing page.
${langEnforcementBlock}

═══════════════════════════════════════════════════════════
🎬 OUTPUT REQUIREMENTS
═══════════════════════════════════════════════════════════
- Aspect ratio: 9:16 (tall portrait). Fill EVERY pixel — edge-to-edge design.
- This is the FIRST thing customers see. It must STOP their scroll instantly.
- Quality benchmark: Apple product launch + luxury fashion campaign.
- Zero black bars, zero empty margins, zero flat backgrounds.
${colorPalettePrompt}

🎨 CINEMATIC DESIGN SYSTEM:
- BACKGROUND: Multi-layer gradient mesh (3+ stops) with ${hex}-tinted volumetric fog, bokeh orbs, light dust particles, subtle lens flares. NEVER a flat solid color.
- GLASSMORPHISM: All cards/badges use frosted glass (backdrop-blur, 1px ${hex} border, subtle inner glow). Consistent border-radius.
- LIGHTING: Three-point cinematic setup — key light (front), ${hex} rim light (back edge), fill light (ambient). Product GLOWS.
- DEPTH: 4-5 visual layers — background particles → mid-ground gradients → product → foreground glassmorphism → floating emojis/badges.
- REFLECTIONS: Mirror reflection on glossy dark surface beneath hero product.

🔤 TYPOGRAPHY (CRITICAL):
- ALL text in ${language}. ZERO English (except numbers, currency, global brand names).
- HEADLINES: MASSIVE, EXTRA-BOLD, UPPERCASE, condensed tracking. ${hex} text-shadow glow. Must dominate 50%+ of zone width.
- SUBTITLE: Elegant, readable, lighter weight than headline.
- NUMBERS: Oversized, bold, ${hex} colored with outer glow — visual anchors.
- Render ONLY exact strings from Typography section. Labels before colons = instructions, NEVER render.
${isRTL ? `
ARABIC TEXT (CRITICAL):
- Connected letter forms (initial/medial/final). RTL layout. Premium Arabic display fonts.
- No English scaffold words. Only Arabic script + numbers + currency.
` : ''}

📸 PRODUCT PHOTOGRAPHY:
- HERO SHOT: Massive levitating product — glossy obsidian surface, mirror reflection, dramatic ${hex} backlight halo, volumetric god-rays.
- 2-3 MACRO INSETS: Rounded glassmorphism frames showing texture/detail close-ups with 🔍 accents.
- EVERY product shot must have cinematic three-point lighting with ${hex} rim glow.`;

    const detailedBodyPreamble = `You are an ELITE e-commerce creative director producing the MAIN BODY of a premium landing page — a single ultra-tall comprehensive image.
${langEnforcementBlock}

═══════════════════════════════════════════════════════════
🎬 OUTPUT REQUIREMENTS
═══════════════════════════════════════════════════════════
- Aspect ratio: 1:8 (extremely tall vertical scroll). Fill EVERY pixel — zero empty space.
- This continues AFTER the hero section. It contains ALL remaining sales funnel components.
- Quality: $50,000 luxury brand campaign. Every pixel designed.
- More detailed, more beautiful, more converting than a simple LP.
${colorPalettePrompt}

🎨 CINEMATIC DESIGN SYSTEM (SAME AS HERO — VISUAL CONTINUITY):
- BACKGROUND: Unified dark gradient mesh (3+ stops) with ${hex}-tinted bokeh, volumetric fog, floating particles. NEVER flat. Continuous from top to bottom.
- GLASSMORPHISM: Frosted glass cards (backdrop-blur, 1px ${hex} border, inner glow). Consistent sizing within sections.
- LIGHTING: Three-point cinematic — key + ${hex} rim + ambient fill. Every product shot GLOWS.
- DEPTH: 4-5 layers — background → gradients → products → glassmorphism → floating elements.
- TRANSITIONS: Sections blend via 50px gradient overlaps — NO hard lines, NO gaps.

🔤 TYPOGRAPHY (CRITICAL):
- ALL text in ${language}. ZERO English (except numbers, currency, global brand names).
- SECTION TITLES: BOLD, UPPERCASE, ${hex} underline accent + relevant emoji. 3-4x larger than body text.
- BODY TEXT: Clean, readable, WHITE on dark backgrounds. Medium weight.
- NUMBERS/STATS: Extra-bold, oversized, ${hex} colored with glow.
- Render ONLY exact strings from Typography section.
${isRTL ? `
ARABIC TEXT (CRITICAL):
- Connected letter forms (initial/medial/final). RTL layout. Premium Arabic display fonts.
- No English scaffold words. Only Arabic script + numbers + currency.
` : ''}

📸 PRODUCT PHOTOGRAPHY (MINIMUM 12 SHOTS ACROSS ALL ZONES):
- ANGLE VARIETY: Front, back, 45°, side profile, top-down flat-lay, in-hand/lifestyle, macro close-up, with packaging.
- Every zone must contain at least 1-2 product images. Product is OMNIPRESENT.
- All shots: cinematic three-point lighting, ${hex} rim glow, subtle reflections.

📐 LAYOUT DENSITY:
- ZERO empty space. Every pixel is designed.
- Sections OVERLAP with 30-50px gradient bleed zones.
- Fill gaps with: product macro shots, floating 3D emojis, stat counters, trust badges, particle effects.
- Cards sit ON TOP of product photos — elements LAYER and INTERLEAVE.

🔴 CONTENT RULES:
- ANTI-HALLUCINATION: Render ONLY exact text from Typography section.
- CTA SATURATION: 5 CTA buttons throughout — LARGE ${hex} pill, white BOLD text, 🛒 icon, glow aura. Text: "${tc.cta?.buttonText || ''}"
- EMOJI DENSITY: 3D-rendered emojis as floating decorative accents everywhere: 🔥⭐✨💎🏆✅💯🎯❤️👑🚀💪🛡️📦💰🎁⚡🌟`;

    const testLpDetailedPrompt = [
      // ── BLOCK 1: CINEMATIC HERO (9:16 @ 2K) ──
      `${detailedHeroPreamble}

═══════════════════════════════════════════════════════════
🏗️ SCENE COMPOSITION (4 ZONES — TOP TO BOTTOM)
═══════════════════════════════════════════════════════════

▸ ZONE 1 — IMPACT HEADER (0%-15%):
- 🔥 HEADLINE: "${tc.hero?.headline || ''}" — MASSIVE BOLD UPPERCASE, ${hex} text-shadow glow, fills 70% of width.
- Flanked by ⭐✨ floating sparkle particles.
- FLOATING BADGES: "${tc.stats?.trendingBadge || ''}" 🏆 and "${tc.stats?.topRatedBadge || ''}" ⭐ — glassmorphism pills with ${hex} glow borders.

▸ ZONE 2 — HERO PRODUCT SHOWCASE (15%-55%):
- GIANT levitating product — glossy obsidian surface, mirror reflection, dramatic ${hex} backlight halo, volumetric god-rays, floating ember particles 🔥✨.
- 3 MACRO INSETS: Rounded glassmorphism frames with extreme close-up product details + 🔍 magnifier accents.
- SUBTLE PRODUCT LABEL: "${productTextLabel || ''}" — elegant glassmorphism tag.

▸ ZONE 3 — PRICE + VALUE (55%-78%):
- 💰 PRICE: "${price} ${localizedCurrency}" — HUGE ${hex} bold with outer glow, dominates the zone.
${compareToPrice ? `- ORIGINAL PRICE: "${compareToPrice} ${localizedCurrency}" — thick RED strikethrough ❌, positioned above/beside final price.` : ''}
- SUBTITLE: "${tc.hero?.subtitle || ''}" — elegant, readable, below price.
- TAGLINE: "${tc.hero?.tagline || ''}" — smaller, italicized, adds emotional punch.
- 4 STATS in glassmorphism bar:
  👥 "${tc.stats?.userCount || '50,000+'}" | ⭐ "${tc.stats?.rating || '4.9★'}" + gold ★★★★★ | 💯 "${tc.stats?.satisfactionRate || '98%'}" | 🏆 Awards

▸ ZONE 4 — HERO CTA (78%-100%):
- 🛒 CTA BUTTON: Full-width ${hex} pill, white BOLD: "${tc.cta?.buttonText || ''}" + 🛒 icon. Heavy drop shadow + sparkle burst ✨.
- 4 MICRO-TRUST PILLS below: ${trustPills4}
- Gradient fade at bottom edge to dark (for seamless merge with Block 2).

═══════════════════════════════════════════════════════════
📝 TYPOGRAPHY (RENDER EVERY STRING — EXACT MATCH)
═══════════════════════════════════════════════════════════
${typoHeader}
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${localizedCurrency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${localizedCurrency}"` : ''}
- Product label: "${productTextLabel || ''}"
- User count: "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}"
- Rating: "${tc.stats?.rating || '4.9★'} ${tc.stats?.ratingLabel || ''}"
- Satisfaction: "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"
- Button text: "${tc.cta?.buttonText || ''}"

═══════════════════════════════════════════════════════════
⚠️ QUALITY CHECK:
═══════════════════════════════════════════════════════════
1. Does the hero STOP the scroll? → Must be jaw-dropping cinematic.
2. Is the product the STAR? → It should dominate 40% of the image.
3. Is the price IMPOSSIBLE to miss? → Must be the 2nd most prominent element.
4. Does it look like Apple × Louis Vuitton quality? → If "basic", add more depth, glow, reflections.
${productRef}`,

      // ── BLOCK 2: FULL BODY (1:8 @ 2K) ──
      `${detailedBodyPreamble}

═══════════════════════════════════════════════════════════
🏗️ SCENE COMPOSITION (10 OVERLAPPING ZONES — TOP TO BOTTOM)
═══════════════════════════════════════════════════════════

▸ ZONE 1 — FEATURES SHOWCASE (0%-10%):
- TITLE: "${tc.features?.title || ''}" — BOLD UPPERCASE with ${hex} underline + 💎 emoji.
- SPLIT LAYOUT: Left = dramatic product angle shot with ${hex} rim lighting. Right = features grid.
- 4 FEATURE CARDS (2×2 glassmorphism grid), each with LARGE 3D ${hex} icon + BOLD title + detailed description:
  ✅ "${tc.features?.f1 || ''}" — "${tc.features?.f1desc || ''}"
  🎯 "${tc.features?.f2 || ''}" — "${tc.features?.f2desc || ''}"
  💪 "${tc.features?.f3 || ''}" — "${tc.features?.f3desc || ''}"
  🌟 "${tc.features?.f4 || ''}" — "${tc.features?.f4desc || ''}"
- SPECS STRIP below: "${tc.specs?.s1 || ''}", "${tc.specs?.s2 || ''}", "${tc.specs?.s3 || ''}" — icon badges in glassmorphism bar.
- 🛒 CTA #1: Full-width ${hex} pill button.

▸ ZONE 2 — BEFORE / AFTER TRANSFORMATION (9%-20%):
- DRAMATIC SPLIT: Left = desaturated "Before" ❌😞 (dark, muted, grainy) | Right = vibrant ${hex} "After" ✅😍 (product + sparkles + life).
- ${hex} diagonal glow divider with ⚡ bolt accent.
- Problem: "${tc.beforeAfter?.problemLine || ''}" ❌ — "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}" ✅ — "${tc.beforeAfter?.solutionDetail || ''}"
- 3 mini comparison cards with ❌→✅ iconography in glassmorphism.
- LIFESTYLE PRODUCT SHOT: Product being used with warm ${hex} ambient glow.

▸ ZONE 3 — HOW TO USE (19%-30%):
- TITLE: "${tc.howToUse?.title || ''}" — BOLD with 📋 icon + ${hex} accent.
- 3 LARGE NUMBERED STEPS connected by flowing gradient line + ✨ particles:
  1️⃣ "${tc.howToUse?.step1 || ''}" — "${tc.howToUse?.step1desc || ''}" + product vignette
  2️⃣ "${tc.howToUse?.step2 || ''}" — "${tc.howToUse?.step2desc || ''}" + product vignette  
  3️⃣ "${tc.howToUse?.step3 || ''}" — "${tc.howToUse?.step3desc || ''}" + product vignette
- Numbers in large ${hex} circles with glow.
- 2 ADDITIONAL product shots: top-down + extreme macro in glassmorphism frames.
- 🛒 CTA #2: Full-width ${hex} pill.

▸ ZONE 4 — SOCIAL PROOF WALL (28%-42%):
- OVERSIZED 3D gold ⭐⭐⭐⭐⭐ stars header — impossible to miss.
- AGGREGATE BAR: "⭐ 4.9/5" + total reviews + "✅ Verified" badge — glassmorphism.
- 5 REVIEW CARDS (staggered, slightly rotated for depth). Each: circular avatar with ${hex} border, 👑 crown, ★★★★★, FULL review text:
${socialProofTypography}
- Center cards larger/overlapping for visual depth. Floating ❤️👍⭐✨ in background.
- Product thumbnail beside reviews for context.
- 🛒 CTA #3: Full-width ${hex} pill.

▸ ZONE 5 — SPECIFICATIONS & DETAILS (40%-50%):
- 📊 SPEC TABLE: Glassmorphism panel with 6-8 specs in two columns (${hex} icon + label + value).
- 3 MATERIAL/INGREDIENT CARDS with macro photography insets in rounded frames.
- "📐 Specifications" header with ${hex} accent.
- Product cross-section or exploded view if applicable.

▸ ZONE 6 — COMPARISON TABLE (48%-58%):
- "${labels.whyChooseUs}" header — BOLD, centered, ${hex} underline.
- VISUAL COMPARISON TABLE: 3 columns — "Feature" | "Us ✅" | "Others ❌".
- 5-6 rows with clean checkmarks/crosses. Our column GLOWS with ${hex} border. Others column muted/grayed.
- "⭐ #1 Choice" badge at bottom in gold glassmorphism.
- Product beauty shot beside table.

▸ ZONE 7 — SHIPPING & TRUST (56%-68%):
- 📦 SHIPPING CARD: Large glassmorphism with 3D 🚚 truck in ${hex}:
  Title: "${tc.shipping?.title || ''}"
  "${delivery || tc.shipping?.line1 || ''}"
  "${tc.shipping?.line2 || ''}"
  "${tc.shipping?.detail || ''}"${deliveryPrompt}
- 5 TRUST BADGES — OVERSIZED 3D icons with ${hex} glow in uniform row:
  🛡️ "${tc.guarantee?.title || ''}" — "${tc.guarantee?.line1 || ''}" / "${tc.guarantee?.line1desc || ''}"
  🚚 "${tc.guarantee?.line2 || ''}" — "${tc.guarantee?.line2desc || ''}"
  🔒 "${tc.guarantee?.line3 || ''}" — "${tc.guarantee?.line3desc || ''}"
- "${trust.satisfaction}" banner + ⭐⭐⭐⭐⭐.
- Product in packaging/unboxing context shot.

▸ ZONE 8 — FAQ (66%-76%):
- "${labels.faq}" header with ${hex} accent.
- 4 FAQ CARDS: glassmorphism panels, question BOLD + answer lighter weight.
- Each with relevant emoji prefix (📦 🔄 💳 ⏰).
- Cards neatly stacked with consistent spacing.
- Small product shot tucked between cards.

▸ ZONE 9 — OFFER STACK + PRICING (74%-90%):
- PEAK DRAMA product: intensified ${hex} backlight, god-rays, fire particles 🔥🔥🔥.
- 4 BONUS CARDS with ✅ checkmarks + 🎁:
  🎁 "${tc.offerStack?.bonus1 || ''}"
  🎁 "${tc.offerStack?.bonus2 || ''}"
  🎁 "${tc.offerStack?.bonus3 || ''}"
  🎁 "${tc.offerStack?.headline || ''}"
- PRICE SHOWDOWN: "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + localizedCurrency}" — RED strikethrough ❌.
- 💰 FINAL PRICE: "${tc.offerStack?.finalPrice || price + ' ' + localizedCurrency}" — 4x BIGGER, BOLD ${hex}, outer glow, ✨🔥 flanking.
- 🏷️ "${tc.offerStack?.savings || ''}" (gold badge). ⏰ "${tc.offerStack?.limitedStock || ''}" (pulsing dot).
- 2 more product shots: detail close-up + with packaging.
- 🛒 CTA #4: Full-width ${hex} pill.

▸ ZONE 10 — MEGA CTA FINALE (88%-100%):
- 🚀 "${tc.cta?.headline || ''}" — MASSIVE BOLD, full width, ${hex} text glow + 🔥⚡ energy.
- "${tc.cta?.urgency || ''}" — pulsing urgency feel.
- 🛒 CTA #5 (THE LARGEST BUTTON ON THE PAGE): Enormous ${hex} pill, white BOLD: "${tc.cta?.buttonText || ''}" + 🛒. Multi-layer shadow + ✨ sparkle burst.
- 5 MICRO-TRUST PILLS: ${trustPills5}
- FINAL HERO PRODUCT: Dramatic angle, ${hex} halo backlight, mirror reflection.
- Intensified gradient background + scattered ⭐✨🔥 emoji cloud.${offerPrompt}${variantsPrompt}

═══════════════════════════════════════════════════════════
📝 TYPOGRAPHY (RENDER EVERY STRING — EXACT MATCH — NO CHANGES)
═══════════════════════════════════════════════════════════
${typoHeader}
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${localizedCurrency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${localizedCurrency}"` : ''}
- Product label: "${productTextLabel || ''}"
- User count: "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}"
- Rating: "${tc.stats?.rating || '4.9★'} ${tc.stats?.ratingLabel || ''}"
- Satisfaction: "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"
- Trending badge: "${tc.stats?.trendingBadge || ''}"
- Top rated badge: "${tc.stats?.topRatedBadge || ''}"
- Features title: "${tc.features?.title || ''}"
- Feature 1: "${tc.features?.f1 || ''}" — "${tc.features?.f1desc || ''}"
- Feature 2: "${tc.features?.f2 || ''}" — "${tc.features?.f2desc || ''}"
- Feature 3: "${tc.features?.f3 || ''}" — "${tc.features?.f3desc || ''}"
- Feature 4: "${tc.features?.f4 || ''}" — "${tc.features?.f4desc || ''}"
- Specs: "${tc.specs?.s1 || ''}", "${tc.specs?.s2 || ''}", "${tc.specs?.s3 || ''}"
- Before label: "${tc.beforeAfter?.beforeLabel || ''}"
- After label: "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}" — "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}" — "${tc.beforeAfter?.solutionDetail || ''}"
${socialProofTypography}
- Usage guide title: "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}" — "${tc.howToUse?.step1desc || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}" — "${tc.howToUse?.step2desc || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}" — "${tc.howToUse?.step3desc || ''}"
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Shipping detail: "${tc.shipping?.detail || ''}"
- Guarantee title: "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}" — "${tc.guarantee?.line1desc || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}" — "${tc.guarantee?.line2desc || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}" — "${tc.guarantee?.line3desc || ''}"
- Offer headline: "${tc.offerStack?.headline || ''}"
- Bonus 1: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3: "${tc.offerStack?.bonus3 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + localizedCurrency}${compareToPrice ? ' ' + localizedCurrency : ''}"
- Final price: "${tc.offerStack?.finalPrice || price + ' ' + localizedCurrency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock: "${tc.offerStack?.limitedStock || ''}"
- CTA headline: "${tc.cta?.headline || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Button text: "${tc.cta?.buttonText || ''}"

═══════════════════════════════════════════════════════════
⚠️ FINAL QUALITY CHECK — BEFORE OUTPUTTING:
═══════════════════════════════════════════════════════════
1. Is there ANY empty/blank space? → Fill it with product shots, emojis, particles, glassmorphism.
2. Are ALL section titles MASSIVE and BOLD? → If not, increase size 2x.
3. Are there 12+ product photos across all zones? → Add more if needed.
4. Are there 5 CTA buttons? → Count them.
5. Is every zone MORE detailed than a simple LP? → More cards, more text, more visual richness.
6. Does it look like a $50,000 brand campaign? → If "basic", add more depth, glow, reflections.
${productRef}`,
    ];

    // ══════════════════════════════════════════════════════════
    //  TEST LP ADVANCED — 2 BLOCKS: Block 1 = 9:16 Hero @ 4K, Block 2 = 1:8 Body @ 4K (Kie.ai only)
    // ══════════════════════════════════════════════════════════

    const testLpAdvancedPrompt = [
      // ── BLOCK 1: PREMIUM CINEMATIC HERO (9:16 @ 4K) ──
      `You are the WORLD'S #1 e-commerce creative director — Cannes Lions winner, Apple keynote visual designer. This is a $200,000 luxury brand hero image.
${langEnforcementBlock}

═══════════════════════════════════════════════════════════
🏆 OUTPUT REQUIREMENTS — ULTRA-PREMIUM 4K
═══════════════════════════════════════════════════════════
- Aspect ratio: 9:16 (tall portrait). 4K resolution — every pixel RAZOR SHARP.
- This hero MUST feel like an Apple × Dior × Tesla crossover campaign.
- ZERO compromise. ZERO empty pixels. ZERO generic design.
${colorPalettePrompt}

🎨 ULTRA-PREMIUM DESIGN SYSTEM:
- BACKGROUND: 5+ layer gradient mesh — deep blacks → ${hex}-tinted nebula fog → volumetric god-rays → floating holographic particles → chromatic aberration at edges. Cinematic depth of field.
- GLASSMORPHISM 2.0: Ultra-refined frosted panels — variable blur intensity, 0.5px ${hex} border with inner gradient, prismatic light refraction at edges. Premium rounded corners.
- LIGHTING: Five-point cinematic — key (front), ${hex} rim (back), hair light (top), fill (ambient), accent (spot). Product has VOLUMETRIC god-ray halo.
- DEPTH: 6+ visual layers — deep background nebula → mid particles → product platform → product → glassmorphism UI → floating elements → lens effects.
- REFLECTIONS: Liquid mirror surface under product with caustic light patterns. Product casts realistic shadow.
- MICRO-DETAILS: Subtle noise texture overlay, film grain, chromatic aberration at corners — photorealistic film quality.

🔤 PREMIUM TYPOGRAPHY:
- ALL text in ${language}. ZERO English (except numbers, currency).
- HEADLINES: ULTRA-BOLD, CONDENSED, UPPERCASE. Letter-spacing: -2%. Size: 5-6x body text. ${hex} luminous text-shadow with 3-layer glow (inner white + mid ${hex} + outer dark).
- SUBTITLE: Thin weight, generous letter-spacing, elegant serif or thin sans-serif contrast.
- NUMBERS: Tabular figures, oversized, ${hex} with metallic sheen effect.
- Render ONLY exact strings from Typography section.
${isRTL ? `\nARABIC TEXT (CRITICAL): Connected letter forms. RTL layout. Premium Arabic display fonts. No English scaffold words.\n` : ''}

📸 HERO PRODUCT PHOTOGRAPHY:
- HERO SHOT: Product floating on invisible pedestal — liquid mirror surface, caustic reflections, volumetric ${hex} backlight halo, god-rays piercing fog, floating ember particles.
- 4 MACRO INSETS: Ultra-sharp detail shots in premium glassmorphism frames — show texture, material quality, craftsmanship. Each with subtle parallax depth effect.
- LIGHTING: Every surface catches light differently — specular highlights, subsurface scattering on translucent parts, metallic reflections.

═══════════════════════════════════════════════════════════
🏗️ SCENE COMPOSITION (5 ZONES — TOP TO BOTTOM)
═══════════════════════════════════════════════════════════

▸ ZONE 1 — CINEMATIC REVEAL (0%-12%):
- 🔥 HEADLINE: "${tc.hero?.headline || ''}" — MASSIVE ULTRA-BOLD, fills 80% width, ${hex} triple-glow (inner white + ${hex} mid + dark outer). Floating ✨⭐💎 particle burst around text.
- FLOATING AWARD BADGES: "${tc.stats?.trendingBadge || ''}" 🏆 and "${tc.stats?.topRatedBadge || ''}" ⭐ — premium glassmorphism with holographic border shimmer.

▸ ZONE 2 — PRODUCT THRONE (12%-50%):
- MASSIVE hero product on liquid mirror surface — caustic light reflections, volumetric ${hex} backlight halo, swirling fog particles, god-rays from behind.
- 4 MACRO INSETS: Premium glassmorphism frames showing extreme product detail, each with 🔍 icon and subtle depth parallax.
- PRODUCT LABEL: "${productTextLabel || ''}" — elegant metallic glassmorphism tag.

▸ ZONE 3 — PREMIUM PRICE STAGE (50%-72%):
- 💰 PRICE: "${price} ${localizedCurrency}" — ENORMOUS ${hex} with metallic sheen, triple-layer glow, dominates zone.
${compareToPrice ? `- ORIGINAL: "${compareToPrice} ${localizedCurrency}" — elegant strikethrough with ❌ in muted tone.` : ''}
- SUBTITLE: "${tc.hero?.subtitle || ''}" — thin elegant weight, generous spacing.
- TAGLINE: "${tc.hero?.tagline || ''}" — italicized accent.
- 5 STATS in premium glassmorphism bar with holographic borders:
  👥 "${tc.stats?.userCount || '50,000+'}" | ⭐ "${tc.stats?.rating || '4.9★'}" + oversized gold ★★★★★ | 💯 "${tc.stats?.satisfactionRate || '98%'}" | 🏆 "${tc.stats?.topRatedBadge || ''}" | ✅ Verified

▸ ZONE 4 — PREMIUM CTA (72%-88%):
- 🛒 CTA BUTTON: Full-width ${hex} gradient pill (lighter ${hex} → deeper ${hex}), white ULTRA-BOLD: "${tc.cta?.buttonText || ''}" + 🛒. Multi-layer shadow + sparkle burst ✨ + subtle pulse animation hint.
- 5 MICRO-TRUST PILLS: ${trustPills5} — each in premium mini glassmorphism.

▸ ZONE 5 — FEATURE TEASER (88%-100%):
- 3 FEATURE PREVIEW CARDS: premium glassmorphism, ${hex} icon, bold title only:
  ✅ "${tc.features?.f1 || ''}" | 🎯 "${tc.features?.f2 || ''}" | 💪 "${tc.features?.f3 || ''}"
- Gradient fade at bottom edge to deep dark (seamless merge with Block 2).

═══════════════════════════════════════════════════════════
📝 TYPOGRAPHY (RENDER EVERY STRING — EXACT MATCH)
═══════════════════════════════════════════════════════════
${typoHeader}
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${localizedCurrency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${localizedCurrency}"` : ''}
- Product label: "${productTextLabel || ''}"
- User count: "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}"
- Rating: "${tc.stats?.rating || '4.9★'} ${tc.stats?.ratingLabel || ''}"
- Satisfaction: "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"
- Button text: "${tc.cta?.buttonText || ''}"
- Feature 1: "${tc.features?.f1 || ''}"
- Feature 2: "${tc.features?.f2 || ''}"
- Feature 3: "${tc.features?.f3 || ''}"

═══════════════════════════════════════════════════════════
⚠️ ULTRA-PREMIUM QUALITY GATE:
═══════════════════════════════════════════════════════════
1. Would Apple use this as a keynote slide? → If no, refine until yes.
2. Does the product look like it costs $10,000? → If no, add more lighting/reflections.
3. Is every text element RAZOR SHARP at 4K? → If no, increase size/weight.
4. Are there 6+ depth layers? → If no, add more particles/fog/glassmorphism.
5. Would this win a Cannes Lions award? → If no, push harder.
${productRef}`,

      // ── BLOCK 2: PREMIUM FULL BODY (1:8 @ 4K) ──
      `You are the WORLD'S #1 e-commerce creative director. This is the PREMIUM BODY section — every zone EXCEEDS the detailed LP in richness, polish, and conversion power.
${langEnforcementBlock}

═══════════════════════════════════════════════════════════
🏆 OUTPUT REQUIREMENTS — ULTRA-PREMIUM 4K
═══════════════════════════════════════════════════════════
- Aspect ratio: 1:8 (extremely tall vertical scroll). 4K resolution — razor sharp.
- This continues after the hero. Contains ALL remaining sales funnel components at MAXIMUM quality.
- MORE detailed than detailed LP: more cards, more product shots, more typography, more visual polish.
- Quality: $200,000 luxury brand campaign. Makes detailed LP look amateur by comparison.
${colorPalettePrompt}

🎨 ULTRA-PREMIUM DESIGN SYSTEM (VISUAL CONTINUITY WITH HERO):
- BACKGROUND: Unified 5+ layer gradient mesh — deep blacks → ${hex}-tinted nebula → volumetric fog → holographic particles. Continuous from top to bottom. NEVER flat.
- GLASSMORPHISM 2.0: Variable blur, 0.5px ${hex} border with gradient, prismatic edge refraction. Premium rounded corners. Consistent sizing within sections.
- LIGHTING: Five-point cinematic on every product shot. Specular highlights, subsurface scattering, metallic reflections.
- DEPTH: 6+ layers everywhere. Cards ON TOP of products. Elements interleave.
- TRANSITIONS: 60px gradient overlaps between zones — seamless flow, zero hard lines.
- MICRO-DETAILS: Film grain, subtle noise, chromatic aberration — photorealistic premium feel.

🔤 PREMIUM TYPOGRAPHY:
- ALL text in ${language}. ZERO English (except numbers, currency).
- SECTION TITLES: ULTRA-BOLD UPPERCASE, ${hex} underline + emoji accent. 4-5x body text. Triple-glow effect.
- BODY TEXT: Clean, readable, WHITE on dark. Premium weight.
- NUMBERS/STATS: Oversized, ${hex}, metallic sheen glow.
- Render ONLY exact strings from Typography section.
${isRTL ? `\nARABIC TEXT (CRITICAL): Connected letter forms. RTL layout. Premium Arabic display fonts. No English scaffold words.\n` : ''}

📸 PRODUCT PHOTOGRAPHY (MINIMUM 15+ SHOTS):
- Every angle: front, back, 45°, side, top-down, in-hand, lifestyle, macro, with packaging, exploded view.
- Every zone has 2+ product images. Product is OMNIPRESENT and always cinematic.
- All shots: five-point lighting, ${hex} rim glow, mirror reflections, volumetric highlights.

📐 EXTREME DENSITY:
- ZERO empty space. Every pixel designed. Cards overlap products. Elements interleave.
- Fill ALL gaps: macro shots, 3D emojis, stat counters, trust badges, particle effects, glassmorphism strips.

🔴 PREMIUM CONTENT RULES:
- ANTI-HALLUCINATION: Render ONLY exact text from Typography section.
- CTA SATURATION: 6 CTA buttons throughout — each with gradient ${hex} pill, white ULTRA-BOLD, 🛒 icon, multi-layer glow. Text: "${tc.cta?.buttonText || ''}"
- EMOJI DENSITY: 3D-rendered emojis as premium floating accents: 🔥⭐✨💎🏆✅💯🎯❤️👑🚀💪🛡️📦💰🎁⚡🌟

═══════════════════════════════════════════════════════════
🏗️ SCENE COMPOSITION (12 OVERLAPPING ZONES — TOP TO BOTTOM)
═══════════════════════════════════════════════════════════

▸ ZONE 1 — FEATURES PREMIUM SHOWCASE (0%-8%):
- TITLE: "${tc.features?.title || ''}" — ULTRA-BOLD UPPERCASE + ${hex} gradient underline + 💎.
- PREMIUM SPLIT: Left = dramatic product shot with ${hex} five-point lighting + mirror surface. Right = features grid.
- 4 FEATURE CARDS (2×2 premium glassmorphism), each with oversized 3D ${hex} icon + BOLD title + detailed description + mini product inset:
  ✅ "${tc.features?.f1 || ''}" — "${tc.features?.f1desc || ''}"
  🎯 "${tc.features?.f2 || ''}" — "${tc.features?.f2desc || ''}"
  💪 "${tc.features?.f3 || ''}" — "${tc.features?.f3desc || ''}"
  🌟 "${tc.features?.f4 || ''}" — "${tc.features?.f4desc || ''}"
- SPECS BAR: "${tc.specs?.s1 || ''}", "${tc.specs?.s2 || ''}", "${tc.specs?.s3 || ''}" — premium icon badges.
- 🛒 CTA #1: Full-width gradient ${hex} pill.

▸ ZONE 2 — BEFORE / AFTER TRANSFORMATION (7%-16%):
- CINEMATIC SPLIT: Left = desaturated "Before" ❌😞 (grain, dark, cold tones) | Right = vibrant ${hex} "After" ✅😍 (product + sparkles + warmth + life).
- ${hex} diagonal lightning bolt divider with ⚡ energy particles.
- Problem: "${tc.beforeAfter?.problemLine || ''}" ❌ — "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}" ✅ — "${tc.beforeAfter?.solutionDetail || ''}"
- 4 mini comparison cards with ❌→✅ transformation iconography.
- LIFESTYLE PRODUCT SHOT: Product in-use with warm ${hex} ambient glow + bokeh background.

▸ ZONE 3 — HOW TO USE GUIDE (15%-24%):
- TITLE: "${tc.howToUse?.title || ''}" — BOLD + 📋 + ${hex} accent.
- 3 LARGE NUMBERED STEPS connected by flowing gradient helix + ✨ particles:
  1️⃣ "${tc.howToUse?.step1 || ''}" — "${tc.howToUse?.step1desc || ''}" + product vignette + mini animation hint
  2️⃣ "${tc.howToUse?.step2 || ''}" — "${tc.howToUse?.step2desc || ''}" + product vignette + progress indicator
  3️⃣ "${tc.howToUse?.step3 || ''}" — "${tc.howToUse?.step3desc || ''}" + product vignette + completion glow
- Numbers in premium ${hex} circles with holographic border.
- 3 ADDITIONAL product shots: top-down + macro + lifestyle.
- 🛒 CTA #2: Full-width gradient ${hex} pill.

▸ ZONE 4 — SOCIAL PROOF WALL (22%-35%):
- OVERSIZED 3D gold ⭐⭐⭐⭐⭐ stars with metallic sheen — impossible to miss.
- AGGREGATE BAR: "⭐ 4.9/5" + total reviews + "✅ Verified" — premium glassmorphism with holographic shimmer.
- 6 REVIEW CARDS (staggered, rotated for depth). Each: circular avatar with ${hex} holographic border, 👑 crown, ★★★★★, FULL review text:
${socialProofTypography}
- Center cards larger/overlapping. Floating ❤️👍⭐✨💯 in background.
- Product thumbnail beside reviews for context.
- "${labels.joinCustomers} ${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}" banner.
- 🛒 CTA #3: Full-width gradient ${hex} pill.

▸ ZONE 5 — PREMIUM SPECIFICATIONS (33%-42%):
- 📊 PREMIUM SPEC TABLE: Glassmorphism panel with holographic border, 8-10 specs in two columns (${hex} 3D icon + label + value).
- 4 MATERIAL/INGREDIENT CARDS with macro photography insets + magnifying glass effect.
- "${labels.specs}" header with ${hex} gradient accent.
- Product cross-section or exploded view showing internal quality.
- CERTIFICATION BADGES: Quality seals, ISO badges, material certifications — premium glassmorphism row.

▸ ZONE 6 — COMPARISON DOMINATION (40%-50%):
- "${labels.whyChooseUs}" header — ULTRA-BOLD, centered, ${hex} gradient underline.
- PREMIUM COMPARISON TABLE: 3 columns — "Feature" | "Us ✅" | "Others ❌".
- 7-8 rows with premium checkmarks/crosses. Our column GLOWS with ${hex} holographic border. Others muted/grayed.
- "⭐ #1 Customer Choice" badge in gold with holographic shimmer.
- 2 product beauty shots flanking the table.

▸ ZONE 7 — SHIPPING & TRUST FORTRESS (48%-58%):
- 📦 PREMIUM SHIPPING CARD: glassmorphism with holographic border, 3D 🚚 truck with ${hex} trail:
  Title: "${tc.shipping?.title || ''}"
  "${delivery || tc.shipping?.line1 || ''}"
  "${tc.shipping?.line2 || ''}"
  "${tc.shipping?.detail || ''}"${deliveryPrompt}
- 6 TRUST BADGES — OVERSIZED 3D icons with ${hex} holographic glow in premium row:
  🛡️ "${tc.guarantee?.title || ''}" — "${tc.guarantee?.line1 || ''}" / "${tc.guarantee?.line1desc || ''}"
  🚚 "${tc.guarantee?.line2 || ''}" — "${tc.guarantee?.line2desc || ''}"
  🔒 "${tc.guarantee?.line3 || ''}" — "${tc.guarantee?.line3desc || ''}"
- "${trust.satisfaction}" premium seal + ⭐⭐⭐⭐⭐.
- Product in premium packaging/unboxing shot with tissue paper and branded box.
- 🛒 CTA #4: Full-width gradient ${hex} pill.

▸ ZONE 8 — FAQ KNOWLEDGE BASE (56%-65%):
- "${labels.faq}" header with ${hex} gradient accent.
- 5 FAQ CARDS: premium glassmorphism, question ULTRA-BOLD + answer lighter weight + relevant product thumbnail.
- Each with relevant emoji prefix (📦 🔄 💳 ⏰ 🌟).
- Cards with premium hover-state visual hint (subtle glow border).

▸ ZONE 9 — BRAND STORY & VALUES (63%-72%):
- "${labels.ourPromise}" section — premium editorial layout.
- Brand values in 3 premium cards: ${labels.qualityLabel} | ${labels.sustainLabel} | ${labels.customerFirst} — each with lifestyle photography inset.
- Premium brand quote in elegant serif typography with ${hex} accent marks.
- Cinematic lifestyle product shot showing the product in an aspirational context.

▸ ZONE 10 — OFFER STACK CLIMAX (70%-84%):
- PEAK DRAMA product: intensified ${hex} five-point lighting, volumetric god-rays, fire particles 🔥🔥🔥, swirling energy.
- 5 BONUS CARDS with ✅ checkmarks + 🎁 + premium glassmorphism:
  🎁 "${tc.offerStack?.bonus1 || ''}"
  🎁 "${tc.offerStack?.bonus2 || ''}"
  🎁 "${tc.offerStack?.bonus3 || ''}"
  🎁 "${tc.offerStack?.headline || ''}"
  🎁 "${labels.premiumPackage}"
- PRICE SHOWDOWN: "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + localizedCurrency}" — RED strikethrough with slash animation.
- 💰 FINAL PRICE: "${tc.offerStack?.finalPrice || price + ' ' + localizedCurrency}" — 5x BIGGER, ULTRA-BOLD ${hex}, metallic sheen, triple-glow, ✨🔥 flanking.
- 🏷️ "${tc.offerStack?.savings || ''}" (holographic gold badge). ⏰ "${tc.offerStack?.limitedStock || ''}" (urgent red pulse).
- 3 more product shots: macro + packaging + lifestyle.
- 🛒 CTA #5: Full-width gradient ${hex} pill.

▸ ZONE 11 — MEGA CTA FINALE (82%-94%):
- 🚀 "${tc.cta?.headline || ''}" — MASSIVE ULTRA-BOLD, full width, ${hex} triple-glow + 🔥⚡ energy burst + floating ✨.
- "${tc.cta?.urgency || ''}" — pulsing urgency with ⏰ icon.
- 🛒 CTA #6 (THE LARGEST BUTTON ON THE PAGE): Enormous gradient ${hex} pill, white ULTRA-BOLD: "${tc.cta?.buttonText || ''}" + 🛒. Multi-layer shadow + sparkle explosion ✨💎. Must be UNMISSABLE.
- 6 MICRO-TRUST PILLS: ${trustPills6}
- FINAL HERO PRODUCT: Most dramatic angle, ${hex} halo + god-rays + mirror reflection + floating particles.

▸ ZONE 12 — PREMIUM FOOTER (93%-100%):
- Elegant dark glassmorphism footer with brand ${hex} accent line.
- "${labels.trustedBy} ${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}" — centered, elegant.
- 5 payment method icons + security badges.
- Clean professional finish — the last impression matters.${offerPrompt}${variantsPrompt}

═══════════════════════════════════════════════════════════
📝 TYPOGRAPHY (RENDER EVERY STRING — EXACT MATCH — NO CHANGES)
═══════════════════════════════════════════════════════════
${typoHeader}
- Headline: "${tc.hero?.headline || ''}"
- Subtitle: "${tc.hero?.subtitle || ''}"
- Tagline: "${tc.hero?.tagline || ''}"
- Price: "${price} ${localizedCurrency}"${compareToPrice ? `\n- Original price (strikethrough): "${compareToPrice} ${localizedCurrency}"` : ''}
- Product label: "${productTextLabel || ''}"
- User count: "${tc.stats?.userCount || '50,000+'} ${tc.stats?.userCountLabel || ''}"
- Rating: "${tc.stats?.rating || '4.9★'} ${tc.stats?.ratingLabel || ''}"
- Satisfaction: "${tc.stats?.satisfactionRate || '98%'} ${tc.stats?.satisfactionLabel || ''}"
- Trending badge: "${tc.stats?.trendingBadge || ''}"
- Top rated badge: "${tc.stats?.topRatedBadge || ''}"
- Features title: "${tc.features?.title || ''}"
- Feature 1: "${tc.features?.f1 || ''}" — "${tc.features?.f1desc || ''}"
- Feature 2: "${tc.features?.f2 || ''}" — "${tc.features?.f2desc || ''}"
- Feature 3: "${tc.features?.f3 || ''}" — "${tc.features?.f3desc || ''}"
- Feature 4: "${tc.features?.f4 || ''}" — "${tc.features?.f4desc || ''}"
- Specs: "${tc.specs?.s1 || ''}", "${tc.specs?.s2 || ''}", "${tc.specs?.s3 || ''}"
- Before label: "${tc.beforeAfter?.beforeLabel || ''}"
- After label: "${tc.beforeAfter?.afterLabel || ''}"
- Problem: "${tc.beforeAfter?.problemLine || ''}" — "${tc.beforeAfter?.problemDetail || ''}"
- Solution: "${tc.beforeAfter?.solutionLine || ''}" — "${tc.beforeAfter?.solutionDetail || ''}"
${socialProofTypography}
- Usage guide title: "${tc.howToUse?.title || ''}"
- Step 1: "${tc.howToUse?.step1 || ''}" — "${tc.howToUse?.step1desc || ''}"
- Step 2: "${tc.howToUse?.step2 || ''}" — "${tc.howToUse?.step2desc || ''}"
- Step 3: "${tc.howToUse?.step3 || ''}" — "${tc.howToUse?.step3desc || ''}"
- Shipping title: "${tc.shipping?.title || ''}"
- Delivery: "${delivery || tc.shipping?.line1 || ''}"
- Payment: "${tc.shipping?.line2 || ''}"
- Shipping detail: "${tc.shipping?.detail || ''}"
- Guarantee title: "${tc.guarantee?.title || ''}"
- Trust 1: "${tc.guarantee?.line1 || ''}" — "${tc.guarantee?.line1desc || ''}"
- Trust 2: "${tc.guarantee?.line2 || ''}" — "${tc.guarantee?.line2desc || ''}"
- Trust 3: "${tc.guarantee?.line3 || ''}" — "${tc.guarantee?.line3desc || ''}"
- Offer headline: "${tc.offerStack?.headline || ''}"
- Bonus 1: "${tc.offerStack?.bonus1 || ''}"
- Bonus 2: "${tc.offerStack?.bonus2 || ''}"
- Bonus 3: "${tc.offerStack?.bonus3 || ''}"
- Original price (strikethrough): "${compareToPrice || tc.offerStack?.originalPrice || fakeOriginal + ' ' + localizedCurrency}${compareToPrice ? ' ' + localizedCurrency : ''}"
- Final price: "${tc.offerStack?.finalPrice || price + ' ' + localizedCurrency}"
- Savings: "${tc.offerStack?.savings || ''}"
- Limited stock: "${tc.offerStack?.limitedStock || ''}"
- CTA headline: "${tc.cta?.headline || ''}"
- Urgency: "${tc.cta?.urgency || ''}"
- Button text: "${tc.cta?.buttonText || ''}"

═══════════════════════════════════════════════════════════
⚠️ ULTRA-PREMIUM QUALITY GATE — BEFORE OUTPUTTING:
═══════════════════════════════════════════════════════════
1. Is there ANY empty/blank space? → Fill immediately with product shots, emojis, particles, glassmorphism.
2. Are ALL section titles ULTRA-BOLD with glow effects? → If not, increase size 2x and add glow.
3. Are there 15+ product photos across all zones? → Add more if needed.
4. Are there 6 CTA buttons? → Count them carefully.
5. Is every zone MORE polished than the detailed LP? → More cards, more text, more visual richness, better typography.
6. Does it look like a $200,000 luxury campaign? → If it looks "good", push to "extraordinary".
7. Would this win a Cannes Lions Grand Prix? → If not, add more depth, premium effects, and polish.
${productRef}`,
    ];

    const selectedType = (lpType || 'simple') as string;
    const isTestLpSimple = useKieAi && selectedType === 'simple';
    const isTestLpDetailed = useKieAi && selectedType === 'detailed';
    const isTestLpAdvanced = useKieAi && selectedType === 'advanced';
    let imagePrompts = isTestLpSimple ? testLpSimplePrompt
        : isTestLpDetailed ? testLpDetailedPrompt
        : isTestLpAdvanced ? testLpAdvancedPrompt
        : selectedType === 'advanced' ? advancedPrompts
        : selectedType === 'detailed' ? detailedPrompts
        : simplePrompts;

    // Per-block Kie.ai config: aspect_ratio and resolution for each block
    const kieBlockConfigs: { aspect_ratio: string; resolution: string }[] = isTestLpSimple
      ? [{ aspect_ratio: '1:8', resolution: '4K' }]
      : isTestLpDetailed
      ? [
          { aspect_ratio: '9:16', resolution: '4K' },
          { aspect_ratio: '1:8', resolution: '4K' },
        ]
      : isTestLpAdvanced
      ? [
          { aspect_ratio: '9:16', resolution: '4K' },
          { aspect_ratio: '9:16', resolution: '4K' },
          { aspect_ratio: '9:16', resolution: '4K' },
          { aspect_ratio: '9:16', resolution: '4K' },
          { aspect_ratio: '9:16', resolution: '4K' },
        ]
      : imagePrompts.map(() => ({ aspect_ratio: '1:8', resolution: '2K' }));

    const stripLeakySceneLabels = (prompt: string): string => {
      return prompt
        .replace(/^\s*BLOCK \d+ of \d+ —.*$/gm, '')
        .replace(/^\s*Think:.*$/gm, '')
        .replace(/^\s*SCENE COMPOSITION.*$/gm, '')
        .replace(/^\s*▸ .*$/gm, '')
        .replace(/Apple product launch|Nike campaign|luxury perfume ad|Wieden\+Kennedy|Apple keynote|Kickstarter campaign|Instagram-influencer|RED cinema camera|Apple product page|magazine advertisement/gi, '')
        .replace(/"(?:Trending|Top Rated|Best Seller|Editor's Pick|Free Shipping|Limited:?\s*\d+%\s*sold|\d+(?:,\d+)?\+\s*users|\d+(?:\.\d+)?\/5(?:\s*from\s*\d+(?:,\d+)?\+\s*users)?)"/gi, '')
        .replace(/🚚\s*Free Shipping|⭐\s*4\.9\/5\s*from\s*12,000\+\s*users/gi, '')
        .replace(/\b(SOCIAL PROOF|CUSTOMER REVIEWS|FEATURES GRID|PRODUCT DEEP DIVE|CINEMATIC HERO|HERO REVEAL|PRICE SHOWDOWN|OFFER\s*\+?\s*PRICE CLIMAX|MEGA CTA|FINAL CTA|PREMIUM CTA|CTA BUTTON|CTA ZONE|MULTI-ANGLE PRODUCT SHOWCASE|SHIPPING\s*&?\s*TRUST|BADGE CLUSTERS|FLOATING BADGES|MACRO DETAIL INSETS|3D EMOJI-STYLE ICONS|MINI INFO STRIP|MINI INFO STRIPS|LIFESTYLE MICRO-SHOTS|PROGRESS BARS|COMPARISON MICRO-GRAPHICS|VISUAL METERS|INFO STRIPS|ICON STRIP|BENEFIT GRID|BENEFITS|REVIEWS|QUICK USAGE GUIDE|TRUST STRIP|VALUE PROP|BRAND STORY|URGENCY|SCARCITY|GUARANTEE\s*&?\s*TRUST|CONFIDENCE STRIP|PREMIUM POSTCARDS|SCATTERED PREMIUM|GLAMOUR PRODUCT|PEAK DRAMA|PEAK GLAMOUR|SPECIAL OFFER|DELIVERY INFO|PRODUCT VARIANTS|CONTENT DENSITY|DENSITY ELEMENTS|DESIGN ELEMENTS|GLASSMORPHISM CARDS|GRADIENT BADGES|ICON CIRCLES|DIVIDER EFFECTS|FLOATING ELEMENTS|STATS COUNTERS|DECORATIVE FILLS|CONTINUITY REMINDER|MANDATORY DENSITY|PRODUCT CATEGORY LOCK|PRODUCT IDENTITY|COLOR PALETTE|TYPOGRAPHY|LOCALIZED RENDER STRINGS|MOOD:|ANTI-LABEL|ZERO TOLERANCE|USER-PROVIDED DETAILS|INTERNAL INPUT DATA|VISUAL REFERENCE|BACKGROUND CONTINUITY|IN-FOCUS|PREMIUM INFO CARD|PREMIUM GLASSMORPHISM|COMPARISON TABLE|BEFORE\s*[&\/]\s*AFTER|HOW.TO.USE|USAGE GUIDE|INFOGRAPHIC|PAYMENT\s*&?\s*TRUST|SHIPPING\s*&?\s*TRUST\s*INFOGRAPHIC|PAYMENT\s*INFOGRAPHIC|TRUST\s*INFOGRAPHIC|SECURE\s*PAYMENT|CREDIT\s*CARD|MONEY\s*BACK\s*GUARANTEE|Water\s*Modes?|TURBO)\b/gi, '')
        .replace(/\(MUST (appear|be) [^)]+\)/gi, '')
        .replace(/^(\s*-\s*)([A-Z][A-Z0-9/& +'()_-]{2,}):\s*/gm, '$1')
        .replace(/^(\s*-\s*)[A-Za-z][A-Za-z0-9/& +'()_-]{1,40}:\s*(".*")\s*$/gm, '$1$2')
        .replace(/\n{3,}/g, '\n\n')
        // Catch-all: strip any remaining 2-4 word ALL-CAPS phrases (likely section labels the model might render)
        .replace(/\b[A-Z]{2,}(?:\s+[A-Z]{2,}){1,3}\b/g, '');
    };

    imagePrompts = imagePrompts.map(p => stripLeakySceneLabels(p));

    // ── Enhanced RTL English Stripping ──
    // For RTL: strip ALL English labels from typography lines and remove English instruction sentences
    const stripTypographyLabels = (prompt: string): string => {
      // Transform "- Some English Label: "Arabic text"" → "- "Arabic text""
      // Also handles "- Label (parenthetical): "value""
      return prompt.replace(/^(\s*-\s*)[A-Za-z][A-Za-z0-9/& +'()_,.-]{0,60}:\s*(")/gm, '$1$2');
    };

    const stripRtlEnglishScaffold = (prompt: string): string => {
      const arabicCharRegex = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
      const englishInstructionPatterns = /\b(arranged|floating|connected|rendered|showing|displaying|overlaid|positioned|centered|scattered|stacked|layered|gradient flow|cinema|dramatic|glossy|reflective|macro detail|inset|lifestyle|progress bar|comparison|visual meter|decorative|glamour|peak drama|postcards|background continuity)\b/i;
      // Critical structural keywords that must NEVER be stripped — they control output format
      const criticalKeywords = /\b(aspect ratio|9:30|OUTPUT|REQUIREMENT|MANDATORY|PRODUCT IDENTITY|PRODUCT CATEGORY|ANTI-HALLUCINATION|VISUAL REFERENCE|COLOR PALETTE|TYPOGRAPHY|ZERO TOLERANCE|BACKGROUND CONTINUITY|DENSITY|edge-to-edge|portrait|ultra-tall)\b/i;

      return prompt
        .split('\n')
        .filter((line) => {
          const trimmed = line.trim();
          if (!trimmed) return true;
          // Always keep lines with critical structural keywords
          if (criticalKeywords.test(trimmed)) return true;
          // Always keep lines with quoted Arabic content
          if (trimmed.includes('"') && arabicCharRegex.test(trimmed)) return true;
          // Always keep lines that are purely Arabic (no English)
          if (arabicCharRegex.test(trimmed) && !/[a-zA-Z]{3,}/.test(trimmed.replace(/\b(HD|TV|USB|LED|LCD|WiFi|GPS|UV|SPF|pH|MAD|USD|EUR|DH)\b/gi, ''))) return true;
          // Always keep lines starting with "- " that have a quoted string (typography lines already cleaned by stripTypographyLabels)
          if (/^-\s*"/.test(trimmed)) return true;
          // Remove ALL-CAPS headers (but not if they contain critical keywords — already caught above)
          if (/^[A-Z][A-Z\s&():'+\-]{2,}$/.test(trimmed)) return false;
          // Remove lines with English instruction patterns (decorative/layout instructions)
          if (englishInstructionPatterns.test(trimmed)) return false;
          // Remove lines with 5+ consecutive English words and no Arabic (increased threshold from 4 to avoid stripping important instructions)
          const englishWordCount = (trimmed.match(/[a-zA-Z]{2,}/g) || []).length;
          if (englishWordCount >= 5 && !arabicCharRegex.test(trimmed) && !criticalKeywords.test(trimmed)) return false;
          return true;
        })
        .join('\n')
        .replace(/\n{3,}/g, '\n\n');
    };

    if (isRTL) {
      // First strip typography labels (English labels before quoted Arabic text)
      imagePrompts = imagePrompts.map(stripTypographyLabels);
      // Then strip remaining English scaffold lines
      imagePrompts = imagePrompts.map(stripRtlEnglishScaffold);
    }

    // Append color enforcement as the LAST line of every prompt (recency bias)
    const colorEnforcementSuffix = `\n\nFINAL MANDATORY COLOR RULE: The brand color is ${hex}. Use ${hex} for ALL accents, glows, buttons, badges, rim lights, particles, and decorative elements. Background gradient ends at ${darkTintHex}. NO other accent colors allowed.`;
    imagePrompts = imagePrompts.map(p => p + colorEnforcementSuffix);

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

    const IMAGE_CONCURRENCY = 2;
    const MAX_IMAGE_RETRIES = 2;
    const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
    const getRetryDelay = (attempt: number, status?: number) => {
      if (status === 429) return 10000 * attempt; // 10s, 20s, 30s, 40s
      return 3000 * attempt;
    };

    const generateOne = async (prompt: string, idx: number, styleReferenceUrl?: string) => {
      if (generationFailed) return '';

      // Test LP now uses Gemini (same as standard LP) — Kie.ai path disabled

      const selectedModel = 'google/gemini-3.1-flash-image-preview';
      // Build content array: prompt text + product reference + optional style reference from Block 1
      const contentParts: any[] = [];
      if (styleReferenceUrl) {
        contentParts.push({
          type: 'text',
          text: `STYLE REFERENCE — MATCH THIS EXACTLY: The image below is Block 1 of this landing page. Your block MUST match its EXACT background style, color temperature, smoke density, lighting direction, gradient colors, and overall aesthetic. This is the SAME landing page — your block must look like it belongs in the same design. Match the exact background gradient, the exact smoke tint, the exact particle glow color, and the exact accent color usage.\n\n${prompt}`,
        });
        contentParts.push({ type: 'image_url', image_url: { url: styleReferenceUrl } });
      } else {
        contentParts.push({ type: 'text', text: prompt });
      }
      if (referenceImageUrl) {
        contentParts.push({ type: 'image_url', image_url: { url: referenceImageUrl } });
      }

      const messages: any[] = [
        {
          role: 'system',
          content: `You are generating an image for a brand. The brand's primary color is ${hex}. EVERY accent, glow, rim light, button, badge, CTA, particle, and decorative element MUST use ${hex} or its tints/shades. No other accent colors allowed. Background uses these exact derived colors: gradient to ${darkTintHex}, smoke ${smokeTintHex}, particles ${particleGlowHex}.`,
        },
        {
          role: 'user',
          content: (contentParts.length === 1 && !styleReferenceUrl && !referenceImageUrl) ? prompt : contentParts,
        },
      ];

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

    // ── Kie.ai Nano Banana 2 generator (Test LP only) ──
    const generateOneKie = async (prompt: string, idx: number, styleReferenceUrl?: string): Promise<string> => {
      if (generationFailed) return '';

      const KIE_API_KEY = Deno.env.get('KIE_API_KEY');
      if (!KIE_API_KEY) {
        console.error('[KieLP] KIE_API_KEY not configured');
        lastBlockError = 'Kie.ai API key not configured';
        generationFailed = true;
        return '';
      }

      const blockConfig = kieBlockConfigs[idx] || { aspect_ratio: '1:8', resolution: '2K' };
      const kieModel = 'nano-banana-2';
      // Kie.ai pricing: 1K=$0.04, 2K=$0.06, 4K=$0.09
      const kieResolution = blockConfig.resolution;
      const KIE_COST_USD = kieResolution === '4K' ? 0.09 : kieResolution === '2K' ? 0.06 : 0.04;

      // Build image_input array: product image + optional style reference
      const imageInputs: string[] = [];
      if (referenceImageUrl) {
        // Kie needs URLs, not base64 — if it's base64, upload it first
        if (referenceImageUrl.startsWith('data:')) {
          // Upload product image to storage temporarily
          const comma = referenceImageUrl.indexOf(',');
          const b64 = referenceImageUrl.slice(comma + 1).replace(/[\s\r\n]/g, '');
          const binaryStr = atob(b64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let j = 0; j < binaryStr.length; j++) bytes[j] = binaryStr.charCodeAt(j);
          const tempPath = `runs/${runId}/kie-product-ref.png`;
          await storageClient.storage.from('landing-images').upload(tempPath, bytes.buffer, {
            contentType: 'image/png', upsert: true,
          });
          const { data: tempUrl } = storageClient.storage.from('landing-images').getPublicUrl(tempPath);
          imageInputs.push(tempUrl.publicUrl);
        } else {
          imageInputs.push(referenceImageUrl);
        }
      }
      if (styleReferenceUrl && !styleReferenceUrl.startsWith('data:')) {
        imageInputs.push(styleReferenceUrl);
      }

      // Combine system + style reference instruction into prompt for Kie (text-only prompt model)
      let fullPrompt = `Brand primary color: ${hex}. Use ${hex} for ALL accents, glows, buttons, badges.\n\n`;
      if (styleReferenceUrl) {
        fullPrompt += `STYLE REFERENCE: Match the exact style of the first landing page block — same background, colors, lighting, smoke density.\n\n`;
      }
      fullPrompt += prompt;

      for (let attempt = 1; attempt <= MAX_IMAGE_RETRIES + 1; attempt++) {
        try {
          if (generationFailed) return '';

          console.log(`[KieLP] Block ${idx + 1} attempt ${attempt} — submitting to Kie.ai ${kieModel}...`);

          const createResp = await fetch('https://api.kie.ai/api/v1/jobs/createTask', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${KIE_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: kieModel,
              input: {
                prompt: fullPrompt,
                image_input: imageInputs.length > 0 ? imageInputs : undefined,
                aspect_ratio: blockConfig.aspect_ratio,
                resolution: blockConfig.resolution,
                output_format: 'png',
              },
            }),
          });

          if (!createResp.ok) {
            const errText = await createResp.text().catch(() => '');
            console.error(`[KieLP] Block ${idx + 1} createTask failed [${createResp.status}]: ${errText.slice(0, 300)}`);

            if (createResp.status === 402) {
              lastBlockError = 'Kie.ai credits exhausted. Please top up your Kie.ai account.';
              failureStatus = 402;
              shouldApplyCooldown = false;
              shouldCountTowardFailureBlock = false;
              generationFailed = true;
              return '';
            }
            if (createResp.status === 429) {
              lastBlockError = 'Kie.ai rate limited. Please try again shortly.';
              failureStatus = 429;
              shouldApplyCooldown = false;
              shouldCountTowardFailureBlock = false;
              if (attempt <= MAX_IMAGE_RETRIES) {
                await sleep(getRetryDelay(attempt, 429));
                continue;
              }
              generationFailed = true;
              return '';
            }

            lastBlockError = `Kie.ai error ${createResp.status}: ${errText.slice(0, 150)}`;
            if (attempt <= MAX_IMAGE_RETRIES) {
              await sleep(getRetryDelay(attempt));
              continue;
            }
            generationFailed = true;
            return '';
          }

          const createData = await createResp.json();
          const taskId = createData?.data?.taskId;
          if (!taskId) {
            console.error(`[KieLP] Block ${idx + 1} no taskId returned:`, JSON.stringify(createData).slice(0, 300));
            lastBlockError = 'Kie.ai returned no task ID';
            if (attempt <= MAX_IMAGE_RETRIES) {
              await sleep(getRetryDelay(attempt));
              continue;
            }
            generationFailed = true;
            return '';
          }

          console.log(`[KieLP] Block ${idx + 1} task ${taskId} created, polling...`);

          // Poll for completion (max ~300 seconds — 2K images can take 2-4 min)
          const MAX_POLLS = 100;
          const POLL_INTERVAL_MS = 3000;
          let resultImageUrl = '';

          for (let p = 0; p < MAX_POLLS; p++) {
            if (generationFailed) return '';
            await sleep(POLL_INTERVAL_MS);

            const pollResp = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`, {
              headers: { 'Authorization': `Bearer ${KIE_API_KEY}` },
            });

            if (!pollResp.ok) {
              if (p % 5 === 0) console.warn(`[KieLP] Block ${idx + 1} poll failed [${pollResp.status}]`);
              continue;
            }

            const pollData = await pollResp.json();
            const state = pollData?.data?.state || pollData?.data?.status;

            if (state === 'waiting' || state === 'processing' || state === 'running' || state === 'queued') {
              if (p % 5 === 0) console.log(`[KieLP] Block ${idx + 1} task ${taskId} — ${state} (poll ${p + 1}/${MAX_POLLS})`);
              continue;
            }

            if (state === 'fail' || state === 'failed' || state === 'error') {
              console.error(`[KieLP] Block ${idx + 1} task ${taskId} failed:`, pollData?.data?.errorMsg || 'unknown');
              lastBlockError = `Kie.ai generation failed: ${pollData?.data?.errorMsg || 'unknown'}`;
              break;
            }

            if (state === 'success' || state === 'completed') {
              // Extract image URL
              const resultJsonStr = pollData?.data?.resultJson;
              if (resultJsonStr) {
                try {
                  const resultJson = typeof resultJsonStr === 'string' ? JSON.parse(resultJsonStr) : resultJsonStr;
                  resultImageUrl = resultJson?.resultUrls?.[0] || resultJson?.url || '';
                } catch { /* ignore */ }
              }
              if (!resultImageUrl) {
                resultImageUrl = pollData?.data?.resultUrl || pollData?.data?.imageUrl || pollData?.data?.url || '';
              }
              break;
            }

            if (p % 5 === 0) console.log(`[KieLP] Block ${idx + 1} unknown state "${state}" (poll ${p + 1}/${MAX_POLLS})`);
          }

          if (!resultImageUrl) {
            console.error(`[KieLP] Block ${idx + 1} — no image URL after polling`);
            if (attempt <= MAX_IMAGE_RETRIES) {
              await sleep(getRetryDelay(attempt));
              continue;
            }
            generationFailed = true;
            return '';
          }

          // Download image from Kie and upload to our storage (skip fixBlackBars — not needed for Kie, and 4K images can exceed memory)
          console.log(`[KieLP] Block ${idx + 1} downloading from Kie: ${resultImageUrl.slice(0, 100)}`);
          const imgResp = await fetch(resultImageUrl);
          if (!imgResp.ok) {
            console.error(`[KieLP] Block ${idx + 1} download failed: ${imgResp.status}`);
            if (attempt <= MAX_IMAGE_RETRIES) {
              await sleep(getRetryDelay(attempt));
              continue;
            }
            generationFailed = true;
            return '';
          }

          // Stream the body directly to storage to avoid holding the full 4K image in memory
          const imgBody = imgResp.body;
          if (!imgBody) {
            console.error(`[KieLP] Block ${idx + 1} no response body`);
            generationFailed = true;
            return '';
          }

          const storagePath = `runs/${runId}/section-${idx + 1}.png`;
          const contentType = imgResp.headers.get('content-type') || 'image/png';
          const { error: uploadError } = await storageClient.storage.from('landing-images').upload(storagePath, imgBody, {
            contentType, upsert: true, cacheControl: '3600', duplex: 'half',
          } as any);

          if (uploadError) {
            console.error(`[KieLP] Block ${idx + 1} upload error:`, uploadError);
            generationFailed = true;
            return '';
          }

          const { data: urlData } = storageClient.storage.from('landing-images').getPublicUrl(storagePath);
          console.log(`[KieLP] Block ${idx + 1} success: ${urlData.publicUrl.slice(0, 80)}`);

          // Log cost
          if (projectId) {
            storageClient.from('generation_costs').insert({
              project_id: projectId,
              call_type: 'image',
              model: kieModel,
              block_index: idx,
              input_tokens: 0,
              output_tokens: 0,
              raw_usage: { provider: 'kie.ai', taskId },
              cost_usd: KIE_COST_USD,
            }).then(({ error }: any) => { if (error) console.error('Kie cost log error:', error); });
          }

          return urlData.publicUrl;
        } catch (e: any) {
          console.error(`[KieLP] Block ${idx + 1} attempt ${attempt} error:`, e);
          const msg = e?.message || String(e);
          if (!lastBlockError) lastBlockError = `Kie.ai error: ${msg.slice(0, 150)}`;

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

    // ── Choose generator based on flow ──
    const generateBlock = useKieAi ? generateOneKie : generateOne;
    const flowLabel = useKieAi ? '🧪 Kie.ai Nano Banana 2' : 'Gemini 3.1 Flash Image';

    // ── Helper: run post-generation logic (DB update, refund, etc.) ──
    const runPostGeneration = async (generatedImages: string[]) => {
      const allImagesOk = generatedImages.every(img => !!img);
      if (generationFailed || !allImagesOk) {
        console.error(`Generation failed for project ${projectId}: ${generationFailed ? 'generationFailed flag' : 'missing images'}`);

        if (projectId) {
          await storageClient.from('projects').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', projectId);

          const lpType = (body.lpType || 'simple') as string;
          const lpConfig = [
            { type: 'simple', credits: 5 },
            { type: 'detailed', credits: 8 },
            { type: 'advanced', credits: 10 },
          ].find(c => c.type === lpType) || { credits: 5 };

          try {
            await storageClient.rpc('add_credits', {
              p_user_id: callerUserId,
              p_amount: lpConfig.credits,
              p_type: 'refund',
              p_description: `Refund: generation failed (${lpConfig.type} LP, ${lpConfig.credits} credits)`,
            });
            console.log(`Refunded ${lpConfig.credits} credits to user ${callerUserId}`);
          } catch (refundErr) {
            console.error('Refund failed:', refundErr);
          }

          await storageClient.from('generation_failures').insert({
            user_id: callerUserId,
            project_id: projectId,
            error_summary: lastBlockError || 'Unknown generation error',
          });

          let shouldApplyCooldown = false;
          let cooldownUntil: string | null = null;
          let failureStatus = 500;

          const { data: recentFailures } = await storageClient
            .from('generation_failures')
            .select('id, created_at')
            .eq('user_id', callerUserId)
            .order('created_at', { ascending: false })
            .limit(5);

          if (recentFailures && recentFailures.length >= 2) {
            shouldApplyCooldown = true;
            const cooldownMinutes = Math.min(5 * recentFailures.length, 30);
            cooldownUntil = new Date(Date.now() + cooldownMinutes * 60000).toISOString();
            await storageClient
              .from('profiles')
              .update({ generation_cooldown_until: cooldownUntil, updated_at: new Date().toISOString() })
              .eq('id', callerUserId);
            failureStatus = 429;
            console.warn(`Applied ${cooldownMinutes}min cooldown to user ${callerUserId}`);
          }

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
        return;
      }

      // ── Success path ──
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
            await storageClient.from('generation_failures').delete().eq('user_id', callerUserId);
            await storageClient
              .from('profiles')
              .update({ generation_cooldown_until: null, updated_at: new Date().toISOString() })
              .eq('id', callerUserId);
          }
        }
      }

      console.log(`✅ Generation complete: ${generatedImages.filter(Boolean).length}/${TOTAL_BLOCKS} blocks`);
    };

    // ══════════════════════════════════════════════════════
    //  KIE.AI: Use EdgeRuntime.waitUntil for background generation
    //  Returns response immediately — frontend polls DB for status
    // ══════════════════════════════════════════════════════
    if (useKieAi) {
      const backgroundWork = (async () => {
        try {
          const generatedImages: string[] = new Array(TOTAL_BLOCKS).fill('');

          if (TOTAL_BLOCKS > 1) {
            console.log(`🧪 Kie.ai parallel mode: generating ${TOTAL_BLOCKS} blocks simultaneously via ${flowLabel}...`);
            await Promise.all(
              imagePrompts.map(async (prompt, i) => {
                if (generationFailed) return;
                const result = await generateBlock(prompt, i);
                generatedImages[i] = result;
              })
            );
          } else {
            console.log(`Generating Block 1 (single block) via ${flowLabel}...`);
            generatedImages[0] = await generateBlock(imagePrompts[0], 0);
          }

          console.log(`V-Stitch: Generated ${generatedImages.filter(Boolean).length}/${TOTAL_BLOCKS} blocks`);
          await runPostGeneration(generatedImages);
        } catch (bgErr) {
          console.error('Background generation error:', bgErr);
          if (projectId) {
            try {
              await storageClient.from('projects').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', projectId);
              // Refund credits
              const lpConfig = [
                { type: 'simple', credits: 5 },
                { type: 'detailed', credits: 8 },
                { type: 'advanced', credits: 10 },
              ].find(c => c.type === (body.lpType || 'simple')) || { credits: 5 };
              await storageClient.rpc('add_credits', {
                p_user_id: callerUserId,
                p_amount: lpConfig.credits,
                p_type: 'refund',
                p_description: `Refund: background generation error (${lpConfig.credits} credits)`,
              });
            } catch (e) { console.error('Background cleanup error:', e); }
          }
        }
      })();

      // @ts-ignore — EdgeRuntime is available in Supabase Edge Functions
      if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime.waitUntil) {
        EdgeRuntime.waitUntil(backgroundWork);
        console.log(`🚀 Kie.ai generation dispatched to background — returning response immediately`);
      } else {
        // Fallback: await if EdgeRuntime not available
        console.log(`⏳ EdgeRuntime.waitUntil not available — awaiting generation synchronously`);
        await backgroundWork;
      }

      return new Response(JSON.stringify({
        success: true,
        background: true,
        message: 'Generation started — your project will be ready in your Projects area.',
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ══════════════════════════════════════════════════════
    //  GEMINI: Synchronous generation (faster, stays within timeout)
    // ══════════════════════════════════════════════════════
    const generatedImages: string[] = new Array(TOTAL_BLOCKS).fill('');
    let block1ReferenceUrl = '';

    console.log(`Generating Block 1 (style anchor) via ${flowLabel}...`);
    generatedImages[0] = await generateBlock(imagePrompts[0], 0);

    if (!generatedImages[0] || generationFailed) {
      console.error('Block 1 (style anchor) failed — cannot continue');
    } else if (TOTAL_BLOCKS > 1) {
      try {
        const block1StorageUrl = generatedImages[0];
        console.log('Downloading Block 1 as style reference...');
        const b1Res = await fetch(block1StorageUrl);
        if (b1Res.ok) {
          const b1Buffer = await b1Res.arrayBuffer();
          const b1Bytes = new Uint8Array(b1Buffer);
          let b1Binary = '';
          for (let i = 0; i < b1Bytes.length; i++) {
            b1Binary += String.fromCharCode(b1Bytes[i]);
          }
          block1ReferenceUrl = `data:image/png;base64,${btoa(b1Binary)}`;
          console.log(`Block 1 style reference ready (${b1Bytes.length} bytes)`);
        }
      } catch (e) {
        console.warn('Could not download Block 1 for style reference, continuing without:', e);
      }

      let nextIndex = 1;
      await Promise.all(
        Array.from({ length: Math.min(IMAGE_CONCURRENCY, TOTAL_BLOCKS - 1) }).map(async () => {
          while (nextIndex < imagePrompts.length && !fatalImageError && !generationFailed) {
            const i = nextIndex++;
            const result = await generateBlock(imagePrompts[i], i, block1ReferenceUrl || undefined);
            generatedImages[i] = result;
          }
        })
      );
    }

    console.log(`V-Stitch: Generated ${generatedImages.filter(Boolean).length}/${TOTAL_BLOCKS} blocks`);
    await runPostGeneration(generatedImages);

    const allImagesOk = generatedImages.every(img => !!img);
    if (generationFailed || !allImagesOk) {
      return new Response(JSON.stringify({
        error: lastBlockError || 'Generation failed. Credits have been refunded.',
        refunded: true,
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ success: true, images: generatedImages }), {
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
