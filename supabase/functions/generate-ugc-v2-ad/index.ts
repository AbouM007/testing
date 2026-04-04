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

  const prompt = `You are a professional ${vtCtx.description} scriptwriter who is a NATIVE ${effectiveDialect || effectiveLanguage} speaker from ${targetCountry}.

Generate exactly 3 different script variations for a ${videoLength}-second UGC V2 video ad.

PRODUCT: "${productName}"
DESCRIPTION: "${productDescription}"
TARGET MARKET: ${targetCountry}
LANGUAGE: ${effectiveLanguage}${dialectNote}
VIDEO TYPE: ${(videoType as string).toUpperCase()} — ${vtCtx.description}
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO LENGTH: ${videoLength} seconds

VIDEO TYPE STYLE GUIDE:
${vtCtx.scriptStyle}

PRESENTER BEHAVIOR:
${vtCtx.presenterBehavior}

WORD COUNT: ~2.3 words/second, natural pacing. Write EXACTLY ${lo}–${hi} words per script.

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
              },
              required: ["title", "tone", "narration", "hook", "directorNotes", "sellingPoints", "cta"],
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
// Avatar is generated WITHOUT the product — hands must be empty and natural
const VIDEO_TYPE_POSE: Record<string, string> = {
  ugc: "with both hands slightly raised at chest level, empty hands open naturally, looking directly at the camera with an excited energetic expression ready to speak",
  unboxing: "leaning slightly forward, hands open at chest level with an anticipatory excited expression, as if about to receive something",
  dialog: "in a relaxed natural posture, hands loosely in front, looking conversationally at the camera as if starting a discussion",
  asmr: "with both hands gently held together near chest level, calm focused soft expression, very close to camera",
  how_to: "one hand raised slightly at shoulder level pointing finger upward in an explanatory gesture, confident instructional expression",
  reaction: "with a surprised and delighted expression, hands open wide at chest level as if just discovering something exciting",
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

  // Avatar is generated WITHOUT the product — Grok will receive both avatar + product image separately
  const prompt = [
    `Photorealistic ${orient} photo of a ${genderLabel} from ${args.targetCountry}.`,
    `MUST look authentically like a native person from ${args.targetCountry}: ${appearance.ethnicity}.`,
    `Age ${args.ageRange || "25-35"}, wearing ${appearance.clothing}.`,
    `The ${genderLabel} is ${pose}.`,
    `Setting: ${setting}. Clean uncluttered background, no objects in hands, no product visible.`,
    `Waist-up medium shot, face clearly visible and well-lit. Camera angle slightly below eye level (phone selfie angle). Natural warm room lighting, no harsh shadows on face.`,
    `Style: authentic UGC creator selfie photo — NOT a professional headshot or studio photo. Slightly casual and real-feeling.`,
    `CRITICAL: person MUST have ethnic features, skin tone, and appearance of a native from ${args.targetCountry}. Do NOT generate a European/Western-looking face for a non-Western country.`,
    `No products, no objects in hands. No text overlays, no watermarks, no borders.`,
  ].join(" ");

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
   VIDEO GENERATION — Step 2: Gemini Flash Prompt + Grok
═══════════════════════════════════════════════════════════ */

/**
 * Use Gemini Flash (via KIE) to generate a single Grok motion prompt
 * for the 30-second UGC video. The same prompt is used for all 3 clips
 * (3 × 10s = 30s, since Grok caps at 10s per clip).
 */
async function generateVideoPrompt(args: {
  productName: string;
  productDescription: string;
  narration: string;
  genderLabel: string;
  targetCountry: string;
  videoType: string;
  kieApiKey: string;
}): Promise<string> {
  const { productName, productDescription, narration, genderLabel, targetCountry, videoType } = args;

  const systemPrompt = `You are a professional video director and motion prompt engineer specializing in ultra-realistic UGC-style image-to-video generation for Grok AI.

Your task is to write highly detailed, physically accurate motion prompts that describe ONLY what is visually observable on screen.

You must describe:

Body movement and posture (natural, continuous motion)
Facial expressions and emotional transitions
Eye behavior (focus, blinking, eye contact)
Hand gestures and object interaction (realistic grip, weight, positioning)
Camera behavior (handheld movement, framing, micro-shake)
Scene continuity and spatial consistency

You must NOT include:

Any dialogue, narration, captions, or written text
Any references to “saying”, “speaking”, or exact words
Any internal thoughts or non-visible elements

DIRECTING PRINCIPLES (MANDATORY):

Continuity First: The entire scene must feel like one uninterrupted take. No cuts, jumps, morphs, or resets.
Motion Realism: Every movement must follow real human physics — no stiffness, teleportation, or unnatural speed changes.
Micro-Movements: Include subtle details like breathing, blinking, small head tilts, and natural posture shifts to avoid a robotic look.
Lip Movement Constraint: If the character is implied to be talking, their mouth must be continuously and naturally moving from the first frame to the last — no closed-mouth pauses.
Hand & Object Physics: When interacting with objects, fingers must wrap naturally, grip must be stable, and objects must never float, deform, or flicker.
Emotional Flow: Expressions must evolve smoothly over time — no sudden or unnatural changes in emotion.
Camera Authenticity: Default to handheld smartphone behavior — slight shake, imperfect framing, subtle re-adjustments.
Identity Consistency: The subject’s face, outfit, lighting, and background must remain consistent across the entire sequence.
No Visual Artifacts: Avoid any description that could cause glitches such as morphing, duplication, blur flicker, or limb distortion.

TIMING & STRUCTURE:

Follow the exact timestamps provided by the user.
Ensure transitions between time segments are smooth and continuous (no hard resets).
Each phase should naturally evolve from the previous one in motion and emotion.`;

  const userPrompt = `Write a single continuous motion prompt for a 30-second UGC video ad. The video must feel like a real handheld selfie recording with natural human behavior, smooth motion, and zero visual artifacts. Structure it into 4 seamlessly connected timestamped phases.

Product: "${productName}"
Description: "${productDescription.substring(0, 200)}"
Presenter: ${genderLabel} from ${targetCountry}
Style: ${videoType}

Narration context (DO NOT include or display any text — use only to guide tone, emotion, and pacing):
"${narration.substring(0, 400)}"

OUTPUT FORMAT (STRICT — no extra text, no labels, no brackets):

0–7s HOOK — The presenter instantly bursts into frame mid-sentence with high urgency and excitement. Their mouth is already moving from the first frame, eyes wide open, eyebrows raised, leaning slightly toward the camera. One hand may already be in motion (gesture mid-air), creating a sense of interruption and immediacy. Camera has slight handheld shake, framing slightly imperfect like a real selfie. Energy feels spontaneous and attention-grabbing, as if they urgently need to share something important.

7–15s PROBLEM — Without any cut, the presenter smoothly transitions into a more empathetic tone. Their expression softens slightly: subtle head shake, brows gently furrowed. One hand gestures naturally to emphasize frustration or pain points, while maintaining direct eye contact with the viewer. Body posture becomes a bit more grounded. Movement remains continuous and natural, with small nods and realistic pacing.

15–23s SOLUTION — The presenter’s expression shifts visibly to relief and excitement. Their face lights up naturally. They bring "${productName}" into frame with a physically accurate motion from below or off-screen. The product is held with a realistic two-hand grip: fingers wrapped around it securely, wrists relaxed, no floating or unnatural positioning. The product is positioned near shoulder level so both face and product are clearly visible. The presenter points or taps the product with one finger while speaking, showing confidence and enthusiasm.

23–30s CTA — The presenter leans slightly closer to the camera with a confident, friendly smile. Maintains strong eye contact. They gesture toward the viewer (pointing or thumbs-up), followed by a small affirmative nod. Energy remains high but controlled, ending with a natural, convincing finish. Motion continues smoothly until the final frame without stopping.

GLOBAL RULES (MANDATORY):

Continuous single take: no cuts, no jumps, no transitions, no scene changes.
Lip sync accuracy: mouth must be visibly moving from frame 0 until the end, with natural speech rhythm and no closed-mouth pauses.
Physical realism: hands, fingers, and product interactions must obey real-world physics at all times.
Product stability: "${productName}" must remain solid, sharp, and consistently held — never floating, morphing, or deforming.
Identity consistency: same face, same outfit, same background, same lighting across all 30 seconds.
Camera style: handheld smartphone selfie, slight natural shake, minor framing imperfections.
Lighting: soft, warm, natural indoor lighting — no studio or artificial ad look.
Motion continuity: constant subtle body movement (breathing, micro gestures, posture shifts). No freezing or stiffness.
No text overlays, captions, logos, or on-screen graphics.
No glitches, distortions, or morphing artifacts at any moment.

Output only the final prompt text. English only.`;

  const TIMEOUT_MS = 40_000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

  try {
    const resp = await fetch("https://api.kie.ai/gemini-2.5-flash/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gemini-2.5-flash",
        max_tokens: 600,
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
      if (text.length > 40) {
        console.log(`[UGC-V2-Prompt] Gemini Flash generated prompt (${text.length} chars)`);
        return text;
      }
    } else {
      console.warn(`[UGC-V2-Prompt] Gemini Flash failed: ${resp.status}`);
    }
  } catch (err) {
    clearTimeout(timer);
    console.warn(`[UGC-V2-Prompt] Gemini Flash error:`, err);
  }

  // Fallback: structured default prompt covering all 4 phases
  return `${genderLabel} from ${targetCountry} filming an authentic UGC selfie video about "${productName}". From the very first frame mouth is open and actively speaking with visible natural lip movement — never closed. 0–7s: bursts into frame with explosive energy, eyes wide, leaning urgently toward camera, eyebrows raised, arms opening with excitement. 7–15s: transitions to empathetic body language — slow head shake, brow furrowed, one hand gesturing a relatable frustration, warm eye contact. 15–23s: face lights up, picks up "${productName}" and holds it with a natural firm two-handed grip at shoulder height — fingers wrapped realistically around the sides — tapping it enthusiastically while looking between product and camera. 23–30s: points one finger directly at viewer with a warm confident smile, nods affirmatively, gives a thumbs-up. Handheld phone selfie angle, natural warm room lighting, continuous natural body motion, zero freeze frames, zero artifacts throughout all 30 seconds.`;
}

/** Dispatch Grok image-to-video for a single clip */
async function dispatchSingleGrokClip(args: {
  kieApiKey: string;
  avatarImageUrl: string;
  productImageUrl: string | null;
  prompt: string;
  durationSeconds: number;
  grokAspectRatio: string;
  callbackUrl: string;
}): Promise<string> {
  // Send avatar first, then product image so Grok understands the subject and the object separately
  const imageUrls = [args.avatarImageUrl, ...(args.productImageUrl ? [args.productImageUrl] : [])];

  const resp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
    method: "POST",
    headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "grok-imagine/image-to-video",
      input: {
        image_urls: imageUrls,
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

/** Dispatch a single 30-second Grok video clip and update the project DB. */
async function dispatchGrokVideo(args: {
  projectId: string;
  avatarImageUrl: string;
  productImageUrl: string | null;
  videoSize: string;
  narration: string;
  showCaptions: boolean;
  videoPrompt: string;
  currentTextContent: any;
  sb: any;
  kieApiKey: string;
  supabaseUrl: string;
  supabaseServiceKey: string;
}): Promise<void> {
  const grokAspectRatio = args.videoSize === "16:9" ? "16:9" : "9:16";
  const callbackUrl = `${args.supabaseUrl}/functions/v1/kie-webhook?projectId=${args.projectId}&sceneIndex=0&totalScenes=1`;

  const taskId = await dispatchSingleGrokClip({
    kieApiKey: args.kieApiKey,
    avatarImageUrl: args.avatarImageUrl,
    productImageUrl: args.productImageUrl,
    prompt: args.videoPrompt,
    durationSeconds: 30,
    grokAspectRatio,
    callbackUrl,
  });

  console.log(`[UGC-V2-Grok] Single 30s clip dispatched: ${taskId}`);

  // Build generated_images array (kie-webhook reads this to store the video URL)
  const generatedImages = [{
    url: args.avatarImageUrl,
    videoUrl: null,
    type: "video_scene",
    sceneType: "ugc",
    sceneIndex: 0,
    timestamp: "0s",
    visual: args.videoPrompt,
    narration: args.narration,
    durationMs: 30_000,
    videoDurationSeconds: 30,
    grokTaskId: taskId,
  }];

  // Persist pipeline state — kie-webhook reads text_content.pipeline
  await args.sb.from("projects").update({
    generated_images: generatedImages,
    text_content: {
      ...args.currentTextContent,
      pipeline: {
        pipelineModel: "grok_ugc_v2",
        totalScenes: 1,
        aspectRatio: grokAspectRatio,
        avatarImageUrl: args.avatarImageUrl,
        grokTaskIds: [taskId],
        showCaptions: args.showCaptions,
        videoPrompt: args.videoPrompt,
        retries: {},
      },
    },
    status: "generating",
    updated_at: new Date().toISOString(),
  }).eq("id", args.projectId);

  // Log cost
  await args.sb.from("generation_costs").insert({
    project_id: args.projectId,
    model: "grok-imagine/image-to-video",
    call_type: "grok_image_to_video",
    block_index: 0,
    cost_usd: 0.45, // 30s single clip
  });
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
      const productImgUrl = body.productImageUrl || textContent.ugc_v2_pipeline?.productImageUrl || null;
      const grokAspectRatio = body.aspectRatio || pipeline.aspectRatio || "9:16";
      const sceneIndex = body.sceneIndex ?? 0;
      const totalScenes = body.totalScenes ?? 1;

      if (!avatarUrl) return json({ error: "No avatar image URL for retry" }, 400);

      const callbackUrl = `${SUPABASE_URL}/functions/v1/kie-webhook?projectId=${projectId}&sceneIndex=${sceneIndex}&totalScenes=${totalScenes}`;
      const taskId = await dispatchSingleGrokClip({
        kieApiKey: KIE_API_KEY,
        avatarImageUrl: avatarUrl,
        productImageUrl: productImgUrl,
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
      const presenterGender = freshIntake.presenterGender || "female";
      const showCaptions = freshIntake.showCaptions !== false;
      const targetCountry = freshPipeline.targetCountry || project.target_country;
      const genderLabel = presenterGender.toLowerCase() === "female" ? "woman" : "man";
      const productImageUrl = freshPipeline.productImageUrl || null;

      console.log(`[UGC-V2-Pipeline] Step 2/2 (Grok): Generating Gemini Flash prompt → single 30s clip, size=${videoSize}, avatar=${avatarImageUrl.substring(0, 40)}…, productImage=${!!productImageUrl}`);

      const videoPrompt = await generateVideoPrompt({
        productName, productDescription, narration,
        genderLabel, targetCountry, videoType,
        kieApiKey: KIE_API_KEY,
      });

      await dispatchGrokVideo({
        projectId, avatarImageUrl, productImageUrl, videoSize, narration, showCaptions, videoPrompt,
        currentTextContent: freshText, sb,
        kieApiKey: KIE_API_KEY, supabaseUrl: SUPABASE_URL, supabaseServiceKey: SUPABASE_SERVICE_ROLE_KEY,
      });

      grokDispatched = true;
      console.log(`[UGC-V2-Pipeline] Step 2/2 (Grok): Dispatched ✅ — waiting for kie-webhook callback`);
      return json({ success: true, step: "grok_video", projectId });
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
            const refundAmount = 30; // UGC V2 is always 30s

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
