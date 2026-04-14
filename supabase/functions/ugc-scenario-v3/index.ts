// @ts-nocheck — Deno & EdgeRuntime globals are resolved at runtime by the Deno compiler
/**
 * ugc-scenario-v3
 * ─────────────────────────────────────────────────────────────
 * AI scenario generator for UGC V3 videos.
 * Takes product info + video length and returns a complete,
 * clip-by-clip video scenario formatted as Veo 3 prompts
 * ready to send directly to KIE AI.
 *
 * Each clip is EITHER a full A-ROLL (presenter on camera)
 * OR a full B-ROLL (product/lifestyle shots, no presenter).
 * Structure follows proven UGC ad frameworks per duration.
 *
 * POST body:
 *   productName        string   required
 *   productDescription string   required
 *   targetCountry      string   required
 *   videoLength        number   required  (10 | 20 | 30 | 40 | 50 | 60)
 *   presenterGender    string   optional  ("male" | "female", default "female")
 *   ageRange           string   optional  (e.g. "18-25", default "18-25")
 *   language           string   optional
 *   dialect            string   optional
 *   videoSize          string   optional  ("9:16" | "16:9", default "9:16")
 *   productImageUrl    string   optional  (reference image URL)
 *   existingScript     string   optional  (use as narration base)
 *
 * Response:
 *   {
 *     totalClips: number,
 *     structure: ClipDef[],     // A-roll / B-roll sequence
 *     clips: ScenarioClip[],    // per-clip prompt + metadata
 *     fullNarration: string,    // A-ROLL narration combined
 *   }
 */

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

const KIE_BASE = "https://api.kie.ai";

/* ═══════════════════════════════════════════════════════════
   HELPERS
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

function getTotalClips(videoLength: number): number {
  return Math.max(1, Math.ceil((videoLength - 8) / 8) + 1);
}

/* ═══════════════════════════════════════════════════════════
   UGC CLIP STRUCTURE — A-roll / B-roll per duration
═══════════════════════════════════════════════════════════ */

interface ClipDef {
  type: "a-roll" | "b-roll";
  narrativeRole: string;
}

function getUgcClipStructure(totalClips: number): ClipDef[] {
  const structures: Record<number, ClipDef[]> = {
    1: [{ type: "a-roll", narrativeRole: "Hook + quick benefit" }],
    2: [
      { type: "a-roll", narrativeRole: "Hook, Quick benefit" },
      { type: "b-roll", narrativeRole: "Product close-up, Usage shot" },
    ],
    3: [
      { type: "a-roll", narrativeRole: "Hook, Problem, Solution intro" },
      { type: "b-roll", narrativeRole: "Product in use" },
      { type: "b-roll", narrativeRole: "Result / satisfaction" },
    ],
    4: [
      { type: "a-roll", narrativeRole: "Hook, Problem" },
      { type: "a-roll", narrativeRole: "Solution, CTA" },
      { type: "b-roll", narrativeRole: "Unboxing / product detail, Usage demo" },
      { type: "b-roll", narrativeRole: "Before/after or lifestyle" },
    ],
    5: [
      { type: "a-roll", narrativeRole: "Hook, Problem (deeper)" },
      { type: "a-roll", narrativeRole: "Solution, Personal experience" },
      { type: "b-roll", narrativeRole: "Product usage (angles)" },
      { type: "b-roll", narrativeRole: "Close-ups / features" },
      { type: "b-roll", narrativeRole: "Result + reaction" },
    ],
    6: [
      { type: "a-roll", narrativeRole: "Hook, Problem" },
      { type: "a-roll", narrativeRole: "Solution" },
      { type: "a-roll", narrativeRole: "Benefits (2–3 points)" },
      { type: "b-roll", narrativeRole: "Demo" },
      { type: "b-roll", narrativeRole: "Feature highlights" },
      { type: "b-roll", narrativeRole: "Lifestyle + result" },
    ],
    7: [
      { type: "a-roll", narrativeRole: "Hook, Problem" },
      { type: "a-roll", narrativeRole: "Solution" },
      { type: "a-roll", narrativeRole: "Benefits (2–3 points)" },
      { type: "b-roll", narrativeRole: "Demo" },
      { type: "b-roll", narrativeRole: "Feature highlights" },
      { type: "b-roll", narrativeRole: "Lifestyle + result" },
      { type: "b-roll", narrativeRole: "Final benefit / social proof" },
    ],
    8: [
      { type: "a-roll", narrativeRole: "Hook, Problem" },
      { type: "a-roll", narrativeRole: "Solution explanation" },
      { type: "a-roll", narrativeRole: "Testimonial / story" },
      { type: "a-roll", narrativeRole: "CTA" },
      { type: "b-roll", narrativeRole: "Unboxing" },
      { type: "b-roll", narrativeRole: "Product in use" },
      { type: "b-roll", narrativeRole: "Close-ups / details" },
      { type: "b-roll", narrativeRole: "Final CTA visual" },
    ],
  };
  if (structures[totalClips]) return structures[totalClips];
  const max = Math.max(...Object.keys(structures).map(Number));
  const base = structures[max];
  const extra: ClipDef[] = Array.from({ length: totalClips - max }, (_, i) => ({
    type: "b-roll" as const,
    narrativeRole: `Extended product / lifestyle shot ${i + 1}`,
  }));
  return [...base, ...extra];
}

/* ═══════════════════════════════════════════════════════════
   SCENARIO GENERATION — Claude via KIE AI
═══════════════════════════════════════════════════════════ */

interface ScenarioClip {
  clipIndex: number;
  startTime: number;
  endTime: number;
  clipType: "a-roll" | "b-roll";
  narrativeRole: string;
  dialogue: string;      // spoken narration for A-ROLL, "" for B-ROLL
  bRollAction: string;   // visual description for B-ROLL, brief product note for A-ROLL
  mood: string;
  veo3Prompt: string;    // ready-to-send KIE AI / Veo 3 prompt for this clip
}

async function generateScenario(args: {
  productName: string;
  productDescription: string;
  targetCountry: string;
  language: string;
  dialect?: string;
  videoLength: number;
  presenterGender: string;
  ageRange: string;
  videoSize: string;
  existingScript?: string;
  kieApiKey: string;
}): Promise<{ clips: ScenarioClip[]; fullNarration: string; structure: ClipDef[] }> {
  const {
    productName, productDescription, targetCountry, language, dialect,
    videoLength, presenterGender, ageRange, videoSize, kieApiKey,
  } = args;

  const totalClips = getTotalClips(videoLength);
  const clipStructure = getUgcClipStructure(totalClips);
  const aRollCount = clipStructure.filter(c => c.type === "a-roll").length;
  const arabic = isArabicLanguage(language, dialect);
  const dialectNote = dialect ? ` (${dialect})` : "";
  const langLine = dialect ? `${language} — ${dialect} dialect` : language;
  const genderLabel = presenterGender === "male" ? "man" : "woman";

  // Word budget — only A-ROLL clips have dialogue
  const wordsPerARoll = Math.round(2.1 * Math.min(7, videoLength / Math.max(aRollCount, 1)));
  const totalWords = wordsPerARoll * aRollCount;

  const arabicRules = arabic
    ? `CRITICAL: ALL dialogue MUST be 100% in Arabic script — ZERO Latin characters. Write in ${dialect || language} colloquial spoken form. No diacritics/تشكيل.`
    : `CRITICAL: Write ALL dialogue 100% in ${language}${dialectNote}. Native ${targetCountry} speaker voice — casual, conversational, genuine.`;

  const clipList = clipStructure.map((cs, i) => {
    const s = i * 8;
    const e = s + 8;
    return cs.type === "a-roll"
      ? `Clip ${i + 1} [${s}s–${e}s] A-ROLL — ${cs.narrativeRole} | ~${wordsPerARoll} spoken words`
      : `Clip ${i + 1} [${s}s–${e}s] B-ROLL — ${cs.narrativeRole} | NO dialogue, product/lifestyle visuals only`;
  }).join("\n");

  const existingNote = args.existingScript
    ? `\nEXISTING SCRIPT (distribute verbatim across A-ROLL clips, do NOT rewrite):\n"${args.existingScript}"\n`
    : "";

  const prompt = `You are an elite UGC video scenario writer and AI director specializing in Veo 3 video generation for KIE AI.

Generate a complete, clip-by-clip video scenario for "${productName}" optimized for Veo 3 generation.

## PRODUCT
Product: "${productName}"
Description: ${productDescription.substring(0, 200)}
Target country: ${targetCountry}
Language: ${langLine}
Presenter: ${genderLabel}, age ${ageRange}
Video size: ${videoSize}

## CLIP STRUCTURE (${totalClips} clips × 8 seconds each = ${totalClips * 8}s total)
${clipList}
${existingNote}
## RULES

### A-ROLL clips (presenter on camera)
- Presenter speaks to camera for the FULL 8 seconds — no product cutaway
- Dialogue must be authentic, conversational, first-person
- ${wordsPerARoll} words per clip (2.1 words/sec natural speaking pace)
- ${arabicRules}
- NO influencer clichés: no "Hey guys", "Welcome back", "I found this amazing product"
- Flow as ONE continuous story across all A-ROLL clips

### B-ROLL clips (product / lifestyle shots, NO presenter)
- ZERO dialogue — silent cinematic product shots
- Describe specific camera angle + movement + what product detail is shown
- Examples: "extreme close-up slowly tilting from base to cap", "hand applying serum to inner wrist, camera drifts in from 30cm", "product on marble shelf, camera pulls back slowly"

### Veo 3 prompt rules (ALL prompts must be in ENGLISH)
- A-ROLL prompt: Start with "CRITICAL LANGUAGE LOCK: presenter speaks ONLY ${langLine} — ZERO English, DO NOT SWITCH. DIALOGUE (lip-sync verbatim): '[exact words in target language script]'." then describe the visual: ${genderLabel}, age ${ageRange}, ${videoSize} selfie-style, chest-up framing, handheld micro-jitter, [mood]. End with "LANGUAGE REMINDER: ONLY ${langLine} for this ENTIRE clip."
- B-ROLL prompt: "Cinematic B-ROLL. NO presenter. [detailed shot description]. HAND REALISM: reference-quality human hand anatomy — correct number of fingers, natural knuckle definition, realistic skin detail. Prioritize hand realism over stylization. Product '${productName}' IDENTICAL to reference image. Slow handheld drift."
- Every prompt must include product fidelity note: "${productName}" matches reference image exactly

Return ONLY valid JSON (no markdown):
{
  "fullNarration": "Complete A-ROLL narration in ${language} — all clips combined",
  "clips": [
    {
      "clipIndex": 0,
      "startTime": 0,
      "endTime": 8,
      "clipType": "a-roll",
      "narrativeRole": "Hook, Problem",
      "dialogue": "Exact spoken words in ${language}...",
      "bRollAction": "Brief note on any product shown",
      "mood": "excited",
      "veo3Prompt": "SPOKEN LANGUAGE: ${langLine}. DIALOGUE: '...'. [full Veo3 A-ROLL prompt in English]"
    },
    {
      "clipIndex": 1,
      "startTime": 8,
      "endTime": 16,
      "clipType": "b-roll",
      "narrativeRole": "Product in use",
      "dialogue": "",
      "bRollAction": "Detailed cinematic shot description",
      "mood": "confident",
      "veo3Prompt": "Cinematic B-ROLL. NO presenter. [full Veo3 B-ROLL prompt in English]"
    }
    // ... all ${totalClips} clips
  ]
}`;

  const FALLBACK_MODELS = ["claude-sonnet-4-6", "gemini-2.5-flash", "gemini-2.5-pro"];
  const ENDPOINTS: Record<string, string> = {
    "claude-sonnet-4-6": `${KIE_BASE}/claude/v1/messages`,
    "gemini-2.5-flash": `${KIE_BASE}/gemini-2.5-flash/v1/chat/completions`,
    "gemini-2.5-pro": `${KIE_BASE}/gemini-2.5-pro/v1/chat/completions`,
  };
  const TIMEOUT_MS = 90_000;

  let parsed: any = null;

  for (const model of FALLBACK_MODELS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

    try {
      let reqBody: any;
      let endpoint: string;

      if (model === "claude-sonnet-4-6") {
        endpoint = ENDPOINTS[model];
        reqBody = {
          model,
          max_tokens: 6000,
          messages: [{ role: "user", content: prompt }],
        };
      } else {
        endpoint = ENDPOINTS[model];
        reqBody = {
          model,
          max_tokens: 6000,
          temperature: 0.7,
          messages: [
            {
              role: "system",
              content: `You are an elite UGC video scenario writer specializing in Veo 3 generation. You produce structured JSON scenarios for KIE AI video generation. Each clip is strictly either A-ROLL (presenter speaking) or B-ROLL (product shots). Always respond with valid JSON only.`,
            },
            { role: "user", content: prompt },
          ],
        };
      }

      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${kieApiKey}`,
          ...(model === "claude-sonnet-4-6" ? { "anthropic-version": "2023-06-01" } : {}),
        },
        body: JSON.stringify(reqBody),
        signal: ctrl.signal,
      });

      clearTimeout(timer);

      if (!resp.ok) {
        const err = await resp.text();
        console.warn(`[ugc-scenario-v3][${model}] HTTP ${resp.status}: ${err.substring(0, 200)}`);
        continue;
      }

      const data = await resp.json();

      // Extract text from Claude or Gemini response
      let rawText = "";
      if (model === "claude-sonnet-4-6") {
        rawText = data?.content?.[0]?.text || "";
      } else {
        const msg = data?.choices?.[0]?.message;
        rawText = typeof msg?.content === "string"
          ? msg.content
          : Array.isArray(msg?.content)
          ? msg.content.map((p: any) => p?.text ?? "").join("\n")
          : "";
      }

      // Extract JSON from the response
      const jsonMatch = rawText.match(/\{[\s\S]*\}/) || rawText.match(/```(?:json)?\s*([\s\S]*?)```/);
      const jsonStr = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : rawText;

      try {
        const candidate = JSON.parse(jsonStr.trim());
        if (Array.isArray(candidate?.clips) && candidate.clips.length > 0) {
          parsed = candidate;
          console.log(`[ugc-scenario-v3][${model}] Success — ${parsed.clips.length} clips`);
          break;
        }
      } catch (_) {
        console.warn(`[ugc-scenario-v3][${model}] JSON parse failed`);
      }
    } catch (err: any) {
      clearTimeout(timer);
      console.warn(`[ugc-scenario-v3][${model}] Error: ${err?.message}`);
    }
  }

  // Fallback: build placeholder scenario using clip structure
  if (!parsed?.clips?.length) {
    console.warn("[ugc-scenario-v3] All models failed — using fallback scenario");
    const arabicFallbacks = arabic ? [
      `هاد المنتوج غير ${productName}`,
      `جرب دابا وماغاديش تندم`,
      `الجودة واضحة والنتيجة رائعة`,
    ] : null;
    let aIdx = 0;
    const fallbackClips: ScenarioClip[] = clipStructure.map((cs, i) => {
      const isARoll = cs.type === "a-roll";
      let dialogue = "";
      if (isARoll) {
        dialogue = arabic
          ? (arabicFallbacks?.[aIdx] || arabicFallbacks?.[arabicFallbacks.length - 1] || productName)
          : (args.existingScript
            ? args.existingScript.substring(
                Math.floor(aIdx * args.existingScript.length / aRollCount),
                Math.floor((aIdx + 1) * args.existingScript.length / aRollCount)
              ).trim() || productName
            : productName);
        aIdx++;
      }
      const bRollAction = isARoll
        ? "brief close-up of product label"
        : `${cs.narrativeRole} — close-up of ${productName}, slow handheld drift`;
      const veo3Prompt = isARoll
        ? arabic
          // Arabic: dialogue FIRST so Veo3 locks onto Arabic tokens before English
          ? `${dialogue}\n\nLanguage: ${langLine}. The presenter speaks the Arabic words above — lip-sync exactly, zero English. Authentic ${videoSize} UGC A-ROLL. ${genderLabel}, age ${ageRange}, from ${targetCountry}. Chest-up selfie, handheld smartphone. Mood: confident. Product "${productName}" IDENTICAL to reference image. The presenter says ONLY: ${dialogue} — in ${langLine}. Zero English.`
          : `SPOKEN LANGUAGE: ${langLine}. DIALOGUE: "${dialogue}". Presenter speaks ONLY ${langLine}. Authentic ${videoSize} UGC A-ROLL. ${genderLabel}, age ${ageRange}, from ${targetCountry}. Chest-up selfie, handheld smartphone. Mood: confident. Product "${productName}" IDENTICAL to reference image. LANGUAGE: ${langLine} only — no switching.`
        : `Cinematic B-ROLL. NO presenter. ${bRollAction}. HAND REALISM: reference-quality human hand anatomy — correct number of fingers, natural knuckle definition. Prioritize hand realism over stylization. Product "${productName}" IDENTICAL to reference image — exact shape, color, packaging, logo. ${videoSize}. Slow natural handheld drift, micro-jitter.`;
      return {
        clipIndex: i, startTime: i * 8, endTime: (i + 1) * 8,
        clipType: cs.type, narrativeRole: cs.narrativeRole,
        dialogue, bRollAction, mood: i === 0 ? "excited" : i === totalClips - 1 ? "persuasive" : "confident",
        veo3Prompt,
      };
    });
    parsed = {
      fullNarration: fallbackClips.filter(c => c.clipType === "a-roll").map(c => c.dialogue).join(" "),
      clips: fallbackClips,
    };
  }

  // Post-process: strip Arabic diacritics, normalize clip structure
  if (arabic) {
    if (parsed.fullNarration) parsed.fullNarration = stripDiacritics(parsed.fullNarration);
    for (const clip of parsed.clips) {
      if (clip.dialogue) clip.dialogue = stripDiacritics(clip.dialogue);
    }
  }

  // Ensure exactly totalClips entries with correct types
  const resultClips: ScenarioClip[] = Array.from({ length: totalClips }, (_, i) => {
    const cs = clipStructure[i] || { type: "b-roll" as const, narrativeRole: "Product shot" };
    const found = parsed.clips?.find((c: any) => c.clipIndex === i) || parsed.clips?.[i];
    const dialogue = found?.dialogue ?? (cs.type === "a-roll" ? productName : "");
    return {
      clipIndex: i,
      startTime: i * 8,
      endTime: (i + 1) * 8,
      clipType: found?.clipType || cs.type,
      narrativeRole: found?.narrativeRole || cs.narrativeRole,
      dialogue,
      bRollAction: found?.bRollAction || `close-up of ${productName}`,
      mood: found?.mood || "confident",
      veo3Prompt: found?.veo3Prompt || (cs.type === "a-roll"
        ? arabic
          ? `${dialogue}\n\nLanguage: ${langLine}. Lip-sync the Arabic words above exactly — zero English. Authentic ${videoSize} UGC A-ROLL. ${genderLabel}, age ${ageRange}, from ${targetCountry}. Chest-up selfie, handheld smartphone. Mood: ${found?.mood || "confident"}. Product "${productName}" IDENTICAL to reference image. The presenter says ONLY: ${dialogue} — in ${langLine}. Zero English.`
          : `SPOKEN LANGUAGE: ${langLine}. DIALOGUE: "${dialogue}". Presenter speaks ONLY ${langLine}. Authentic ${videoSize} UGC A-ROLL. ${genderLabel}, age ${ageRange}. Chest-up selfie, handheld smartphone. Mood: ${found?.mood || "confident"}. LANGUAGE: ${langLine} only.`
        : `Cinematic B-ROLL. NO presenter. Close-up of ${productName}. HAND REALISM: reference-quality human hand anatomy — correct fingers, natural knuckle definition. Prioritize hand realism over stylization. Slow handheld drift. Product IDENTICAL to reference image.`),
    };
  });

  return {
    clips: resultClips,
    fullNarration: parsed.fullNarration || resultClips.filter(c => c.clipType === "a-roll").map(c => c.dialogue).join(" "),
    structure: clipStructure,
  };
}

/* ═══════════════════════════════════════════════════════════
   MAIN HANDLER
═══════════════════════════════════════════════════════════ */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY") || "";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!KIE_API_KEY) return json({ error: "KIE_API_KEY not configured" }, 500);

    const {
      productName, productDescription, targetCountry,
      language, dialect, videoLength = 30,
      presenterGender = "female", ageRange = "18-25",
      videoSize = "9:16", existingScript,
    } = body as {
      productName: string; productDescription: string; targetCountry: string;
      language?: string; dialect?: string; videoLength?: number;
      presenterGender?: string; ageRange?: string; videoSize?: string;
      existingScript?: string;
    };

    if (!productName || !productDescription || !targetCountry) {
      return json({ error: "productName, productDescription, and targetCountry are required" }, 400);
    }

    const resolved = resolveDialect(targetCountry, dialect, language);
    const effectiveLanguage = resolved.language;
    const effectiveDialect = resolved.dialect;

    const totalClips = getTotalClips(videoLength);
    const clipStructure = getUgcClipStructure(totalClips);

    console.log(`[ugc-scenario-v3] Generating scenario: ${productName} | ${videoLength}s | ${totalClips} clips | ${effectiveLanguage}`);

    // Auth check for async job vs sync response
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.replace("Bearer ", "") : "";
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: authData } = token ? await sb.auth.getUser(token) : { data: { user: null } };
    const currentUser = authData?.user ?? null;

    // If authenticated, run async with job tracking
    if (currentUser) {
      const payloadForHash = {
        productName, productDescription, targetCountry,
        language: effectiveLanguage, dialect: effectiveDialect,
        videoLength, videoSize, presenterGender, ageRange,
        existingScript: existingScript?.substring(0, 100) || "",
        _v: "ugc_scenario_v3_1",
      };
      const hashBuf = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(payloadForHash)),
      );
      const requestHash = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      const { data: existing } = await sb
        .from("script_generation_jobs")
        .select("id, status, scripts, error_message")
        .eq("user_id", currentUser.id)
        .eq("request_hash", requestHash)
        .maybeSingle();

      if (existing?.status === "completed" && existing.scripts) {
        return json({ status: "completed", jobId: existing.id, scenario: existing.scripts });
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
        if (insertErr || !inserted) throw new Error(insertErr?.message || "Failed to create scenario job");
        jobId = inserted.id;
      }

      EdgeRuntime.waitUntil((async () => {
        try {
          const scenario = await generateScenario({
            productName, productDescription, targetCountry,
            language: effectiveLanguage, dialect: effectiveDialect,
            videoLength, presenterGender, ageRange, videoSize,
            existingScript, kieApiKey: KIE_API_KEY,
          });
          await sb.from("script_generation_jobs").update({
            status: "completed", scripts: scenario, error_message: null,
            completed_at: new Date().toISOString(),
          }).eq("id", jobId);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error("[ugc-scenario-v3] Background error:", msg);
          await sb.from("script_generation_jobs").update({
            status: "failed", error_message: msg, completed_at: new Date().toISOString(),
          }).eq("id", jobId);
        }
      })());

      return json({ status: "processing", jobId });
    }

    // Poll existing job (authenticated)
    if (body.jobId && currentUser) {
      const { data: job } = await sb
        .from("script_generation_jobs")
        .select("id, status, scripts, error_message")
        .eq("id", body.jobId)
        .eq("user_id", currentUser.id)
        .maybeSingle();
      if (!job) return json({ error: "Job not found" }, 404);
      return json({
        status: job.status,
        jobId: job.id,
        scenario: job.status === "completed" ? job.scripts : undefined,
        error: job.status === "failed" ? job.error_message : undefined,
      });
    }

    // Anonymous / synchronous
    const scenario = await generateScenario({
      productName, productDescription, targetCountry,
      language: effectiveLanguage, dialect: effectiveDialect,
      videoLength, presenterGender, ageRange, videoSize,
      existingScript, kieApiKey: KIE_API_KEY,
    });

    return json({
      status: "completed",
      totalClips,
      videoLength,
      structure: clipStructure,
      ...scenario,
    });
  } catch (err) {
    console.error("[ugc-scenario-v3] Error:", err);
    return json({ error: "Scenario generation failed. Please try again." }, 500);
  }
});
