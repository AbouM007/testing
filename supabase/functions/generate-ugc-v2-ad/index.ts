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
   SHARED HELPERS — Language / Dialect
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

/* ═══════════════════════════════════════════════════════════
   SCRIPT GENERATION — Word count targets (~2.3 w/s)
═══════════════════════════════════════════════════════════ */

function getWordTarget(videoLength: number): { lo: number; hi: number } {
  const base = Math.round(2.3 * videoLength);
  return { lo: Math.round(base * 0.9), hi: Math.round(base * 1.05) };
}

/** Snap videoLength to nearest valid value (10–60 in 10s steps), return number of 10s segments */
function getNumSegments(videoLength: number): number {
  const valid = [10, 20, 30, 40, 50, 60];
  const snapped = valid.reduce((prev, curr) =>
    Math.abs(curr - videoLength) < Math.abs(prev - videoLength) ? curr : prev
  );
  return snapped / 10;
}

/** UGC structural role for each 10s segment, keyed by [numSegments][segmentIndex] */
const SEGMENT_ROLES: Record<number, string[]> = {
  1: ["Hook + Product reveal + CTA (10s)"],
  2: ["Hook (10s)", "Product reveal + CTA (10s)"],
  3: ["Hook (10s)", "Problem → Product reveal (10s)", "Benefits + CTA (10s)"],
  4: ["Hook (10s)", "Relatable problem (10s)", "Product reveal (10s)", "Benefits + CTA (10s)"],
  5: ["Hook (10s)", "Relatable problem (10s)", "Empathy + build-up (10s)", "Product reveal (10s)", "Benefits + CTA (10s)"],
  6: ["Hook (10s)", "Relatable problem (10s)", "Empathy (10s)", "Product reveal (10s)", "Key benefits (10s)", "Final CTA (10s)"],
};

/* ── Video type script context ───────────────────────────── */
const VIDEO_TYPE_CONTEXT: Record<string, { description: string; presenterBehavior: string; scriptStyle: string }> = {
  ugc: {
    description: "User-Generated Content style — authentic, casual, like a real person sharing their experience",
    presenterBehavior: "Speaks directly to camera, relaxed and natural, like talking to a friend. Uses hand gestures naturally.",
    scriptStyle: "Conversational and authentic. Hook → personal story/experience → product reveal → benefits → CTA.",
  },
  unboxing: {
    description: "Unboxing video — the presenter opens and reveals the product for the first time on camera",
    presenterBehavior: "Holds the package, opens it excitedly, pulls out the product slowly, examines it closely, reacts genuinely.",
    scriptStyle: "Builds anticipation during unboxing, genuine reactions to what's inside, highlight packaging and first impressions.",
  },
  dialog: {
    description: "Dialog/monologue style — internal thoughts, self-talk, or a conversation-style narration",
    presenterBehavior: "Expressive facial reactions, pauses for effect, speaks as if debating with themselves or sharing a secret with the viewer.",
    scriptStyle: "Internal monologue or two-sided conversation format. Use contrasting thoughts (problem vs solution, before vs after).",
  },
  asmr: {
    description: "ASMR style — soft, close-up, whispering or near-whispering narration with sensory focus",
    presenterBehavior: "Very close to camera, slow deliberate movements, whispers or speaks very softly, focuses on textures and sounds of the product.",
    scriptStyle: "Soft and immersive. Describe textures, scents, sensations. Slow pacing. Very short sentences. Sensory-first language.",
  },
  how_to: {
    description: "How-to / tutorial style — step-by-step demonstration of how to use the product",
    presenterBehavior: "Demonstrates product step by step, looks at product and camera alternately, clear and instructional.",
    scriptStyle: "Numbered steps or clear sequence. Start with the end result as a hook, then walk through the process, end with CTA.",
  },
  reaction: {
    description: "First-time reaction style — genuine, unscripted-feeling reaction to discovering or using the product",
    presenterBehavior: "Shows genuine surprise/delight, exaggerated but believable expressions, picks up product and reacts in real time.",
    scriptStyle: "Starts with surprise/discovery, emotional highs, shares genuine enthusiasm, builds to a strong recommendation.",
  },
};

const DIALECT_SCRIPT_EXAMPLES: Record<string, string> = {
  "Moroccan Darija": `Use REAL Moroccan Darija. Examples: "جرب دابا وماغاديش تندم", "هاد المنتوج بزاف مزيان".
TTS RULES: No diacritics/تشكيل. Write exactly as people type in casual chat. Short sentences max 6 words. Brand names in Arabic phonetic script.`,
  "Egyptian Arabic": `Use REAL Egyptian Arabic. Examples: "جربها دلوقتي ومش هتندم", "المنتج ده فعلا رهيب". Short clear sentences, max 8 words each.`,
  "Saudi Arabic": `Use REAL Saudi Arabic. Examples: "جربه الحين وما راح تندم". Short clear sentences separated by periods.`,
  "Gulf Arabic": `Use REAL Gulf/Khaliji Arabic. Examples: "جربه الحين ما بتندم". Short clear sentences separated by periods.`,
  "Levantine Arabic": `Use REAL Levantine Arabic. Examples: "جربو هلق وما رح تندم". Short clear sentences separated by periods.`,
  "Algerian Arabic": `Use REAL Algerian Arabic. Examples: "جرب دابا وما تندمش". Short clear sentences separated by periods.`,
  "Tunisian Arabic": `Use REAL Tunisian Arabic. Examples: "جرب توا وما تندمش". Short clear sentences separated by periods.`,
};

async function generateUgcV2Scripts(body: Record<string, unknown>, kieApiKey: string) {
  const {
    productName, productDescription, targetCountry, language, dialect,
    videoType = "ugc", videoLength, presenterGender, ageRange,
  } = body as {
    productName: string; productDescription: string; targetCountry: string;
    language?: string; dialect?: string; videoType?: string;
    videoLength: number; presenterGender: string; ageRange: string;
  };

  const resolved = resolveDialect(targetCountry, dialect, language);
  const effectiveLanguage = resolved.language;
  const effectiveDialect = resolved.dialect;
  const dialectNote = effectiveDialect ? ` (speak in ${effectiveDialect} dialect)` : "";
  const arabic = isArabicLanguage(effectiveLanguage, effectiveDialect);
  const { lo, hi } = getWordTarget(videoLength);
  const numSections = getNumSegments(videoLength);
  const sectionRoles = SEGMENT_ROLES[numSections] || SEGMENT_ROLES[3];

  const vtCtx = VIDEO_TYPE_CONTEXT[videoType as string] || VIDEO_TYPE_CONTEXT.ugc;
  const dialectExample = effectiveDialect && DIALECT_SCRIPT_EXAMPLES[effectiveDialect] ? DIALECT_SCRIPT_EXAMPLES[effectiveDialect] : "";

  const languageRules = arabic
    ? `CRITICAL LANGUAGE RULES:
- ALL narration MUST be written 100% in Arabic script. ZERO Latin characters — even "${productName}" must be transliterated.
- Write in the EXACT spoken dialect: ${effectiveDialect || effectiveLanguage}. NOT Modern Standard Arabic.
- ${dialectExample}
- No diacritics/تشكيل. No emojis. No bullet points. No stage directions. No Latin letters.`
    : `CRITICAL LANGUAGE RULES:
- Write the ENTIRE script in ${effectiveLanguage} ONLY. Do not mix languages.
- Sound like a NATIVE ${effectiveDialect || effectiveLanguage} speaker from ${targetCountry}.${effectiveDialect ? `\n- Use ${effectiveDialect} vocabulary, expressions, and slang.` : ""}
- Casual, conversational — like talking to a friend on camera.
- No emojis, no bullet points, no hashtags, no stage directions.`;

  const sectionRolesText = sectionRoles.map((role, i) => `  Segment ${i + 1}: ${role}`).join("\n");

  const prompt = `You are a professional ${vtCtx.description} scriptwriter who is a NATIVE ${effectiveDialect || effectiveLanguage} speaker from ${targetCountry}.

Generate exactly 3 different script variations for a ${videoLength}-second UGC V2 video ad.

PRODUCT: "${productName}"
DESCRIPTION: "${productDescription}"
TARGET MARKET: ${targetCountry}
LANGUAGE: ${effectiveLanguage}${dialectNote}
VIDEO TYPE: ${(videoType as string).toUpperCase()} — ${vtCtx.description}
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO LENGTH: ${videoLength} seconds (${numSections} segments × 10 seconds each)

VIDEO TYPE STYLE GUIDE:
${vtCtx.scriptStyle}

PRESENTER BEHAVIOR:
${vtCtx.presenterBehavior}

WORD COUNT: ~2.3 words/second, natural pacing. Write EXACTLY ${lo}–${hi} words per script total.
Each 10-second segment should have ~20–25 words (natural speech pace).

SEGMENT STRUCTURE (follow this exact sequence):
${sectionRolesText}

For each script, split the narration into EXACTLY ${numSections} segments following the structure above.
Each segment narration must be a natural spoken continuation — no stage directions, no labels, no timecodes.

The 3 scripts are different creative angles within the "${videoType}" format:
- Variation A: Leads with a strong personal hook / emotion
- Variation B: Leads with the product benefit or result right away
- Variation C: Leads with a relatable problem or situation

${languageRules}`;

  const toolSchema = {
    type: "function",
    function: {
      name: "return_ugc_v2_scripts",
      description: "Return 3 UGC V2 script variations adapted for the chosen video type",
      parameters: {
        type: "object",
        properties: {
          scripts: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                tone: { type: "string" },
                narration: {
                  type: "string",
                  description: arabic
                    ? `Full continuous narration in ${effectiveDialect || effectiveLanguage} Arabic script. ZERO Latin chars. ${lo}–${hi} words.`
                    : `Full continuous narration. ${lo}–${hi} words. No stage directions.`,
                },
                hook: { type: "string", description: "Opening 1-2 sentences — must grab attention immediately" },
                directorNotes: { type: "string", description: `Acting/motion notes for ${videoType} format` },
                sellingPoints: { type: "array", items: { type: "string" } },
                cta: { type: "string", description: "Closing call-to-action line" },
                sections: {
                  type: "array",
                  description: `Script split into exactly ${numSections} × 10-second segments. Each segment ~20-25 words.`,
                  items: {
                    type: "object",
                    properties: {
                      segmentIndex: { type: "number", description: "0-based index" },
                      timecode: { type: "string", description: `e.g. "0–10s"` },
                      narration: { type: "string", description: "Natural spoken narration for this 10s segment. ~20-25 words. No stage directions." },
                      mood: { type: "string", description: "Emotional tone / energy for this segment (e.g. excited, empathetic, confident)" },
                      visualCue: { type: "string", description: "What the presenter is physically doing in this segment (e.g. leaning in, holding product, pointing at camera)" },
                    },
                    required: ["segmentIndex", "timecode", "narration", "mood", "visualCue"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["title", "tone", "narration", "hook", "directorNotes", "sellingPoints", "cta", "sections"],
              additionalProperties: false,
            },
          },
        },
        required: ["scripts"],
        additionalProperties: false,
      },
    },
  };

  const requestBody = {
    model: "gemini-2.5-flash",
    max_tokens: 4096,
    temperature: 0.75,
    messages: [
      {
        role: "system",
        content: arabic
          ? `You are a professional UGC V2 scriptwriter — NATIVE ${effectiveDialect || effectiveLanguage} speaker. Write ALL narration in Arabic script. NEVER use Latin characters. Always respond using the requested tool.`
          : `You are a professional UGC V2 scriptwriter specialized in ${videoType} format content. Always respond using the requested tool.`,
      },
      { role: "user", content: prompt },
    ],
    tools: [toolSchema],
    tool_choice: { type: "function", function: { name: "return_ugc_v2_scripts" } },
  };

  const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-1.5-pro"];
  const KIE_BASE = "https://api.kie.ai";
  const TIMEOUT_MS = 70_000;

  function parseScriptResponse(data: any): any | null {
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
        return parsed.scripts ? parsed : { scripts: parsed };
      } catch (_) { /* fall through */ }
    }
    return null;
  }

  let parsed: any = null;
  let lastError = "AI did not return scripts in expected format";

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
        console.error(`[${model}] KIE error:`, resp.status, errText);
        lastError = `KIE returned ${resp.status} on ${model}`;
        if (resp.status === 429) throw new Error("Rate limited, please try again shortly.");
        if (resp.status === 402) throw new Error("AI credits exhausted.");
        continue;
      }
      const data = await resp.json();
      parsed = parseScriptResponse(data);
      if (parsed?.scripts?.length > 0) break;
      lastError = `Model ${model} returned empty/malformed output`;
    } catch (err: any) {
      clearTimeout(timer);
      if (err.name === "AbortError") throw new Error(`Script generation timed out on ${model}`);
      throw err;
    }
  }

  if (!parsed?.scripts?.length) throw new Error(`${lastError}. Please try again.`);

  if (arabic) {
    for (const s of parsed.scripts) {
      if (s.narration) s.narration = stripDiacritics(s.narration);
      if (s.title) s.title = stripDiacritics(s.title);
      if (s.hook) s.hook = stripDiacritics(s.hook);
      if (s.cta) s.cta = stripDiacritics(s.cta);
    }
    if (!isArabicText(parsed.scripts[0]?.narration || "")) {
      console.warn("[LANG WARNING] Arabic requested but response was not primarily Arabic script.");
    }
  }

  return parsed.scripts;
}

/* ═══════════════════════════════════════════════════════════
   VIDEO GENERATION — Presenter / Ethnicity
═══════════════════════════════════════════════════════════ */

const COUNTRY_ETHNICITY_V2: Record<string, { ethnicity: string; clothing: string }> = {
  "Moroccan Darija": { ethnicity: "Moroccan North African, olive/tan skin, dark brown eyes, dark hair, Moroccan facial features", clothing: "modern casual clothing typical of young Moroccans" },
  "Egyptian Arabic": { ethnicity: "Egyptian, light brown/olive skin, dark eyes, dark hair, Egyptian facial features", clothing: "modern casual clothing typical of young Egyptians" },
  "Saudi Arabic": { ethnicity: "Saudi Arabian, light brown skin, dark eyes, dark hair, Arabian facial features", clothing: "modern casual clothing typical of young Saudis" },
  "Gulf Arabic": { ethnicity: "Gulf Arab/Khaliji, light brown skin, dark eyes, dark hair, Gulf Arabian features", clothing: "modern casual clothing typical of young Gulf Arabs" },
  "Levantine Arabic": { ethnicity: "Levantine Arab, fair to olive skin, dark eyes, dark hair, Levantine features", clothing: "modern casual clothing typical of young Levantines" },
  "Algerian Arabic": { ethnicity: "Algerian North African, olive/tan skin, dark eyes, dark hair, North African features", clothing: "modern casual clothing typical of young Algerians" },
  "Tunisian Arabic": { ethnicity: "Tunisian North African, olive/tan skin, dark eyes, dark hair, North African features", clothing: "modern casual clothing typical of young Tunisians" },
  "Libyan Arabic": { ethnicity: "Libyan North African, olive/tan skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Sudanese Arabic": { ethnicity: "Sudanese, brown skin, dark eyes, dark hair, East African features", clothing: "modern casual clothing" },
  "American English": { ethnicity: "American, diverse appearance", clothing: "modern casual clothing" },
  "British English": { ethnicity: "British, fair skin", clothing: "modern casual clothing" },
  "Canadian English": { ethnicity: "Canadian, diverse appearance", clothing: "modern casual clothing" },
  "Australian English": { ethnicity: "Australian, fair to medium skin", clothing: "modern casual clothing" },
  "Indian English": { ethnicity: "Indian, brown skin, dark eyes, dark hair, South Asian features", clothing: "modern casual clothing" },
  "Nigerian English": { ethnicity: "Nigerian, dark brown skin, dark eyes, dark hair, West African features", clothing: "modern casual clothing" },
  "Metropolitan French": { ethnicity: "French European, fair skin", clothing: "modern casual stylish clothing" },
  "Belgian French": { ethnicity: "Belgian, fair skin, European features", clothing: "modern casual clothing" },
  "Castilian Spanish": { ethnicity: "Spanish European, fair/olive skin, dark hair", clothing: "modern casual clothing" },
  "Mexican Spanish": { ethnicity: "Mexican, brown/tan skin, dark hair, dark eyes, Latin American features", clothing: "modern casual clothing" },
  "Colombian Spanish": { ethnicity: "Colombian, tan/olive skin, dark hair, Latin American features", clothing: "modern casual clothing" },
  "Brazilian Portuguese": { ethnicity: "Brazilian, diverse tan appearance, warm skin tones", clothing: "modern casual clothing" },
  "Standard German": { ethnicity: "German, fair skin, light features", clothing: "modern casual clothing" },
  "Turkish": { ethnicity: "Turkish, olive skin, dark hair, dark eyes, Anatolian features", clothing: "modern casual clothing" },
};

/* ── Video type avatar pose (for Nano Banana image prompt) ─── */
const VIDEO_TYPE_POSE: Record<string, string> = {
  ugc: "holding the product near their chest with an excited expression, looking directly at the camera ready to share a genuine recommendation",
  unboxing: "holding a product box or package in both hands with an anticipatory excited expression, leaning slightly forward",
  dialog: "in a relaxed natural posture, looking conversationally at the camera as if starting a discussion",
  asmr: "holding the product gently with both hands close to the frame, with a calm, focused, soft expression",
  how_to: "holding the product at a demonstration angle where both the product features and presenter's face are clearly visible",
  reaction: "with a surprised and delighted expression, reaching toward or picking up the product in a discovery moment",
};


function getProductSetting(productName: string, description: string): string {
  const text = `${productName} ${description}`.toLowerCase();
  if (/kitchen|cook|food|blender|mixer|coffee/.test(text)) return "a modern clean kitchen";
  if (/outdoor|garden|camp|sport/.test(text)) return "a bright natural outdoor setting";
  if (/skincare|cream|serum|beauty|makeup|perfume/.test(text)) return "a clean well-lit vanity or bathroom";
  if (/phone|tablet|tech|gadget|device/.test(text)) return "a modern minimalist desk";
  if (/gym|fitness|workout|supplement|protein/.test(text)) return "a modern home gym or fitness space";
  if (/fashion|clothes|shirt|dress|shoes|bag/.test(text)) return "a well-lit modern room with minimal background";
  return "a modern clean well-lit interior room";
}

/* ═══════════════════════════════════════════════════════════
   VIDEO GENERATION — Step 1: Avatar Image (Nano Banana 2)
═══════════════════════════════════════════════════════════ */

async function generateAvatarImage(args: {
  projectId: string;
  productImageUrl: string | null;
  productName: string;
  description: string;
  presenterGender: string;
  ageRange: string;
  dialect?: string;
  targetCountry: string;
  videoType: string;
  aspectRatio: string;
  sb: any;
  kieApiKey: string;
}): Promise<string | null> {
  const MAX_RETRIES = 3;
  const POLLS = 24;
  const POLL_INTERVAL_MS = 5_000;

  const appearance = COUNTRY_ETHNICITY_V2[args.dialect || ""] || {
    ethnicity: `native person from ${args.targetCountry}`,
    clothing: "modern casual clothing",
  };
  const genderLabel = (args.presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
  const orient = args.aspectRatio === "16:9" ? "landscape 16:9" : "portrait 9:16";
  const kieAspectRatio = args.aspectRatio === "16:9" ? "16:9" : "9:16";
  const pose = VIDEO_TYPE_POSE[args.videoType] || VIDEO_TYPE_POSE.ugc;
  const setting = getProductSetting(args.productName, args.description);
  const productNote = args.productImageUrl
    ? `The ${genderLabel} must be clearly seen with the product from the reference image — same packaging, same colors, same design.`
    : "";

  // This image is the reference frame used for ALL Grok clips — visual consistency is critical
  const prompt = [
    `Photorealistic ${orient} photo of a ${genderLabel} from ${args.targetCountry}.`,
    // Ethnicity & appearance — must match target country
    `MUST look authentically like a native person from ${args.targetCountry}: ${appearance.ethnicity}.`,
    `Age ${args.ageRange || "25-35"}, wearing ${appearance.clothing}.`,
    // Pose for opening hook scene
    `The ${genderLabel} is ${pose}.`,
    // Setting — will be the consistent background across all Grok clips
    `Setting: ${setting}. Clean uncluttered background so it remains consistent across multiple video clips.`,
    // Product reference
    productNote,
    // Shot composition for UGC selfie — waist-up so face & product both fit
    `Waist-up medium shot, face clearly visible and well-lit. Camera angle slightly below eye level (phone selfie angle). Natural warm room lighting, no harsh shadows on face.`,
    // UGC realism
    `Style: authentic UGC creator selfie photo — NOT a professional headshot or studio photo. Slightly casual and real-feeling.`,
    // Ethnic accuracy
    `CRITICAL: person MUST have ethnic features, skin tone, and appearance of a native from ${args.targetCountry}. Do NOT generate a European/Western-looking face for a non-Western country.`,
    `No text overlays, no watermarks, no borders.`,
  ].filter(Boolean).join(" ");

  let currentTaskId: string | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    console.log(`[UGC-V2-Avatar] Attempt ${attempt}/${MAX_RETRIES}`);
    try {
      if (!currentTaskId) {
        const createResp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
          method: "POST",
          headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "nano-banana-2",
            input: {
              prompt,
              ...(args.productImageUrl ? { image_input: [args.productImageUrl] } : {}),
              aspect_ratio: kieAspectRatio,
              resolution: "1K",
              output_format: "png",
            },
          }),
        });
        if (!createResp.ok) {
          const errText = await createResp.text();
          throw new Error(`Nano Banana createTask failed [${createResp.status}]: ${errText.substring(0, 200)}`);
        }
        const createData = await createResp.json();
        currentTaskId = createData?.data?.taskId;
        if (!currentTaskId) throw new Error("No taskId returned from Nano Banana");
        console.log(`[UGC-V2-Avatar] Task created: ${currentTaskId}, polling...`);
      }

      // Poll for result
      for (let i = 0; i < POLLS; i++) {
        await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
        try {
          const pollResp = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${currentTaskId}`, {
            headers: { Authorization: `Bearer ${args.kieApiKey}` },
          });
          if (!pollResp.ok) continue;
          const pollData = await pollResp.json();
          const state = pollData?.data?.state || pollData?.data?.status;

          if (state === "waiting" || state === "processing" || state === "running" || state === "queued") {
            if (i % 6 === 0) console.log(`[UGC-V2-Avatar] ${state}, poll ${i + 1}/${POLLS}`);
            continue;
          }

          if (state === "fail" || state === "failed" || state === "error") {
            console.warn(`[UGC-V2-Avatar] Task ${currentTaskId} failed: ${pollData?.data?.errorMsg || "unknown"}`);
            currentTaskId = null;
            break;
          }

          if (state === "success" || state === "completed") {
            let imageUrl: string | null = null;
            const resultJsonStr = pollData?.data?.resultJson;
            if (resultJsonStr) {
              try {
                const rj = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
                imageUrl = rj?.resultUrls?.[0] || rj?.url || null;
              } catch (_) { /* ignore */ }
            }
            if (!imageUrl) imageUrl = pollData?.data?.resultUrl || pollData?.data?.imageUrl || pollData?.data?.url || null;

            if (imageUrl) {
              // Download and store in Supabase storage
              const imgResp = await fetch(imageUrl);
              if (imgResp.ok) {
                const bytes = new Uint8Array(await imgResp.arrayBuffer());
                const storagePath = `video-ads/${args.projectId}/ugc-v2-avatar.png`;
                await args.sb.storage.from("landing-images").upload(storagePath, bytes, { contentType: "image/png", upsert: true });
                const { data: urlData } = args.sb.storage.from("landing-images").getPublicUrl(storagePath);
                await args.sb.from("generation_costs").insert({
                  project_id: args.projectId, model: "nano-banana-2",
                  call_type: "kie_nano_banana_avatar", block_index: 0, cost_usd: 0.04,
                });
                console.log(`[UGC-V2-Avatar] Stored: ${urlData.publicUrl}`);
                return urlData.publicUrl as string;
              }
              console.warn("[UGC-V2-Avatar] Could not download image from KIE URL");
            }
            currentTaskId = null;
            break;
          }
        } catch (pollErr) {
          console.warn(`[UGC-V2-Avatar] Poll error (poll ${i}):`, pollErr);
        }
      }

      // Still pending after polling window — continue to next attempt
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3_000));
    } catch (err) {
      console.warn(`[UGC-V2-Avatar] Error attempt ${attempt}:`, err);
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3_000));
    }
  }

  console.warn("[UGC-V2-Avatar] All attempts failed — falling back to product image");
  return null;
}

/* ═══════════════════════════════════════════════════════════
   VIDEO GENERATION — Step 2: Per-Section Gemini Prompts
═══════════════════════════════════════════════════════════ */

/** Motion prompt templates per segment role (fallbacks if Gemini fails) */
const SEGMENT_MOTION_TEMPLATES: Record<string, (gender: string, country: string, product: string) => string> = {
  hook: (g, c, p) => `${g} from ${c} bursts into frame with explosive energy, eyes wide, leaning urgently toward camera, eyebrows raised. Mouth is open and actively speaking from the very first frame with natural lip movement. One hand gestures emphatically toward the camera. Handheld selfie angle with slight shake, warm natural indoor lighting.`,
  problem: (g, c, _p) => `${g}'s expression shifts to empathetic concern, slow head shake, brow slightly furrowed. One hand gestures a relatable frustration. Body posture adjusts naturally while maintaining warm eye contact. Mouth continuously moving. Same background, same outfit, continuous motion.`,
  empathy: (g, _c, _p) => `${g} nods slowly with a knowing smile, eyebrows raised in understanding. Leans forward slightly. Hand rests near chest or gestures outward to the viewer. Mouth naturally moving. Micro-movements: breathing, small head tilts, subtle posture shifts.`,
  product: (g, _c, p) => `${g}'s face lights up with visible excitement. Brings "${p}" naturally into frame from slightly below with realistic arm motion. Holds it firmly with natural two-handed grip at shoulder height, fingers wrapped around sides. Eyes alternate between product and camera. Mouth continuously moving.`,
  benefits: (g, _c, p) => `${g} gestures enthusiastically toward "${p}" with one hand while maintaining eye contact. Expression is confident and warm. Taps product gently, points to specific features. Slight forward lean. Mouth continuously moving naturally.`,
  cta: (g, _c, _p) => `${g} leans slightly closer with a confident, friendly expression. Points one finger directly at viewer with a warm smile, gives a small affirming nod, finishes with a relaxed thumbs-up. Energy is controlled and convincing. Mouth continuously moving until the last frame.`,
};

const SEGMENT_ROLE_KEYS: Record<number, string[]> = {
  1: ['hook'],
  2: ['hook', 'cta'],
  3: ['hook', 'product', 'cta'],
  4: ['hook', 'problem', 'product', 'cta'],
  5: ['hook', 'problem', 'empathy', 'product', 'cta'],
  6: ['hook', 'problem', 'empathy', 'product', 'benefits', 'cta'],
};

/**
 * Generate N motion prompts (one per 10s Grok clip) via a single Gemini Flash call.
 * Falls back to template-based prompts if the AI call fails.
 */
async function generateVideoSectionPrompts(args: {
  productName: string;
  productDescription: string;
  sections: Array<{ narration: string; mood: string; visualCue: string }>;
  genderLabel: string;
  targetCountry: string;
  videoType: string;
  kieApiKey: string;
}): Promise<string[]> {
  const { productName, productDescription, sections, genderLabel, targetCountry, videoType } = args;
  const numSections = sections.length;
  const roleKeys = SEGMENT_ROLE_KEYS[numSections] || SEGMENT_ROLE_KEYS[4];

  const systemPrompt = `You are a professional video director specializing in UGC-style image-to-video motion prompts for Grok AI.
Each prompt describes ONLY what is visually observable: body movement, facial expressions, eye contact, hand gestures, camera behavior.
Never include dialogue, narration text, or stage direction labels.
Each prompt is for an independent 10-second clip. The same avatar image is used as the starting frame for every clip.
Ensure: continuous mouth movement (speaking), natural micro-movements, handheld camera feel, no artifacts.`;

  const sectionsText = sections.map((s, i) =>
    `Segment ${i + 1}/${numSections} (${roleKeys[i] || "content"}):\n  Mood: ${s.mood}\n  Visual action: ${s.visualCue}\n  Narration context: "${s.narration.substring(0, 150)}"`
  ).join("\n\n");

  const userPrompt = `Write exactly ${numSections} distinct 10-second motion prompts for a UGC ad video about "${productName}".

Product: "${productName}"
Description: "${productDescription.substring(0, 200)}"
Presenter: ${genderLabel} from ${targetCountry}
Style: ${videoType}

Each prompt covers one 10-second clip. The same base image is used for all clips, so maintain the same face, outfit, background.

Segment details:
${sectionsText}

GLOBAL RULES for every prompt:
- Mouth continuously moving from first to last frame (never closed mid-clip)
- Handheld smartphone selfie angle, slight natural shake
- Warm natural indoor lighting, consistent across all clips
- Same face, outfit, and background in every clip
- No text, no captions, no logos, no artifacts
- Physical realism: natural grip, realistic finger placement, no floating objects
- Micro-movements: breathing, blinking, small head tilts

Return ONLY a JSON object with this shape:
{"prompts": ["<prompt for segment 1>", "<prompt for segment 2>", ...]}
No markdown, no explanation. Exactly ${numSections} prompts.`;

  const TIMEOUT_MS = 45_000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

  try {
    const resp = await fetch("https://api.kie.ai/gemini-2.5-flash/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gemini-2.5-flash",
        max_tokens: 1200,
        temperature: 0.65,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      const data = await resp.json();
      const text = (data?.choices?.[0]?.message?.content || "").trim();
      const m = text.match(/\{[\s\S]*\}/) || text.match(/```(?:json)?\s*([\s\S]*?)```/);
      const raw = m?.[1] ?? m?.[0] ?? text;
      try {
        const parsed = JSON.parse(raw.trim());
        if (Array.isArray(parsed?.prompts) && parsed.prompts.length === numSections) {
          console.log(`[UGC-V2-Prompts] Gemini Flash generated ${numSections} section prompts`);
          return parsed.prompts as string[];
        }
      } catch (_) { /* fall through */ }
    } else {
      console.warn(`[UGC-V2-Prompts] Gemini Flash failed: ${resp.status}`);
    }
  } catch (err) {
    clearTimeout(timer);
    console.warn(`[UGC-V2-Prompts] Gemini Flash error:`, err);
  }

  // Fallback: template-based prompts
  console.warn("[UGC-V2-Prompts] Using template fallback prompts");
  return roleKeys.map((roleKey) => {
    const fn = SEGMENT_MOTION_TEMPLATES[roleKey] || SEGMENT_MOTION_TEMPLATES.hook;
    return fn(genderLabel, targetCountry, productName);
  });
}

/** Dispatch Grok image-to-video for a single clip */
async function dispatchSingleGrokClip(args: {
  kieApiKey: string;
  avatarImageUrl: string;
  prompt: string;
  durationSeconds: number;
  grokAspectRatio: string;
  callbackUrl: string;
}): Promise<string> {
  const resp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
    method: "POST",
    headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "grok-imagine/image-to-video",
      input: {
        image_urls: [args.avatarImageUrl],
        prompt: args.prompt,
        mode: "normal",
        duration: String(args.durationSeconds),
        resolution: "720p",
        aspect_ratio: args.grokAspectRatio,
      },
      callBackUrl: args.callbackUrl,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Grok createTask failed [${resp.status}]: ${errText.substring(0, 300)}`);
  }
  const data = await resp.json();
  const taskId = data?.data?.taskId;
  if (!taskId) throw new Error("Grok returned no taskId");
  return taskId as string;
}

/**
 * Dispatch N×10s Grok clips (one per script section) and update the project DB.
 * kie-webhook handles each callback; when all N clips complete it triggers merge-video-scenes.
 */
async function dispatchGrokVideoClips(args: {
  projectId: string;
  avatarImageUrl: string;
  videoSize: string;
  sections: Array<{ narration: string; mood: string; visualCue: string }>;
  sectionPrompts: string[];
  showCaptions: boolean;
  currentTextContent: any;
  sb: any;
  kieApiKey: string;
  supabaseUrl: string;
  supabaseServiceKey: string;
}): Promise<void> {
  const grokAspectRatio = args.videoSize === "16:9" ? "16:9" : "9:16";
  const totalScenes = args.sections.length;
  const grokTaskIds: string[] = [];
  const generatedImages: any[] = [];
  const sceneConfigs: any[] = [];

  for (let i = 0; i < totalScenes; i++) {
    const prompt = args.sectionPrompts[i];
    const section = args.sections[i];
    const callbackUrl = `${args.supabaseUrl}/functions/v1/kie-webhook?projectId=${args.projectId}&sceneIndex=${i}&totalScenes=${totalScenes}`;

    const taskId = await dispatchSingleGrokClip({
      kieApiKey: args.kieApiKey,
      avatarImageUrl: args.avatarImageUrl,
      prompt,
      durationSeconds: 10,
      grokAspectRatio,
      callbackUrl,
    });

    console.log(`[UGC-V2-Grok] Clip ${i + 1}/${totalScenes} dispatched: ${taskId}`);
    grokTaskIds.push(taskId);

    generatedImages.push({
      url: args.avatarImageUrl,
      videoUrl: null,
      type: "video_scene",
      sceneType: "ugc",
      sceneIndex: i,
      timestamp: `${i * 10}s`,
      visual: prompt,
      narration: section.narration,
      durationMs: 10_000,
      videoDurationSeconds: 10,
      grokTaskId: taskId,
    });

    sceneConfigs.push({
      sceneIndex: i,
      prompt,
      durationSeconds: 10,
      narration: section.narration,
      mood: section.mood,
    });
  }

  // Persist pipeline state — kie-webhook reads text_content.pipeline
  await args.sb.from("projects").update({
    generated_images: generatedImages,
    text_content: {
      ...args.currentTextContent,
      pipeline: {
        pipelineModel: "grok_ugc_v2",
        totalScenes,
        aspectRatio: grokAspectRatio,
        avatarImageUrl: args.avatarImageUrl,
        grokTaskIds,
        sceneConfigs,
        showCaptions: args.showCaptions,
        completedScenes: 0,
        retries: {},
      },
    },
    status: "generating",
    updated_at: new Date().toISOString(),
  }).eq("id", args.projectId);

  // Log cost per clip (10s each)
  const costInserts = grokTaskIds.map((_, i) => ({
    project_id: args.projectId,
    model: "grok-imagine/image-to-video",
    call_type: "grok_image_to_video",
    block_index: i,
    cost_usd: 0.15, // per 10s clip
  }));
  await args.sb.from("generation_costs").insert(costInserts);
}

/* ═══════════════════════════════════════════════════════════
   EDGE FUNCTION ENTRY POINT
═══════════════════════════════════════════════════════════ */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let projectId: string | null = null;
  let grokDispatched = false;

  try {
    const body = await req.json().catch(() => ({}));

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
    if (!KIE_API_KEY) throw new Error("KIE_API_KEY not configured");

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.replace("Bearer ", "") : "";
    const { data: authData } = token ? await sb.auth.getUser(token) : { data: { user: null } };
    const currentUser = authData?.user ?? null;

    /* ─────────────────────────────────────────────────────
       SCRIPT GENERATION (called from VideoIntakeForm)
    ───────────────────────────────────────────────────── */
    if (body.action === "generate_scripts") {
      // Poll existing job
      if (body.jobId) {
        if (!currentUser) return json({ error: "Unauthorized" }, 401);
        const { data: job, error: jobErr } = await sb
          .from("script_generation_jobs")
          .select("id, status, scripts, error_message")
          .eq("id", body.jobId)
          .eq("user_id", currentUser.id)
          .maybeSingle();
        if (jobErr || !job) return json({ error: "Script job not found" }, 404);
        return json({
          status: job.status,
          jobId: job.id,
          scripts: job.status === "completed" ? job.scripts : undefined,
          error: job.status === "failed" ? job.error_message : undefined,
        });
      }

      // Anonymous users — run synchronously
      if (!currentUser) {
        const scripts = await generateUgcV2Scripts(body, KIE_API_KEY);
        return json({ status: "completed", scripts });
      }

      // Authenticated users — async job
      const payloadForHash = {
        productName: body.productName, productDescription: body.productDescription,
        targetCountry: body.targetCountry, language: body.language, dialect: body.dialect,
        videoType: body.videoType, videoLength: body.videoLength,
        presenterGender: body.presenterGender, ageRange: body.ageRange,
        _v: "ugc_v2",
      };
      const hashBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(payloadForHash)));
      const requestHash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");

      const { data: existing } = await sb
        .from("script_generation_jobs")
        .select("id, status, scripts, error_message")
        .eq("user_id", currentUser.id)
        .eq("request_hash", requestHash)
        .maybeSingle();

      if (existing?.status === "completed" && existing.scripts) {
        return json({ status: "completed", jobId: existing.id, scripts: existing.scripts });
      }
      if (existing?.status === "processing") {
        return json({ status: "processing", jobId: existing.id });
      }

      let jobId = existing?.id;
      if (jobId) {
        await sb.from("script_generation_jobs").update({
          status: "processing", scripts: null, error_message: null,
          request_payload: payloadForHash, started_at: new Date().toISOString(), completed_at: null,
        }).eq("id", jobId);
      } else {
        const { data: inserted, error: insertErr } = await sb
          .from("script_generation_jobs")
          .insert({ user_id: currentUser.id, request_hash: requestHash, status: "processing", request_payload: payloadForHash })
          .select("id").single();
        if (insertErr || !inserted) throw new Error(insertErr?.message || "Failed to create script job");
        jobId = inserted.id;
      }

      EdgeRuntime.waitUntil((async () => {
        try {
          const scripts = await generateUgcV2Scripts(body, KIE_API_KEY);
          await sb.from("script_generation_jobs").update({
            status: "completed", scripts, error_message: null, completed_at: new Date().toISOString(),
          }).eq("id", jobId);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error("UGC-V2 script background error:", msg);
          await sb.from("script_generation_jobs").update({
            status: "failed", error_message: msg, completed_at: new Date().toISOString(),
          }).eq("id", jobId);
        }
      })());

      return json({ status: "processing", jobId });
    }

    /* ─────────────────────────────────────────────────────
       GROK RETRY CLIP (called by kie-webhook retry mechanism)
       Detected by presence of durationSeconds + prompt in body
    ───────────────────────────────────────────────────── */
    if (body.projectId && body.durationSeconds !== undefined && body.prompt !== undefined) {
      projectId = body.projectId;
      const { data: proj } = await sb.from("projects")
        .select("text_content")
        .eq("id", projectId)
        .single();
      const textContent = (proj?.text_content || {}) as any;
      const pipeline = textContent.pipeline || {};
      const avatarUrl = body.referenceImageUrl || pipeline.avatarImageUrl;
      const grokAspectRatio = body.aspectRatio || pipeline.aspectRatio || "9:16";
      const sceneIndex = body.sceneIndex ?? 0;
      const totalScenes = body.totalScenes ?? 1;

      if (!avatarUrl) return json({ error: "No avatar image URL for retry" }, 400);

      const callbackUrl = `${SUPABASE_URL}/functions/v1/kie-webhook?projectId=${projectId}&sceneIndex=${sceneIndex}&totalScenes=${totalScenes}`;
      const taskId = await dispatchSingleGrokClip({
        kieApiKey: KIE_API_KEY,
        avatarImageUrl: avatarUrl,
        prompt: body.prompt,
        durationSeconds: body.durationSeconds ?? 30,
        grokAspectRatio,
        callbackUrl,
      });
      console.log(`[UGC-V2-Grok] Retry clip ${sceneIndex}/${totalScenes} dispatched: ${taskId}`);
      return json({ success: true, taskId });
    }

    /* ─────────────────────────────────────────────────────
       VIDEO GENERATION PIPELINE (called from NewProject.tsx)
    ───────────────────────────────────────────────────── */
    projectId = body.projectId;
    if (!projectId) return json({ error: "Missing projectId or unknown action" }, 400);

    const { data: project, error: projErr } = await sb
      .from("projects")
      .select("id, user_id, name, description, target_country, language, image_url, text_content, updated_at")
      .eq("id", projectId)
      .single();

    if (projErr || !project) throw new Error("Project not found");

    const textContent = (project.text_content || {}) as any;
    const intakeInputs = textContent.intake_inputs || {};
    const ugcV2Pipeline = textContent.ugc_v2_pipeline || {};
    const invocationId = crypto.randomUUID();

    /** Fire next step as a separate edge function call */
    const fireStep = (step: string) => {
      console.log(`[UGC-V2-Pipeline] Chaining to step: ${step}`);
      fetch(`${SUPABASE_URL}/functions/v1/generate-ugc-v2-ad`, {
        method: "POST",
        headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, step }),
      }).catch(err => console.error(`[UGC-V2-Pipeline] Fire step ${step} error:`, err));
    };

    const currentStep = body.step || "first_frame";

    /* ══ STEP 1: AVATAR IMAGE (Nano Banana 2) ════════════ */
    if (currentStep === "first_frame") {
      // Optimistic lock to prevent duplicate invocations
      const { data: claimed } = await sb.from("projects")
        .update({
          text_content: {
            ...textContent,
            ugc_v2_pipeline: { ...ugcV2Pipeline, step_state: { first_frame: { status: "running", invocationId } } },
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", projectId)
        .eq("updated_at", project.updated_at)
        .select("id")
        .maybeSingle();

      if (!claimed) {
        console.log(`[UGC-V2-Pipeline] Skipping duplicate first_frame for project ${projectId}`);
        return json({ success: true, skipped: true, step: "first_frame" });
      }

      // Extract all params from initial call body (or fall back to project data)
      const productName = body.productName || project.name;
      const description = body.productDescription || body.description || project.description;
      const targetCountry = body.targetCountry || project.target_country;
      const rawDialect = body.dialect || intakeInputs.dialect;
      const rawLanguage = body.language || project.language;
      const videoType = body.videoType || intakeInputs.videoType || "ugc";
      const videoSize = body.videoSize || intakeInputs.videoSize || "9:16";
      const videoLength = Number(body.videoLength || intakeInputs.videoLength || 30);
      const presenterGender = body.presenterGender || intakeInputs.presenterGender || "female";
      const ageRange = body.ageRange || intakeInputs.ageRange || "25-35";
      const productImageUrl = body.productImageUrl || project.image_url || null;
      const script = body.script || intakeInputs.selectedScript;
      const showCaptions = body.showCaptions ?? intakeInputs.showCaptions ?? true;

      const resolved = resolveDialect(targetCountry, rawDialect, rawLanguage);
      const narration = script?.narration || "";

      // Persist intake params for subsequent chained steps
      const updatedTextContent = {
        ...textContent,
        intake_inputs: {
          ...intakeInputs,
          dialect: resolved.dialect, language: resolved.language,
          videoType, videoSize, videoLength, presenterGender, ageRange,
          showCaptions, selectedScript: script,
        },
        ugc_v2_pipeline: {
          productImageUrl, productName, description, targetCountry,
          narration, resolvedLanguage: resolved.language, resolvedDialect: resolved.dialect,
          step_state: { first_frame: { status: "running", invocationId } },
        },
      };
      await sb.from("projects").update({ text_content: updatedTextContent, updated_at: new Date().toISOString() }).eq("id", projectId);

      console.log(`[UGC-V2-Pipeline] Step 1/2 (Avatar): Generating for project ${projectId}, videoType=${videoType}, ${videoLength}s`);

      const avatarUrl = await generateAvatarImage({
        projectId, productImageUrl, productName, description,
        presenterGender, ageRange, dialect: resolved.dialect,
        targetCountry, videoType, aspectRatio: videoSize, sb, kieApiKey: KIE_API_KEY,
      });

      const finalAvatarUrl = avatarUrl || productImageUrl;
      if (!finalAvatarUrl) throw new Error("No avatar image and no product image — cannot proceed");

      await sb.from("projects").update({
        text_content: {
          ...updatedTextContent,
          ugc_v2_pipeline: {
            ...updatedTextContent.ugc_v2_pipeline,
            avatarImageUrl: finalAvatarUrl,
            step_state: { first_frame: { status: "completed", completedAt: new Date().toISOString() } },
          },
        },
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V2-Pipeline] Step 1/2 (Avatar): Done ✅ — ${avatarUrl ? "generated" : "using product image fallback"}`);
      fireStep("grok_video");
      return json({ success: true, step: "first_frame", projectId });
    }

    /* ══ STEP 2: GROK VIDEO DISPATCH ═════════════════════ */
    if (currentStep === "grok_video") {
      // Re-read fresh project state (the first_frame step has updated it)
      const { data: fresh } = await sb.from("projects")
        .select("text_content, updated_at")
        .eq("id", projectId)
        .single();

      const freshText = (fresh?.text_content || {}) as any;
      const freshPipeline = freshText.ugc_v2_pipeline || {};
      const freshIntake = freshText.intake_inputs || {};

      const avatarImageUrl = freshPipeline.avatarImageUrl;
      if (!avatarImageUrl) throw new Error("No avatar image URL — first_frame step may have failed");

      const productName = freshPipeline.productName || project.name;
      const productDescription = freshPipeline.description || project.description || "";
      const narration = freshPipeline.narration || "";
      const videoType = freshIntake.videoType || "ugc";
      const videoSize = freshIntake.videoSize || "9:16";
      const videoLength = Number(freshIntake.videoLength || 40);
      const presenterGender = freshIntake.presenterGender || "female";
      const showCaptions = freshIntake.showCaptions !== false;
      const targetCountry = freshPipeline.targetCountry || project.target_country;
      const genderLabel = presenterGender.toLowerCase() === "female" ? "woman" : "man";

      // Retrieve sections from the selected script stored in intake_inputs
      const selectedScript = freshIntake.selectedScript;
      let sections: Array<{ narration: string; mood: string; visualCue: string }> = [];

      if (Array.isArray(selectedScript?.sections) && selectedScript.sections.length > 0) {
        sections = selectedScript.sections.map((s: any) => ({
          narration: s.narration || "",
          mood: s.mood || "confident",
          visualCue: s.visualCue || "",
        }));
      } else {
        // Fallback: split narration evenly into N segments
        const numSeg = getNumSegments(videoLength);
        const words = narration.split(" ").filter(Boolean);
        const wordsPerSeg = Math.ceil(words.length / numSeg);
        sections = Array.from({ length: numSeg }, (_, i) => {
          const roleKeys = SEGMENT_ROLE_KEYS[numSeg] || SEGMENT_ROLE_KEYS[4];
          return {
            narration: words.slice(i * wordsPerSeg, (i + 1) * wordsPerSeg).join(" "),
            mood: i === 0 ? "excited" : i === numSeg - 1 ? "confident" : "empathetic",
            visualCue: roleKeys[i] || "speaking to camera",
          };
        });
      }

      const numSections = sections.length;
      console.log(`[UGC-V2-Pipeline] Step 2/2 (Grok): Generating ${numSections} section prompts, dispatching ${numSections}x10s clips (${numSections * 10}s total), size=${videoSize}`);

      const sectionPrompts = await generateVideoSectionPrompts({
        productName, productDescription, sections,
        genderLabel, targetCountry, videoType,
        kieApiKey: KIE_API_KEY,
      });

      await dispatchGrokVideoClips({
        projectId, avatarImageUrl, videoSize, sections, sectionPrompts, showCaptions,
        currentTextContent: freshText, sb,
        kieApiKey: KIE_API_KEY, supabaseUrl: SUPABASE_URL, supabaseServiceKey: SUPABASE_SERVICE_ROLE_KEY,
      });

      grokDispatched = true;
      console.log(`[UGC-V2-Pipeline] Step 2/2 (Grok): ${numSections} clips dispatched — waiting for kie-webhook callbacks`);
      return json({ success: true, step: "grok_video", projectId, numClips: numSections });
    }

    return json({ error: `Unknown step: ${currentStep}` }, 400);

  } catch (err) {
    console.error(`[UGC-V2-Pipeline] Error:`, err);

    try {
      if (projectId) {
        const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
        const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

        if (!grokDispatched) {
          const { data: proj } = await sb.from("projects")
            .select("user_id, text_content")
            .eq("id", projectId)
            .single();

          if (proj) {
            const failedVideoLength = (proj.text_content as any)?.intake_inputs?.videoLength || 40;
            const refundAmount = failedVideoLength; // 1 credit per second

            await sb.rpc("add_credits", {
              p_user_id: proj.user_id,
              p_amount: refundAmount,
              p_type: "refund",
              p_description: `UGC V2 video generation failed — refund (${refundAmount} credits)`,
            });

            const tc = (proj.text_content || {}) as any;
            tc.failureReason = `UGC V2 pipeline failed: ${err instanceof Error ? err.message : String(err)}`;
            await sb.from("projects").update({ status: "failed", text_content: tc, updated_at: new Date().toISOString() }).eq("id", projectId);
            await sb.from("generation_failures").insert({
              project_id: projectId,
              user_id: proj.user_id,
              error_summary: `UGC V2: ${err instanceof Error ? err.message : String(err)}`,
            });
          }
        } else {
          console.warn(`[UGC-V2-Pipeline] Error after Grok dispatch — kie-webhook will handle outcome`);
        }
      }
    } catch (cleanupErr) {
      console.error("[UGC-V2-Pipeline] Cleanup error:", cleanupErr);
    }

    return json({ error: "UGC V2 video generation failed. Please try again later." }, 500);
  }
});
