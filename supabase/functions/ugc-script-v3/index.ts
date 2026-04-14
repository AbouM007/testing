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

function getWordTarget(videoLength: number): { lo: number; hi: number } {
  const base = Math.round(2.3 * videoLength);
  return { lo: Math.round(base * 0.9), hi: Math.round(base * 1.05) };
}

/** Each Veo 3 clip is ~8 seconds. Compute how many clips are needed. */
function getTotalClips(videoLength: number): number {
  return Math.max(1, Math.ceil(videoLength / 8));
}

/* ═══════════════════════════════════════════════════════════
   VIDEO TYPE CONTEXT — defines style, behavior, structure
═══════════════════════════════════════════════════════════ */

const VIDEO_TYPE_CONTEXT: Record<string, { description: string; presenterBehavior: string; scriptStyle: string; clipRoleHook: string }> = {
  ugc: {
    description: "User-Generated Content style — authentic, casual, like a real person sharing their experience",
    presenterBehavior: "Speaks directly to camera, relaxed and natural, like talking to a friend. Uses hand gestures naturally.",
    scriptStyle: "Conversational and authentic. Hook → personal story/experience → product reveal → benefits → CTA.",
    clipRoleHook: "Hook + authentic personal story",
  },
  unboxing: {
    description: "Unboxing video — the presenter opens and reveals the product for the first time on camera",
    presenterBehavior: "Holds the package, opens it excitedly, pulls out the product slowly, examines it closely, reacts genuinely.",
    scriptStyle: "Builds anticipation during unboxing, genuine reactions to what's inside, highlight packaging and first impressions.",
    clipRoleHook: "Hook + unboxing anticipation",
  },
  dialog: {
    description: "Dialog/monologue style — internal thoughts, self-talk, or a conversation-style narration",
    presenterBehavior: "Expressive facial reactions, pauses for effect, speaks as if debating with themselves or sharing a secret with the viewer.",
    scriptStyle: "Internal monologue or two-sided conversation format. Use contrasting thoughts (problem vs solution, before vs after).",
    clipRoleHook: "Hook + internal conflict / question",
  },
  asmr: {
    description: "ASMR style — soft, close-up, whispering or near-whispering narration with sensory focus",
    presenterBehavior: "Very close to camera, slow deliberate movements, whispers or speaks very softly, focuses on textures and sounds of the product.",
    scriptStyle: "Soft and immersive. Describe textures, scents, sensations. Slow pacing. Very short sentences. Sensory-first language.",
    clipRoleHook: "Soft sensory hook — whisper or texture focus",
  },
  how_to: {
    description: "How-to / tutorial style — step-by-step demonstration of how to use the product",
    presenterBehavior: "Demonstrates product step by step, looks at product and camera alternately, clear and instructional.",
    scriptStyle: "Numbered steps or clear sequence. Start with the end result as a hook, then walk through the process, end with CTA.",
    clipRoleHook: "Hook with end result + step 1",
  },
  reaction: {
    description: "First-time reaction style — genuine, unscripted-feeling reaction to discovering or using the product",
    presenterBehavior: "Shows genuine surprise/delight, exaggerated but believable expressions, picks up product and reacts in real time.",
    scriptStyle: "Starts with surprise/discovery, emotional highs, shares genuine enthusiasm, builds to a strong recommendation.",
    clipRoleHook: "Hook + genuine surprise / discovery moment",
  },
};

/* ═══════════════════════════════════════════════════════════
   UGC CLIP STRUCTURE — per-duration A-roll / B-roll templates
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

const DIALECT_SCRIPT_EXAMPLES: Record<string, string> = {
  "Moroccan Darija": `Use REAL Moroccan Darija. Examples: "جرب دابا وماغاديش تندم", "هاد المنتوج بزاف مزيان".
TTS RULES: No diacritics/تشكيل. Write exactly as people type in casual chat. Short sentences max 6 words.`,
  "Egyptian Arabic": `Use REAL Egyptian Arabic. Examples: "جربها دلوقتي ومش هتندم", "المنتج ده فعلا رهيب". Short clear sentences, max 8 words each.`,
  "Saudi Arabic": `Use REAL Saudi Arabic. Examples: "جربه الحين وما راح تندم". Short clear sentences separated by periods.`,
  "Gulf Arabic": `Use REAL Gulf/Khaliji Arabic. Examples: "جربه الحين ما بتندم". Short clear sentences separated by periods.`,
  "Levantine Arabic": `Use REAL Levantine Arabic. Examples: "جربو هلق وما رح تندم". Short clear sentences separated by periods.`,
  "Algerian Arabic": `Use REAL Algerian Arabic. Examples: "جرب دابا وما تندمش". Short clear sentences separated by periods.`,
  "Tunisian Arabic": `Use REAL Tunisian Arabic. Examples: "جرب توا وما تندمش". Short clear sentences separated by periods.`,
};

/* ═══════════════════════════════════════════════════════════
   SCRIPT GENERATION — Claude Sonnet 4.6 via KIE AI
═══════════════════════════════════════════════════════════ */

async function generateScriptsWithClaude(body: Record<string, unknown>, kieApiKey: string) {
  const {
    productName, productDescription, targetCountry, language, dialect,
    videoType = "ugc", videoLength, presenterGender, ageRange, videoSize = "9:16",
  } = body as {
    productName: string; productDescription: string; targetCountry: string;
    language?: string; dialect?: string; videoType?: string; videoSize?: string;
    videoLength: number; presenterGender: string; ageRange: string;
  };

  const resolved = resolveDialect(targetCountry, dialect, language);
  const effectiveLanguage = resolved.language;
  const effectiveDialect = resolved.dialect;
  const dialectNote = effectiveDialect ? ` (speak in ${effectiveDialect} dialect)` : "";
  const arabic = isArabicLanguage(effectiveLanguage, effectiveDialect);
  const { lo, hi } = getWordTarget(videoLength);
  const totalClips = getTotalClips(videoLength);

  const dialectExample = effectiveDialect && DIALECT_SCRIPT_EXAMPLES[effectiveDialect]
    ? DIALECT_SCRIPT_EXAMPLES[effectiveDialect]
    : "";

  const vtCtx = VIDEO_TYPE_CONTEXT[videoType as string] || VIDEO_TYPE_CONTEXT.ugc;

  const languageRules = arabic
    ? `CRITICAL LANGUAGE RULES:
- ALL narration MUST be written 100% in Arabic script. ZERO Latin characters — even "${productName}" must be transliterated.
- Write in the EXACT spoken dialect: ${effectiveDialect || effectiveLanguage}. NOT Modern Standard Arabic.
- ${dialectExample}
- No diacritics/تشكيل. No emojis. No bullet points. No stage directions. No Latin letters.`
    : `CRITICAL LANGUAGE RULES:
- Write the ENTIRE narration in ${effectiveLanguage} ONLY. Do not mix languages.
- Sound like a NATIVE ${effectiveDialect || effectiveLanguage} speaker from ${targetCountry}.${effectiveDialect ? `\n- Use ${effectiveDialect} vocabulary, expressions, and slang.` : ""}
- Casual, conversational, first-person — like talking to a friend on camera.
- No emojis, no bullet points, no hashtags, no stage directions.`;

  // Veo 3 clip descriptions — A-ROLL / B-ROLL per UGC templates
  const clipStructure = getUgcClipStructure(totalClips);
  const aRollCount = clipStructure.filter(c => c.type === "a-roll").length;
  const clipDescriptions = clipStructure.map((cs, i) => {
    const start = i * 8;
    const end = start + 8;
    if (cs.type === "a-roll") {
      return `  Clip ${i + 1} [${start}s–${end}s] A-ROLL — presenter talking to camera | Role: ${cs.narrativeRole}`;
    } else {
      return `  Clip ${i + 1} [${start}s–${end}s] B-ROLL — product / lifestyle shots, NO presenter | Role: ${cs.narrativeRole}`;
    }
  }).join("\n");

  const videoTypeInstructions: Record<string, string> = {
    ugc: `AROLL style: authentic confessional selfie — presenter talks to camera like sharing with a friend. Natural pauses, genuine micro-expressions, casual body language.`,
    unboxing: `AROLL style: presenter holds and opens the package on camera, reacts to seeing the product for the first time. B-ROLL: close-up shots of packaging, product being lifted out, packaging details.`,
    dialog: `AROLL style: presenter speaks in internal monologue or two-sided conversation — uses pauses, facial reactions, as if debating or revealing a secret. Short punchy sentences.`,
    asmr: `AROLL style: presenter whispers very softly and slowly, camera very close, deliberate tactile movements. B-ROLL: extreme close-ups of product textures, surfaces, applying or touching. Sensory-first language.`,
    how_to: `AROLL style: presenter demonstrates each step clearly, alternates eye contact with product. B-ROLL: step-by-step product usage close-ups. Script uses clear numbered or sequential language.`,
    reaction: `AROLL style: presenter reacts in genuine surprise/delight to the product — exaggerated but believable expressions, picks up product and reacts in real time. Emotional, energetic pacing.`,
  };

  const prompt = `You are an elite ${(videoType as string).toUpperCase()} scriptwriter and AI video director specializing in Veo 3 video generation.

Your task: produce 3 distinct ${vtCtx.description} script variations for a ${videoLength}-second video to be generated with Veo 3 AI.
Each script must include:
1. The full narration text (A-ROLL dialogue only — B-ROLL clips have no spoken narration)
2. A Veo 3 text-to-video prompt for the INITIAL clip (clip 1)
3. Continuation Veo 3 prompts for EACH subsequent clip (clips 2 to ${totalClips})

## PRODUCT CONTEXT
| Field | Value |
|---|---|
| Product | "${productName}" |
| Description | "${productDescription}" |
| Target Market | ${targetCountry} |
| Language | ${effectiveLanguage}${dialectNote} |
| Video Type | ${(videoType as string).toUpperCase()} — ${vtCtx.description} |
| Presenter Behavior | ${vtCtx.presenterBehavior} |
| Script Style | ${vtCtx.scriptStyle} |
| Presenter | ${presenterGender}, age ${ageRange} |
| Duration | ${videoLength}s → ${totalClips} clips × ~8s each |
| Aspect Ratio | ${videoSize} |
| Word Budget | ~2.3 words/sec across A-ROLL clips only → ${lo}–${hi} words total (${aRollCount} A-ROLL clips) |

## VIDEO TYPE RULES — ${(videoType as string).toUpperCase()}
${videoTypeInstructions[videoType as string] || videoTypeInstructions.ugc}

## CLIP STRUCTURE — STRICT (each clip is EITHER A-ROLL or B-ROLL, never mixed within a single clip)
${clipDescriptions}

## NARRATION LANGUAGE REQUIREMENTS
${languageRules}

## VEO 3 PROMPT RULES (for veo3Prompt and veo3ExtendPrompts)
- Write ALL Veo 3 prompts in ENGLISH regardless of narration language
- A-ROLL clip prompt format: "CRITICAL LANGUAGE LOCK: presenter speaks ONLY [language] — ZERO English, ZERO other languages, DO NOT SWITCH. DIALOGUE (lip-sync verbatim): '[exact words in target language]'. [gender], [age], [appearance] ${(videoType as string).toUpperCase()} creator — ${vtCtx.presenterBehavior} — chest-up selfie framing for the FULL 8 seconds. [setting]. Handheld smartphone, natural micro-jitter. [mood]. LANGUAGE REMINDER: ONLY [language] for the ENTIRE clip."
- B-ROLL clip prompt format: "Cinematic [product] shot, NO presenter. [specific shot description matching ${(videoType as string).toUpperCase()} style]. HAND REALISM: use reference-quality human hand anatomy — correct number of fingers, natural knuckle definition, realistic skin detail. Prioritize hand realism over stylization. [lighting]. Handheld drift, micro-jitter. Product IDENTICAL to reference image."
- Each extend prompt must flow naturally from the previous clip
- A-ROLL clips: presenter speaks the ENTIRE 8 seconds — no cutting away
- B-ROLL clips: product/lifestyle shots ONLY — no presenter visible at all
- CRITICAL for Arabic/non-English: include the DIALOGUE in the target language script inside each A-ROLL prompt so Veo3 locks onto the correct phonemes

## OUTPUT FORMAT
Return ONLY a valid JSON array (no markdown, no explanation):
[
  {
    "title": "Script variation title",
    "tone": "e.g. Energetic & authentic",
    "narration": "Full A-ROLL narration text in ${effectiveLanguage} (B-ROLL clips have no narration)...",
    "sellingPoints": ["Key benefit 1", "Key benefit 2", "Key benefit 3"],
    "productInteraction": "How the presenter interacts with the product in A-ROLL clips",
    "brollVisual": "What each B-ROLL clip shows (describe each B-ROLL clip's visual content)",
    "veo3Prompt": "Veo 3 clip 1 prompt — in English — specifying if A-ROLL or B-ROLL and the exact visual/dialogue content",
    "veo3ExtendPrompts": [${Array.from({ length: Math.max(0, totalClips - 1) }, (_, i) => {
      const cs = clipStructure[i + 1];
      return cs ? `"Clip ${i + 2} prompt (${cs.type.toUpperCase()}: ${cs.narrativeRole}) — in English"` : `"Extend clip ${i + 2} prompt — in English"`;
    }).join(", ")}]
  },
  { ... },
  { ... }
]`;

  const response = await fetch("https://api.kie.ai/claude/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${kieApiKey}`,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 5000,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Claude API error ${response.status}: ${errText.substring(0, 300)}`);
  }

  const result = await response.json();
  const raw = result.content?.[0]?.text || "";

  const jsonMatch = raw.match(/\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error("No JSON array found in Claude response");

  const scripts = JSON.parse(jsonMatch[0]);
  if (!Array.isArray(scripts) || scripts.length === 0) throw new Error("Empty scripts array from Claude");

  // Ensure veo3ExtendPrompts is always an array (even if Claude returned fewer than expected)
  const expectedExtends = Math.max(0, getTotalClips(videoLength) - 1);
  return scripts.map((s: any) => ({
    ...s,
    veo3ExtendPrompts: Array.isArray(s.veo3ExtendPrompts)
      ? s.veo3ExtendPrompts
      : Array.from({ length: expectedExtends }, (_, i) => {
          const cs = clipStructure[i + 1];
          if (!cs) return `Continue the UGC ad for ${productName}. Product detail shot.`;
          return cs.type === "a-roll"
            ? `A-ROLL continuation clip ${i + 2} for ${productName}. Presenter delivers ${cs.narrativeRole} to camera, full 8 seconds of speaking, handheld selfie framing.`
            : `B-ROLL clip ${i + 2} for ${productName}. ${cs.narrativeRole}. Close-up product shot, no presenter, slow handheld drift.`;
        }),
  }));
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
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.replace("Bearer ", "") : "";
    const { data: authData } = token ? await sb.auth.getUser(token) : { data: { user: null } };
    const currentUser = authData?.user ?? null;

    /* ── Poll existing job ── */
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

    /* ── Anonymous: synchronous ── */
    if (!currentUser) {
      const scripts = await generateScriptsWithClaude(body, KIE_API_KEY);
      return json({ status: "completed", scripts });
    }

    /* ── Authenticated: async job with dedup cache ── */
    const payloadForHash = {
      productName: body.productName, productDescription: body.productDescription,
      targetCountry: body.targetCountry, language: body.language, dialect: body.dialect,
      videoType: body.videoType, videoLength: body.videoLength, videoSize: body.videoSize,
      presenterGender: body.presenterGender, ageRange: body.ageRange,
      _v: "ugc_v3_claude",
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
      return json({ status: "completed", jobId: existing.id, scripts: existing.scripts });
    }
    if (existing?.status === "processing") {
      return json({ status: "processing", jobId: existing.id });
    }

    let jobId = existing?.id;
    if (jobId) {
      await sb.from("script_generation_jobs").update({
        status: "processing", scripts: null, error_message: null,
        request_payload: payloadForHash,
        started_at: new Date().toISOString(),
        completed_at: null,
      }).eq("id", jobId);
    } else {
      const { data: inserted, error: insertErr } = await sb
        .from("script_generation_jobs")
        .insert({
          user_id: currentUser.id,
          request_hash: requestHash,
          status: "processing",
          request_payload: payloadForHash,
        })
        .select("id")
        .single();
      if (insertErr || !inserted) throw new Error(insertErr?.message || "Failed to create script job");
      jobId = inserted.id;
    }

    EdgeRuntime.waitUntil((async () => {
      try {
        const scripts = await generateScriptsWithClaude(body, KIE_API_KEY);
        await sb.from("script_generation_jobs").update({
          status: "completed",
          scripts,
          error_message: null,
          completed_at: new Date().toISOString(),
        }).eq("id", jobId);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("ugc-script-v3 background error:", msg);
        await sb.from("script_generation_jobs").update({
          status: "failed",
          error_message: msg,
          completed_at: new Date().toISOString(),
        }).eq("id", jobId);
      }
    })());

    return json({ status: "processing", jobId });
  } catch (err) {
    console.error("[ugc-script-v3] Error:", err);
    return json({ error: "Script generation failed. Please try again." }, 500);
  }
});
