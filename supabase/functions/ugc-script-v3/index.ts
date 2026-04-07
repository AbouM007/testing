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

  // Veo 3 clip descriptions (alternating A-ROLL / B-ROLL)
  const clipDescriptions = Array.from({ length: totalClips }, (_, i) => {
    const start = i * 8;
    const end = start + 8;
    const type = i % 2 === 0 ? "A-ROLL" : "B-ROLL";
    return `  Clip ${i + 1} [${start}s–${end}s] — ${type === "A-ROLL" ? "A-ROLL: presenter talking to camera" : "B-ROLL: product close-up / lifestyle shot"}`;
  }).join("\n");

  const prompt = `You are an elite UGC scriptwriter and AI video director specializing in Veo 3 video generation.

Your task: produce 3 distinct UGC ad script variations for a ${videoLength}-second video to be generated with Veo 3 AI.
Each script must include:
1. The full narration text (spoken by the presenter)
2. A Veo 3 text-to-video prompt for the INITIAL clip (first 8 seconds)
3. Continuation Veo 3 prompts for EACH EXTEND clip (clips 2 to ${totalClips})

## PRODUCT CONTEXT
| Field | Value |
|---|---|
| Product | "${productName}" |
| Description | "${productDescription}" |
| Target Market | ${targetCountry} |
| Language | ${effectiveLanguage}${dialectNote} |
| Video Type | ${(videoType as string).toUpperCase()} |
| Presenter | ${presenterGender}, age ${ageRange} |
| Duration | ${videoLength}s → ${totalClips} clips × ~8s each |
| Aspect Ratio | ${videoSize} |
| Word Budget | ~2.3 words/sec → ${lo}–${hi} words total |

## CLIP STRUCTURE (Veo 3 generates ~8s per clip)
${clipDescriptions}

## NARRATION LANGUAGE REQUIREMENTS
${languageRules}

## VEO 3 PROMPT RULES (for veo3Prompt and veo3ExtendPrompts)
- Write Veo 3 prompts in ENGLISH regardless of narration language
- Describe the visual scene cinematically: subject, action, setting, lighting, camera movement
- For A-ROLL clips: "A [gender], [age], [appearance] UGC creator holds [product] to camera, [action]. [setting]. Natural lighting, handheld selfie-style shot."
- For B-ROLL clips: "Close-up of [product] [action/detail]. [lighting]. Smooth camera movement. No presenter visible."
- Include the product name and key visual details for product fidelity
- Each extend prompt must flow naturally from the previous clip (reference what happened before)

## OUTPUT FORMAT
Return ONLY a valid JSON array (no markdown, no explanation):
[
  {
    "title": "Script variation title",
    "tone": "e.g. Energetic & authentic",
    "narration": "Full narration text in ${effectiveLanguage}...",
    "sellingPoints": ["Key benefit 1", "Key benefit 2", "Key benefit 3"],
    "productInteraction": "How the presenter interacts with the product",
    "brollVisual": "What the B-roll shots show",
    "veo3Prompt": "Veo 3 initial clip prompt (first 8s, A-ROLL) — in English",
    "veo3ExtendPrompts": [${Array.from({ length: Math.max(0, totalClips - 1) }, (_, i) => `"Extend clip ${i + 2} prompt — in English"`).join(", ")}]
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
      : Array.from({ length: expectedExtends }, (_, i) => `Continue the UGC ad for ${productName}. ${i % 2 === 0 ? "Presenter delivers next part of narration to camera." : "Product close-up detail shot."}`),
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
