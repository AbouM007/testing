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

/** A-ROLL / B-ROLL alternating pattern — index 0 is A-ROLL, index 1 is B-ROLL, etc. */
function getSegmentType(segmentIndex: number): "A_ROLL" | "B_ROLL" {
  return segmentIndex % 2 === 0 ? "A_ROLL" : "B_ROLL";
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
  const numSegments = getNumSegments(videoLength);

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
- Casual, conversational, first-person — like talking to a friend on camera.
- No emojis, no bullet points, no hashtags, no stage directions.`;

  // Build the A-ROLL / B-ROLL segment map so the AI knows what each segment is
  const segmentMapText = Array.from({ length: numSegments }, (_, i) => {
    const type = getSegmentType(i);
    const start = i * 10;
    const end = start + 10;
    return `  Segment ${i + 1} [${start}s–${end}s] — ${type === "A_ROLL" ? "A-ROLL (talking head, direct to camera)" : "B-ROLL (product/action shot, no eye contact)"}`;
  }).join("\n");

  const prompt = `You are a world-class UGC and TikTok-style video scriptwriter. You are a NATIVE ${effectiveDialect || effectiveLanguage} speaker born and raised in ${targetCountry}. You write the way real people in ${targetCountry} actually talk — not textbook language.

Your task: produce 3 distinct, ready-to-record script variations for ONE continuous ${videoLength}-second UGC ad video.

---

## 🧠 CONTEXT

| Field | Value |
|---|---|
| Product | "${productName}" |
| Description | "${productDescription}" |
| Target Market | ${targetCountry} |
| Language | ${effectiveLanguage}${dialectNote} |
| Video Type | ${(videoType as string).toUpperCase()} — ${vtCtx.description} |
| Presenter | ${presenterGender}, age ${ageRange} |
| Duration | ${videoLength}s → ${numSegments} segments × 10s each |
| Word Budget | ~2.3 words/sec → ${lo}–${hi} words TOTAL per script |

---

## 🎬 STRUCTURE (NON-NEGOTIABLE)

${segmentMapText}

Each 10-second segment = ~20–25 words of spoken narration.
Write the FULL script first as one unbroken monologue. Then cut it into segments by position — not by topic reset.

---

## 🗣️ NARRATIVE ARC

Every script must follow this arc without exception:

1. **Hook** (0–3s): Grab attention. ONE hook. Never repeated.
2. **Problem** (3–15s): Make the viewer feel seen. Relatable tension.
3. **Discovery / Product** (15–30s): Introduce "${productName}" naturally. First and only naming.
4. **Benefit / Proof** (30–50s): Show the result. Sensory, specific, believable.
5. **Soft CTA** (final 10s): Invite action. Low-pressure, conversational.

---

## 📐 SEGMENT TYPE RULES

**A-ROLL** (person on camera):
- Direct address. Natural, conversational, energetic.
- Gestures and facial reactions are implied — write for performance.

**B-ROLL** (product footage, voiceover continues):
- The narration must organically reference the product visually — e.g., "look at this," "I literally can't believe how fast it worked," "the texture is completely different now."
- DO NOT shift tone or reset context. It's the same voice, same moment, just cut to the product.

---

## ❌ HARD RULES — NEVER VIOLATE

- ❌ No "Hey guys," "So basically," "Welcome back," or any re-introduction after Segment 1
- ❌ No re-naming the product after its first mention — use pronouns or natural references
- ❌ No emotional or context reset at segment boundaries — the speech is continuous
- ❌ No stage directions, timecodes, or segment labels inside the narration text
- ❌ No generic phrases that sound scripted — write how a real ${ageRange}-year-old ${presenterGender} in ${targetCountry} actually speaks
- ❌ No filler words unless they're character-authentic (and use sparingly)
- ❌ Never exceed the word budget by more than 5 words

---

## 🎭 3 SCRIPT ANGLES (each must feel like a completely different person's story)

### Variation A — Emotional Hook
Lead with a raw, personal emotion or feeling. The viewer should feel "that's exactly me" within 3 seconds. Pull them in with vulnerability or excitement before mentioning anything about the product.

### Variation B — Result-First Hook
Open with the transformation or outcome. The viewer sees the "after" state immediately. Curiosity gap: how did they get there? Product reveal feels earned.

### Variation C — Situational / Problem Hook
Open in the middle of a relatable everyday moment or frustration. No grand claims — just a real scenario. The product emerges as the natural solution that a friend would recommend.

---

## 📦 OUTPUT FORMAT

For each variation, output exactly this structure:

**VARIATION [A/B/C] — [Hook Type Name]**
**Total Words: [N]**

| Segment | Type | Script |
|---|---|---|
| 1 (0–10s) | A-ROLL | [~20–25 words] |
| 2 (10–20s) | B-ROLL | [~20–25 words] |
| ... | ... | ... |

**Full Script (unbroken):**
[Complete narration as one flowing paragraph]

---

${languageRules}`;

  const toolSchema = {
    type: "function",
    function: {
      name: "return_ugc_v2_scripts",
      description: "Return 3 continuous UGC script variations with A-ROLL/B-ROLL segments",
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
                globalScript: {
                  type: "string",
                  description: arabic
                    ? `The FULL continuous narration for the entire ${videoLength}s in ${effectiveDialect || effectiveLanguage} Arabic script. ZERO Latin chars. ${lo}–${hi} words. No labels or timecodes.`
                    : `The FULL continuous narration for the entire ${videoLength}s. ${lo}–${hi} words. No labels, no timecodes, no stage directions — pure spoken text only.`,
                },
                hook: { type: "string", description: "Opening 1-2 sentences — the ONLY hook in the entire script" },
                sellingPoints: { type: "array", items: { type: "string" } },
                cta: { type: "string", description: "Closing call-to-action line (last sentence of globalScript)" },
                segments: {
                  type: "array",
                  description: `Exactly ${numSegments} segments sliced from globalScript. Alternating A-ROLL then B-ROLL.`,
                  items: {
                    type: "object",
                    properties: {
                      segmentIndex: { type: "number", description: "0-based index (0, 1, 2...)" },
                      startTime: { type: "number", description: "Start in seconds (0, 10, 20...)" },
                      endTime: { type: "number", description: "End in seconds (10, 20, 30...)" },
                      type: { type: "string", enum: ["A_ROLL", "B_ROLL"], description: "Even index = A_ROLL, odd index = B_ROLL" },
                      scriptPart: {
                        type: "string",
                        description: "Exact slice of globalScript for this 10s segment. ~20-25 words. MUST be a verbatim portion of globalScript — no rewriting.",
                      },
                      mood: { type: "string", description: "Emotional tone for this segment (excited, empathetic, confident, revealing, etc.)" },
                      bRollAction: {
                        type: "string",
                        description: "B-ROLL only: brief description of what the camera shows (e.g. 'close-up of product texture', 'hands applying serum'). Leave empty for A-ROLL.",
                      },
                    },
                    required: ["segmentIndex", "startTime", "endTime", "type", "scriptPart", "mood", "bRollAction"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["title", "tone", "globalScript", "hook", "sellingPoints", "cta", "segments"],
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
      if (s.globalScript) s.globalScript = stripDiacritics(s.globalScript);
      if (s.title) s.title = stripDiacritics(s.title);
      if (s.hook) s.hook = stripDiacritics(s.hook);
      if (s.cta) s.cta = stripDiacritics(s.cta);
      if (Array.isArray(s.segments)) {
        for (const seg of s.segments) {
          if (seg.scriptPart) seg.scriptPart = stripDiacritics(seg.scriptPart);
        }
      }
    }
    if (!isArabicText(parsed.scripts[0]?.globalScript || "")) {
      console.warn("[LANG WARNING] Arabic requested but response was not primarily Arabic script.");
    }
  }

  return parsed.scripts;
}

/* ═══════════════════════════════════════════════════════════
   PRODUCT HELPERS — Category, size, environment
═══════════════════════════════════════════════════════════ */

/** Detect if a product is "small" (holdable) or "large" (environment-placed) */
function detectProductSize(productName: string, description: string): "small" | "large" {
  const text = `${productName} ${description}`.toLowerCase();
  const large = /\b(tv|television|monitor|display|sofa|couch|armchair|chair|furniture|desk|table|bed|wardrobe|closet|bike|bicycle|motorcycle|scooter|car|washing machine|dryer|dishwasher|fridge|refrigerator|oven|microwave|treadmill|laptop|computer|pc|printer|blender|mixer|coffee machine|vacuum|air purifier|fan|heater|air conditioner)\b/;
  return large.test(text) ? "large" : "small";
}

/** Detect product category for Nano Banana image prompt */
function detectProductCategory(productName: string, description: string): string {
  const text = `${productName} ${description}`.toLowerCase();
  if (/skincare|cream|serum|moisturizer|lotion|sunscreen|toner|essence|cleanser|face wash|mask|eye cream/.test(text)) return "skincare";
  if (/makeup|lipstick|foundation|concealer|mascara|eyeliner|blush|highlighter|powder|eyeshadow/.test(text)) return "makeup";
  if (/perfume|fragrance|cologne|deodorant/.test(text)) return "fragrance";
  if (/supplement|vitamin|protein|collagen|capsule|pill|powder|health/.test(text)) return "supplement";
  if (/phone|smartphone|tablet|earphone|headphone|earbud|smartwatch|charger|cable|power bank/.test(text)) return "tech_small";
  if (/laptop|computer|monitor|tv|television/.test(text)) return "tech_large";
  if (/clothing|shirt|dress|pants|jeans|jacket|coat|hoodie|sweater|shoes|sneakers|boots|bag|handbag|watch/.test(text)) return "fashion";
  if (/food|snack|drink|beverage|coffee|tea|juice|chocolate|candy|cookie/.test(text)) return "food";
  if (/kitchen|cookware|pan|pot|knife|blender|coffee machine|toaster/.test(text)) return "kitchen";
  if (/fitness|gym|workout|yoga|sports|equipment/.test(text)) return "fitness";
  if (/furniture|sofa|chair|desk|table|bed/.test(text)) return "furniture";
  if (/baby|kids|children|toy/.test(text)) return "baby";
  if (/pet|dog|cat|animal/.test(text)) return "pet";
  return "general";
}

/** Return a realistic environment/setting for the product */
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

/* ═══════════════════════════════════════════════════════════
   HEYGEN — Country accent mapping
═══════════════════════════════════════════════════════════ */

const COUNTRY_ACCENT: Record<string, string> = {
  morocco: "Arabic (Morocco)",
  algeria: "Arabic (Algeria)",
  tunisia: "Arabic (Tunisia)",
  egypt: "Arabic (Egypt)",
  "saudi arabia": "Arabic (Saudi Arabia)",
  uae: "Arabic (UAE)",
  "united arab emirates": "Arabic (UAE)",
  qatar: "Arabic (Qatar)",
  kuwait: "Arabic (Kuwait)",
  jordan: "Arabic (Jordan)",
  lebanon: "Arabic (Lebanon)",
  syria: "Arabic (Syria)",
  palestine: "Arabic (Palestine)",
  iraq: "Arabic (Iraq)",
  "united states": "English (US)",
  "united kingdom": "English (UK)",
  canada: "English (US)",
  australia: "English (Australian)",
  india: "English (Indian)",
  nigeria: "English (US)",
  france: "French (France)",
  belgium: "French (France)",
  spain: "Spanish (Spain)",
  mexico: "Spanish (Mexico)",
  colombia: "Spanish (Mexico)",
  argentina: "Spanish (Mexico)",
  brazil: "Portuguese (Brazil)",
  portugal: "Portuguese (Brazil)",
  germany: "German (Germany)",
  austria: "German (Germany)",
  turkey: "Turkish (Turkey)",
  italy: "Italian (Italy)",
  netherlands: "Dutch (Netherlands)",
  russia: "Russian (Russia)",
  japan: "Japanese (Japan)",
  "south korea": "Korean (Korea)",
  indonesia: "Indonesian (Indonesia)",
  poland: "Polish (Poland)",
  greece: "Greek (Greece)",
};

function resolveAccent(targetCountry?: string): string {
  const country = (targetCountry || "").trim().toLowerCase();
  return COUNTRY_ACCENT[country] || "Auto";
}

const DIALECT_DIRECTIVES: Record<string, string> = {
  "Moroccan Darija": "Speak ONLY in Moroccan Darija (الدارجة المغربية). Use Moroccan words: دابا, بزاف, مزيان, واخا, شنو, غادي. Sound like a native Moroccan from Casablanca.",
  "Egyptian Arabic": "Speak ONLY in Egyptian Arabic (مصري). Use: دلوقتي, كده, خالص, اوي. Sound like a native Egyptian from Cairo.",
  "Saudi Arabic": "Speak ONLY in Saudi Arabic (سعودي). Use Saudi vocabulary and pronunciation. Sound like a native Saudi.",
  "Gulf Arabic": "Speak ONLY in Gulf/Khaliji Arabic. Native Gulf pronunciation and vocabulary.",
  "Levantine Arabic": "Speak ONLY in Levantine Arabic (شامي). Use: هلق, كتير, منيح.",
  "Algerian Arabic": "Speak ONLY in Algerian Arabic (الدارجة الجزائرية). Sound Algerian.",
  "Tunisian Arabic": "Speak ONLY in Tunisian Arabic (تونسي). Use: توا, برشا, باهي.",
};

/* ═══════════════════════════════════════════════════════════
   STEP 1 — Product Image (Nano Banana 2)
═══════════════════════════════════════════════════════════ */

const COUNTRY_ETHNICITY_V2: Record<string, { ethnicity: string; clothing: string }> = {
  "Moroccan Darija": { ethnicity: "Moroccan North African, olive/tan skin, dark brown eyes, dark hair", clothing: "modern casual clothing typical of young Moroccans" },
  "Egyptian Arabic": { ethnicity: "Egyptian, light brown/olive skin, dark eyes, dark hair", clothing: "modern casual clothing typical of young Egyptians" },
  "Saudi Arabic": { ethnicity: "Saudi Arabian, light brown skin, dark eyes, dark hair, Arabian facial features", clothing: "modern casual clothing typical of young Saudis" },
  "Gulf Arabic": { ethnicity: "Gulf Arab/Khaliji, light brown skin, dark eyes, dark hair", clothing: "modern casual clothing typical of young Gulf Arabs" },
  "Levantine Arabic": { ethnicity: "Levantine Arab, fair to olive skin, dark eyes, dark hair", clothing: "modern casual clothing typical of young Levantines" },
  "Algerian Arabic": { ethnicity: "Algerian North African, olive/tan skin, dark eyes, dark hair", clothing: "modern casual clothing typical of young Algerians" },
  "Tunisian Arabic": { ethnicity: "Tunisian North African, olive/tan skin, dark eyes, dark hair", clothing: "modern casual clothing typical of young Tunisians" },
  "American English": { ethnicity: "American, diverse appearance", clothing: "modern casual clothing" },
  "British English": { ethnicity: "British, fair skin", clothing: "modern casual clothing" },
  "Metropolitan French": { ethnicity: "French European, fair skin", clothing: "modern casual stylish clothing" },
  "Castilian Spanish": { ethnicity: "Spanish European, fair/olive skin, dark hair", clothing: "modern casual clothing" },
  "Mexican Spanish": { ethnicity: "Mexican, brown/tan skin, dark hair, Latin American features", clothing: "modern casual clothing" },
  "Brazilian Portuguese": { ethnicity: "Brazilian, diverse tan appearance", clothing: "modern casual clothing" },
  "Standard German": { ethnicity: "German, fair skin, light features", clothing: "modern casual clothing" },
  "Turkish": { ethnicity: "Turkish, olive skin, dark hair, dark eyes", clothing: "modern casual clothing" },
};

/**
 * Step 1: Generate a realistic product image via Nano Banana 2.
 * - For SMALL products (bottles, phones, etc.): avatar holds the product naturally.
 * - For LARGE products (furniture, appliances): product placed in a realistic environment,
 *   avatar stands/sits beside it presenting it.
 * The generated image is used as the main reference asset for HeyGen.
 */
async function generateProductImage(args: {
  projectId: string;
  productName: string;
  description: string;
  presenterGender: string;
  ageRange: string;
  dialect?: string;
  targetCountry: string;
  videoType: string;
  aspectRatio: string;
  productImageUrl: string | null;
  sb: any;
  kieApiKey: string;
}): Promise<string | null> {
  const MAX_RETRIES = 3;
  const POLLS = 24;
  const POLL_INTERVAL_MS = 5_000;

  const productSize = detectProductSize(args.productName, args.description);
  const environment = getProductEnvironment(args.productName, args.description);
  const genderLabel = (args.presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
  const orient = args.aspectRatio === "16:9" ? "landscape 16:9" : "portrait 9:16";
  const kieAspectRatio = args.aspectRatio === "16:9" ? "16:9" : "9:16";
  const appearance = COUNTRY_ETHNICITY_V2[args.dialect || ""] || {
    ethnicity: `native person from ${args.targetCountry}`,
    clothing: "modern casual clothing",
  };

  let prompt: string;

  if (productSize === "small") {
    // Avatar holds the product — classic UGC selfie-style
    prompt = [
      `Photorealistic ${orient} UGC-style photo of a ${genderLabel} from ${args.targetCountry}.`,
      `Appearance: ${appearance.ethnicity}, age ${args.ageRange}, wearing ${appearance.clothing}.`,
      `The ${genderLabel} is holding "${args.productName}" naturally in front of the camera at chest height, with a genuine excited expression.`,
      `The product "${args.productName}" (${args.description.substring(0, 120)}) must be CLEARLY VISIBLE — exact shape, color, packaging, label, and branding are preserved perfectly.`,
      `Setting: ${environment}.`,
      `Shot: medium waist-up selfie angle, slightly below eye level. Natural warm lighting, no harsh shadows.`,
      `HAND REALISM: use reference-quality human hand anatomy — correct number of fingers, natural knuckle definition, realistic skin folds and nail detail. Prioritize hand realism over stylization. No melted, fused, or deformed fingers.`,
      `Style: authentic UGC creator photo — real-feeling, NOT a professional studio shot.`,
      `CRITICAL: Do NOT alter the product design, colors, or proportions. Product must look exactly as it is.`,
      `CRITICAL: Avatar must look authentically like a native from ${args.targetCountry}.`,
      `No text overlays, no watermarks, no borders.`,
    ].join(" ");
  } else {
    // Large product placed in environment — avatar presents beside it
    prompt = [
      `Photorealistic ${orient} photo showcasing "${args.productName}" in ${environment}.`,
      `The product "${args.productName}" (${args.description.substring(0, 120)}) is placed prominently in the scene — its exact design, colors, proportions, and branding are perfectly preserved.`,
      `A ${genderLabel} from ${args.targetCountry} (${appearance.ethnicity}, age ${args.ageRange}, wearing ${appearance.clothing}) stands or sits naturally beside the product, gesturing toward it with a warm genuine smile. HAND REALISM: reference-quality human hand anatomy — correct fingers, natural knuckle definition, no deformed or fused fingers.`,
      `The product takes up at least 40% of the frame and is the clear focal point.`,
      `The avatar is positioned to the side, making eye contact with the camera while presenting the product.`,
      `Lighting: cinematic natural lighting appropriate for the setting — realistic shadows and reflections.`,
      `Style: premium lifestyle/UGC photo — like a real person showcasing a product in their home.`,
      `CRITICAL: Do NOT alter the product design or proportions in any way.`,
      `No text overlays, no watermarks.`,
    ].join(" ");
  }

  const createBody: any = {
    model: "nano-banana-2",
    input: {
      prompt,
      aspect_ratio: kieAspectRatio,
      resolution: "1K",
      output_format: "png",
    },
  };

  // Pass user's product image as reference if available
  if (args.productImageUrl) {
    createBody.input.image_input = [args.productImageUrl];
  }

  let currentTaskId: string | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    console.log(`[UGC-V2-ProductImg] Attempt ${attempt}/${MAX_RETRIES} (size=${productSize})`);
    try {
      if (!currentTaskId) {
        const createResp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
          method: "POST",
          headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify(createBody),
        });
        if (!createResp.ok) {
          const errText = await createResp.text();
          throw new Error(`Nano Banana createTask failed [${createResp.status}]: ${errText.substring(0, 200)}`);
        }
        const createData = await createResp.json();
        currentTaskId = createData?.data?.taskId;
        if (!currentTaskId) throw new Error("No taskId returned from Nano Banana");
        console.log(`[UGC-V2-ProductImg] Task created: ${currentTaskId}, polling...`);
      }

      for (let i = 0; i < POLLS; i++) {
        await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
        try {
          const pollResp = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${currentTaskId}`, {
            headers: { Authorization: `Bearer ${args.kieApiKey}` },
          });
          if (!pollResp.ok) continue;
          const pollData = await pollResp.json();
          const state = pollData?.data?.state || pollData?.data?.status;

          if (["waiting", "processing", "running", "queued"].includes(state)) {
            if (i % 6 === 0) console.log(`[UGC-V2-ProductImg] ${state}, poll ${i + 1}/${POLLS}`);
            continue;
          }
          if (["fail", "failed", "error"].includes(state)) {
            console.warn(`[UGC-V2-ProductImg] Failed: ${pollData?.data?.errorMsg || "unknown"}`);
            currentTaskId = null;
            break;
          }
          if (state === "success" || state === "completed") {
            let imageUrl: string | null = null;
            const rjStr = pollData?.data?.resultJson;
            if (rjStr) {
              try {
                const rj = typeof rjStr === "string" ? JSON.parse(rjStr) : rjStr;
                imageUrl = rj?.resultUrls?.[0] || rj?.url || null;
              } catch (_) { /* ignore */ }
            }
            if (!imageUrl) imageUrl = pollData?.data?.resultUrl || pollData?.data?.imageUrl || pollData?.data?.url || null;

            if (imageUrl) {
              const imgResp = await fetch(imageUrl);
              if (imgResp.ok) {
                const bytes = new Uint8Array(await imgResp.arrayBuffer());
                const storagePath = `video-ads/${args.projectId}/ugc-v2-product.png`;
                await args.sb.storage.from("landing-images").upload(storagePath, bytes, { contentType: "image/png", upsert: true });
                const { data: urlData } = args.sb.storage.from("landing-images").getPublicUrl(storagePath);
                await args.sb.from("generation_costs").insert({
                  project_id: args.projectId, model: "nano-banana-2",
                  call_type: "kie_nano_banana_product_image", block_index: 0, cost_usd: 0.04,
                });
                console.log(`[UGC-V2-ProductImg] Stored ✅: ${urlData.publicUrl}`);
                return urlData.publicUrl as string;
              }
            }
            currentTaskId = null;
            break;
          }
        } catch (pollErr) {
          console.warn(`[UGC-V2-ProductImg] Poll error:`, pollErr);
        }
      }
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3_000));
    } catch (err) {
      console.warn(`[UGC-V2-ProductImg] Error attempt ${attempt}:`, err);
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3_000));
    }
  }

  console.warn("[UGC-V2-ProductImg] All attempts failed — will use original product image as fallback");
  return null;
}

/* ═══════════════════════════════════════════════════════════
   HEYGEN — Image asset upload helpers
═══════════════════════════════════════════════════════════ */

function detectMimeType(url: string, headerValue?: string | null) {
  const headerMime = headerValue?.split(";")[0]?.trim().toLowerCase();
  if (headerMime && ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"].includes(headerMime)) {
    return headerMime === "image/jpg" ? "image/jpeg" : headerMime;
  }
  const lowerUrl = url.toLowerCase();
  if (lowerUrl.endsWith(".png")) return "image/png";
  if (lowerUrl.endsWith(".jpg") || lowerUrl.endsWith(".jpeg")) return "image/jpeg";
  if (lowerUrl.endsWith(".webp")) return "image/webp";
  if (lowerUrl.endsWith(".gif")) return "image/gif";
  return "image/png";
}

function sniffImageMimeType(bytes: Uint8Array, fallback: string) {
  if (bytes.length >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) return "image/webp";
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  }
  return fallback;
}

async function normalizeHeyGenUpload(url: string, response: Response) {
  const rawBytes = new Uint8Array(await response.arrayBuffer());
  const detectedMime = sniffImageMimeType(rawBytes, detectMimeType(url, response.headers.get("content-type")));

  if (detectedMime === "image/png" || detectedMime === "image/jpeg") {
    return { bytes: rawBytes, contentType: detectedMime };
  }

  // Try imagescript for WebP/GIF conversion
  try {
    const imagescript = await import("https://deno.land/x/imagescript@1.3.0/mod.ts");
    const decoded = await imagescript.Image.decode(rawBytes);
    const encodedPng = await decoded.encode();
    return { bytes: new Uint8Array(encodedPng), contentType: "image/png" };
  } catch (_) { /* fall through */ }

  // Last resort: send raw bytes as image/png
  return { bytes: rawBytes, contentType: "image/png" };
}

async function uploadHeyGenAssetFromUrl(url: string, apiKey: string, label: string): Promise<string> {
  console.log(`[UGC-V2-HeyGen] Uploading asset "${label}": ${url.substring(0, 100)}`);
  const sourceResp = await fetch(url, { headers: { Accept: "image/png,image/jpeg,image/webp,image/*,*/*;q=0.8" } });
  if (!sourceResp.ok) throw new Error(`Could not fetch ${label} [${sourceResp.status}]`);

  const normalized = await normalizeHeyGenUpload(url, sourceResp);

  const uploadResp = await fetch("https://upload.heygen.com/v1/asset", {
    method: "POST",
    headers: { "X-API-KEY": apiKey, "Content-Type": normalized.contentType, Accept: "application/json" },
    body: normalized.bytes,
  });

  const uploadText = await uploadResp.text();
  let uploadData: any;
  try { uploadData = JSON.parse(uploadText); } catch { throw new Error(`HeyGen asset upload returned non-JSON for ${label}`); }

  const assetId = uploadData?.data?.id;
  if (!uploadResp.ok || !assetId) {
    throw new Error(`HeyGen asset upload failed for ${label} [${uploadResp.status}]: ${uploadData?.message || "unknown"}`);
  }
  console.log(`[UGC-V2-HeyGen] Asset uploaded: ${label} → ${assetId}`);
  return assetId as string;
}

/* ═══════════════════════════════════════════════════════════
   HEYGEN — Prompt builder
═══════════════════════════════════════════════════════════ */

function buildUgcV2HeyGenPrompt(args: {
  productName: string;
  description: string;
  narration: string;
  language: string;
  dialect?: string;
  targetCountry: string;
  presenterGender: string;
  ageRange: string;
  videoLength: number;
  videoSize: string;
  videoType: string;
  showCaptions: boolean;
  accent: string;
  hasGeneratedImage: boolean;
}) {
  const { productName, description, narration, language, dialect, targetCountry, presenterGender, ageRange, videoLength, videoSize, videoType, showCaptions, accent, hasGeneratedImage } = args;
  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const langLabel = dialect || language;
  const dialectNote = DIALECT_DIRECTIVES[dialect || ""] || `Speak in ${langLabel}. Use native accent, vocabulary, and intonation.`;
  const orientLabel = videoSize === "16:9" ? "LANDSCAPE (16:9 horizontal)" : "PORTRAIT (9:16 vertical)";
  const vtCtx = VIDEO_TYPE_CONTEXT[videoType] || VIDEO_TYPE_CONTEXT.ugc;
  const productSize = detectProductSize(productName, description);
  const environment = getProductEnvironment(productName, description);

  // Scene flow timing based on video length
  const hookEnd = Math.min(3, Math.round(videoLength * 0.08));
  const problemEnd = Math.min(8, Math.round(videoLength * 0.22));
  const solutionEnd = Math.round(videoLength * 0.55);
  const showcaseEnd = Math.round(videoLength * 0.88);

  // Avatar interaction based on product size
  const avatarProductInteraction = productSize === "small"
    ? `The avatar HOLDS "${productName}" naturally — picking it up, turning it, showing it to the camera. The product is always clearly visible when referenced.`
    : `The avatar STANDS or SITS beside "${productName}" which is placed in ${environment}. The avatar points to it, gestures toward it, and clearly presents its features without physically holding it.`;

  return `You are an expert AI video production system. Create a high-quality ${videoLength}-second UGC-style product advertisement video.

═══════════════════════════════════
VOICE & LANGUAGE (CRITICAL)
═══════════════════════════════════
- ACCENT: ${accent} — voice must sound authentically local to ${targetCountry}
- SPEED: 1.2x (20% faster than default — this is mandatory)
- LANGUAGE: ${dialectNote}
- Delivery: natural, conversational, energetic — like a real person genuinely excited to share a discovery

═══════════════════════════════════
PRODUCT (CRITICAL — NEVER ALTER)
═══════════════════════════════════
- Product name: "${productName}"
- Description: ${description}
- The product shown in the video MUST EXACTLY match the reference image provided in assets.
- PRESERVE: exact shape, colors, proportions, packaging, label, branding — NO modifications.
- NEVER substitute, replace, or distort the product in any way.
- Every time the product appears on screen, it must be instantly recognizable as the same product.

═══════════════════════════════════
SCRIPT (speak these exact words)
═══════════════════════════════════
"${narration}"

═══════════════════════════════════
PRESENTER
═══════════════════════════════════
- Gender: ${genderLabel}, age ${ageRange}, from ${targetCountry}
- Appearance: authentic, natural, relatable — NOT model-perfect or overly styled
- Eye contact: maintain direct eye contact with the camera at all times
- Expressions: genuine, warm, enthusiastic — real human micro-expressions throughout
- Gestures: natural hand gestures synchronized with speech. HAND REALISM: use reference-quality human hand anatomy — correct number of fingers, natural knuckle definition, realistic skin folds and nail detail. Prioritize hand realism over stylization. No melted, fused, or deformed fingers.

═══════════════════════════════════
AVATAR & PRODUCT POSITIONING
═══════════════════════════════════
${avatarProductInteraction}
- ${productSize === "small" ? `When the avatar picks up the product, both the face AND the product must be visible in frame simultaneously.` : `The product occupies a prominent portion of the background/foreground while the avatar presents it from the side.`}
- Setting: ${environment}

═══════════════════════════════════
VIDEO FORMAT
═══════════════════════════════════
- Orientation: ${orientLabel} — ENTIRE video must remain in this orientation
- Type: ${vtCtx.description}
- Style: ${vtCtx.presenterBehavior}
${hasGeneratedImage ? `- OPENING FRAME: Use the reference image provided in assets as the opening visual — the presenter and product in that exact pose and setting.` : ""}

═══════════════════════════════════
SCENE FLOW (follow this structure)
═══════════════════════════════════
[0s–${hookEnd}s] HOOK (A-ROLL)
- Attention-grabbing opening — strong emotion or surprising statement
- Presenter looks directly at camera with high energy
- Product may appear briefly to tease

[${hookEnd}s–${problemEnd}s] PROBLEM (A-ROLL)
- Relatable everyday situation or pain point the viewer recognizes
- Avatar expresses empathy — nodding, knowing smile, leaning in

[${problemEnd}s–${solutionEnd}s] SOLUTION (A-ROLL + B-ROLL)
- Introduce "${productName}" as the answer
- A-ROLL: avatar excitedly reveals/presents the product while speaking
- B-ROLL (2–4s): avatar ${productSize === "small" ? `picks up and holds "${productName}" showing it to camera — lips still moving in sync` : `gestures toward or touches "${productName}" in the environment — face partially visible, lips synced`}
- Lip sync continues uninterrupted through every B-roll frame

[${solutionEnd}s–${showcaseEnd}s] SHOWCASE (A-ROLL + B-ROLL mix)
- Demonstrate key features and benefits
- A-ROLL: avatar explains each benefit with matching gestures and eye contact
- B-ROLL (2–4s each): avatar ACTIVELY USING the product — ${productSize === "small" ? `applying it, opening it, turning it in their hands, demonstrating the texture or mechanism` : `operating, pointing to, or showcasing different features of the product in the environment`}
- In every B-roll: avatar's face is visible, mouth is moving in sync with the narration
- Energy and enthusiasm maintained throughout

[${showcaseEnd}s–${videoLength}s] ENDING / CTA (A-ROLL)
- Soft but confident call-to-action
- Avatar smiles warmly, makes final eye contact
- Feels like a genuine recommendation from a friend

═══════════════════════════════════
A-ROLL / B-ROLL RULES (CRITICAL)
═══════════════════════════════════
- A-ROLL (majority of video): avatar talking DIRECTLY to camera — face clearly visible, strong eye contact
- B-ROLL (CRITICAL): the avatar is ALWAYS present and ACTIVELY USING the product:
  * The avatar's mouth continues moving throughout ALL B-roll — lip sync never stops
  * ${productSize === "small"
      ? `Avatar applies, uses, opens, pours, sprays, tastes, tries on, or demonstrates the product with their hands — realistic and natural interaction`
      : `Avatar operates, touches, points to, opens, or interacts with "${productName}" in its environment — natural presenter behavior`
    }
  * Both the avatar's face AND the product must remain visible in every B-roll frame
  * Camera may push closer to the product or tilt to feature it — but NEVER cut the avatar out completely
  * B-roll feels like a natural continuation of the same take — NOT a product-only cutaway
- Duration: B-roll cuts 2–4 seconds each — never longer
- Transitions: smooth, natural — no hard cuts or jarring jumps
- The video must feel like ONE continuous natural clip from a single recording session

═══════════════════════════════════
CAMERA & CINEMATIC QUALITY
═══════════════════════════════════
- ${videoSize === "16:9" ? "Wide framing, presenter slightly off-center, environment visible" : "Medium waist-up shot, presenter centered"}
- Camera movement: ${vtCtx.scriptStyle?.includes("ASMR") || videoType === "asmr" ? "very stable, slow deliberate movements" : "slight natural handheld movement — authentic UGC feel"}
- Lighting: cinematic natural lighting — warm, realistic, no harsh shadows
- Facial expressions: continuous micro-expressions — blinking, breathing, subtle head movements
- NO robotic behavior, NO repetitive loops, NO glitches or distortions

═══════════════════════════════════
LIP SYNC (TOP PRIORITY — CRITICAL)
═══════════════════════════════════
- LIP SYNC MUST BE PERFECT across the ENTIRE video — every syllable, every word
- The avatar's mouth movements must precisely match the audio at ALL times — including during B-roll
- NEVER let the mouth freeze, loop, or fall out of sync — not even for a single second
- Voiceover and lip movement must be frame-accurate: consonants, vowels, and pauses all visually matched
- During B-roll: the avatar's face remains partially or fully visible and their lips keep moving in sync
- The speech audio drives the mouth animation — treat this as the #1 quality constraint

═══════════════════════════════════
QUALITY REQUIREMENTS (NON-NEGOTIABLE)
═══════════════════════════════════
- Every single frame must contain REAL continuous motion — NO static images, NO frozen frames, NO still photos
- NO ken-burns effect on still images — all footage must be real video motion
- Speaking pace: continuous and flowing — only brief natural pauses at punctuation
- The entire script must fit within ${videoLength} seconds at normal conversational pace
- ZERO dead air — avatar is always speaking or naturally transitioning
- NO robotic or repetitive movements — each gesture and expression must feel spontaneous and real

═══════════════════════════════════
FINAL OUTPUT RULES
═══════════════════════════════════
- ${showCaptions ? "Captions: dynamic word-by-word subtitles at the bottom, bold white text, semi-transparent dark background, perfectly synced with speech." : "NO captions, NO subtitles."}
- NO text overlays, NO watermarks, NO logos
- NO background music — presenter's voice only
- Cultural context: environment, style, and vibe must feel authentic to ${targetCountry}`;
}

/* ═══════════════════════════════════════════════════════════
   HEYGEN — Video dispatch
═══════════════════════════════════════════════════════════ */

async function dispatchHeyGenVideoAgent(args: {
  projectId: string;
  generatedImageUrl: string | null;   // Nano Banana generated image (primary reference)
  productImageUrl: string | null;      // Original user product image (secondary reference)
  prompt: string;
  heygenApiKey: string;
  supabaseUrl: string;
  videoLength: number;
  videoSize: string;
}): Promise<string> {
  const MAX_RETRIES = 3;
  const files: Array<{ asset_id: string }> = [];

  // Upload assets — generated image first (primary), then original product image (secondary)
  const imagesToUpload: Array<{ url: string; label: string }> = [];
  if (args.generatedImageUrl) imagesToUpload.push({ url: args.generatedImageUrl, label: "generated_product_image" });
  if (args.productImageUrl && args.productImageUrl !== args.generatedImageUrl) {
    imagesToUpload.push({ url: args.productImageUrl, label: "original_product_image" });
  }

  for (const img of imagesToUpload) {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const assetId = await uploadHeyGenAssetFromUrl(img.url, args.heygenApiKey, img.label);
        files.push({ asset_id: assetId });
        break;
      } catch (err) {
        console.warn(`[UGC-V2-HeyGen] Asset upload "${img.label}" failed (attempt ${attempt}/${MAX_RETRIES}):`, err);
        if (attempt >= MAX_RETRIES) {
          console.warn(`[UGC-V2-HeyGen] Skipping asset "${img.label}"`);
        } else {
          await new Promise(r => setTimeout(r, attempt * 3000));
        }
      }
    }
  }

  const callbackUrl = `${args.supabaseUrl}/functions/v1/heygen-webhook`;
  const heygenOrientation = args.videoSize === "16:9" ? "landscape" : args.videoSize === "1:1" ? "square" : "portrait";
  const payload = {
    prompt: args.prompt,
    files: files.length > 0 ? files : undefined,
    callback_id: args.projectId,
    callback_url: callbackUrl,
    config: {
      duration_sec: args.videoLength,
      orientation: heygenOrientation,
    },
  };

  console.log(`[UGC-V2-HeyGen] Dispatching video agent. Prompt: ${args.prompt.length} chars, Assets: ${files.length}`);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const resp = await fetch("https://api.heygen.com/v1/video_agent/generate", {
        method: "POST",
        headers: { "X-API-KEY": args.heygenApiKey, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const respText = await resp.text();
      console.log(`[UGC-V2-HeyGen] Response [${resp.status}] attempt ${attempt}: ${respText.substring(0, 400)}`);

      let respData: any;
      try { respData = JSON.parse(respText); } catch { throw new Error(`HeyGen returned non-JSON [${resp.status}]`); }

      if (!resp.ok || respData.error) {
        throw new Error(`HeyGen API error [${resp.status}]: ${respData?.error?.message || respData?.error || respData?.message || "unknown"}`);
      }

      const videoId = respData.data?.video_id;
      if (!videoId) throw new Error("HeyGen did not return a video_id");

      console.log(`[UGC-V2-HeyGen] Dispatched successfully: video_id=${videoId} ✅`);
      return videoId as string;
    } catch (err) {
      console.warn(`[UGC-V2-HeyGen] Dispatch failed (attempt ${attempt}/${MAX_RETRIES}):`, err);
      if (attempt >= MAX_RETRIES) throw new Error(`HeyGen Video Agent failed after ${MAX_RETRIES} attempts: ${err instanceof Error ? err.message : String(err)}`);
      await new Promise(r => setTimeout(r, attempt * 5000));
    }
  }

  throw new Error("HeyGen dispatch failed"); // unreachable but satisfies TS
}


/* ═══════════════════════════════════════════════════════════
   EDGE FUNCTION ENTRY POINT
═══════════════════════════════════════════════════════════ */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let projectId: string | null = null;
  let heygenDispatched = false;

  try {
    const body = await req.json().catch(() => ({}));

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY") || "";
    const HEYGEN_API_KEY = Deno.env.get("HEYGEN_API_KEY");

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
       VIDEO GENERATION PIPELINE (two-step)
       Step 1: product_image — Nano Banana 2 image generation
       Step 2: heygen_video  — HeyGen Video Agent
    ───────────────────────────────────────────────────── */
    projectId = body.projectId;
    if (!projectId) return json({ error: "Missing projectId or unknown action" }, 400);

    if (!HEYGEN_API_KEY) throw new Error("HEYGEN_API_KEY not configured");

    const { data: project, error: projErr } = await sb
      .from("projects")
      .select("id, user_id, name, description, target_country, language, image_url, text_content, updated_at")
      .eq("id", projectId)
      .single();

    if (projErr || !project) throw new Error("Project not found");

    const textContent = (project.text_content || {}) as any;
    const intakeInputs = textContent.intake_inputs || {};
    const ugcPipeline = textContent.ugc_v2_pipeline || {};

    const fireStep = (step: string) => {
      console.log(`[UGC-V2-Pipeline] Chaining to step: ${step}`);
      fetch(`${SUPABASE_URL}/functions/v1/generate-ugc-v2-ad`, {
        method: "POST",
        headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, step }),
      }).catch(err => console.error(`[UGC-V2-Pipeline] Chain ${step} error:`, err));
    };

    const currentStep = body.step || "product_image";

    /* ══ STEP 1: PRODUCT IMAGE (Nano Banana 2) ════════════════ */
    if (currentStep === "product_image") {
      // Read params from body
      const productName = body.productName || project.name;
      const description = body.productDescription || body.description || project.description || "";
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

      // Persist intake inputs for step 2
      const updatedTextContent = {
        ...textContent,
        intake_inputs: {
          ...intakeInputs,
          productName, description, targetCountry,
          dialect: resolved.dialect, language: resolved.language,
          videoType, videoSize, videoLength, presenterGender, ageRange,
          showCaptions, selectedScript: script, productImageUrl,
        },
        ugc_v2_pipeline: { ...ugcPipeline, step_state: { product_image: { status: "running" } } },
      };
      await sb.from("projects").update({ text_content: updatedTextContent, updated_at: new Date().toISOString() }).eq("id", projectId);

      console.log(`[UGC-V2-Pipeline] Step 1/2 (ProductImg): ${productName}, size=${detectProductSize(productName, description)}, ${videoLength}s`);

      // Generate product image with Nano Banana 2
      const generatedImageUrl = KIE_API_KEY
        ? await generateProductImage({
            projectId, productName, description, presenterGender, ageRange,
            dialect: resolved.dialect, targetCountry, videoType,
            aspectRatio: videoSize, productImageUrl, sb, kieApiKey: KIE_API_KEY,
          })
        : null;

      // Fallback: use original product image if generation fails
      const finalImageUrl = generatedImageUrl || productImageUrl;

      await sb.from("projects").update({
        text_content: {
          ...updatedTextContent,
          ugc_v2_pipeline: {
            ...ugcPipeline,
            generatedImageUrl,
            productImageUrl,
            finalImageUrl,
            step_state: { product_image: { status: "completed", usedGenerated: !!generatedImageUrl } },
          },
        },
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V2-Pipeline] Step 1/2 (ProductImg): Done ✅ — ${generatedImageUrl ? "generated" : "using original product image"}`);
      fireStep("heygen_video");
      return json({ success: true, step: "product_image", projectId, generatedImageUrl });
    }

    /* ══ STEP 2: HEYGEN VIDEO AGENT ══════════════════════════ */
    if (currentStep === "heygen_video") {
      // Re-read fresh state from DB (step 1 has updated it)
      const { data: fresh } = await sb.from("projects").select("text_content").eq("id", projectId).single();
      const freshText = (fresh?.text_content || {}) as any;
      const freshIntake = freshText.intake_inputs || {};
      const freshPipeline = freshText.ugc_v2_pipeline || {};

      const productName = freshIntake.productName || project.name;
      const description = freshIntake.description || project.description || "";
      const targetCountry = freshIntake.targetCountry || project.target_country;
      const videoType = freshIntake.videoType || "ugc";
      const videoSize = freshIntake.videoSize || "9:16";
      const videoLength = Number(freshIntake.videoLength || 30);
      const presenterGender = freshIntake.presenterGender || "female";
      const ageRange = freshIntake.ageRange || "25-35";
      const showCaptions = freshIntake.showCaptions !== false;
      const script = freshIntake.selectedScript;
      const narration = script?.globalScript || script?.narration || "";
      const resolved = { language: freshIntake.language, dialect: freshIntake.dialect };
      const accent = resolveAccent(targetCountry);

      // Image references: generated image (primary) + original product image (secondary)
      const generatedImageUrl: string | null = freshPipeline.generatedImageUrl || null;
      const productImageUrl: string | null = freshPipeline.productImageUrl || freshIntake.productImageUrl || project.image_url || null;

      if (!narration) throw new Error("No script narration found in project — select a script before generating");

      console.log(`[UGC-V2-Pipeline] Step 2/2 (HeyGen): ${videoLength}s ${videoType}, lang=${resolved.dialect || resolved.language}, hasGenImg=${!!generatedImageUrl}`);

      // Build comprehensive prompt
      const prompt = buildUgcV2HeyGenPrompt({
        productName, description, narration,
        language: resolved.language || "English", dialect: resolved.dialect,
        targetCountry, presenterGender, ageRange,
        videoLength, videoSize, videoType, showCaptions, accent,
        hasGeneratedImage: !!generatedImageUrl,
      });

      // Dispatch to HeyGen — upload both images as reference assets
      const videoId = await dispatchHeyGenVideoAgent({
        projectId,
        generatedImageUrl,
        productImageUrl,
        prompt,
        heygenApiKey: HEYGEN_API_KEY,
        supabaseUrl: SUPABASE_URL,
        videoLength,
        videoSize,
      });

      heygenDispatched = true;

      // Update project with final pipeline state
      await sb.from("projects").update({
        text_content: {
          ...freshText,
          pipeline: {
            pipelineModel: "heygen",
            totalScenes: 1,
            heygenVideoId: videoId,
            generatedImageUrl,
            productImageUrl,
          },
        },
        status: "generating",
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      const heygenCostUsd = Math.round(videoLength * 0.0333 * 1000) / 1000;
      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "heygen-video-agent",
        call_type: "heygen_video_generation",
        cost_usd: heygenCostUsd,
      });

      console.log(`[UGC-V2-Pipeline] Step 2/2 (HeyGen): Dispatched ✅ video_id=${videoId} — waiting for heygen-webhook callback`);
      return json({ success: true, step: "heygen_video", projectId, videoId });
    }

    return json({ error: `Unknown step: ${currentStep}` }, 400);

  } catch (err) {
    console.error(`[UGC-V2-HeyGen] Error:`, err);

    try {
      if (projectId) {
        const SUPABASE_URL2 = Deno.env.get("SUPABASE_URL")!;
        const SUPABASE_SERVICE_ROLE_KEY2 = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb2 = createClient(SUPABASE_URL2, SUPABASE_SERVICE_ROLE_KEY2);

        if (!heygenDispatched) {
          const { data: proj } = await sb2.from("projects")
            .select("user_id, text_content")
            .eq("id", projectId)
            .single();

          if (proj) {
            const failedVideoLength = (proj.text_content as any)?.intake_inputs?.videoLength || 30;
            const refundAmount = failedVideoLength;

            await sb2.rpc("add_credits", {
              p_user_id: proj.user_id,
              p_amount: refundAmount,
              p_type: "refund",
              p_description: `UGC V2 video generation failed — refund (${refundAmount} credits)`,
            });

            const tc = (proj.text_content || {}) as any;
            tc.failureReason = `UGC V2 pipeline failed: ${err instanceof Error ? err.message : String(err)}`;
            await sb2.from("projects").update({ status: "failed", text_content: tc, updated_at: new Date().toISOString() }).eq("id", projectId);
            await sb2.from("generation_failures").insert({
              project_id: projectId,
              user_id: proj.user_id,
              error_summary: `UGC V2 HeyGen: ${err instanceof Error ? err.message : String(err)}`,
            });
          }
        } else {
          console.warn(`[UGC-V2-HeyGen] Error after HeyGen dispatch — heygen-webhook will handle outcome`);
        }
      }
    } catch (cleanupErr) {
      console.error("[UGC-V2-HeyGen] Cleanup error:", cleanupErr);
    }

    return json({ error: "UGC V2 video generation failed. Please try again later." }, 500);
  }
});
