// @ts-nocheck — Deno & EdgeRuntime globals are resolved at runtime by the Deno compiler
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

/* ═══════════════════════════════════════════════════════════
   CONSTANTS
═══════════════════════════════════════════════════════════ */

const KIE_BASE = "https://api.kie.ai";
const VEO_MODEL = "veo3_lite";
/** Initial clip is always 8 s; longer durations use extend */
const VEO_INITIAL_CLIP_S = 8;

/* ═══════════════════════════════════════════════════════════
   HELPERS — Dialect / Language
═══════════════════════════════════════════════════════════ */

const COUNTRY_DIALECT_MAP: Record<string, { language: string; dialect: string }> = {
  morocco: { language: "Arabic (Darija)", dialect: "Moroccan Darija" },
  algeria: { language: "Arabic", dialect: "Algerian Arabic" },
  tunisia: { language: "Arabic", dialect: "Tunisian Arabic" },
  egypt: { language: "Arabic", dialect: "Egyptian Arabic" },
  "saudi arabia": { language: "Arabic", dialect: "Saudi Arabic" },
  uae: { language: "Arabic", dialect: "Gulf Arabic" },
  "united arab emirates": { language: "Arabic", dialect: "Gulf Arabic" },
  qatar: { language: "Arabic", dialect: "Gulf Arabic" },
  kuwait: { language: "Arabic", dialect: "Gulf Arabic" },
  bahrain: { language: "Arabic", dialect: "Gulf Arabic" },
  oman: { language: "Arabic", dialect: "Gulf Arabic" },
  jordan: { language: "Arabic", dialect: "Levantine Arabic" },
  lebanon: { language: "Arabic", dialect: "Levantine Arabic" },
  syria: { language: "Arabic", dialect: "Levantine Arabic" },
  palestine: { language: "Arabic", dialect: "Levantine Arabic" },
  iraq: { language: "Arabic", dialect: "Gulf Arabic" },
  libya: { language: "Arabic", dialect: "Libyan Arabic" },
  sudan: { language: "Arabic", dialect: "Sudanese Arabic" },
  "united states": { language: "English", dialect: "American English" },
  "united kingdom": { language: "English", dialect: "British English" },
  canada: { language: "English", dialect: "Canadian English" },
  australia: { language: "English", dialect: "Australian English" },
  india: { language: "English", dialect: "Indian English" },
  nigeria: { language: "English", dialect: "Nigerian English" },
  france: { language: "French", dialect: "Metropolitan French" },
  belgium: { language: "French", dialect: "Belgian French" },
  spain: { language: "Spanish", dialect: "Castilian Spanish" },
  mexico: { language: "Spanish", dialect: "Mexican Spanish" },
  colombia: { language: "Spanish", dialect: "Colombian Spanish" },
  argentina: { language: "Spanish", dialect: "Argentine Spanish" },
  brazil: { language: "Portuguese", dialect: "Brazilian Portuguese" },
  portugal: { language: "Portuguese", dialect: "European Portuguese" },
  germany: { language: "German", dialect: "Standard German" },
  austria: { language: "German", dialect: "Austrian German" },
  turkey: { language: "Turkish", dialect: "Turkish" },
  italy: { language: "Italian", dialect: "Italian" },
  netherlands: { language: "Dutch", dialect: "Dutch" },
  russia: { language: "Russian", dialect: "Russian" },
  japan: { language: "Japanese", dialect: "Japanese" },
  "south korea": { language: "Korean", dialect: "Korean" },
  indonesia: { language: "Indonesian", dialect: "Indonesian" },
  poland: { language: "Polish", dialect: "Polish" },
  greece: { language: "Greek", dialect: "Greek" },
};

function resolveDialect(targetCountry?: string, dialect?: string, language?: string) {
  if (dialect) return { language: language || dialect.split(" ")[0], dialect };
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && COUNTRY_DIALECT_MAP[country]) return COUNTRY_DIALECT_MAP[country];
  if (language) return { language, dialect: undefined };
  return { language: "English", dialect: "American English" };
}

/* ═══════════════════════════════════════════════════════════
   LANGUAGE HELPERS (shared with V2)
═══════════════════════════════════════════════════════════ */

function isArabicLanguage(language?: string, dialect?: string) {
  const d = (dialect || "").toLowerCase();
  const l = (language || "").toLowerCase();
  return l.includes("arabic") || l.includes("darija") || d.includes("arabic") || d.includes("darija");
}

function stripDiacritics(text: string) {
  return text.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, "");
}

function isArabicText(text: string) {
  const arabicChars = (text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
  const latinChars = (text.match(/[a-zA-Z]/g) || []).length;
  return arabicChars > latinChars * 2;
}

const DIALECT_SCRIPT_EXAMPLES: Record<string, string> = {
  "Moroccan Darija": `Use REAL Moroccan Darija. Examples: "جرب دابا وماغاديش تندم", "هاد المنتوج بزاف مزيان". TTS RULES: No diacritics/تشكيل. Write exactly as people type in casual chat. Short sentences max 6 words. Brand names in Arabic phonetic script.`,
  "Egyptian Arabic": `Use REAL Egyptian Arabic. Examples: "جربها دلوقتي ومش هتندم", "المنتج ده فعلا رهيب". Short clear sentences, max 8 words each.`,
  "Saudi Arabic": `Use REAL Saudi Arabic. Examples: "جربه الحين وما راح تندم". Short clear sentences separated by periods.`,
  "Gulf Arabic": `Use REAL Gulf/Khaliji Arabic. Examples: "جربه الحين ما بتندم". Short clear sentences separated by periods.`,
  "Levantine Arabic": `Use REAL Levantine Arabic. Examples: "جربو هلق وما رح تندم". Short clear sentences separated by periods.`,
  "Algerian Arabic": `Use REAL Algerian Arabic. Examples: "جرب دابا وما تندمش". Short clear sentences separated by periods.`,
  "Tunisian Arabic": `Use REAL Tunisian Arabic. Examples: "جرب توا وما تندمش". Short clear sentences separated by periods.`,
};

/* ═══════════════════════════════════════════════════════════
   SCRIPT GENERATION — Split into 8-second clips
═══════════════════════════════════════════════════════════ */

interface ClipScript {
  clipIndex: number;
  startTime: number;
  endTime: number;
  scriptPart: string;        // exact words to speak in this clip
  bRollAction: string;       // what the camera shows during B-roll cuts
  mood: string;
}

async function generateUgcV3ClipScripts(args: {
  productName: string;
  description: string;
  targetCountry: string;
  language: string;
  dialect?: string;
  videoLength: number;
  totalClips: number;
  presenterGender: string;
  ageRange: string;
  videoType: string;
  existingScript?: string;   // if user already has a script text, split it instead of inventing
  kieApiKey: string;
}): Promise<ClipScript[]> {
  const {
    productName, description, targetCountry, language, dialect,
    videoLength, totalClips, presenterGender, ageRange, videoType, kieApiKey,
  } = args;

  const arabic = isArabicLanguage(language, dialect);
  const dialectNote = dialect ? ` (${dialect} dialect)` : "";
  const dialectExample = dialect && DIALECT_SCRIPT_EXAMPLES[dialect] ? DIALECT_SCRIPT_EXAMPLES[dialect] : "";

  // ~2.1 spoken words per second, not all 8s is A-Roll speaking (~5-6s of actual speech per clip)
  const wordsPerClip = Math.round(2.1 * Math.min(6, videoLength / totalClips));
  const totalWords = wordsPerClip * totalClips;

  const languageRules = arabic
    ? `CRITICAL LANGUAGE RULES:
- ALL narration MUST be 100% Arabic script. ZERO Latin characters — even "${productName}" must be phonetically transliterated.
- Write in EXACT spoken dialect: ${dialect || language}. NOT Modern Standard Arabic.
- ${dialectExample}
- No diacritics/تشكيل. No emojis. No stage directions. No Latin letters.`
    : `CRITICAL LANGUAGE RULES:
- Write 100% in ${language}${dialect ? ` using ${dialect} vocabulary, expressions, and slang` : ""}.
- Sound like a NATIVE speaker from ${targetCountry} — casual, first-person, talking to a friend on camera.
- No emojis, no bullet points, no stage directions, no hashtags.`;

  const clipMapText = Array.from({ length: totalClips }, (_, i) => {
    const start = i * 8;
    const end = start + 8;
    const role = i === 0 ? "HOOK + product intro" : i === totalClips - 1 ? "final benefit + CTA" : "benefit/proof point";
    return `  Clip ${i + 1} [${start}s–${end}s]: ${role} (~${wordsPerClip} words)`;
  }).join("\n");

  const userScriptNote = args.existingScript
    ? `\nEXISTING SCRIPT TEXT (split this — do NOT rewrite, keep every word):\n"${args.existingScript}"\n`
    : "";

  const prompt = `You are a world-class UGC scriptwriter. You are a NATIVE ${dialect || language} speaker from ${targetCountry}.

TASK: Write ONE continuous ${videoLength}s UGC ad script for "${productName}" (${description.substring(0, 120)}), then slice it exactly into ${totalClips} clips of 8 seconds each.
${userScriptNote}
VIDEO TYPE: ${videoType.toUpperCase()} — authentic TikTok/Reels style
PRESENTER: ${presenterGender}, age ${ageRange}, from ${targetCountry}
TOTAL WORD BUDGET: ~${totalWords} words (${wordsPerClip} per clip)

CLIP MAP:
${clipMapText}

NARRATIVE ARC (non-negotiable):
1. Clip 1 — Hook (0-3s): ONE attention-grabbing opening. Never repeated.
2. Middle clips — Problem & Discovery: relatable tension → introduce "${productName}" naturally (first mention only).
3. Later clips — Benefits & Proof: sensory, specific, believable results.
4. Last clip — Soft CTA: low-pressure, conversational invitation to try it.

HARD RULES:
- No "Hey guys", "Welcome back", or re-introductions after Clip 1.
- Never rename the product after first mention — use pronouns or "it/this".
- No emotional reset between clips — the speech must feel like ONE continuous take cut into segments.
- Each clip's scriptPart must be a verbatim slice of the full script — no re-writing between clips.
- bRollAction: describe exactly what the camera should show during product close-up cuts (e.g. "slow rotation of the bottle showing the label", "hands applying the serum on forearm").

${languageRules}`;

  const toolSchema = {
    type: "function",
    function: {
      name: "return_ugc_v3_clip_scripts",
      description: "Return one UGC script split into 8-second clip segments",
      parameters: {
        type: "object",
        properties: {
          globalScript: {
            type: "string",
            description: arabic
              ? `Full continuous narration in ${dialect || language} Arabic script. ZERO Latin chars. ~${totalWords} words.`
              : `Full continuous narration in ${language}. ~${totalWords} words. No labels, no timecodes.`,
          },
          clips: {
            type: "array",
            description: `Exactly ${totalClips} clip segments sliced from globalScript`,
            items: {
              type: "object",
              properties: {
                clipIndex: { type: "number", description: "0-based index" },
                startTime: { type: "number", description: "Start in seconds (0, 8, 16...)" },
                endTime: { type: "number", description: "End in seconds (8, 16, 24...)" },
                scriptPart: {
                  type: "string",
                  description: `Verbatim slice of globalScript for this 8s clip (~${wordsPerClip} words). Must be a continuous portion — no skipping.`,
                },
                bRollAction: {
                  type: "string",
                  description: "Brief description of the product visual shown during B-roll cuts in this clip (e.g. 'close-up of front label', 'hand holding product, slow tilt')",
                },
                mood: { type: "string", description: "Emotional tone for this clip (e.g. excited, empathetic, confident, revealing, persuasive)" },
              },
              required: ["clipIndex", "startTime", "endTime", "scriptPart", "bRollAction", "mood"],
              additionalProperties: false,
            },
          },
        },
        required: ["globalScript", "clips"],
        additionalProperties: false,
      },
    },
  };

  const requestBody = {
    model: "gemini-2.5-flash",
    max_tokens: 3000,
    temperature: 0.7,
    messages: [
      {
        role: "system",
        content: arabic
          ? `You are a professional UGC V3 scriptwriter — NATIVE ${dialect || language} speaker. Write ALL narration in Arabic script. NEVER use Latin characters. Always respond using the requested tool.`
          : `You are a professional UGC V3 scriptwriter specialized in ${videoType} format. Always respond using the requested tool.`,
      },
      { role: "user", content: prompt },
    ],
    tools: [toolSchema],
    tool_choice: { type: "function", function: { name: "return_ugc_v3_clip_scripts" } },
  };

  const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-1.5-pro"];
  const TIMEOUT_MS = 60_000;

  function parseClipResponse(data: any): any | null {
    const toolCall = data?.choices?.[0]?.message?.tool_calls?.[0];
    if (toolCall?.function?.arguments) {
      try { return JSON.parse(toolCall.function.arguments); } catch (_) { /* fall through */ }
    }
    const content = data?.choices?.[0]?.message?.content;
    const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p: any) => p?.text ?? "").join("\n") : "";
    if (!text.trim()) return null;
    const m = text.match(/```(?:json)?\s*([\s\S]*?)```/) || text.match(/(\{[\s\S]*\})/);
    if (m?.[1]) {
      try {
        const parsed = JSON.parse(m[1].trim());
        return parsed.clips ? parsed : null;
      } catch (_) { /* fall through */ }
    }
    return null;
  }

  let parsed: any = null;

  for (const model of FALLBACK_MODELS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const resp = await fetch(`${KIE_BASE}/${model}/v1/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${kieApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...requestBody, model }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) {
        const errText = await resp.text();
        console.error(`[UGC-V3-Script][${model}] KIE error:`, resp.status, errText.substring(0, 200));
        continue;
      }
      const data = await resp.json();
      parsed = parseClipResponse(data);
      if (parsed?.clips?.length > 0) break;
    } catch (err: any) {
      clearTimeout(timer);
      console.warn(`[UGC-V3-Script][${model}] Error:`, err?.message);
    }
  }

  // Fallback: if LLM failed, build language-aware placeholder clips
  if (!parsed?.clips?.length) {
    console.warn("[UGC-V3-Script] LLM failed — using language-aware fallback clips");
    // For Arabic targets keep the product name phonetically; for others use the description
    const arabicFallbacks = arabic ? [
      `هاد المنتوج بزاف مزيان — ${productName}`,
      `جرب دابا وماغاديش تندم`,
      `الجودة واضحة والنتيجة رائعة`,
    ] : null;
    parsed = {
      globalScript: args.existingScript || productName,
      clips: Array.from({ length: totalClips }, (_, i) => ({
        clipIndex: i,
        startTime: i * 8,
        endTime: (i + 1) * 8,
        scriptPart: arabicFallbacks
          ? (arabicFallbacks[i] || arabicFallbacks[arabicFallbacks.length - 1])
          : (args.existingScript
            ? args.existingScript.substring(
                Math.floor(i * args.existingScript.length / totalClips),
                Math.floor((i + 1) * args.existingScript.length / totalClips)
              ).trim() || productName
            : productName),
        bRollAction: i === 0 ? "close-up of product front face" : "product usage demonstration",
        mood: i === 0 ? "excited" : i === totalClips - 1 ? "persuasive" : "confident",
      })),
    };
  }

  // Post-process Arabic: strip diacritics, validate script
  if (arabic) {
    if (parsed.globalScript) parsed.globalScript = stripDiacritics(parsed.globalScript);
    for (const clip of parsed.clips) {
      if (clip.scriptPart) clip.scriptPart = stripDiacritics(clip.scriptPart);
    }
    if (!isArabicText(parsed.clips[0]?.scriptPart || "")) {
      console.warn("[UGC-V3-Script] Arabic requested but response was not primarily Arabic script.");
    }
  }

  // Ensure exactly totalClips entries, fill missing with empty
  const result: ClipScript[] = Array.from({ length: totalClips }, (_, i) => {
    const found = parsed.clips.find((c: any) => c.clipIndex === i) || parsed.clips[i];
    return {
      clipIndex: i,
      startTime: i * 8,
      endTime: (i + 1) * 8,
      scriptPart: found?.scriptPart || productName,
      bRollAction: found?.bRollAction || "close-up of product",
      mood: found?.mood || "confident",
    };
  });

  console.log(`[UGC-V3-Script] Generated ${result.length} clip scripts in ${language}${dialectNote}`);
  return result;
}

/* ═══════════════════════════════════════════════════════════
   PRODUCT IMAGE — Nano Banana 2
═══════════════════════════════════════════════════════════ */

const COUNTRY_ETHNICITY: Record<string, { ethnicity: string; clothing: string }> = {
  "Moroccan Darija": { ethnicity: "Moroccan, light-to-medium brown skin, dark hair and eyes", clothing: "modern casual clothing" },
  "Algerian Arabic": { ethnicity: "Algerian, olive to brown skin, dark hair", clothing: "modern casual clothing" },
  "Tunisian Arabic": { ethnicity: "Tunisian, Mediterranean olive skin, dark features", clothing: "modern casual clothing" },
  "Egyptian Arabic": { ethnicity: "Egyptian, olive to brown skin, dark hair and eyes", clothing: "modern casual clothing" },
  "Saudi Arabic": { ethnicity: "Saudi, olive/brown skin, dark hair", clothing: "modern casual clothing" },
  "Gulf Arabic": { ethnicity: "Gulf Arab, olive skin, dark hair and eyes", clothing: "modern casual clothing" },
  "Levantine Arabic": { ethnicity: "Levantine Arab, olive skin, dark hair", clothing: "modern casual clothing" },
  "American English": { ethnicity: "American, diverse appearance", clothing: "modern casual clothing" },
  "British English": { ethnicity: "British, fair skin, light features", clothing: "modern casual clothing" },
  "Metropolitan French": { ethnicity: "French European, fair/light skin", clothing: "modern casual Parisian style" },
  "Castilian Spanish": { ethnicity: "Spanish European, fair/olive skin, dark hair", clothing: "modern casual clothing" },
  "Mexican Spanish": { ethnicity: "Mexican, brown/tan skin, dark hair, Latin American features", clothing: "modern casual clothing" },
  "Brazilian Portuguese": { ethnicity: "Brazilian, diverse tan appearance", clothing: "modern casual clothing" },
  "Standard German": { ethnicity: "German, fair skin, light features", clothing: "modern casual clothing" },
  "Turkish": { ethnicity: "Turkish, olive skin, dark hair, dark eyes", clothing: "modern casual clothing" },
};

function detectProductSize(productName: string, description: string): "small" | "large" {
  const large = /\b(sofa|couch|chair|table|desk|bed|refrigerator|fridge|washing machine|dishwasher|oven|stove|grill|treadmill|bike|bicycle|scooter|stroller|crib|cabinet|wardrobe|bookshelf|shelf|tv stand)\b/i;
  return large.test(`${productName} ${description}`) ? "large" : "small";
}

function detectProductCategory(productName: string, description: string): string {
  const text = `${productName} ${description}`.toLowerCase();
  if (/skincare|cream|serum|moisturizer|lotion|sunscreen|toner|cleanser|face wash|mask|eye cream/.test(text)) return "skincare";
  if (/makeup|lipstick|foundation|concealer|mascara|eyeliner|blush|highlighter|powder|eyeshadow/.test(text)) return "makeup";
  if (/perfume|fragrance|cologne|deodorant/.test(text)) return "fragrance";
  if (/supplement|vitamin|protein|collagen|capsule|pill|powder|health/.test(text)) return "supplement";
  if (/phone|smartphone|tablet|earphone|headphone|earbud|smartwatch|charger|cable|power bank/.test(text)) return "tech_small";
  if (/laptop|computer|monitor|tv|television/.test(text)) return "tech_large";
  if (/clothing|shirt|dress|pants|jeans|jacket|coat|hoodie|sweater|shoes|sneakers|boots|bag|handbag|watch/.test(text)) return "fashion";
  if (/food|snack|drink|beverage|coffee|tea|juice|chocolate|candy|cookie/.test(text)) return "food";
  if (/kitchen|cookware|pan|pot|knife|blender|toaster/.test(text)) return "kitchen";
  if (/fitness|gym|workout|yoga|sports/.test(text)) return "fitness";
  if (/furniture|sofa|chair|desk|table|bed/.test(text)) return "furniture";
  if (/baby|kids|children|toy/.test(text)) return "baby";
  if (/pet|dog|cat|animal/.test(text)) return "pet";
  return "general";
}

function getProductEnvironment(productName: string, description: string): string {
  const cat = detectProductCategory(productName, description);
  const env: Record<string, string> = {
    skincare: "a clean, well-lit bathroom vanity with soft natural light",
    makeup: "a modern vanity table with warm ring-light style lighting",
    fragrance: "a clean minimalist white surface with soft bokeh background",
    supplement: "a clean kitchen counter or gym bag on a wooden table",
    tech_small: "a modern minimalist desk with soft ambient lighting",
    tech_large: "a sleek modern living room or home office setting",
    fashion: "a well-lit neutral modern room or lifestyle setting",
    food: "a clean kitchen counter or café-style table",
    kitchen: "a modern clean kitchen counter",
    fitness: "a modern home gym or outdoor fitness setting",
    furniture: "a stylish modern living room or home office",
    baby: "a soft, warm, safe-feeling home environment",
    pet: "a bright cozy home living area",
    general: "a clean, modern, well-lit interior room",
  };
  return env[cat] || env.general;
}

async function generateProductImage(args: {
  projectId: string;
  productName: string;
  description: string;
  presenterGender: string;
  ageRange: string;
  dialect?: string;
  targetCountry: string;
  aspectRatio: string;
  productImageUrl: string | null;
  sb: any;
  kieApiKey: string;
}): Promise<string | null> {
  const MAX_RETRIES = 3;
  const POLLS = 24;
  const POLL_MS = 5_000;

  const productSize = detectProductSize(args.productName, args.description);
  const environment = getProductEnvironment(args.productName, args.description);
  const genderLabel = (args.presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
  const orient = args.aspectRatio === "16:9" ? "landscape 16:9" : "portrait 9:16";
  const kieAspect = args.aspectRatio === "16:9" ? "16:9" : "9:16";
  const appearance = COUNTRY_ETHNICITY[args.dialect || ""] || {
    ethnicity: `native person from ${args.targetCountry}`,
    clothing: "modern casual clothing",
  };

  const prompt = productSize === "small"
    ? [
      `Photorealistic ${orient} UGC-style photo of a ${genderLabel} from ${args.targetCountry}.`,
      `Appearance: ${appearance.ethnicity}, age ${args.ageRange}, wearing ${appearance.clothing}.`,
      `The ${genderLabel} is holding "${args.productName}" naturally in front of the camera at chest height, with a genuine excited expression.`,
      `The product "${args.productName}" (${args.description.substring(0, 120)}) must be CLEARLY VISIBLE — exact shape, color, packaging, label, and branding are preserved perfectly.`,
      `Setting: ${environment}.`,
      `Shot: medium waist-up selfie angle, slightly below eye level. Natural warm lighting, no harsh shadows.`,
      `Style: authentic UGC creator photo — real-feeling, NOT a professional studio shot.`,
      `CRITICAL: Do NOT alter the product design, colors, or proportions.`,
      `No text overlays, no watermarks, no borders.`,
    ].join(" ")
    : [
      `Photorealistic ${orient} photo showcasing "${args.productName}" in ${environment}.`,
      `The product "${args.productName}" (${args.description.substring(0, 120)}) is placed prominently — exact design, colors, proportions, and branding preserved.`,
      `A ${genderLabel} from ${args.targetCountry} (${appearance.ethnicity}, age ${args.ageRange}, wearing ${appearance.clothing}) stands beside the product, gesturing toward it with a warm genuine smile.`,
      `The product takes up at least 40% of the frame and is the clear focal point.`,
      `Lighting: cinematic natural lighting. Style: premium lifestyle/UGC photo.`,
      `CRITICAL: Do NOT alter the product design or proportions.`,
      `No text overlays, no watermarks.`,
    ].join(" ");

  const createBody: any = {
    model: "nano-banana-2",
    input: { prompt, aspect_ratio: kieAspect, resolution: "1K", output_format: "png" },
  };
  if (args.productImageUrl) createBody.input.image_input = [args.productImageUrl];

  let currentTaskId: string | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    console.log(`[UGC-V3-ProductImg] Attempt ${attempt}/${MAX_RETRIES}`);
    try {
      if (!currentTaskId) {
        const r = await fetch(`${KIE_BASE}/api/v1/jobs/createTask`, {
          method: "POST",
          headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify(createBody),
        });
        if (!r.ok) throw new Error(`Nano Banana createTask [${r.status}]: ${(await r.text()).substring(0, 200)}`);
        const d = await r.json();
        currentTaskId = d?.data?.taskId;
        if (!currentTaskId) throw new Error("No taskId from Nano Banana");
        console.log(`[UGC-V3-ProductImg] Task: ${currentTaskId}`);
      }

      for (let i = 0; i < POLLS; i++) {
        await new Promise(r => setTimeout(r, POLL_MS));
        try {
          const pr = await fetch(`${KIE_BASE}/api/v1/jobs/recordInfo?taskId=${currentTaskId}`, {
            headers: { Authorization: `Bearer ${args.kieApiKey}` },
          });
          if (!pr.ok) continue;
          const pd = await pr.json();
          const state = pd?.data?.state || pd?.data?.status;

          if (["waiting", "processing", "running", "queued"].includes(state)) continue;
          if (["fail", "failed", "error"].includes(state)) { currentTaskId = null; break; }
          if (state === "success" || state === "completed") {
            let imageUrl: string | null = null;
            const rjStr = pd?.data?.resultJson;
            if (rjStr) {
              try {
                const rj = typeof rjStr === "string" ? JSON.parse(rjStr) : rjStr;
                imageUrl = rj?.resultUrls?.[0] || rj?.url || null;
              } catch (_) { /* ignore */ }
            }
            if (!imageUrl) imageUrl = pd?.data?.resultUrl || pd?.data?.imageUrl || pd?.data?.url || null;
            if (imageUrl) {
              const imgResp = await fetch(imageUrl);
              if (imgResp.ok) {
                const bytes = new Uint8Array(await imgResp.arrayBuffer());
                const storagePath = `video-ads/${args.projectId}/ugc-v3-product.png`;
                await args.sb.storage.from("landing-images").upload(storagePath, bytes, { contentType: "image/png", upsert: true });
                const { data: urlData } = args.sb.storage.from("landing-images").getPublicUrl(storagePath);
                await args.sb.from("generation_costs").insert({
                  project_id: args.projectId, model: "nano-banana-2",
                  call_type: "kie_nano_banana_product_image", block_index: 0, cost_usd: 0.04,
                });
                console.log(`[UGC-V3-ProductImg] Stored ✅`);
                return urlData.publicUrl as string;
              }
            }
            currentTaskId = null; break;
          }
        } catch (pollErr) {
          console.warn(`[UGC-V3-ProductImg] Poll error:`, pollErr);
        }
      }
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3_000));
    } catch (err) {
      console.warn(`[UGC-V3-ProductImg] Error attempt ${attempt}:`, err);
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3_000));
    }
  }

  console.warn("[UGC-V3-ProductImg] All attempts failed — falling back to original image");
  return null;
}

/* ═══════════════════════════════════════════════════════════
   VEO 3 — Generate initial 8-second clip
═══════════════════════════════════════════════════════════ */

async function dispatchVeo3Generate(args: {
  prompt: string;
  aspectRatio: string;
  productImageUrl: string | null;
  callBackUrl: string;
  kieApiKey: string;
}): Promise<string> {
  const kieAspect = args.aspectRatio === "16:9" ? "16:9" : "9:16";

  const payload: any = {
    model: "veo3_fast",
    prompt: args.prompt,
    aspect_ratio: kieAspect,
    generationType: "FIRST_AND_LAST_FRAMES_2_VIDEO",
    callBackUrl: args.callBackUrl,
  };

  if (args.productImageUrl) {
    // Use the product image as both first and last frame
    payload.imageUrls = [args.productImageUrl, args.productImageUrl];
  }

  console.log(`[UGC-V3-Veo] Generating ${VEO_INITIAL_CLIP_S}s initial clip`);

  const r = await fetch(`${KIE_BASE}/api/v1/veo/generate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });


  if (!r.ok) {
    const errText = await r.text();
    throw new Error(`Veo3 generate failed [${r.status}]: ${errText.substring(0, 300)}`);
  }

  const data = await r.json();
  const taskId = data?.data?.taskId;
  if (!taskId) throw new Error(`Veo3 generate: no taskId in response: ${JSON.stringify(data).substring(0, 200)}`);

  console.log(`[UGC-V3-Veo] Clip task: ${taskId}`);
  return taskId;
}

/* ═══════════════════════════════════════════════════════════
   VEO 3 — Extend clip (+8 seconds)
═══════════════════════════════════════════════════════════ */

async function dispatchVeo3Extend(args: {
  taskId: string;
  prompt: string;
  callBackUrl: string;
  kieApiKey: string;
}): Promise<string> {
  const payload = {
    taskId: args.taskId,
    prompt: args.prompt,
    model: "veo3_fast",
    callBackUrl: args.callBackUrl,
  };

  console.log(`[UGC-V3-Extend] Extending taskId=${args.taskId}`);

  const r = await fetch(`${KIE_BASE}/api/v1/veo/extend`, {
    method: "POST",
    headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!r.ok) {
    const errText = await r.text();
    throw new Error(`Veo3 extend failed [${r.status}]: ${errText.substring(0, 300)}`);
  }

  const data = await r.json();
  const extendTaskId = data?.data?.taskId;
  if (!extendTaskId) throw new Error(`Veo3 extend: no taskId in response: ${JSON.stringify(data).substring(0, 200)}`);

  console.log(`[UGC-V3-Extend] Extension task: ${extendTaskId}`);
  return extendTaskId;
}

/* ═══════════════════════════════════════════════════════════
   HELPER — Extract video URL from KIE callback payload
═══════════════════════════════════════════════════════════ */

function extractVideoUrl(payload: any): string | null {
  const info = payload?.data?.info;
  if (info) {
    // fullResultUrls contains the full stitched video (e.g. 30s); resultUrls is just the last clip segment
    const url = info?.fullResultUrls?.[0] || info?.resultUrls?.[0] || info?.result_urls?.[0];
    if (url) return url;
  }
  const rjStr = payload?.data?.resultJson || payload?.resultJson;
  if (rjStr) {
    try {
      const rj = typeof rjStr === "string" ? JSON.parse(rjStr) : rjStr;
      const url = rj?.fullResultUrls?.[0] || rj?.resultUrls?.[0] || rj?.url || rj?.video_url || null;
      if (url) return url;
    } catch (_) { /* ignore */ }
  }
  return payload?.data?.fullResultUrl || payload?.data?.resultUrl || payload?.data?.videoUrl || payload?.data?.url || null;
}

/* ═══════════════════════════════════════════════════════════
   MAIN HANDLER
═══════════════════════════════════════════════════════════ */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let projectId: string | null = null;
  let veoDispatched = false;

  try {
    const url = new URL(req.url);
    const body = await req.json().catch(() => ({}));

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY") || "";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Step can come from body OR URL query params (webhook callbacks)
    const currentStep = url.searchParams.get("step") || body.step || "product_image";
    projectId = url.searchParams.get("projectId") || body.projectId;

    console.log(`[UGC-V3] Received step="${currentStep}" projectId=${projectId}`);

    if (!projectId) return json({ error: "Missing projectId" }, 400);

    // Fire-and-forget helper
    const fireStep = (step: string) => {
      console.log(`[UGC-V3] Chaining → ${step}`);
      fetch(`${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad`, {
        method: "POST",
        headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, step }),
      }).catch(err => console.error(`[UGC-V3] Chain ${step} error:`, err));
    };

    /* ══════════════════════════════════════════════════════════
       STEP 1 — PRODUCT IMAGE (Nano Banana 2)
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "product_image") {
      const { data: project, error: projErr } = await sb
        .from("projects")
        .select("id, user_id, name, description, target_country, language, image_url, text_content")
        .eq("id", projectId)
        .single();
      if (projErr || !project) throw new Error(`Project not found: ${projErr?.message}`);

      const textContent = (project.text_content || {}) as any;
      const intakeInputs = textContent.intake_inputs || {};

      const productName = body.productName || project.name;
      const description = body.productDescription || body.description || project.description || "";
      const targetCountry = body.targetCountry || project.target_country;
      const rawDialect = body.dialect || intakeInputs.dialect;
      const rawLanguage = body.language || project.language;
      const videoSize = body.videoSize || intakeInputs.videoSize || "9:16";
      const requestedLength = parseInt(body.videoLength || intakeInputs.videoLength || "8", 10);
      // Accept any positive duration; extensions are dispatched in 8s increments
      const videoLength = requestedLength > 0 ? requestedLength : 8;
      const presenterGender = body.presenterGender || intakeInputs.presenterGender || "female";
      const ageRange = body.ageRange || intakeInputs.ageRange || "25-35";
      const productImageUrl = body.productImageUrl || project.image_url || null;
      const script = body.script || body.selectedScript || intakeInputs.selectedScript;
      const showCaptions = body.showCaptions ?? intakeInputs.showCaptions ?? true;
      const videoType = body.videoType || intakeInputs.videoType || "ugc";
      const resolved = resolveDialect(targetCountry, rawDialect, rawLanguage);

      // Persist intake inputs
      const updatedTextContent = {
        ...textContent,
        intake_inputs: {
          ...intakeInputs,
          productName, description, targetCountry,
          dialect: resolved.dialect, language: resolved.language,
          videoType, videoSize, videoLength, presenterGender, ageRange,
          showCaptions, selectedScript: script, productImageUrl,
        },
        ugc_v3_pipeline: {
          totalClips: 1,
          clips: [],
          taskIds: [],
          step_state: { product_image: { status: "running" } },
        },
      };
      await sb.from("projects").update({
        text_content: updatedTextContent,
        status: "generating",
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V3] Step 1/2 (ProductImg): ${productName}, ${videoLength}s (locked)`);

      // Generate product image with Nano Banana 2
      const aspectRatio = videoSize === "16:9" ? "16:9" : "9:16";
      const generatedImageUrl = KIE_API_KEY
        ? await generateProductImage({
          projectId, productName, description, presenterGender, ageRange,
          dialect: resolved.dialect, targetCountry, aspectRatio, productImageUrl,
          sb, kieApiKey: KIE_API_KEY,
        })
        : null;

      const finalImageUrl = generatedImageUrl || productImageUrl;

      await sb.from("projects").update({
        text_content: {
          ...updatedTextContent,
          ugc_v3_pipeline: {
            ...updatedTextContent.ugc_v3_pipeline,
            generatedImageUrl,
            productImageUrl,
            finalImageUrl,
            step_state: { product_image: { status: "completed", usedGenerated: !!generatedImageUrl } },
          },
        },
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V3] Step 1/2 (ProductImg): Done ✅ usedGenerated=${!!generatedImageUrl}`);
      fireStep("veo_generate");
      return json({ success: true, step: "product_image", projectId });
    }

    /* ══════════════════════════════════════════════════════════
       STEP 2 — VEO 3 GENERATION (8 seconds, locked)
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "veo_generate") {
      const { data: fresh } = await sb.from("projects")
        .select("text_content, user_id, name, description, target_country")
        .eq("id", projectId).single();
      if (!fresh) throw new Error("Project not found for veo_generate");

      const freshText = (fresh.text_content || {}) as any;
      const freshIntake = freshText.intake_inputs || {};
      const freshPipeline = freshText.ugc_v3_pipeline || {};

      const productName = freshIntake.productName || fresh.name;
      const description = freshIntake.description || fresh.description || "";
      const targetCountry = freshIntake.targetCountry || fresh.target_country;
      const videoSize = freshIntake.videoSize || "9:16";
      const presenterGender = freshIntake.presenterGender || "female";
      const ageRange = freshIntake.ageRange || "25-35";
      const script = freshIntake.selectedScript;
      const finalImageUrl = freshPipeline.finalImageUrl || freshPipeline.generatedImageUrl || freshPipeline.productImageUrl || null;

      const genderLabel = presenterGender === "male" ? "man" : "woman";
      const veoDialect = freshIntake.dialect || "";
      const veoLanguage = freshIntake.language || "English";
      const videoType = freshIntake.videoType || "ugc";

      const targetDuration = freshIntake.videoLength || 8;
      const extensionsNeeded = Math.max(0, Math.ceil((targetDuration - 8) / 8));
      const totalClips = 1 + extensionsNeeded;

      // ── Generate per-clip scripts (language-aware, split by 8s segment) ──
      // Use the existing selected script text as source if available, otherwise LLM generates fresh
      const existingScriptText = script?.globalScript || script?.text || null;
      let clipScripts: ClipScript[] = [];

      if (KIE_API_KEY) {
        clipScripts = await generateUgcV3ClipScripts({
          productName, description, targetCountry,
          language: veoLanguage, dialect: veoDialect || undefined,
          videoLength: targetDuration, totalClips,
          presenterGender, ageRange, videoType,
          existingScript: existingScriptText || undefined,
          kieApiKey: KIE_API_KEY,
        });
      } else {
        // No API key — trivial fallback
        clipScripts = Array.from({ length: totalClips }, (_, i) => ({
          clipIndex: i, startTime: i * 8, endTime: (i + 1) * 8,
          scriptPart: productName, bRollAction: "close-up of product", mood: "confident",
        }));
      }

      const clip0 = clipScripts[0];
      const appearance = COUNTRY_ETHNICITY[veoDialect] || COUNTRY_ETHNICITY["American English"] || { ethnicity: `person from ${targetCountry}`, clothing: "modern casual clothing" };
      const isArabic = isArabicLanguage(veoLanguage, veoDialect);
      const langLine = veoDialect
        ? `${veoLanguage} — ${veoDialect} dialect`
        : veoLanguage;

      // ── Build the Veo3 prompt for the initial 8-second clip ──
      // IMPORTANT: Always inject language + dialogue FIRST — Veo3 defaults to English if not forced upfront.
      // If script.veo3Prompt exists (from ugc-script-v3), it is in English visual-description format and
      // has NO language instruction, so we prepend the language block before appending it.
      const _langPrefix0 = [
        `SPOKEN LANGUAGE: ${langLine}. The presenter speaks ONLY in ${langLine} throughout the entire video. NO English. NO other language.`,
        `DIALOGUE FOR THIS CLIP (lip-sync these exact words): "${clip0.scriptPart}"`,
        isArabic ? `IMPORTANT: All speech is in Arabic script. The words above are already written in the correct ${veoDialect || "Arabic"} dialect — use them as-is.` : "",
      ].filter(Boolean).join(" ");
      const veo3Prompt = script?.veo3Prompt
        ? `${_langPrefix0} ${script.veo3Prompt}`
        : [
          _langPrefix0,

          // ── WHO ────────────────────────────────────────────────────────
          `Authentic UGC ${videoSize === "16:9" ? "horizontal 16:9" : "vertical 9:16"} short-form video clip 1 of ${totalClips}.`,
          `Presenter: ${genderLabel}, age ${ageRange}, from ${targetCountry}, ${appearance.ethnicity}, wearing ${appearance.clothing}. Mood: ${clip0.mood}.`,

          // ── SCENE STRUCTURE ───────────────────────────────────────────
          `[A-ROLL 0-3s] Presenter looks directly into camera, medium chest-up selfie angle, warm genuine expression, speaks the dialogue above — one clean take, no restart.`,
          `[B-ROLL 3-6s] Smooth cut to extreme close-up of "${productName}" — ${clip0.bRollAction}. Product IDENTICAL to reference image.`,
          `[A-ROLL 6-8s] Back to presenter finishing the spoken line, gesturing toward the product.`,

          // ── PRODUCT INTEGRITY ────────────────────────────────────────
          `PRODUCT: "${productName}" must appear IDENTICAL to the reference image in every frame — same shape, color, packaging, logo, label text. Do NOT alter or substitute.`,

          // ── STYLE ────────────────────────────────────────────────────
          `Warm natural indoor lighting, shallow depth of field, slight handheld feel. Authentic UGC TikTok/Reels — NOT a studio ad. No text overlays, no watermarks.`,
        ].filter(Boolean).join(" ");

      console.log(`[UGC-V3] Step 2/2 (VeoGenerate): target=${targetDuration}s, extensions=${extensionsNeeded}, clips=${totalClips}, hasImg=${!!finalImageUrl}`);

      const callBackUrl = `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_clip_done`;

      const taskId = await dispatchVeo3Generate({
        prompt: veo3Prompt,
        aspectRatio: videoSize,
        productImageUrl: finalImageUrl,
        callBackUrl,
        kieApiKey: KIE_API_KEY,
      });

      veoDispatched = true;

      const imageSlots = [{
        url: finalImageUrl || "",
        videoUrl: null,
        type: "video_scene",
        sceneIndex: 0,
      }];

      await sb.from("projects").update({
        text_content: {
          ...freshText,
          ugc_v3_pipeline: {
            ...freshPipeline,
            totalClips,
            taskIds: [taskId],
            originalTaskId: taskId,
            targetDuration,
            extensionsNeeded,
            extensionsDone: 0,
            extendTaskIds: [],
            clipScripts,            // stored so each extension can look up its script part
            clips: [{ status: "pending" }],
            step_state: { ...freshPipeline.step_state, veo_generate: { status: "running", taskId } },
          },
          pipeline: {
            pipelineModel: "veo3_ugc_v3",
            totalScenes: 1,
            aspectRatio: videoSize,
          },
        },
        generated_images: imageSlots,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      await sb.from("generation_costs").insert({
        project_id: projectId, model: VEO_MODEL,
        call_type: "kie_veo3_generate", block_index: 0, cost_usd: 0.10,
      });

      console.log(`[UGC-V3] Step 2/2 (VeoGenerate): Dispatched ✅ taskId=${taskId} — waiting for KIE callback`);
      return json({ success: true, step: "veo_generate", projectId, taskId });
    }

    /* ══════════════════════════════════════════════════════════
       WEBHOOK — VEO CLIP DONE (called by KIE when clip completes)
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "veo_clip_done") {
      const kieState = body?.data?.state || body?.state;
      const isSuccess = kieState === "success" || kieState === "completed" ||
        (body?.code === 200 && (body?.data?.info?.resultUrls?.length || body?.data?.info?.result_urls?.length));
      const isFailure = kieState === "fail" || kieState === "failed" || kieState === "error";

      console.log(`[UGC-V3] Clip callback: state=${kieState}`);

      if (!isSuccess && !isFailure) {
        // Still processing — KIE will call again
        return json({ ok: true, state: kieState });
      }

      if (isFailure) {
        const failMsg = body?.data?.failMsg || body?.data?.errorMsg || "unknown error";
        console.error(`[UGC-V3] Clip failed: ${failMsg}`);

        const { data: proj } = await sb.from("projects")
          .select("user_id, text_content")
          .eq("id", projectId).single();
        if (proj) {
          const refundAmount = (proj.text_content as any)?.ugc_v3_pipeline?.targetDuration
            || (proj.text_content as any)?.intake_inputs?.videoLength
            || VEO_INITIAL_CLIP_S;
          await sb.rpc("add_credits", {
            p_user_id: proj.user_id,
            p_amount: refundAmount,
            p_type: "refund",
            p_description: `UGC V3 clip failed — refund`,
          });
          const tc = (proj.text_content || {}) as any;
          tc.failureReason = `Veo3 clip failed: ${failMsg}`;
          await sb.from("projects").update({
            status: "failed", text_content: tc, updated_at: new Date().toISOString(),
          }).eq("id", projectId);
        }
        return json({ ok: true, status: "failed" });
      }

      // SUCCESS — check if we need to extend or can finalize
      const { data: clipProj } = await sb.from("projects")
        .select("text_content")
        .eq("id", projectId).single();
      const clipPipeline = (clipProj?.text_content as any)?.ugc_v3_pipeline || {};
      const clipIntake = (clipProj?.text_content as any)?.intake_inputs || {};
      // Fallback: recompute from videoLength if not stored in pipeline (e.g. race on first callback)
      const extensionsNeeded = clipPipeline.extensionsNeeded
        ?? Math.max(0, Math.ceil(((clipIntake.videoLength || 8) - 8) / 8));
      const extensionsDone = clipPipeline.extensionsDone ?? 0;
      const originalTaskId = clipPipeline.originalTaskId || clipPipeline.taskIds?.[0];
      const clipProductName = clipIntake.productName || "";
      const clipDialect = clipIntake.dialect || "";
      const clipLanguage = clipIntake.language || "English";
      const clipDialectLabel = clipDialect ? ` using ${clipDialect} dialect, accent, and expressions` : "";
      const clipTotalClips = clipPipeline.totalClips || (1 + extensionsNeeded);
      // Extension 1 = clipScripts[1]
      const clipScripts: ClipScript[] = clipPipeline.clipScripts || [];
      const clip1 = clipScripts[1] || { scriptPart: clipProductName, bRollAction: "close-up of product, new angle", mood: "confident" };

      const clipIsArabic = isArabicLanguage(clipLanguage, clipDialect);
      const clipLangLine = clipDialect ? `${clipLanguage} — ${clipDialect} dialect` : clipLanguage;

      // Always inject language + dialogue FIRST — if selectedScript.veo3Prompt exists it has no language instruction.
      const _langPrefix1 = [
        `SPOKEN LANGUAGE: ${clipLangLine}. The presenter speaks ONLY in ${clipLangLine}. NO English. NO other language.`,
        `DIALOGUE FOR THIS CLIP (lip-sync these exact words): "${clip1.scriptPart}"`,
        clipIsArabic ? `IMPORTANT: All speech is in Arabic script — ${clipDialect || "Arabic"} dialect. Use the words above exactly as written.` : "",
      ].filter(Boolean).join(" ");
      const veo3Prompt = clipIntake.selectedScript?.veo3Prompt
        ? `${_langPrefix1} ${clipIntake.selectedScript.veo3Prompt}`
        : [
          _langPrefix1,

          // ── CONTINUATION ─────────────────────────────────────────────
          `Continuation clip 2 of ${clipTotalClips} — same presenter, same product, same setting. Do NOT restart. Do NOT re-introduce.`,
          `Same presenter: identical face, hair, skin tone, clothing. Mood: ${clip1.mood}.`,

          // ── SCENE STRUCTURE ───────────────────────────────────────────
          `[A-ROLL 0-3s] Presenter continues speaking to camera, no new hook, medium chest-up angle, direct eye contact.`,
          `[B-ROLL 3-6s] Fresh close-up of "${clipProductName}" — ${clip1.bRollAction}. Product IDENTICAL to reference image: same shape, color, packaging, logo.`,
          `[A-ROLL 6-8s] Presenter finishes the spoken line naturally.`,

          // ── PRODUCT INTEGRITY ────────────────────────────────────────
          `PRODUCT: "${clipProductName}" must look EXACTLY like the reference image in every frame. No substitutions, no redesign.`,
          `Authentic UGC TikTok/Reels style. Warm natural lighting. No text overlays, no watermarks.`,
        ].filter(Boolean).join(" ");

      console.log(`[UGC-V3] veo_clip_done: extensionsNeeded=${extensionsNeeded} videoLength=${clipIntake.videoLength}`);

      if (extensionsNeeded > 0) {
        const extTaskId = await dispatchVeo3Extend({
          taskId: originalTaskId,
          prompt: veo3Prompt,
          callBackUrl: `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_extend_done&extensionIndex=1`,
          kieApiKey: KIE_API_KEY,
        });

        const freshText2 = clipProj?.text_content as any || {};
        await sb.from("projects").update({
          text_content: {
            ...freshText2,
            ugc_v3_pipeline: {
              ...clipPipeline,
              // Always persist these so veo_extend_done can rely on them
              targetDuration: clipPipeline.targetDuration || clipIntake.videoLength || 8,
              extensionsNeeded,
              extensionsDone: 0,
              originalTaskId: clipPipeline.originalTaskId || clipPipeline.taskIds?.[0],
              extendTaskIds: [extTaskId],
              step_state: { ...clipPipeline.step_state, veo_extend_1: { status: "running", taskId: extTaskId } },
            },
          },
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        await sb.from("generation_costs").insert({
          project_id: projectId, model: VEO_MODEL,
          call_type: "kie_veo3_extend", block_index: 1, cost_usd: 0.10,
        });

        console.log(`[UGC-V3] Extension 1 dispatched ✅ extTaskId=${extTaskId}`);
        return json({ ok: true, status: "extending", extensionIndex: 1, extTaskId });
      }

      // No extensions needed — finalize 8s video
      const videoUrl = extractVideoUrl(body);
      if (!videoUrl) {
        console.error(`[UGC-V3] Clip success but no video URL in payload`);
        return json({ ok: false, error: "no video URL" });
      }

      console.log(`[UGC-V3] Clip done (8s final): ${videoUrl.substring(0, 80)}...`);

      const storagePath = `video-ads/${projectId}/ugc-v3-final.mp4`;
      const videoResp = await fetch(videoUrl);
      if (!videoResp.ok) throw new Error(`Failed to download clip: HTTP ${videoResp.status}`);
      const videoBytes = new Uint8Array(await videoResp.arrayBuffer());
      await sb.storage.from("landing-images").upload(storagePath, videoBytes, { contentType: "video/mp4", upsert: true });
      const { data: storedUrlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
      const publicClipUrl = storedUrlData.publicUrl;

      console.log(`[UGC-V3] Clip stored ✅`);

      const { data: p } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
      const imgs = ((p?.generated_images as any[]) || []);
      if (imgs.length > 0) imgs[0].videoUrl = publicClipUrl;
      else imgs.push({ url: "", videoUrl: publicClipUrl, type: "video_scene", sceneIndex: 0 });

      await sb.from("projects").update({
        status: "ready",
        generated_images: imgs,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V3] Project READY ✅`);

      // Send project-ready email
      try {
        const { data: projOwner } = await sb.from("projects").select("name, user_id").eq("id", projectId).single();
        if (projOwner?.user_id) {
          const { data: ownerProfile } = await sb.from("profiles").select("email").eq("id", projOwner.user_id).single();
          if (ownerProfile?.email) {
            const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
            const er = await fetch(`${SUPABASE_URL}/functions/v1/send-transactional-email`, {
              method: "POST",
              headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, apikey: AK, "Content-Type": "application/json" },
              body: JSON.stringify({ templateName: "project-ready", recipientEmail: ownerProfile.email, idempotencyKey: `project-ready-${projectId}`, templateData: { projectName: projOwner.name || "Your project", projectId } }),
            });
            if (!er.ok) { const t = await er.text().catch(() => ""); console.error("[UGC-V3] Project ready email error:", er.status, t); }
          }
        }
      } catch (emailErr) { console.error("[UGC-V3] Failed to send project-ready email:", emailErr); }

      return json({ ok: true, publicClipUrl });
    }

    /* ══════════════════════════════════════════════════════════
       WEBHOOK — VEO EXTEND DONE (called by KIE after each extension)
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "veo_extend_done") {
      const extensionIndex = parseInt(url.searchParams.get("extensionIndex") || "1", 10);
      const kieState = body?.data?.state || body?.state;
      const isSuccess = kieState === "success" || kieState === "completed" ||
        (body?.code === 200 && (body?.data?.info?.resultUrls?.length || body?.data?.info?.result_urls?.length));
      const isFailure = kieState === "fail" || kieState === "failed" || kieState === "error";

      console.log(`[UGC-V3] veo_extend_done: extensionIndex=${extensionIndex} state=${kieState} isSuccess=${isSuccess} isFailure=${isFailure}`);
      console.log(`[UGC-V3] veo_extend_done raw body: ${JSON.stringify(body).substring(0, 500)}`);

      if (!isSuccess && !isFailure) {
        return json({ ok: true, state: kieState });
      }

      if (isFailure) {
        const failMsg = body?.data?.failMsg || body?.data?.errorMsg || "unknown error";
        console.error(`[UGC-V3] Extension ${extensionIndex} failed: ${failMsg}`);

        const { data: proj } = await sb.from("projects")
          .select("user_id, text_content")
          .eq("id", projectId).single();
        if (proj) {
          const tc = (proj.text_content || {}) as any;
          const targetDuration = tc.ugc_v3_pipeline?.targetDuration || 8;
          await sb.rpc("add_credits", {
            p_user_id: proj.user_id,
            p_amount: targetDuration,
            p_type: "refund",
            p_description: `UGC V3 extension ${extensionIndex} failed — refund`,
          });
          tc.failureReason = `Veo3 extension ${extensionIndex} failed: ${failMsg}`;
          await sb.from("projects").update({
            status: "failed", text_content: tc, updated_at: new Date().toISOString(),
          }).eq("id", projectId);
        }
        return json({ ok: true, status: "failed" });
      }

      // SUCCESS — check if another extension is needed
      const { data: extProj } = await sb.from("projects")
        .select("text_content, generated_images")
        .eq("id", projectId).single();
      const extPipeline = (extProj?.text_content as any)?.ugc_v3_pipeline || {};
      const extIntake = (extProj?.text_content as any)?.intake_inputs || {};
      const extensionsNeeded = extPipeline.extensionsNeeded ?? 0;
      const extendTaskIds: string[] = extPipeline.extendTaskIds || [];
      const extProductName = extIntake.productName || "";
      const extDialect = extIntake.dialect || "";
      const extLanguage = extIntake.language || "English";
      const extDialectLabel = extDialect ? ` using ${extDialect} dialect, accent, and expressions` : "";
      const extTotalClips = extPipeline.totalClips || (1 + extensionsNeeded);
      // clipScripts index = extensionIndex (extension 1 → clip index 1, extension 2 → clip index 2, etc.)
      const extClipScripts: ClipScript[] = extPipeline.clipScripts || [];

      const extIsArabic = isArabicLanguage(extLanguage, extDialect);
      const extLangLine = extDialect ? `${extLanguage} — ${extDialect} dialect` : extLanguage;

      // Helper to build a prompt for a given clip index
      function buildExtPrompt(clipIdx: number): string {
        const extClip = extClipScripts[clipIdx] || {
          scriptPart: extProductName, bRollAction: "product close-up, fresh angle", mood: "confident",
        };
        const isLast = clipIdx === extTotalClips - 1;
        return [
          // ── LANGUAGE FIRST ──────────────────────────────────────────
          `SPOKEN LANGUAGE: ${extLangLine}. The presenter speaks ONLY in ${extLangLine}. NO English. NO other language.`,
          `DIALOGUE FOR THIS CLIP (lip-sync these exact words): "${extClip.scriptPart}"`,
          extIsArabic ? `IMPORTANT: All speech is in Arabic script — ${extDialect || "Arabic"} dialect. Use the words above exactly as written.` : "",

          // ── CONTINUATION ────────────────────────────────────────────
          `Continuation clip ${clipIdx + 1} of ${extTotalClips} — same presenter, same product, same setting. Do NOT restart or re-introduce.`,
          `Same presenter: identical face, hair, skin tone, clothing. Mood: ${extClip.mood}.`,

          // ── SCENE STRUCTURE ─────────────────────────────────────────
          `[A-ROLL 0-3s] Presenter continues speaking to camera. No new hook, medium chest-up angle, direct eye contact.`,
          `[B-ROLL 3-6s] Fresh close-up of "${extProductName}" — ${extClip.bRollAction}. Product IDENTICAL to reference image.`,
          `[A-ROLL 6-8s] Presenter finishes the line naturally${isLast ? " with a soft call-to-action" : ""}.`,

          // ── PRODUCT INTEGRITY ───────────────────────────────────────
          `PRODUCT: "${extProductName}" must look EXACTLY like the reference image — same shape, color, packaging, logo, text. No substitutions.`,
          `Authentic UGC TikTok/Reels style. Warm natural lighting. No text overlays, no watermarks.`,
        ].filter(Boolean).join(" ");
      }

      if (extensionIndex < extensionsNeeded) {
        // Dispatch next extension using the task ID from this extension
        const prevExtTaskId = extendTaskIds[extensionIndex - 1];
        const nextIndex = extensionIndex + 1;
        const extCallBackUrl = `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_extend_done&extensionIndex=${nextIndex}`;
        // Next clip gets its own script segment
        const nextPrompt = buildExtPrompt(nextIndex);
        const nextExtTaskId = await dispatchVeo3Extend({
          taskId: prevExtTaskId,
          prompt: nextPrompt,
          callBackUrl: extCallBackUrl,
          kieApiKey: KIE_API_KEY,
        });

        const freshText3 = extProj?.text_content as any || {};
        extendTaskIds.push(nextExtTaskId);
        await sb.from("projects").update({
          text_content: {
            ...freshText3,
            ugc_v3_pipeline: {
              ...extPipeline,
              extendTaskIds,
              extensionsDone: extensionIndex,
              step_state: { ...extPipeline.step_state, [`veo_extend_${nextIndex}`]: { status: "running", taskId: nextExtTaskId } },
            },
          },
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        await sb.from("generation_costs").insert({
          project_id: projectId, model: VEO_MODEL,
          call_type: "kie_veo3_extend", block_index: nextIndex, cost_usd: 0.10,
        });

        console.log(`[UGC-V3] Extension ${nextIndex} dispatched ✅ extTaskId=${nextExtTaskId}`);
        return json({ ok: true, status: "extending", extensionIndex: nextIndex, extTaskId: nextExtTaskId });
      }

      // All extensions done — download and store the final video
      const finalExtTaskId = extendTaskIds[extensionIndex - 1];
      console.log(`[UGC-V3] Final extension done. taskId=${finalExtTaskId} body.data.state=${body?.data?.state}`);
      console.log(`[UGC-V3] Extension callback body sample: ${JSON.stringify(body).substring(0, 400)}`);

      let videoUrl = extractVideoUrl(body);
      console.log(`[UGC-V3] extractVideoUrl from callback: ${videoUrl?.substring(0, 80) ?? "null"}`);

      // Fallback: poll the Veo-specific record endpoint (recordInfo returns source video for extend tasks)
      if (!videoUrl && finalExtTaskId) {
        console.warn(`[UGC-V3] No URL in callback — polling /veo/record for taskId=${finalExtTaskId}`);
        for (let i = 0; i < 24 && !videoUrl; i++) {
          await new Promise(r => setTimeout(r, 5_000));
          try {
            // Try Veo-specific record endpoint first
            const pr = await fetch(`${KIE_BASE}/api/v1/veo/record?taskId=${finalExtTaskId}`, {
              headers: { Authorization: `Bearer ${KIE_API_KEY}` },
            });
            if (pr.ok) {
              const pd = await pr.json();
              console.log(`[UGC-V3] /veo/record poll ${i + 1}: state=${pd?.data?.state} sample=${JSON.stringify(pd).substring(0, 200)}`);
              const state = pd?.data?.state || pd?.data?.status;
              if (["fail", "failed", "error"].includes(state)) break;
              if (state === "success" || state === "completed") {
                videoUrl = extractVideoUrl(pd) || extractVideoUrl({ data: pd?.data });
              }
            }
          } catch (_) { /* continue polling */ }
        }
      }

      if (!videoUrl) {
        console.error(`[UGC-V3] Extension ${extensionIndex}: could not obtain video URL after polling`);
        return json({ ok: false, error: "no video URL" });
      }

      const targetDuration = extPipeline.targetDuration || 8;
      console.log(`[UGC-V3] Extension ${extensionIndex}/${extensionsNeeded} done → ${targetDuration}s final: ${videoUrl.substring(0, 80)}...`);

      const storagePath = `video-ads/${projectId}/ugc-v3-final.mp4`;
      const videoResp = await fetch(videoUrl);
      if (!videoResp.ok) throw new Error(`Failed to download extended clip: HTTP ${videoResp.status}`);
      const videoBytes = new Uint8Array(await videoResp.arrayBuffer());
      await sb.storage.from("landing-images").upload(storagePath, videoBytes, { contentType: "video/mp4", upsert: true });
      const { data: storedUrlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
      const publicClipUrl = storedUrlData.publicUrl;

      console.log(`[UGC-V3] Extended clip stored ✅`);

      const imgs = ((extProj?.generated_images as any[]) || []);
      if (imgs.length > 0) imgs[0].videoUrl = publicClipUrl;
      else imgs.push({ url: "", videoUrl: publicClipUrl, type: "video_scene", sceneIndex: 0 });

      const freshText4 = extProj?.text_content as any || {};
      await sb.from("projects").update({
        status: "ready",
        generated_images: imgs,
        text_content: {
          ...freshText4,
          ugc_v3_pipeline: {
            ...extPipeline,
            extensionsDone: extensionIndex,
            step_state: { ...extPipeline.step_state, [`veo_extend_${extensionIndex}`]: { status: "completed" } },
          },
        },
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V3] Project READY ✅ (${targetDuration}s)`);

      // Send project-ready email
      try {
        const { data: projOwner2 } = await sb.from("projects").select("name, user_id").eq("id", projectId).single();
        if (projOwner2?.user_id) {
          const { data: ownerProfile2 } = await sb.from("profiles").select("email").eq("id", projOwner2.user_id).single();
          if (ownerProfile2?.email) {
            const AK2 = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
            const er2 = await fetch(`${SUPABASE_URL}/functions/v1/send-transactional-email`, {
              method: "POST",
              headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, apikey: AK2, "Content-Type": "application/json" },
              body: JSON.stringify({ templateName: "project-ready", recipientEmail: ownerProfile2.email, idempotencyKey: `project-ready-${projectId}`, templateData: { projectName: projOwner2.name || "Your project", projectId } }),
            });
            if (!er2.ok) { const t = await er2.text().catch(() => ""); console.error("[UGC-V3] Project ready email error:", er2.status, t); }
          }
        }
      } catch (emailErr) { console.error("[UGC-V3] Failed to send project-ready email:", emailErr); }

      return json({ ok: true, publicClipUrl });
    }

    return json({ error: `Unknown step: ${currentStep}` }, 400);

  } catch (err) {
    console.error(`[UGC-V3] Error in step, veoDispatched=${veoDispatched}:`, err);

    try {
      if (projectId && !veoDispatched) {
        const sb2 = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        const { data: proj } = await sb2.from("projects")
          .select("user_id, text_content, status")
          .eq("id", projectId).single();

        if (proj && proj.status !== "failed") {
          const refundAmount = (proj.text_content as any)?.ugc_v3_pipeline?.targetDuration
            || (proj.text_content as any)?.intake_inputs?.videoLength
            || VEO_INITIAL_CLIP_S;
          await sb2.rpc("add_credits", {
            p_user_id: proj.user_id,
            p_amount: refundAmount,
            p_type: "refund",
            p_description: `UGC V3 pipeline failed — refund (${refundAmount}s)`,
          });
          const tc = (proj.text_content || {}) as any;
          tc.failureReason = `UGC V3 pipeline failed: ${err instanceof Error ? err.message : String(err)}`;
          await sb2.from("projects").update({
            status: "failed", text_content: tc, updated_at: new Date().toISOString(),
          }).eq("id", projectId);
          await sb2.from("generation_failures").insert({
            project_id: projectId, user_id: proj.user_id,
            error_summary: `UGC V3: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
      }
    } catch (cleanupErr) {
      console.error("[UGC-V3] Cleanup error:", cleanupErr);
    }

    return json({ error: "UGC V3 video generation failed. Please try again." }, 500);
  }
});
