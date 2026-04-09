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
/** Each Veo 3 clip is ~8 seconds */
const VEO_CLIP_DURATION_S = 8;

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

/** How many Veo 3 clips are needed for the target video length */
function getTotalClips(videoLength: number): number {
  return Math.max(1, Math.ceil(videoLength / VEO_CLIP_DURATION_S));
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
   VEO 3 — Generate initial clip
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
    model: VEO_MODEL,
    prompt: args.prompt,
    aspect_ratio: kieAspect,
    callBackUrl: args.callBackUrl,
  };

  if (args.productImageUrl) {
    payload.imageUrls = [args.productImageUrl];
    payload.generationType = "REFERENCE_2_VIDEO";
  } else {
    payload.generationType = "TEXT_2_VIDEO";
  }

  console.log(`[UGC-V3-Veo] Generating initial clip, type=${payload.generationType}`);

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

  console.log(`[UGC-V3-Veo] Initial clip task: ${taskId}`);
  return taskId;
}

/* ═══════════════════════════════════════════════════════════
   VEO 3 — Extend clip
═══════════════════════════════════════════════════════════ */

async function dispatchVeo3Extend(args: {
  previousTaskId: string;
  prompt: string;
  callBackUrl: string;
  kieApiKey: string;
}): Promise<string> {
  const payload = {
    taskId: args.previousTaskId,
    prompt: args.prompt,
    model: "lite",
    callBackUrl: args.callBackUrl,
  };

  console.log(`[UGC-V3-Veo] Extending from task: ${args.previousTaskId}`);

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
  const taskId = data?.data?.taskId;
  if (!taskId) throw new Error(`Veo3 extend: no taskId in response: ${JSON.stringify(data).substring(0, 200)}`);

  console.log(`[UGC-V3-Veo] Extend task: ${taskId}`);
  return taskId;
}

/* ═══════════════════════════════════════════════════════════
   HELPER — Extract video URL from KIE callback payload
═══════════════════════════════════════════════════════════ */

function extractVideoUrl(payload: any): string | null {
  const info = payload?.data?.info;
  if (info) {
    const url = info?.resultUrls?.[0] || info?.result_urls?.[0];
    if (url) return url;
  }
  const rjStr = payload?.data?.resultJson || payload?.resultJson;
  if (rjStr) {
    try {
      const rj = typeof rjStr === "string" ? JSON.parse(rjStr) : rjStr;
      const url = rj?.resultUrls?.[0] || rj?.url || rj?.video_url || null;
      if (url) return url;
    } catch (_) { /* ignore */ }
  }
  return payload?.data?.resultUrl || payload?.data?.videoUrl || payload?.data?.url || null;
}

/** Fallback extend prompt when script doesn't provide one */
function buildFallbackExtendPrompt(
  productName: string,
  clipIndex: number,
  presenterGender: string,
  ageRange: string,
  targetCountry: string,
): string {
  const g = (presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
  return clipIndex % 2 === 0
    ? `A ${g} from ${targetCountry}, age ${ageRange}, continues presenting "${productName}" to camera with natural enthusiasm. UGC creator style, handheld selfie shot, warm lighting.`
    : `Close-up product shot of "${productName}" — detailed view highlighting texture, packaging, and quality. Clean background, cinematic lighting, smooth camera movement.`;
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

    // Fire-and-forget helper (same pattern as V2)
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
       Same structure as UGC V2 product_image step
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
      const videoLength = Number(body.videoLength || intakeInputs.videoLength || 30);
      const presenterGender = body.presenterGender || intakeInputs.presenterGender || "female";
      const ageRange = body.ageRange || intakeInputs.ageRange || "25-35";
      const productImageUrl = body.productImageUrl || project.image_url || null;
      const script = body.script || body.selectedScript || intakeInputs.selectedScript;
      const showCaptions = body.showCaptions ?? intakeInputs.showCaptions ?? true;
      const videoType = body.videoType || intakeInputs.videoType || "ugc";
      const resolved = resolveDialect(targetCountry, rawDialect, rawLanguage);

      // 10s → HeyGen routing
      if (videoLength === 10) {
        console.log(`[UGC-V3] 10s video — routing to HeyGen`);
        await sb.from("projects").update({
          text_content: {
            ...textContent,
            intake_inputs: {
              ...intakeInputs,
              productName, description, targetCountry,
              dialect: resolved.dialect, language: resolved.language,
              videoType, videoSize, videoLength, presenterGender, ageRange,
              showCaptions, selectedScript: script, productImageUrl,
            },
          },
          status: "generating",
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        fetch(`${SUPABASE_URL}/functions/v1/generate-hg-video-ad`, {
          method: "POST",
          headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId, step: "timeline",
            productName, description, targetCountry,
            dialect: resolved.dialect, language: resolved.language,
            videoSize, videoLength, presenterGender, ageRange,
            script, productImageUrl, showCaptions, videoType,
          }),
        }).catch(err => console.error("[UGC-V3] HeyGen route error:", err));

        return json({ success: true, step: "heygen_routed", projectId });
      }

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
          totalClips: getTotalClips(videoLength),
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

      console.log(`[UGC-V3] Step 1/2 (ProductImg): ${productName}, ${videoLength}s, ${getTotalClips(videoLength)} clips`);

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
       STEP 2 — VEO 3 INITIAL GENERATION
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
      const videoLength = Number(freshIntake.videoLength || 30);
      const presenterGender = freshIntake.presenterGender || "female";
      const ageRange = freshIntake.ageRange || "25-35";
      const script = freshIntake.selectedScript;
      const totalClips = freshPipeline.totalClips || getTotalClips(videoLength);
      const finalImageUrl = freshPipeline.finalImageUrl || freshPipeline.generatedImageUrl || freshPipeline.productImageUrl || null;

      const veo3Prompt = script?.veo3Prompt ||
        `A ${presenterGender === "male" ? "man" : "woman"} from ${targetCountry}, age ${ageRange}, holds "${productName}" (${description.substring(0, 80)}) up to the camera with an enthusiastic genuine smile. UGC creator selfie style, natural warm lighting.`;

      const callBackUrl = `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_clip_done&clipIndex=0&totalClips=${totalClips}`;

      console.log(`[UGC-V3] Step 2/2 (VeoGenerate): ${videoLength}s, ${totalClips} clips, hasImg=${!!finalImageUrl}`);

      const taskId = await dispatchVeo3Generate({
        prompt: veo3Prompt,
        aspectRatio: videoSize,
        productImageUrl: finalImageUrl,
        callBackUrl,
        kieApiKey: KIE_API_KEY,
      });

      veoDispatched = true;

      // Initialize generated_images slots and store pipeline state
      const imageSlots = Array.from({ length: totalClips }, (_, i) => ({
        url: finalImageUrl || "",
        videoUrl: null,
        type: "video_scene",
        sceneIndex: i,
      }));

      await sb.from("projects").update({
        text_content: {
          ...freshText,
          ugc_v3_pipeline: {
            ...freshPipeline,
            totalClips,
            taskIds: [taskId],
            clips: Array.from({ length: totalClips }, () => ({ status: "pending" })),
            step_state: { ...freshPipeline.step_state, veo_generate: { status: "running", taskId } },
          },
          pipeline: {
            pipelineModel: "veo3_ugc_v3",
            totalScenes: totalClips,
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

      console.log(`[UGC-V3] Step 2/2 (VeoGenerate): Dispatched ✅ taskId=${taskId}, totalClips=${totalClips} — waiting for KIE callback`);
      return json({ success: true, step: "veo_generate", projectId, taskId, totalClips });
    }

    /* ══════════════════════════════════════════════════════════
       WEBHOOK — VEO CLIP DONE (called by KIE when clip completes)
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "veo_clip_done") {
      const clipIndex = parseInt(url.searchParams.get("clipIndex") || "0", 10);
      const totalClips = parseInt(url.searchParams.get("totalClips") || "1", 10);

      const kieState = body?.data?.state || body?.state;
      const isSuccess = kieState === "success" || kieState === "completed" ||
        (body?.code === 200 && (body?.data?.info?.resultUrls?.length || body?.data?.info?.result_urls?.length));
      const isFailure = kieState === "fail" || kieState === "failed" || kieState === "error";

      console.log(`[UGC-V3] Clip ${clipIndex + 1}/${totalClips} callback: state=${kieState}`);

      if (!isSuccess && !isFailure) {
        // Still processing — KIE will call again
        return json({ ok: true, state: kieState });
      }

      if (isFailure) {
        const failMsg = body?.data?.failMsg || body?.data?.errorMsg || "unknown error";
        console.error(`[UGC-V3] Clip ${clipIndex + 1}/${totalClips} failed: ${failMsg}`);

        const { data: proj } = await sb.from("projects")
          .select("user_id, text_content")
          .eq("id", projectId).single();
        if (proj) {
          const videoLength = (proj.text_content as any)?.intake_inputs?.videoLength || 30;
          await sb.rpc("add_credits", {
            p_user_id: proj.user_id,
            p_amount: videoLength,
            p_type: "refund",
            p_description: `UGC V3 clip ${clipIndex + 1}/${totalClips} failed — refund`,
          });
          const tc = (proj.text_content || {}) as any;
          tc.failureReason = `Veo3 clip ${clipIndex + 1} failed: ${failMsg}`;
          await sb.from("projects").update({
            status: "failed", text_content: tc, updated_at: new Date().toISOString(),
          }).eq("id", projectId);
        }
        return json({ ok: true, status: "failed" });
      }

      // SUCCESS — download and store the clip
      const videoUrl = extractVideoUrl(body);
      if (!videoUrl) {
        console.error(`[UGC-V3] Clip ${clipIndex + 1} success but no video URL in payload`);
        return json({ ok: false, error: "no video URL" });
      }

      console.log(`[UGC-V3] Clip ${clipIndex + 1}/${totalClips} done: ${videoUrl.substring(0, 80)}...`);

      const storagePath = totalClips > 1
        ? `video-ads/${projectId}/ugc-v3-clip-${clipIndex}.mp4`
        : `video-ads/${projectId}/ugc-v3-final.mp4`;

      const videoResp = await fetch(videoUrl);
      if (!videoResp.ok) throw new Error(`Failed to download clip ${clipIndex}: HTTP ${videoResp.status}`);
      const videoBytes = new Uint8Array(await videoResp.arrayBuffer());
      await sb.storage.from("landing-images").upload(storagePath, videoBytes, { contentType: "video/mp4", upsert: true });
      const { data: storedUrlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
      const publicClipUrl = storedUrlData.publicUrl;

      console.log(`[UGC-V3] Clip ${clipIndex + 1} stored ✅`);

      // Update generated_images slot
      if (totalClips > 1) {
        const { error: rpcErr } = await sb.rpc("update_scene_video_url", {
          p_project_id: projectId,
          p_scene_index: clipIndex,
          p_video_url: publicClipUrl,
        });
        if (rpcErr) {
          console.warn("[UGC-V3] RPC fallback:", rpcErr.message);
          const { data: p2 } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
          const imgs = ((p2?.generated_images as any[]) || []);
          if (imgs[clipIndex]) imgs[clipIndex].videoUrl = publicClipUrl;
          await sb.from("projects").update({ generated_images: imgs, updated_at: new Date().toISOString() }).eq("id", projectId);
        }
      }

      // Get fresh pipeline state and current taskId
      const { data: pfresh } = await sb.from("projects").select("text_content").eq("id", projectId).single();
      const pfreshText = (pfresh?.text_content || {}) as any;
      const pfreshPipeline = pfreshText.ugc_v3_pipeline || {};
      const taskIds: string[] = pfreshPipeline.taskIds || [];
      const currentTaskId = taskIds[clipIndex] || body?.data?.taskId || body?.taskId || "";

      await sb.from("generation_costs").insert({
        project_id: projectId, model: VEO_MODEL,
        call_type: clipIndex === 0 ? "kie_veo3_generate" : "kie_veo3_extend",
        block_index: clipIndex, cost_usd: 0.10,
      });

      const nextClipIndex = clipIndex + 1;

      if (nextClipIndex < totalClips) {
        // More clips needed — extend
        const freshIntake = pfreshText.intake_inputs || {};
        const productName = freshIntake.productName || "";
        const targetCountry = freshIntake.targetCountry || "";
        const presenterGender = freshIntake.presenterGender || "female";
        const ageRange = freshIntake.ageRange || "25-35";
        const script = freshIntake.selectedScript;

        const extendPrompt = script?.veo3ExtendPrompts?.[clipIndex] ||
          buildFallbackExtendPrompt(productName, nextClipIndex, presenterGender, ageRange, targetCountry);

        const nextCallBackUrl = `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_clip_done&clipIndex=${nextClipIndex}&totalClips=${totalClips}`;

        const extendTaskId = await dispatchVeo3Extend({
          previousTaskId: currentTaskId,
          prompt: extendPrompt,
          callBackUrl: nextCallBackUrl,
          kieApiKey: KIE_API_KEY,
        });

        taskIds[nextClipIndex] = extendTaskId;
        await sb.from("projects").update({
          text_content: {
            ...pfreshText,
            ugc_v3_pipeline: { ...pfreshPipeline, taskIds },
          },
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        console.log(`[UGC-V3] Extend clip ${nextClipIndex + 1}/${totalClips} dispatched ✅ taskId=${extendTaskId}`);
      } else {
        // All clips done
        if (totalClips === 1) {
          const { data: p3 } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
          const imgs3 = ((p3?.generated_images as any[]) || []);
          if (imgs3.length > 0) imgs3[0].videoUrl = publicClipUrl;
          else imgs3.push({ url: "", videoUrl: publicClipUrl, type: "video_scene", sceneIndex: 0 });
          await sb.from("projects").update({
            status: "ready",
            generated_images: imgs3,
            updated_at: new Date().toISOString(),
          }).eq("id", projectId);
          console.log(`[UGC-V3] Single clip done — project READY ✅`);
        } else {
          // Multiple clips — trigger merge
          await sb.from("projects").update({ status: "merging", updated_at: new Date().toISOString() }).eq("id", projectId);
          EdgeRuntime.waitUntil(
            fetch(`${SUPABASE_URL}/functions/v1/merge-video-scenes`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
              body: JSON.stringify({ projectId }),
            }).then(async r => {
              console.log(`[UGC-V3] Merge triggered [${r.status}]`);
            }).catch(async err => {
              console.error("[UGC-V3] Merge error:", err);
              // Fall back to ready state with last clip
              await sb.from("projects").update({ status: "ready", updated_at: new Date().toISOString() }).eq("id", projectId);
            })
          );
          console.log(`[UGC-V3] All ${totalClips} clips done — merge triggered ✅`);
        }
      }

      return json({ ok: true, clipIndex, totalClips, publicClipUrl });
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
          const videoLength = (proj.text_content as any)?.intake_inputs?.videoLength || 30;
          await sb2.rpc("add_credits", {
            p_user_id: proj.user_id,
            p_amount: videoLength,
            p_type: "refund",
            p_description: `UGC V3 pipeline failed — refund (${videoLength}s)`,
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
