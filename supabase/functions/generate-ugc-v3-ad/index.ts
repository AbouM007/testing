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
    model: "veo3_lite",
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
    model: "lite",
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
      const dialectLabel = veoDialect ? ` speaking ${veoDialect}` : "";
      const veo3Prompt = script?.veo3Prompt ||
        [
          // ── WHO & CONTEXT ──────────────────────────────────────────────
          `Authentic UGC vertical short-form video (TikTok / Instagram Reels style).`,
          `Presenter: ${genderLabel}, age ${ageRange}, from ${targetCountry}${dialectLabel ? `, speaking ${veoDialect}` : ""}, ${(COUNTRY_ETHNICITY[veoDialect] || COUNTRY_ETHNICITY["American English"])?.ethnicity || "natural appearance"}, wearing modern casual clothing.`,
          `Product being reviewed: "${productName}" — ${description.substring(0, 100)}.`,

          // ── SCENE STRUCTURE (A-ROLL / B-ROLL) ─────────────────────────
          `SCENE STRUCTURE — follow this exactly:`,
          `[A-ROLL 0-3s] Presenter looks directly into the camera (medium chest-up selfie angle, slightly below eye level). Warm, genuine, confident smile. Starts speaking naturally about "${productName}" without any introduction restart or repeated greeting. One clean continuous take.`,
          `[B-ROLL 3-5s] Seamless cinematic cut to an extreme close-up of the EXACT "${productName}" product — held in the presenter's hands, slowly turned to reveal the front face, label, and logo. The product is IDENTICAL to the reference image: same shape, same colors, same packaging, same text, same branding. No alterations whatsoever.`,
          `[A-ROLL 5-7s] Cut back to the presenter continuing to speak naturally with genuine enthusiasm, holding or gesturing toward the product. The product visible in frame must still match the reference image exactly.`,
          `[B-ROLL 7-8s] Final close-up detail shot: texture, usage moment, or key feature of "${productName}". Product remains pixel-perfect to the reference image.`,

          // ── PRODUCT INTEGRITY (absolute, non-negotiable) ───────────────
          `PRODUCT INTEGRITY — THIS IS THE MOST IMPORTANT RULE:`,
          `The product "${productName}" must appear IDENTICAL to the reference image in every single frame it appears in.`,
          `Do NOT change: the product shape, size proportions, color palette, packaging design, label layout, logo, any printed text, or any visual element.`,
          `Do NOT invent a new product, do NOT substitute a generic item, do NOT simplify or stylize the design.`,
          `If the reference image shows a specific bottle, box, tube, or package — reproduce it exactly with zero creative interpretation.`,

          // ── PRESENTER RULES ────────────────────────────────────────────
          `PRESENTER RULES:`,
          `Lip movements are perfectly synchronized with the spoken audio at all times — zero drift.`,
          `The same presenter appears consistently throughout — identical face, hair, skin tone, and clothing from start to finish. No sudden changes in appearance.`,
          `Natural hand movements and eye contact. Conversational, not scripted-looking.`,

          // ── LANGUAGE & CULTURE ─────────────────────────────────────────
          `LANGUAGE: Deliver all spoken content strictly in ${veoLanguage}${veoDialect ? ` using ${veoDialect} dialect, accent, and colloquial expressions` : ""}. Cultural tone must match ${targetCountry} authentically.`,

          // ── VISUAL STYLE ───────────────────────────────────────────────
          `VISUAL STYLE: Warm natural indoor lighting, soft shadows, shallow depth of field. Handheld feel — slightly imperfect framing that reads as genuine, not polished. Real-feeling, NOT a studio advertisement. No text overlays, no watermarks, no artificial filters, no jarring transitions.`,
        ].join(" ");

      const callBackUrl = `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_clip_done`;

      const targetDuration = freshIntake.videoLength || 8;
      // Each extension adds ~8s; ceil ensures we reach at least the requested duration
      const extensionsNeeded = Math.max(0, Math.ceil((targetDuration - 8) / 8));
      console.log(`[UGC-V3] Step 2/2 (VeoGenerate): target=${targetDuration}s, extensions=${extensionsNeeded}, hasImg=${!!finalImageUrl}`);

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
            totalClips: 1,
            taskIds: [taskId],
            originalTaskId: taskId,
            targetDuration,
            extensionsNeeded,
            extensionsDone: 0,
            extendTaskIds: [],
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
      const clipDialect = clipIntake.dialect ? ` (${clipIntake.dialect})` : "";
      const veo3Prompt = clipIntake.selectedScript?.veo3Prompt ||
        [
          // ── CONTINUATION ───────────────────────────────────────────────
          `CONTINUATION of the same UGC video — do NOT restart, do NOT re-introduce the presenter or product.`,
          `Same presenter: identical face, hair, skin tone, clothing. Same setting, same natural warm lighting.`,

          // ── SCENE STRUCTURE ────────────────────────────────────────────
          `SCENE STRUCTURE for this extension segment:`,
          `[A-ROLL] Presenter continues speaking naturally to camera about "${clipProductName}", building on what was said before. New talking point or benefit — no repetition of the opening. Medium chest-up angle, direct eye contact, confident and genuine.`,
          `[B-ROLL] Smooth cinematic cut to a fresh close-up of "${clipProductName}" — a different angle or usage moment not yet shown. The product is IDENTICAL to the reference image: same exact shape, colors, packaging, logo, label, and branding. No substitution, no simplification.`,
          `[A-ROLL] Presenter continues toward a natural conclusion, holding or pointing to the product.`,

          // ── PRODUCT INTEGRITY ──────────────────────────────────────────
          `PRODUCT INTEGRITY — ABSOLUTE RULE:`,
          `"${clipProductName}" must look EXACTLY like the reference image in every frame. Do NOT change shape, color, packaging, text, logo, or any visual detail. Do NOT replace with a generic product. Reproduce the reference image faithfully.`,

          // ── PRESENTER & LANGUAGE ───────────────────────────────────────
          `Lip sync: perfectly synchronized with audio at all times. Natural hand gestures, genuine expression.`,
          `Language${clipDialect}: continue the SAME dialect, accent, and colloquial cultural tone. No language switch. Authentic UGC TikTok/Reels style — real, warm, not a polished ad.`,
        ].join(" ");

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
      const extDialect = extIntake.dialect ? ` (${extIntake.dialect})` : "";
      const veo3Prompt = extIntake.selectedScript?.veo3Prompt ||
        [
          // ── CONTINUATION ───────────────────────────────────────────────
          `CONTINUATION segment ${extensionIndex + 1} of the same UGC video — do NOT restart, do NOT re-introduce the presenter or the product.`,
          `Same presenter throughout: identical face, hair, skin tone, clothing, and setting. Same warm natural lighting.`,

          // ── SCENE STRUCTURE ────────────────────────────────────────────
          `SCENE STRUCTURE for this extension segment:`,
          `[A-ROLL] Presenter speaks naturally to camera — a fresh talking point or emotional benefit of "${extProductName}" that has not been mentioned yet. Medium chest-up angle, direct eye contact, genuine enthusiasm.`,
          `[B-ROLL] Smooth cinematic cut to a new close-up of "${extProductName}" — a unique angle, lifestyle usage, or textural detail not seen in prior segments. The product is IDENTICAL to the reference image: same exact shape, colors, packaging, logo, label text, and branding. Zero changes.`,
          `[A-ROLL] Presenter wraps up naturally or transitions to a call-to-action moment, holding or gesturing toward the product.`,

          // ── PRODUCT INTEGRITY ──────────────────────────────────────────
          `PRODUCT INTEGRITY — ABSOLUTE RULE:`,
          `"${extProductName}" must appear EXACTLY like the reference image in every frame. Same shape, same color palette, same packaging structure, same logo, same printed text. Do NOT substitute a generic item. Do NOT simplify or redesign. Reproduce the reference image with zero creative interpretation.`,

          // ── PRESENTER & LANGUAGE ───────────────────────────────────────
          `Lip sync: perfectly synchronized with audio at all times. Natural relaxed body language.`,
          `Language${extDialect}: same dialect, accent, and colloquial expressions as all prior segments. No language switch. Authentic TikTok/Reels UGC feel — warm, real, not a polished studio advertisement. No text overlays, no watermarks.`,
        ].join(" ");

      if (extensionIndex < extensionsNeeded) {
        // Dispatch next extension using the task ID from this extension
        const prevExtTaskId = extendTaskIds[extensionIndex - 1];
        const nextIndex = extensionIndex + 1;
        const extCallBackUrl = `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_extend_done&extensionIndex=${nextIndex}`;
        const nextExtTaskId = await dispatchVeo3Extend({
          taskId: prevExtTaskId,
          prompt: veo3Prompt,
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
