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

function getNumSegments(videoLength: number): number {
  const valid = [10, 20, 30, 40, 50, 60];
  const snapped = valid.reduce((prev, curr) =>
    Math.abs(curr - videoLength) < Math.abs(prev - videoLength) ? curr : prev
  );
  return snapped / 10;
}

function getSegmentType(segmentIndex: number): "A_ROLL" | "B_ROLL" {
  return segmentIndex % 2 === 0 ? "A_ROLL" : "B_ROLL";
}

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

/* ═══════════════════════════════════════════════════════════
   UGC V3 — SCRIPT GENERATION
   TODO: Replace / extend this with V3-specific generation logic
═══════════════════════════════════════════════════════════ */

async function generateUgcV3Scripts(body: Record<string, unknown>, kieApiKey: string) {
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
- Write the ENTIRE script in ${effectiveLanguage} ONLY. Do not mix languages.
- Sound like a NATIVE ${effectiveDialect || effectiveLanguage} speaker from ${targetCountry}.${effectiveDialect ? `\n- Use ${effectiveDialect} vocabulary, expressions, and slang.` : ""}
- Casual, conversational, first-person — like talking to a friend on camera.
- No emojis, no bullet points, no hashtags, no stage directions.`;

  const segmentMapText = Array.from({ length: numSegments }, (_, i) => {
    const type = getSegmentType(i);
    const start = i * 10;
    const end = start + 10;
    return `  Segment ${i + 1} [${start}s–${end}s] — ${type === "A_ROLL" ? "A-ROLL (talking head, direct to camera)" : "B-ROLL (product/action shot, no eye contact)"}`;
  }).join("\n");

  // ─── V3 SCRIPT GENERATION PROMPT ────────────────────────────────────────────
  // TODO: Customize this prompt with V3-specific instructions and structure
  const prompt = `You are an elite UGC scriptwriter for V3 — the next-generation AI video ad pipeline.

Your task: produce 3 distinct, ready-to-record script variations for ONE continuous ${videoLength}-second UGC ad video.

## CONTEXT
| Field | Value |
|---|---|
| Product | "${productName}" |
| Description | "${productDescription}" |
| Target Market | ${targetCountry} |
| Language | ${effectiveLanguage}${dialectNote} |
| Video Type | ${(videoType as string).toUpperCase()} |
| Presenter | ${presenterGender}, age ${ageRange} |
| Duration | ${videoLength}s → ${numSegments} segments × 10s each |
| Word Budget | ~2.3 words/sec → ${lo}–${hi} words TOTAL per script |

## SEGMENT MAP
${segmentMapText}

## LANGUAGE REQUIREMENTS
${languageRules}

## OUTPUT FORMAT
Return ONLY a valid JSON array (no markdown, no explanation):
[
  {
    "title": "Script 1 title",
    "tone": "e.g. Energetic & relatable",
    "narration": "Full script narration text here...",
    "sellingPoints": ["Point 1", "Point 2", "Point 3"],
    "productInteraction": "Brief note on how presenter interacts with product",
    "brollVisual": "Description of what B-ROLL shots should show"
  },
  { ... },
  { ... }
]`;

  const response = await fetch("https://api.kie.ai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${kieApiKey}` },
    body: JSON.stringify({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.85,
      max_tokens: 3500,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`KIE API error ${response.status}: ${errText}`);
  }

  const result = await response.json();
  const raw = result.choices?.[0]?.message?.content || "";

  const jsonMatch = raw.match(/\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error("No JSON array found in KIE response");

  const scripts = JSON.parse(jsonMatch[0]);
  if (!Array.isArray(scripts) || scripts.length === 0) throw new Error("Empty scripts array from KIE");

  return scripts;
}

/* ═══════════════════════════════════════════════════════════
   UGC V3 — HEYGEN PROMPT BUILDER
   TODO: Customize with V3-specific HeyGen instructions
═══════════════════════════════════════════════════════════ */

function buildUgcV3HeyGenPrompt(params: {
  productName: string; description: string; narration: string;
  language: string; dialect?: string; targetCountry: string;
  presenterGender: string; ageRange: string;
  videoLength: number; videoSize: string; videoType: string;
  showCaptions: boolean; accent: string;
}) {
  const {
    productName, description, narration, language, dialect, targetCountry,
    presenterGender, ageRange, videoLength, videoSize, videoType, showCaptions, accent,
  } = params;

  const dialectNote = dialect ? ` in ${dialect} dialect` : "";
  const numSegments = getNumSegments(videoLength);
  const segmentFlow = Array.from({ length: numSegments }, (_, i) => {
    const type = getSegmentType(i);
    const start = i * 10;
    const end = start + 10;
    return `  [${start}s–${end}s] ${type === "A_ROLL" ? "A-ROLL: Presenter on camera, deliver narration naturally" : "B-ROLL: Product close-up / lifestyle shot, no direct eye contact"}`;
  }).join("\n");

  // ─── V3 HEYGEN PROMPT ───────────────────────────────────────────────────────
  // TODO: Extend this with V3-specific avatar/scene/production requirements
  return `# UGC V3 Video Ad — ${productName}

## PRODUCT
Name: ${productName}
Description: ${description}
Market: ${targetCountry}

## PRESENTER
Gender: ${presenterGender} | Age: ${ageRange}
Style: Authentic UGC creator — natural, relatable, not corporate

## VOICE & LANGUAGE [CRITICAL]
- Language: ${language}${dialectNote}
- Accent: ${accent}
- Delivery: Conversational and natural — like a real person, not a voiceover artist
- Lip sync accuracy is TOP PRIORITY

## SCRIPT [DELIVER EXACTLY AS WRITTEN]
${narration}

## VIDEO STRUCTURE (${videoLength}s total — ${numSegments} × 10s segments)
${segmentFlow}

## FORMAT
- Aspect ratio: ${videoSize}
- Duration: ${videoLength} seconds
- Quality: 1080p minimum
${showCaptions ? "- Captions: Add clean, readable subtitles (white text, dark outline)" : "- Captions: None"}

## PRODUCT HANDLING [CRITICAL]
Show "${productName}" exactly as-is. No modifications, additions, or substitutions to the product appearance.

## OUTPUT REQUIREMENTS
- Single continuous ${videoLength}s video
- No jump cuts between segments
- Natural lighting, clean background appropriate for UGC content
- Presenter should feel authentic and trustworthy`;
}

function resolveAccent(targetCountry?: string): string {
  const map: Record<string, string> = {
    morocco: "Moroccan Arabic", algeria: "Algerian Arabic", tunisia: "Tunisian Arabic",
    egypt: "Egyptian Arabic", "saudi arabia": "Saudi Arabic", uae: "Gulf Arabic",
    "united states": "American English", "united kingdom": "British English",
    france: "French", spain: "Spanish", brazil: "Brazilian Portuguese",
  };
  return map[(targetCountry || "").toLowerCase()] || "Neutral";
}

/* ═══════════════════════════════════════════════════════════
   HEYGEN VIDEO AGENT DISPATCHER
═══════════════════════════════════════════════════════════ */

async function dispatchHeyGenVideoAgent(params: {
  projectId: string; generatedImageUrl: string | null; productImageUrl: string | null;
  prompt: string; heygenApiKey: string; supabaseUrl: string; videoLength: number; videoSize: string;
}) {
  const { projectId, generatedImageUrl, productImageUrl, prompt, heygenApiKey, supabaseUrl, videoLength, videoSize } = params;

  const [width, height] = videoSize === "9:16"
    ? [1080, 1920]
    : videoSize === "16:9"
    ? [1920, 1080]
    : [1080, 1080];

  const referenceAssets: { type: string; url: string }[] = [];
  if (generatedImageUrl) referenceAssets.push({ type: "image", url: generatedImageUrl });
  if (productImageUrl && productImageUrl !== generatedImageUrl) {
    referenceAssets.push({ type: "image", url: productImageUrl });
  }

  const payload = {
    prompt,
    video_duration: videoLength,
    dimension: { width, height },
    reference_assets: referenceAssets,
    callback_url: `${supabaseUrl}/functions/v1/heygen-webhook`,
    metadata: { project_id: projectId, flow: "ugc_v3" },
  };

  const response = await fetch("https://api.heygen.com/v2/video_agent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": heygenApiKey },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`HeyGen API error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  const videoId = data?.data?.video_id || data?.video_id;
  if (!videoId) throw new Error(`HeyGen response missing video_id: ${JSON.stringify(data)}`);
  return videoId;
}

/* ═══════════════════════════════════════════════════════════
   MAIN HANDLER
═══════════════════════════════════════════════════════════ */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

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
        const scripts = await generateUgcV3Scripts(body, KIE_API_KEY);
        return json({ status: "completed", scripts });
      }

      // Authenticated users — async job with dedup cache
      const payloadForHash = {
        productName: body.productName, productDescription: body.productDescription,
        targetCountry: body.targetCountry, language: body.language, dialect: body.dialect,
        videoType: body.videoType, videoLength: body.videoLength,
        presenterGender: body.presenterGender, ageRange: body.ageRange,
        _v: "ugc_v3",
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
          const scripts = await generateUgcV3Scripts(body, KIE_API_KEY);
          await sb.from("script_generation_jobs").update({
            status: "completed", scripts, error_message: null, completed_at: new Date().toISOString(),
          }).eq("id", jobId);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error("UGC-V3 script background error:", msg);
          await sb.from("script_generation_jobs").update({
            status: "failed", error_message: msg, completed_at: new Date().toISOString(),
          }).eq("id", jobId);
        }
      })());

      return json({ status: "processing", jobId });
    }

    /* ─────────────────────────────────────────────────────
       VIDEO GENERATION PIPELINE (two-step)
       Step 1: product_image — image preparation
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
    const ugcPipeline = textContent.ugc_v3_pipeline || {};

    const fireStep = (step: string) => {
      console.log(`[UGC-V3-Pipeline] Chaining to step: ${step}`);
      fetch(`${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad`, {
        method: "POST",
        headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, step }),
      }).catch(err => console.error(`[UGC-V3-Pipeline] Chain ${step} error:`, err));
    };

    const currentStep = body.step || "product_image";

    /* ══ STEP 1: PRODUCT IMAGE ════════════════════════════════ */
    if (currentStep === "product_image") {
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

      const updatedTextContent = {
        ...textContent,
        intake_inputs: {
          ...intakeInputs,
          productName, description, targetCountry,
          dialect: resolved.dialect, language: resolved.language,
          videoType, videoSize, videoLength, presenterGender, ageRange,
          showCaptions, selectedScript: script, productImageUrl,
        },
        ugc_v3_pipeline: { ...ugcPipeline, step_state: { product_image: { status: "running" } } },
      };
      await sb.from("projects").update({ text_content: updatedTextContent, updated_at: new Date().toISOString() }).eq("id", projectId);

      console.log(`[UGC-V3-Pipeline] Step 1/2 (ProductImg): ${productName}, ${videoLength}s`);

      // TODO: Add V3-specific product image generation here if needed.
      // For now, use the original product image directly.
      const finalImageUrl = productImageUrl;

      await sb.from("projects").update({
        text_content: {
          ...updatedTextContent,
          ugc_v3_pipeline: {
            ...ugcPipeline,
            generatedImageUrl: null,
            productImageUrl,
            finalImageUrl,
            step_state: { product_image: { status: "completed", usedGenerated: false } },
          },
        },
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V3-Pipeline] Step 1/2 (ProductImg): Done ✅`);
      fireStep("heygen_video");
      return json({ success: true, step: "product_image", projectId });
    }

    /* ══ STEP 2: HEYGEN VIDEO AGENT ══════════════════════════ */
    if (currentStep === "heygen_video") {
      const { data: fresh } = await sb.from("projects").select("text_content").eq("id", projectId).single();
      const freshText = (fresh?.text_content || {}) as any;
      const freshIntake = freshText.intake_inputs || {};
      const freshPipeline = freshText.ugc_v3_pipeline || {};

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

      const generatedImageUrl: string | null = freshPipeline.generatedImageUrl || null;
      const productImageUrl: string | null = freshPipeline.productImageUrl || freshIntake.productImageUrl || project.image_url || null;

      if (!narration) throw new Error("No script narration found in project — select a script before generating");

      console.log(`[UGC-V3-Pipeline] Step 2/2 (HeyGen): ${videoLength}s ${videoType}, lang=${resolved.dialect || resolved.language}`);

      const prompt = buildUgcV3HeyGenPrompt({
        productName, description, narration,
        language: resolved.language || "English", dialect: resolved.dialect,
        targetCountry, presenterGender, ageRange,
        videoLength, videoSize, videoType, showCaptions, accent,
      });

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

      console.log(`[UGC-V3-Pipeline] Step 2/2 (HeyGen): Dispatched ✅ video_id=${videoId}`);
      return json({ success: true, step: "heygen_video", projectId, videoId });
    }

    return json({ error: `Unknown step: ${currentStep}` }, 400);

  } catch (err) {
    console.error(`[UGC-V3-HeyGen] Error:`, err);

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
              p_description: `UGC V3 video generation failed — refund (${refundAmount} credits)`,
            });

            const tc = (proj.text_content || {}) as any;
            tc.failureReason = `UGC V3 pipeline failed: ${err instanceof Error ? err.message : String(err)}`;
            await sb2.from("projects").update({ status: "failed", text_content: tc, updated_at: new Date().toISOString() }).eq("id", projectId);
            await sb2.from("generation_failures").insert({
              project_id: projectId,
              user_id: proj.user_id,
              error_summary: `UGC V3 HeyGen: ${err instanceof Error ? err.message : String(err)}`,
            });
          }
        } else {
          console.warn(`[UGC-V3-HeyGen] Error after HeyGen dispatch — heygen-webhook will handle outcome`);
        }
      }
    } catch (cleanupErr) {
      console.error("[UGC-V3-HeyGen] Cleanup error:", cleanupErr);
    }

    return json({ error: "UGC V3 video generation failed. Please try again later." }, 500);
  }
});
