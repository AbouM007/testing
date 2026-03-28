import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/* ── Country → Language + Dialect mapping (same as generate-video-ad) ── */

const ORCHESTRATOR_COUNTRY_DIALECT: Record<string, { language: string; dialect: string }> = {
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
  france: { language: "French", dialect: "Metropolitan French" },
  belgium: { language: "French", dialect: "Belgian French" },
  switzerland: { language: "French", dialect: "Swiss French" },
  senegal: { language: "French", dialect: "Senegalese French" },
  cameroon: { language: "French", dialect: "Cameroonian French" },
  "congo (drc)": { language: "French", dialect: "Congolese French" },
  mali: { language: "French", dialect: "Malian French" },
  haiti: { language: "French", dialect: "Haitian French" },
  madagascar: { language: "French", dialect: "Malagasy French" },
  spain: { language: "Spanish", dialect: "Castilian Spanish" },
  mexico: { language: "Spanish", dialect: "Mexican Spanish" },
  colombia: { language: "Spanish", dialect: "Colombian Spanish" },
  argentina: { language: "Spanish", dialect: "Argentine Spanish" },
  chile: { language: "Spanish", dialect: "Chilean Spanish" },
  peru: { language: "Spanish", dialect: "Peruvian Spanish" },
  venezuela: { language: "Spanish", dialect: "Venezuelan Spanish" },
  cuba: { language: "Spanish", dialect: "Cuban Spanish" },
  portugal: { language: "Portuguese", dialect: "European Portuguese" },
  brazil: { language: "Portuguese", dialect: "Brazilian Portuguese" },
  angola: { language: "Portuguese", dialect: "Angolan Portuguese" },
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

function resolveDialectFromCountry(targetCountry?: string, dialect?: string, language?: string): { language: string; dialect?: string } {
  if (dialect) return { language: language || dialect.split(" ")[0], dialect };
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && ORCHESTRATOR_COUNTRY_DIALECT[country]) return ORCHESTRATOR_COUNTRY_DIALECT[country];
  if (language) return { language, dialect: undefined };
  return { language: "English", dialect: "American English" };
}

/* ── Presenter appearance ── */

const COUNTRY_ETHNICITY: Record<string, { ethnicity: string; clothing: string }> = {
  "Moroccan Darija": { ethnicity: "Moroccan North African, olive/tan skin, dark brown eyes, dark hair", clothing: "modern casual clothing" },
  "Algerian Arabic": { ethnicity: "Algerian North African, olive/tan skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Tunisian Arabic": { ethnicity: "Tunisian North African, olive/Mediterranean skin, dark eyes", clothing: "modern casual clothing" },
  "Egyptian Arabic": { ethnicity: "Egyptian, light brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Saudi Arabic": { ethnicity: "Saudi Arabian Gulf, light brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Gulf Arabic": { ethnicity: "Gulf Arab Emirati/Khaliji, light brown skin, dark eyes", clothing: "modern casual clothing" },
  "Levantine Arabic": { ethnicity: "Levantine Arab, fair to olive skin, dark eyes", clothing: "modern casual clothing" },
  "American English": { ethnicity: "American, diverse appearance", clothing: "modern casual clothing" },
  "British English": { ethnicity: "British, fair skin", clothing: "modern casual clothing" },
  "Metropolitan French": { ethnicity: "French European, fair skin", clothing: "modern casual clothing" },
  "Castilian Spanish": { ethnicity: "Spanish European, fair/olive skin, dark hair", clothing: "modern casual clothing" },
  "Mexican Spanish": { ethnicity: "Mexican, tan/olive skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Brazilian Portuguese": { ethnicity: "Brazilian, diverse appearance, tan skin", clothing: "modern casual clothing" },
  "Turkish": { ethnicity: "Turkish, olive skin, dark hair, dark eyes", clothing: "modern casual clothing" },
};

function getPresenterAppearance(language: string, dialect?: string): { ethnicity: string; clothing: string } {
  if (dialect && COUNTRY_ETHNICITY[dialect]) return COUNTRY_ETHNICITY[dialect];
  const l = (language || "").toLowerCase();
  if (l.includes("arabic") || l.includes("darija")) return COUNTRY_ETHNICITY["Egyptian Arabic"];
  if (l.includes("french")) return COUNTRY_ETHNICITY["Metropolitan French"];
  if (l.includes("spanish")) return COUNTRY_ETHNICITY["Castilian Spanish"];
  return { ethnicity: "", clothing: "modern casual clothing" };
}

function getProductSetting(productName: string, description: string): string {
  const text = `${productName} ${description}`.toLowerCase();
  if (/kitchen|cook|bak|food|blender|mixer|oven|pan|pot/.test(text)) return "a modern clean kitchen";
  if (/outdoor|garden|camp|hik|bbq|grill|pool|beach/.test(text)) return "a bright outdoor setting";
  if (/gym|fitness|workout|yoga|sport|protein/.test(text)) return "a modern home gym";
  if (/skincare|cream|serum|lotion|beauty|makeup|cosmetic/.test(text)) return "a clean, well-lit vanity";
  if (/phone|tablet|earbuds|headphone|tech|gadget/.test(text)) return "a modern minimalist desk";
  return "a modern, clean, well-lit interior room";
}

function cleanNarrationText(text: string): string {
  if (!text) return "";
  let cleaned = text.replace(/[•#*_~`]/g, " ").replace(/\[.*?\]/g, "").replace(/[\u{1F600}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  cleaned = cleaned.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, "");
  return cleaned;
}

/* ── HeyGen voice selection ── */

// Map our language names to HeyGen language codes
const LANG_TO_HEYGEN: Record<string, string[]> = {
  "arabic": ["Arabic"],
  "darija": ["Arabic"],
  "french": ["French"],
  "english": ["English"],
  "spanish": ["Spanish"],
  "portuguese": ["Portuguese"],
  "german": ["German"],
  "turkish": ["Turkish"],
  "italian": ["Italian"],
  "dutch": ["Dutch"],
  "russian": ["Russian"],
  "japanese": ["Japanese"],
  "korean": ["Korean"],
  "thai": ["Thai"],
  "vietnamese": ["Vietnamese"],
  "indonesian": ["Indonesian"],
  "polish": ["Polish"],
  "romanian": ["Romanian"],
  "greek": ["Greek"],
  "hindi": ["Hindi"],
  "urdu": ["Urdu"],
};

function getHeyGenLanguageKey(language: string, dialect?: string): string[] {
  const d = (dialect || "").toLowerCase();
  const l = (language || "").toLowerCase();
  // Check dialect first
  for (const [key, values] of Object.entries(LANG_TO_HEYGEN)) {
    if (d.includes(key) || l.includes(key)) return values;
  }
  return ["English"]; // fallback
}

async function findBestVoice(
  heygenApiKey: string,
  language: string,
  dialect?: string,
  presenterGender?: string
): Promise<string | null> {
  try {
    const resp = await fetch("https://api.heygen.com/v2/voices", {
      headers: { accept: "application/json", "x-api-key": heygenApiKey },
    });
    if (!resp.ok) {
      console.warn(`[HeyGen] Failed to list voices: ${resp.status}`);
      return null;
    }
    const data = await resp.json();
    const voices = data?.data?.voices || [];
    
    const targetLangs = getHeyGenLanguageKey(language, dialect);
    const targetGender = (presenterGender || "female").toLowerCase();
    
    // Filter by language match
    const langMatches = voices.filter((v: any) =>
      targetLangs.some((tl: string) => 
        (v.language || "").toLowerCase().includes(tl.toLowerCase())
      )
    );
    
    // Then try to match gender
    const genderMatches = langMatches.filter((v: any) =>
      (v.gender || "").toLowerCase() === targetGender
    );
    
    if (genderMatches.length > 0) {
      console.log(`[HeyGen] Found ${genderMatches.length} voices matching lang=${targetLangs} gender=${targetGender}`);
      return genderMatches[0].voice_id;
    }
    if (langMatches.length > 0) {
      console.log(`[HeyGen] Found ${langMatches.length} voices matching lang=${targetLangs} (any gender)`);
      return langMatches[0].voice_id;
    }
    
    // Fallback: any English voice
    const englishVoices = voices.filter((v: any) => 
      (v.language || "").toLowerCase().includes("english") &&
      (v.gender || "").toLowerCase() === targetGender
    );
    if (englishVoices.length > 0) return englishVoices[0].voice_id;
    
    // Last resort: first available voice
    if (voices.length > 0) return voices[0].voice_id;
    
    return null;
  } catch (err) {
    console.error("[HeyGen] Error fetching voices:", err);
    return null;
  }
}

/* ── Upload talking photo to HeyGen ── */

async function uploadTalkingPhoto(heygenApiKey: string, imageUrl: string): Promise<string | null> {
  try {
    // Download the image first
    const imgResp = await fetch(imageUrl);
    if (!imgResp.ok) {
      console.warn(`[HeyGen] Failed to download image for talking photo: ${imgResp.status}`);
      return null;
    }
    const imageBlob = await imgResp.blob();
    
    const formData = new FormData();
    formData.append("file", imageBlob, "talking-photo.png");
    
    const resp = await fetch("https://api.heygen.com/v1/talking_photo", {
      method: "POST",
      headers: {
        "x-api-key": heygenApiKey,
      },
      body: formData,
    });
    
    if (!resp.ok) {
      const errText = await resp.text();
      console.warn(`[HeyGen] Upload talking photo failed [${resp.status}]: ${errText.substring(0, 300)}`);
      return null;
    }
    
    const data = await resp.json();
    const talkingPhotoId = data?.data?.talking_photo_id;
    console.log(`[HeyGen] Talking photo uploaded: ${talkingPhotoId}`);
    return talkingPhotoId;
  } catch (err) {
    console.error("[HeyGen] Error uploading talking photo:", err);
    return null;
  }
}

/* ── First frame generation (Nano Banana 2 via Kie.ai) ── */

const FIRST_FRAME_TIMEOUT_MS = 90000;

async function generateFirstFrame(args: {
  projectId: string;
  productImageUrl: string;
  productName: string;
  productDescription: string;
  presenterGender: string;
  ageRange: string;
  language: string;
  dialect?: string;
  targetCountry: string;
  aspectRatio: string;
  frameDescription: string;
  storageSuffix: string;
  referenceFrameUrl?: string;
  sb: any;
}): Promise<string | null> {
  return Promise.race([
    _generateFirstFrameInner(args),
    new Promise<null>((resolve) => {
      setTimeout(() => {
        console.warn(`[FirstFrame] Hard timeout (${FIRST_FRAME_TIMEOUT_MS / 1000}s) for ${args.storageSuffix}`);
        resolve(null);
      }, FIRST_FRAME_TIMEOUT_MS);
    }),
  ]);
}

async function _generateFirstFrameInner(args: {
  projectId: string;
  productImageUrl: string;
  productName: string;
  productDescription: string;
  presenterGender: string;
  ageRange: string;
  language: string;
  dialect?: string;
  targetCountry: string;
  aspectRatio: string;
  frameDescription: string;
  storageSuffix: string;
  referenceFrameUrl?: string;
  sb: any;
}): Promise<string | null> {
  const { projectId, productImageUrl, productName, productDescription, presenterGender, ageRange, language, dialect, targetCountry, aspectRatio, frameDescription, storageSuffix, referenceFrameUrl, sb } = args;
  const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
  if (!KIE_API_KEY) {
    console.warn("[FirstFrame] KIE_API_KEY not configured");
    return null;
  }

  try {
    const appearance = getPresenterAppearance(language, dialect);
    const setting = getProductSetting(productName, productDescription);
    const genderLabel = (presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
    const orient = aspectRatio === "16:9" ? "landscape 16:9" : aspectRatio === "1:1" ? "square 1:1" : "portrait 9:16";

    const characterConsistencyNote = referenceFrameUrl
      ? `CRITICAL CHARACTER CONSISTENCY: The presenter must be the EXACT SAME person as in the reference image.`
      : "";

    const framePrompt = `Generate a photorealistic ${orient} image of a ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}, wearing ${appearance.clothing}, in ${setting}. ${frameDescription} The product must look EXACTLY like the product reference image. Medium shot, waist-up framing, natural lighting, looking at camera. UGC selfie-style. No text overlays. ${characterConsistencyNote}`;

    console.log(`[FirstFrame] Generating ${storageSuffix} for project ${projectId}`);

    let kieAspectRatio = "9:16";
    if (aspectRatio === "16:9") kieAspectRatio = "16:9";
    else if (aspectRatio === "1:1") kieAspectRatio = "1:1";

    const imageInputs: string[] = [productImageUrl];
    if (referenceFrameUrl) imageInputs.push(referenceFrameUrl);

    const createResp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${KIE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "nano-banana-2",
        input: {
          prompt: framePrompt,
          image_input: imageInputs,
          aspect_ratio: kieAspectRatio,
          resolution: "1K",
          output_format: "png",
        },
      }),
    });

    if (!createResp.ok) {
      const errText = await createResp.text();
      console.warn(`[FirstFrame] Kie createTask failed [${createResp.status}]: ${errText.substring(0, 300)}`);
      return null;
    }

    const createData = await createResp.json();
    const taskId = createData?.data?.taskId;
    if (!taskId) {
      console.warn(`[FirstFrame] No taskId from Kie`);
      return null;
    }

    console.log(`[FirstFrame] Kie task: ${taskId}, polling...`);

    const MAX_POLLS = 25;
    const POLL_INTERVAL_MS = 4000;

    for (let i = 0; i < MAX_POLLS; i++) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

      const pollResp = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`, {
        headers: { "Authorization": `Bearer ${KIE_API_KEY}` },
      });

      if (!pollResp.ok) continue;

      const pollData = await pollResp.json();
      const state = pollData?.data?.state || pollData?.data?.status;

      if (state === "waiting" || state === "processing" || state === "running" || state === "queued") continue;
      if (state === "fail" || state === "failed" || state === "error") {
        console.warn(`[FirstFrame] Task ${taskId} failed`);
        return null;
      }

      if (state === "success" || state === "completed") {
        let imageUrl: string | null = null;
        const resultJsonStr = pollData?.data?.resultJson;
        if (resultJsonStr) {
          try {
            const resultJson = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
            imageUrl = resultJson?.resultUrls?.[0] || resultJson?.url || null;
          } catch {}
        }
        if (!imageUrl) {
          imageUrl = pollData?.data?.resultUrl || pollData?.data?.imageUrl || pollData?.data?.url || null;
        }
        if (!imageUrl) return null;

        const imgResp = await fetch(imageUrl);
        if (!imgResp.ok) return null;
        const imageBytes = new Uint8Array(await imgResp.arrayBuffer());
        const storagePath = `video-ads/${projectId}/${storageSuffix}`;

        await sb.storage.from("landing-images").upload(storagePath, imageBytes, {
          contentType: "image/png", upsert: true,
        });

        const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
        console.log(`[FirstFrame] Stored: ${urlData.publicUrl}`);

        await sb.from("generation_costs").insert({
          project_id: projectId,
          model: "nano-banana-2",
          call_type: "kie_nano_banana_first_frame",
          block_index: 0,
          cost_usd: 0.04,
        });

        return urlData.publicUrl;
      }
    }

    console.warn(`[FirstFrame] Task ${taskId} timed out`);
    return null;
  } catch (frameErr) {
    console.warn(`[FirstFrame] Error:`, frameErr);
    return null;
  }
}

/* ── AI scene planner for 30s videos ── */

async function planScenes(args: {
  narration: string;
  productName: string;
  description: string;
  presenterGender: string;
}): Promise<{ scene1Narration: string; scene2Narration: string } | null> {
  const hasMarker = args.narration.includes("||");
  if (hasMarker) {
    const [part1, part2] = args.narration.split("||").map(s => s.trim());
    return { scene1Narration: part1, scene2Narration: part2 };
  }

  const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
  if (!KIE_API_KEY) return null;

  try {
    const prompt = `Split this 30-second narration into TWO equal 15-second parts. Split ONLY between complete sentences.

NARRATION: "${args.narration}"

Return JSON: { "scene1Narration": "first half", "scene2Narration": "second half" }`;

    const aiResp = await fetch("https://api.kie.ai/gemini-2.5-flash/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${KIE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gemini-2.5-flash",
        messages: [
          { role: "system", content: "Return ONLY valid JSON, no markdown." },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (aiResp.ok) {
      const aiData = await aiResp.json();
      const rawContent = aiData.choices?.[0]?.message?.content || "";
      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) return JSON.parse(jsonMatch[0]);
    }
  } catch {}
  return null;
}

/* ── Main orchestrator ── */

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let _projectId: string | null = null;
  try {
    const body = await req.json();
    const {
      projectId, productName, productDescription, description: descAlias,
      language: rawLanguage, targetCountry, dialect: rawDialect,
      videoSize, videoLength, presenterGender, ageRange,
      script, productImageUrl: bodyImageUrl, brandColor,
    } = body;
    _projectId = projectId;

    const description = productDescription || descAlias || "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const HEYGEN_API_KEY = Deno.env.get("HEYGEN_API_KEY");
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    if (!HEYGEN_API_KEY) throw new Error("HEYGEN_API_KEY is not configured");

    const resolved = resolveDialectFromCountry(targetCountry, rawDialect, rawLanguage);
    const language = resolved.language;
    const dialect = resolved.dialect;

    let narration = cleanNarrationText(script?.narration || "");
    if ((script?.narration || "").includes("||") && !narration.includes("||")) {
      const originalParts = (script?.narration || "").split("||");
      if (originalParts.length === 2) {
        narration = cleanNarrationText(originalParts[0]) + " || " + cleanNarrationText(originalParts[1]);
      }
    }

    const veoAspectRatio = videoSize || "9:16";
    const effectiveVideoLength = videoLength || 15;

    // Get product image
    const { data: existingProject } = await sb.from("projects").select("image_url").eq("id", projectId).single();
    const productImageUrl = existingProject?.image_url || bodyImageUrl || null;

    // Log script + timeline costs
    await Promise.all([
      sb.from("generation_costs").insert({
        project_id: projectId, model: "kie-gemini-2.5-flash",
        call_type: "kie_text_script", cost_usd: 0.003,
      }),
      sb.from("generation_costs").insert({
        project_id: projectId, model: "kie-gemini-2.5-flash",
        call_type: "kie_text_timeline", cost_usd: 0.003,
      }),
    ]);

    // Step 1: Find the best HeyGen voice for this language/gender
    console.log(`[NewVideoAd] Finding voice for lang=${language} dialect=${dialect} gender=${presenterGender}`);
    const voiceId = await findBestVoice(HEYGEN_API_KEY, language, dialect, presenterGender);
    if (!voiceId) {
      throw new Error("Could not find a suitable HeyGen voice for the selected language");
    }
    console.log(`[NewVideoAd] Selected voice: ${voiceId}`);

    // Step 2: Generate first frame via Nano Banana 2
    const pronoun = (presenterGender || "female").toLowerCase() === "female" ? "She" : "He";
    const frameDescription = `${pronoun} is holding and presenting the product shown in the reference image near ${(presenterGender || "female").toLowerCase() === "female" ? "her" : "his"} face with a friendly, excited expression.`;

    let firstFrameUrl: string | null = null;
    if (productImageUrl) {
      firstFrameUrl = await generateFirstFrame({
        projectId, productImageUrl, productName, productDescription: description,
        presenterGender: presenterGender || "female", ageRange: ageRange || "25-35",
        language, dialect, targetCountry, aspectRatio: veoAspectRatio,
        frameDescription, storageSuffix: "first-frame.png", sb,
      });
      console.log(`[NewVideoAd] First frame: ${firstFrameUrl ? "SUCCESS" : "FAILED — using product image"}`);
    }

    const imageForTalkingPhoto = firstFrameUrl || productImageUrl;
    if (!imageForTalkingPhoto) {
      throw new Error("No image available for talking photo generation");
    }

    // Step 3: Upload first frame to HeyGen as a talking photo
    console.log(`[NewVideoAd] Uploading talking photo to HeyGen...`);
    const talkingPhotoId = await uploadTalkingPhoto(HEYGEN_API_KEY, imageForTalkingPhoto);
    if (!talkingPhotoId) {
      throw new Error("Failed to upload talking photo to HeyGen");
    }

    // Step 4: Build HeyGen video request
    // Dimensions based on aspect ratio
    let dimension = { width: 1080, height: 1920 }; // 9:16
    if (veoAspectRatio === "16:9") dimension = { width: 1920, height: 1080 };
    else if (veoAspectRatio === "1:1") dimension = { width: 1080, height: 1080 };

    let videoInputs: any[] = [];

    if (effectiveVideoLength >= 30) {
      // 30s: split into 2 scenes
      const scenePlan = await planScenes({
        narration, productName, description,
        presenterGender: presenterGender || "female",
      });

      const sentences = narration.replace(" || ", ". ").split(/(?<=[.!?。])\s+/);
      const midIdx = Math.ceil(sentences.length / 2);
      const scene1Narration = scenePlan?.scene1Narration || sentences.slice(0, midIdx).join(" ");
      const scene2Narration = scenePlan?.scene2Narration || sentences.slice(midIdx).join(" ");

      videoInputs = [
        {
          character: {
            type: "talking_photo",
            talking_photo_id: talkingPhotoId,
            talking_photo_style: "normal",
          },
          voice: {
            type: "text",
            input_text: scene1Narration,
            voice_id: voiceId,
          },
        },
        {
          character: {
            type: "talking_photo",
            talking_photo_id: talkingPhotoId,
            talking_photo_style: "normal",
          },
          voice: {
            type: "text",
            input_text: scene2Narration,
            voice_id: voiceId,
          },
        },
      ];

      // Update project with scene data
      await sb.from("projects").update({
        text_content: {
          intake_inputs: {
            dialect, videoType: "ugc", videoSize: veoAspectRatio, videoLength: effectiveVideoLength,
            presenterGender, ageRange,
            selectedScript: { ...script, narration },
          },
          pipeline: {
            totalScenes: 2, aspectRatio: veoAspectRatio, pipelineModel: "heygen",
            completedScenes: 0,
            sceneConfigs: [
              { narration: scene1Narration, durationSeconds: 15 },
              { narration: scene2Narration, durationSeconds: 15 },
            ],
          },
        },
        generated_images: [
          { url: imageForTalkingPhoto, videoUrl: null, type: "video_scene", sceneIndex: 0, narration: scene1Narration, durationMs: 15000, videoDurationSeconds: 15 },
          { url: imageForTalkingPhoto, videoUrl: null, type: "video_scene", sceneIndex: 1, narration: scene2Narration, durationMs: 15000, videoDurationSeconds: 15 },
        ],
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);
    } else {
      // 15s: single scene
      videoInputs = [
        {
          character: {
            type: "talking_photo",
            talking_photo_id: talkingPhotoId,
            talking_photo_style: "normal",
          },
          voice: {
            type: "text",
            input_text: narration,
            voice_id: voiceId,
          },
        },
      ];

      await sb.from("projects").update({
        text_content: {
          intake_inputs: {
            dialect, videoType: "ugc", videoSize: veoAspectRatio, videoLength: effectiveVideoLength,
            presenterGender, ageRange,
            selectedScript: { ...script, narration },
          },
          pipeline: {
            totalScenes: 1, aspectRatio: veoAspectRatio, pipelineModel: "heygen",
            sceneConfigs: [{ narration, durationSeconds: effectiveVideoLength }],
          },
        },
        generated_images: [{
          url: imageForTalkingPhoto, videoUrl: null, type: "video_scene", sceneIndex: 0,
          narration, durationMs: effectiveVideoLength * 1000, videoDurationSeconds: effectiveVideoLength,
        }],
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);
    }

    // Step 5: Submit video to HeyGen
    console.log(`[NewVideoAd] Submitting to HeyGen v2/video/generate (${videoInputs.length} scene(s))...`);

    const heygenResp = await fetch("https://api.heygen.com/v2/video/generate", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "x-api-key": HEYGEN_API_KEY,
      },
      body: JSON.stringify({
        video_inputs: videoInputs,
        dimension,
        test: false,
      }),
    });

    if (!heygenResp.ok) {
      const errText = await heygenResp.text();
      throw new Error(`HeyGen video generation failed [${heygenResp.status}]: ${errText.substring(0, 500)}`);
    }

    const heygenData = await heygenResp.json();
    const videoId = heygenData?.data?.video_id;
    if (!videoId) {
      throw new Error(`HeyGen returned no video_id: ${JSON.stringify(heygenData).substring(0, 300)}`);
    }

    console.log(`[NewVideoAd] HeyGen video submitted: ${videoId}`);

    // Save video_id to project for polling
    const existingTextContent = (await sb.from("projects").select("text_content").eq("id", projectId).single())?.data?.text_content as any || {};
    existingTextContent.pipeline = existingTextContent.pipeline || {};
    existingTextContent.pipeline.heygenVideoId = videoId;
    await sb.from("projects").update({
      text_content: existingTextContent,
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // Step 6: Fire polling function in background
    EdgeRuntime.waitUntil(
      fetch(`${supabaseUrl}/functions/v1/poll-heygen-video`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${supabaseServiceKey}`,
        },
        body: JSON.stringify({ projectId, videoId }),
      }).then(async (r) => {
        const t = await r.text();
        console.log(`[NewVideoAd] poll-heygen-video response [${r.status}]: ${t.substring(0, 200)}`);
      }).catch((err) => {
        console.error("[NewVideoAd] Failed to start polling:", err);
      })
    );

    console.log(`[NewVideoAd] Orchestrator done. HeyGen video ${videoId} queued for polling.`);
    return new Response(JSON.stringify({
      success: true, pipelineStarted: true, pipelineModel: "heygen",
      heygenVideoId: videoId, totalScenes: videoInputs.length,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("generate-new-video-ad error:", err);
    try {
      if (_projectId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);
        const proj = await sb.from("projects").select("user_id, text_content").eq("id", _projectId).single();
        if (proj.data) {
          const refundAmount = (body?.videoLength ?? 15) >= 30 ? 25 : 15;
          await sb.rpc("add_credits", {
            p_user_id: proj.data.user_id, p_amount: refundAmount,
            p_type: "refund", p_description: `New video ad generation failed — refund (${refundAmount} credits)`,
          });
        }
        const textContent = (proj.data?.text_content || {}) as Record<string, any>;
        textContent.failureReason = "Something went wrong during video generation. Please try again.";
        await sb.from("projects").update({ status: "failed", text_content: textContent }).eq("id", _projectId);
        await sb.from("generation_failures").insert({
          project_id: _projectId, user_id: proj.data?.user_id || "",
          error_summary: `HeyGen orchestrator error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    } catch (cleanupErr) {
      console.error("Cleanup failed:", cleanupErr);
    }

    return new Response(JSON.stringify({ error: "Video generation failed. Please try again later." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
