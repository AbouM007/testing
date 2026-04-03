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

/* ── Country → Dialect mapping ──────────────────────────── */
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
  "new zealand": { language: "English", dialect: "New Zealand English" },
  ireland: { language: "English", dialect: "Irish English" },
  "south africa": { language: "English", dialect: "South African English" },
  nigeria: { language: "English", dialect: "Nigerian English" },
  ghana: { language: "English", dialect: "Ghanaian English" },
  kenya: { language: "English", dialect: "Kenyan English" },
  india: { language: "English", dialect: "Indian English" },
  pakistan: { language: "English", dialect: "Pakistani English" },
  philippines: { language: "English", dialect: "Filipino English" },
  singapore: { language: "English", dialect: "Singaporean English" },
  jamaica: { language: "English", dialect: "Jamaican English" },
  france: { language: "French", dialect: "Metropolitan French" },
  belgium: { language: "French", dialect: "Belgian French" },
  switzerland: { language: "French", dialect: "Swiss French" },
  senegal: { language: "French", dialect: "Senegalese French" },
  spain: { language: "Spanish", dialect: "Castilian Spanish" },
  mexico: { language: "Spanish", dialect: "Mexican Spanish" },
  colombia: { language: "Spanish", dialect: "Colombian Spanish" },
  argentina: { language: "Spanish", dialect: "Argentine Spanish" },
  chile: { language: "Spanish", dialect: "Chilean Spanish" },
  peru: { language: "Spanish", dialect: "Peruvian Spanish" },
  portugal: { language: "Portuguese", dialect: "European Portuguese" },
  brazil: { language: "Portuguese", dialect: "Brazilian Portuguese" },
  germany: { language: "German", dialect: "Standard German" },
  austria: { language: "German", dialect: "Austrian German" },
  turkey: { language: "Turkish", dialect: "Turkish" },
  italy: { language: "Italian", dialect: "Italian" },
  netherlands: { language: "Dutch", dialect: "Dutch" },
  russia: { language: "Russian", dialect: "Russian" },
  japan: { language: "Japanese", dialect: "Japanese" },
  "south korea": { language: "Korean", dialect: "Korean" },
  thailand: { language: "Thai", dialect: "Thai" },
  vietnam: { language: "Vietnamese", dialect: "Vietnamese" },
  indonesia: { language: "Indonesian", dialect: "Indonesian" },
  poland: { language: "Polish", dialect: "Polish" },
  romania: { language: "Romanian", dialect: "Romanian" },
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

/* ── Word count targets for UGC v2 (~2.3 w/s natural speech, no speedup) ── */
function getWordTarget(videoLength: number): { lo: number; hi: number } {
  // 2.3 words/sec × video length, ±10% range
  const base = Math.round(2.3 * videoLength);
  return { lo: Math.round(base * 0.9), hi: Math.round(base * 1.05) };
}

/* ── Video type context ──────────────────────────────────── */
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

/* ── Dialect-specific examples ───────────────────────────── */
const DIALECT_EXAMPLES: Record<string, string> = {
  "Moroccan Darija": `Use REAL Moroccan Darija. Examples: "جرب دابا وماغاديش تندم", "هاد المنتوج بزاف مزيان".
TTS RULES: No diacritics/تشكيل. Write exactly as people type in casual chat. Short sentences max 6 words. Brand names in Arabic phonetic script.`,
  "Egyptian Arabic": `Use REAL Egyptian Arabic. Examples: "جربها دلوقتي ومش هتندم", "المنتج ده فعلا رهيب". Short clear sentences, max 8 words each.`,
  "Saudi Arabic": `Use REAL Saudi Arabic. Examples: "جربه الحين وما راح تندم". Short clear sentences separated by periods.`,
  "Gulf Arabic": `Use REAL Gulf/Khaliji Arabic. Examples: "جربه الحين ما بتندم". Short clear sentences separated by periods.`,
  "Levantine Arabic": `Use REAL Levantine Arabic. Examples: "جربو هلق وما رح تندم". Short clear sentences separated by periods.`,
  "Algerian Arabic": `Use REAL Algerian Arabic. Examples: "جرب دابا وما تندمش". Short clear sentences separated by periods.`,
  "Tunisian Arabic": `Use REAL Tunisian Arabic. Examples: "جرب توا وما تندمش". Short clear sentences separated by periods.`,
};

/* ── Main script generation ──────────────────────────────── */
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

  const vtCtx = VIDEO_TYPE_CONTEXT[videoType] || VIDEO_TYPE_CONTEXT.ugc;
  const dialectExample = effectiveDialect && DIALECT_EXAMPLES[effectiveDialect] ? DIALECT_EXAMPLES[effectiveDialect] : "";

  const languageRules = arabic
    ? `CRITICAL LANGUAGE RULES:
- ALL narration MUST be written 100% in Arabic script. ZERO Latin characters — even "${productName}" must be transliterated.
- Write in the EXACT spoken dialect: ${effectiveDialect || effectiveLanguage}. NOT Modern Standard Arabic.
- ${dialectExample}
- No diacritics/تشكيل. No emojis. No bullet points. No stage directions. No Latin letters.
- The script must sound like a real person casually talking.`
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
VIDEO TYPE: ${videoType.toUpperCase()} — ${vtCtx.description}
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO LENGTH: ${videoLength} seconds

VIDEO TYPE STYLE GUIDE:
${vtCtx.scriptStyle}

PRESENTER BEHAVIOR:
${vtCtx.presenterBehavior}

WORD COUNT:
The presenter speaks at natural speech pacing (~2.3 words/second). Write EXACTLY ${lo}–${hi} words per script. Count carefully. No speedup applied.

The 3 scripts should be different creative angles — not 3 marketing strategies, but 3 different ways to tell the story within the "${videoType}" format:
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
                title: {
                  type: "string",
                  description: arabic ? "Script variation title in Arabic script" : "Script variation title (Variation A/B/C with short descriptor)",
                },
                tone: { type: "string", description: "Tone and energy description (e.g., warm, punchy, suspenseful)" },
                narration: {
                  type: "string",
                  description: arabic
                    ? `Full continuous narration in ${effectiveDialect || effectiveLanguage} Arabic script. ZERO Latin chars. ${lo}–${hi} words.`
                    : `Full continuous narration ready for voiceover. ${lo}–${hi} words. No stage directions.`,
                },
                hook: {
                  type: "string",
                  description: "The opening 1-2 sentences — must immediately grab attention",
                },
                directorNotes: {
                  type: "string",
                  description: `Specific acting instructions for the ${videoType} format: how to hold/use the product, facial expressions, camera distance, pacing`,
                },
                sellingPoints: {
                  type: "array",
                  items: { type: "string" },
                  description: "3-4 key selling points woven into this script",
                },
                cta: {
                  type: "string",
                  description: "The closing call-to-action line",
                },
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
          ? `You are a professional UGC V2 video scriptwriter who is a NATIVE ${effectiveDialect || effectiveLanguage} speaker. You MUST write ALL narration in ${effectiveDialect || effectiveLanguage} using Arabic script. NEVER use Latin characters. Always respond using the requested tool.`
          : `You are a professional UGC V2 video scriptwriter specialized in ${videoType} format content. Always respond using the requested tool.`,
      },
      { role: "user", content: prompt },
    ],
    tools: [toolSchema],
    tool_choice: { type: "function", function: { name: "return_ugc_v2_scripts" } },
  };

  const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-1.5-pro"];
  const KIE_BASE = "https://api.kie.ai";
  const TIMEOUT_MS = 70_000;

  function parseResponse(data: any): any | null {
    const toolCall = data?.choices?.[0]?.message?.tool_calls?.[0];
    if (toolCall?.function?.arguments) {
      try { return JSON.parse(toolCall.function.arguments); } catch (_) { /* fall through */ }
    }
    const text = (() => {
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content === "string") return content;
      if (Array.isArray(content)) return content.map((p: any) => p?.text ?? "").join("\n");
      return "";
    })();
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
      parsed = parseResponse(data);
      if (parsed?.scripts?.length > 0) {
        console.log(`[${model}] Generated ${parsed.scripts.length} UGC v2 scripts`);
        break;
      }
      const finishReason = data?.choices?.[0]?.finish_reason ?? "unknown";
      lastError = `Model ${model} returned empty/malformed output (${finishReason})`;
      if (finishReason === "content_filter") continue;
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
    const first = parsed.scripts[0]?.narration || "";
    if (!isArabicText(first)) {
      console.warn("[LANG WARNING] Arabic requested but response was not primarily Arabic script.");
    }
  }

  return parsed.scripts;
}

/* ── Edge function entry point ───────────────────────────── */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
    if (!KIE_API_KEY) throw new Error("KIE_API_KEY not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.replace("Bearer ", "") : "";
    const { data: authData } = token ? await sb.auth.getUser(token) : { data: { user: null } };
    const currentUser = authData?.user ?? null;

    /* ── SCRIPT GENERATION FLOW ─────────────────────────── */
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

      // Authenticated users — async job pattern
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
          console.error("generate-ugc-v2-ad script background error:", msg);
          await sb.from("script_generation_jobs").update({
            status: "failed", error_message: msg, completed_at: new Date().toISOString(),
          }).eq("id", jobId);
        }
      })());

      return json({ status: "processing", jobId });
    }

    /* ── VIDEO GENERATION FLOW ──────────────────────────── */
    // TODO: implement UGC v2 video generation logic
    return json({ message: "video generation not yet implemented" });

  } catch (err) {
    console.error("generate-ugc-v2-ad error:", err);
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});
