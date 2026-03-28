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

function timestampToSeconds(timestamp?: string): number {
  if (!timestamp) return 0;
  const parts = timestamp.split(":").map((p) => Number(p.trim()));
  if (parts.length === 2) return (parts[0] || 0) * 60 + (parts[1] || 0);
  return Number(timestamp) || 0;
}

type TimelineEntry = {
  timestamp?: string;
  visual?: string;
  textOverlay?: string;
  narration?: string;
  transition?: string;
};

type SceneWindow = {
  kind: "aroll" | "broll";
  start: number;
  end: number;
};

type ScenePlan = {
  kind: "aroll" | "broll";
  start: number;
  end: number;
  duration: number;
  narration: string;
  visual: string;
  textOverlay?: string;
  transition?: string;
  backgroundUrl: string;
};

function getSceneWindows(videoLength: number): SceneWindow[] {
  return videoLength >= 30
    ? [
        { kind: "aroll", start: 0, end: 10 },
        { kind: "broll", start: 10, end: 20 },
        { kind: "aroll", start: 20, end: 30 },
      ]
    : [
        { kind: "aroll", start: 0, end: 4 },
        { kind: "broll", start: 4, end: 10 },
        { kind: "aroll", start: 10, end: 15 },
      ];
}

function splitNarrationIntoChunks(narration: string, chunkCount: number): string[] {
  const cleaned = cleanNarrationText(narration);
  if (!cleaned) return Array.from({ length: chunkCount }, () => "");

  const pipeParts = cleaned.split("||").map((part) => cleanNarrationText(part)).filter(Boolean);
  if (pipeParts.length === chunkCount) return pipeParts;
  if (pipeParts.length === 2 && chunkCount === 3) {
    return [pipeParts[0], "", pipeParts[1]];
  }

  const sentences = cleaned
    .split(/(?<=[.!?؟])\s+/)
    .map((part) => cleanNarrationText(part))
    .filter(Boolean);

  if (sentences.length >= chunkCount) {
    const buckets = Array.from({ length: chunkCount }, () => [] as string[]);
    sentences.forEach((sentence, index) => {
      buckets[Math.min(index, chunkCount - 1)].push(sentence);
    });
    return buckets.map((bucket) => bucket.join(" ").trim());
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  const approxChunkSize = Math.max(1, Math.ceil(words.length / chunkCount));
  return Array.from({ length: chunkCount }, (_, index) =>
    words.slice(index * approxChunkSize, (index + 1) * approxChunkSize).join(" ").trim()
  );
}

function buildScenePlans(args: {
  timeline?: TimelineEntry[];
  narration: string;
  videoLength: number;
  arollBackgroundUrl: string;
  brollBackgroundUrl: string;
}): ScenePlan[] {
  const { timeline = [], narration, videoLength, arollBackgroundUrl, brollBackgroundUrl } = args;
  const windows = getSceneWindows(videoLength);
  const normalizedTimeline = timeline
    .map((entry) => ({
      ...entry,
      startSec: timestampToSeconds(entry.timestamp),
      narration: cleanNarrationText(entry.narration || ""),
      visual: (entry.visual || "").trim(),
      textOverlay: (entry.textOverlay || "").trim(),
      transition: (entry.transition || "").trim(),
    }))
    .sort((a, b) => a.startSec - b.startSec);

  const fallbackChunks = splitNarrationIntoChunks(narration, windows.length);

  return windows.map((window, index) => {
    const sceneEntries = normalizedTimeline.filter((entry) => entry.startSec >= window.start && entry.startSec < window.end);
    const sceneNarration = cleanNarrationText(
      sceneEntries.map((entry) => entry.narration).filter(Boolean).join(" ") || fallbackChunks[index] || ""
    );
    const sceneVisual = sceneEntries.map((entry) => entry.visual).filter(Boolean).join(" | ").trim()
      || (window.kind === "broll"
        ? "Product-only B-roll scene focused on the product details and usage"
        : "Presenter speaking directly to camera while showing the product naturally");

    return {
      kind: window.kind,
      start: window.start,
      end: window.end,
      duration: window.end - window.start,
      narration: sceneNarration,
      visual: sceneVisual,
      textOverlay: sceneEntries.map((entry) => entry.textOverlay).find(Boolean),
      transition: sceneEntries.map((entry) => entry.transition).find(Boolean),
      backgroundUrl: window.kind === "broll" ? brollBackgroundUrl : arollBackgroundUrl,
    };
  });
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

/* ── Upload talking photo removed — using Video Agent instead ── */

function isDataUrl(value?: string | null): value is string {
  return !!value && /^data:/i.test(value);
}

function getExtensionFromMime(mime: string): string {
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  return "png";
}

async function resolveAssetSource(fileSource: string): Promise<{ fileBuffer: ArrayBuffer; mime: string; fileName: string } | null> {
  try {
    if (isDataUrl(fileSource)) {
      const mimeMatch = fileSource.match(/^data:([^;]+);base64,/i);
      const mime = mimeMatch?.[1] || "image/png";
      const base64 = fileSource.replace(/^data:[^;]+;base64,/i, "");
      const binary = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      return {
        fileBuffer: binary.buffer,
        mime,
        fileName: `reference.${getExtensionFromMime(mime)}`,
      };
    }

    const fileResp = await fetch(fileSource);
    if (!fileResp.ok) {
      console.warn(`[HeyGen] Failed to download asset for upload: ${fileResp.status}`);
      return null;
    }

    const fileBlob = await fileResp.blob();
    const mime = fileBlob.type || "image/png";
    const fileBuffer = await fileBlob.arrayBuffer();
    const pathname = (() => {
      try {
        return new URL(fileSource).pathname;
      } catch {
        return "";
      }
    })();
    const fromPath = pathname.split("/").pop()?.trim();

    return {
      fileBuffer,
      mime,
      fileName: fromPath || `reference.${getExtensionFromMime(mime)}`,
    };
  } catch (err) {
    console.error("[HeyGen] Error resolving asset source:", err);
    return null;
  }
}

async function uploadHeyGenAsset(heygenApiKey: string, fileSource: string): Promise<string | null> {
  try {
    const resolved = await resolveAssetSource(fileSource);
    if (!resolved) {
      return null;
    }

    const binaryBody = new Uint8Array(resolved.fileBuffer);

    const tryParseAssetId = async (resp: Response, mode: string): Promise<string | null> => {
      if (!resp.ok) {
        const errText = await resp.text();
        console.warn(`[HeyGen] Upload asset failed via ${mode} [${resp.status}]: ${errText.substring(0, 300)}`);
        return null;
      }

      const data = await resp.json();
      const assetId = data?.data?.id || data?.data?.asset_id || data?.id || null;
      if (!assetId) {
        console.warn(`[HeyGen] Upload asset via ${mode} succeeded but no asset id was returned`);
        return null;
      }

      console.log(`[HeyGen] Asset uploaded via ${mode}: ${assetId}`);
      return assetId;
    };

    const rawResp = await fetch("https://upload.heygen.com/v1/asset", {
      method: "POST",
      headers: {
        "X-API-KEY": heygenApiKey,
        "Content-Type": resolved.mime,
        "Content-Disposition": `attachment; filename="${resolved.fileName.replace(/\"/g, "")}"`,
      },
      body: binaryBody,
    });

    const rawAssetId = await tryParseAssetId(rawResp, "raw-binary");
    if (rawAssetId) return rawAssetId;

    const fallbackFormData = new FormData();
    fallbackFormData.append(
      "content",
      new Blob([resolved.fileBuffer], { type: resolved.mime }),
      resolved.fileName,
    );

    const fallbackResp = await fetch("https://upload.heygen.com/v1/asset", {
      method: "POST",
      headers: {
        "X-API-KEY": heygenApiKey,
      },
      body: fallbackFormData,
    });

    return await tryParseAssetId(fallbackResp, "multipart-content");
  } catch (err) {
    console.error("[HeyGen] Error uploading asset:", err);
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

/* planScenes removed — HeyGen handles the full narration in a single call */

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
      script, timeline, productImageUrl: bodyImageUrl, productImageBase64, brandColor,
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

    const { data: existingProject } = await sb.from("projects").select("image_url").eq("id", projectId).single();
    const productImageUrl = existingProject?.image_url || bodyImageUrl || null;
    const productImageSource = productImageBase64 || productImageUrl || "";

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

    // Voice selection not needed — Video Agent handles it from the prompt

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

    const fullScript = cleanNarrationText(narration.replace(/\s*\|\|\s*/g, " "));

    // ── Build Video Agent prompt ──
    const scenePlans = buildScenePlans({
      timeline,
      narration,
      videoLength: effectiveVideoLength,
      arollBackgroundUrl: firstFrameUrl || productImageUrl || "",
      brollBackgroundUrl: productImageUrl || "",
    });

    // Map aspect ratio to orientation
    let orientation = "portrait";
    if (veoAspectRatio === "16:9") orientation = "landscape";
    else if (veoAspectRatio === "1:1") orientation = "square";

    const appearance = getPresenterAppearance(language, dialect);
    const genderLabel = (presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
    const possessive = (presenterGender || "female").toLowerCase() === "female" ? "her" : "his";
    const setting = getProductSetting(productName, description);

    // ── AI-generated second-by-second choreography (same quality as old flow) ──
    let choreography = "";
    const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

    if (KIE_API_KEY) {
      try {
        const useABA = effectiveVideoLength <= 15;
        const segmentStructure = useABA
          ? `This is a 3-SEGMENT video with smooth camera transitions (A-roll → B-roll → A-roll):

SEGMENT 1 — A-ROLL HOOK (0-4 seconds):
- Medium shot, waist-up of the presenter facing camera
- The presenter picks up the product and starts talking excitedly about it
- UGC selfie-style, natural feel

SEGMENT 2 — B-ROLL PRODUCT IN ACTION (4-10 seconds):
- Camera SMOOTHLY transitions to a CLOSE-UP showing the product ACTIVELY BEING USED in real time
- This MUST be DYNAMIC VIDEO with visible MOVEMENT — hands opening, applying, pouring, pressing buttons, assembling, or demonstrating the product
- DO NOT show a static image of the product — show it IN MOTION, being interacted with
- The presenter's HANDS must be visible and actively manipulating the product throughout
- The voiceover CONTINUES in the background — the presenter keeps talking but the camera focuses on the product in use
- Show real usage scenarios: unboxing, applying to skin, cooking with it, plugging in, turning on, squeezing, spreading, etc.

SEGMENT 3 — A-ROLL CTA (10-15 seconds):
- Camera SMOOTHLY transitions back to the presenter's face (medium shot, waist-up)
- The presenter delivers the final call-to-action directly to camera
- Ends with a confident smile holding the product up`
          : `This is a 3-SEGMENT video (30 seconds total) with A-roll → B-roll → A-roll:

SEGMENT 1 — A-ROLL HOOK (0-10 seconds):
- Medium shot, waist-up of the presenter facing camera
- The presenter picks up the product and starts talking excitedly, introducing it
- UGC selfie-style, natural feel, high energy

SEGMENT 2 — B-ROLL PRODUCT IN ACTION (10-20 seconds):
- Camera SMOOTHLY transitions to a CLOSE-UP showing the product ACTIVELY BEING USED in real time
- This MUST be DYNAMIC VIDEO with visible MOVEMENT — hands opening, applying, pouring, pressing buttons, assembling, or demonstrating the product
- DO NOT show a static image of the product — show it IN MOTION, being interacted with
- The presenter's HANDS must be visible and actively manipulating the product throughout
- The voiceover CONTINUES — presenter keeps talking while camera focuses on product in use
- Show real usage scenarios: unboxing, applying to skin, cooking with it, plugging in, turning on, squeezing, spreading, etc.

SEGMENT 3 — A-ROLL CTA (20-30 seconds):
- Camera SMOOTHLY transitions back to the presenter's face (medium shot, waist-up)
- The presenter delivers the final call-to-action directly to camera
- After last word, the presenter smiles confidently holding the product up`;

        const choreographyPrompt = `You are a professional UGC video director. Create a PRECISE second-by-second video direction.

PRODUCT: "${productName}"
PRODUCT DESCRIPTION: "${description}"
NARRATION SCRIPT: "${fullScript}"
VIDEO LENGTH: ${effectiveVideoLength} seconds
PRESENTER: ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}
SETTING: ${setting}

${segmentStructure}

CRITICAL RULES:
- The voiceover MUST fill 95% of the video — virtually NO silence
- The narration is spoken at a fast, energetic, conversational pace (1.15x-1.25x normal speed)
- Distribute the narration words across ALL segments so the voice NEVER stops
- The product "${productName}" must be visible in EVERY segment
- After the VERY LAST word, the presenter has only 0.5-1 second of silent smile

For EACH segment specify:
1. The EXACT words being spoken during that segment (distribute the full narration evenly)
2. PRECISE physical actions and camera framing
3. Product state and positioning
4. Facial expression

Return a JSON object:
{
  "segments": [
    {
      "timeRange": "0-4s",
      "segmentType": "aroll_hook",
      "spokenWords": "exact words spoken",
      "cameraFraming": "medium shot waist-up / close-up product / etc",
      "presenterAction": "what the presenter does",
      "productState": "how the product is positioned/used",
      "facialExpression": "specific expression"
    }
  ]
}`;

        const kieModel = "gemini-2.5-flash";
        const aiResp = await fetch(`https://api.kie.ai/${kieModel}/v1/chat/completions`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${KIE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: kieModel,
            messages: [
              { role: "system", content: "You are a meticulous video director. Return ONLY valid JSON, no markdown." },
              { role: "user", content: choreographyPrompt },
            ],
          }),
        });

        if (aiResp.ok) {
          const aiData = await aiResp.json();
          const rawContent = aiData.choices?.[0]?.message?.content || "";
          const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            const segments = parsed.segments || [];

            await sb.from("generation_costs").insert({
              project_id: projectId,
              model: "kie-gemini-2.5-flash",
              call_type: "kie_text_choreography",
              input_tokens: aiData.usage?.prompt_tokens || 0,
              output_tokens: aiData.usage?.completion_tokens || 0,
              cost_usd: 0.002,
            });

            choreography = "\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):\n";
            for (const seg of segments) {
              const typeLabel = seg.segmentType === "broll_demo" ? "B-ROLL (PRODUCT CLOSE-UP)" :
                                seg.segmentType === "aroll_hook" ? "A-ROLL (PRESENTER ON CAMERA)" :
                                seg.segmentType === "aroll_cta" ? "A-ROLL (PRESENTER ON CAMERA)" : "SEGMENT";
              choreography += `\n[${seg.timeRange}] — ${typeLabel}\n`;
              choreography += `  CAMERA: ${seg.cameraFraming || "medium shot"}\n`;
              choreography += `  SPOKEN: "${seg.spokenWords}"\n`;
              choreography += `  ACTION: ${seg.presenterAction}\n`;
              choreography += `  PRODUCT: ${seg.productState}\n`;
              choreography += `  EXPRESSION: ${seg.facialExpression}\n`;
            }
            console.log(`[NewVideoAd] AI-generated choreography: ${segments.length} segments`);
          }
        } else {
          console.warn(`[NewVideoAd] Choreography AI call failed [${aiResp.status}], using fallback`);
        }
      } catch (choreoErr) {
        console.warn("[NewVideoAd] Choreography error:", choreoErr);
      }
    }

    // Fallback choreography if AI generation failed
    if (!choreography) {
      const narrationWords = fullScript.split(/\s+/);
      if (effectiveVideoLength <= 15) {
        const seg1Words = narrationWords.slice(0, Math.ceil(narrationWords.length * 0.3)).join(" ");
        const seg2Words = narrationWords.slice(Math.ceil(narrationWords.length * 0.3), Math.ceil(narrationWords.length * 0.7)).join(" ");
        const seg3Words = narrationWords.slice(Math.ceil(narrationWords.length * 0.7)).join(" ");
        choreography = `\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):

[0-4s] — A-ROLL (PRESENTER ON CAMERA)
  CAMERA: Medium shot, waist-up, UGC selfie angle
  SPOKEN: "${seg1Words}"
  ACTION: The presenter picks up "${productName}" and holds it next to ${possessive} face, looking at camera with excitement.
  PRODUCT: Held in one hand near face/chest, label visible.
  EXPRESSION: Friendly, excited, sharing a discovery.

[4-10s] — B-ROLL (PRODUCT IN ACTION — DYNAMIC VIDEO, NOT STATIC)
  CAMERA: Smooth transition to CLOSE-UP of the product. Hands visible, face partially out of frame.
  SPOKEN: "${seg2Words}" (voiceover continues in background)
  ACTION: The presenter's hands ACTIVELY USE the product with visible continuous movement — opening, applying, pressing, turning, squeezing, spreading, or demonstrating it in action. Show REAL usage scenarios with motion throughout. This must NOT be a static image — it must be dynamic video with continuous interaction.
  PRODUCT: Center of frame, being actively used in motion. Show texture, features, label as hands interact with it.
  EXPRESSION: Focused hands at work.

[10-15s] — A-ROLL (PRESENTER ON CAMERA)
  CAMERA: Smooth transition back to medium shot, waist-up.
  SPOKEN: "${seg3Words}" — then smile.
  ACTION: The presenter holds the product up toward camera and delivers final CTA. After last word, smiles confidently.
  PRODUCT: Held up toward camera, label/branding clearly visible.
  EXPRESSION: Confident, warm smile after last word.`;
      } else {
        const seg1Words = narrationWords.slice(0, Math.ceil(narrationWords.length * 0.33)).join(" ");
        const seg2Words = narrationWords.slice(Math.ceil(narrationWords.length * 0.33), Math.ceil(narrationWords.length * 0.66)).join(" ");
        const seg3Words = narrationWords.slice(Math.ceil(narrationWords.length * 0.66)).join(" ");
        choreography = `\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):

[0-10s] — A-ROLL (PRESENTER ON CAMERA)
  CAMERA: Medium shot, waist-up, UGC selfie angle
  SPOKEN: "${seg1Words}"
  ACTION: The presenter picks up "${productName}" and starts talking excitedly, introducing it with high energy.
  PRODUCT: Held in hand, near face level, label visible.
  EXPRESSION: Excited, enthusiastic, sharing a discovery.

[10-20s] — B-ROLL (PRODUCT IN ACTION — DYNAMIC VIDEO, NOT STATIC)
  CAMERA: Smooth transition to CLOSE-UP of the product. Hands visible demonstrating.
  SPOKEN: "${seg2Words}" (voiceover continues)
  ACTION: The presenter's hands ACTIVELY USE the product with visible continuous movement — opening, applying, pressing, turning, squeezing, spreading, or demonstrating it in real scenarios. Show REAL usage with motion throughout. This must NOT be a static image.
  PRODUCT: Center of frame, being actively used in motion. Show features, texture, label as hands interact.
  EXPRESSION: Focused hands at work.

[20-30s] — A-ROLL (PRESENTER ON CAMERA)
  CAMERA: Smooth transition back to medium shot, waist-up.
  SPOKEN: "${seg3Words}" — then smile.
  ACTION: The presenter holds the product up toward camera and delivers final CTA. Smiles confidently.
  PRODUCT: Held up toward camera, label/branding clearly visible.
  EXPRESSION: Confident, warm smile.`;
      }
      console.log(`[NewVideoAd] Using fallback choreography`);
    }

    // Build rich prompt with the detailed choreography
    const agentPrompt = `Create a ${effectiveVideoLength}-second UGC-style product advertisement video.

PRODUCT: ${productName}
DESCRIPTION: ${description}

PRESENTER: A ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}, wearing ${appearance.clothing}. Friendly, enthusiastic, and natural demeanor. ${pronoun} is expressive, uses hand gestures, and physically interacts with the product throughout the video.

LANGUAGE & VOICE: Speak in ${dialect || language}. Use a ${(presenterGender || "female").toLowerCase()} voice.
SPEAKING SPEED: Normal to slightly fast pace — conversational and energetic, NOT slow or robotic. The delivery should feel like a real person genuinely excited about the product, speaking at a natural everyday speed (approximately 1.15x–1.25x normal speed).

FULL SCRIPT (the presenter must say this exactly):
"${fullScript}"
${choreography}

PRESENTER ACTIONS & ENERGY GUIDELINES:
- The presenter must physically interact with the product: pick it up, turn it around, point at features, demonstrate usage, hold it close to the camera for detail shots.
- Use natural body language: nod, smile, raise eyebrows when making a key point, lean in toward the camera for emphasis.
- Vary facial expressions throughout — surprise, excitement, satisfaction, curiosity.
- The presenter should gesture with their free hand while speaking, as if talking to a close friend.
- Occasionally look at the product while describing features, then look back at the camera.

IMPORTANT RULES:
- A-ROLL scenes: The presenter faces the camera, actively holds/shows/demonstrates the product, and speaks naturally with energy.
- B-ROLL scenes: Show the product ACTIVELY BEING USED with visible movement — hands opening, applying, demonstrating, interacting with the product in real-time. This must be DYNAMIC VIDEO with continuous motion, NOT a static image or still shot of the product. Show real use cases: unboxing, applying, cooking, pressing buttons, assembling, spreading, etc. The presenter's face must NOT be visible during B-roll but their hands MUST be visible and moving.
- Keep the energy HIGH and the pacing TIGHT — no dead air, no slow pauses.
- UGC selfie-style feel — natural lighting, casual framing, authentic vibe.
- No text overlays or watermarks unless specified in the scene breakdown.
- The product should look exactly like the reference image provided.
- CRITICAL: Do NOT make the character speak slowly or robotically. The speech must sound natural, fluid, and energetic.`;

    console.log(`[NewVideoAd] Built Video Agent prompt (${agentPrompt.length} chars, ${scenePlans.length} scenes)`);

    // Prepare HeyGen asset ids from reference images
    const referenceAssetIds: string[] = [];
    const referenceImageUrls: string[] = []; // fallback: embed URLs in prompt

    if (firstFrameUrl) {
      console.log(`[NewVideoAd] Uploading first-frame to HeyGen assets: ${firstFrameUrl.substring(0, 100)}...`);
      const firstFrameAssetId = await uploadHeyGenAsset(HEYGEN_API_KEY, firstFrameUrl);
      if (firstFrameAssetId) {
        referenceAssetIds.push(firstFrameAssetId);
        console.log(`[NewVideoAd] First-frame asset uploaded: ${firstFrameAssetId}`);
      } else {
        console.warn(`[NewVideoAd] First-frame upload failed — will include URL in prompt`);
        referenceImageUrls.push(firstFrameUrl);
      }
    }
    if (productImageSource && productImageSource !== firstFrameUrl) {
      const uploadLabel = isDataUrl(productImageSource)
        ? "inline base64 product image"
        : productImageSource.substring(0, 100);
      console.log(`[NewVideoAd] Uploading product image to HeyGen assets: ${uploadLabel}...`);
      const productAssetId = await uploadHeyGenAsset(HEYGEN_API_KEY, productImageSource);
      if (productAssetId) {
        referenceAssetIds.push(productAssetId);
        console.log(`[NewVideoAd] Product image asset uploaded: ${productAssetId}`);
      } else {
        console.warn(`[NewVideoAd] Product image upload failed — will include URL in prompt`);
        if (!isDataUrl(productImageSource)) {
          referenceImageUrls.push(productImageSource);
        }
      }
    }

    console.log(`[NewVideoAd] Reference assets: ${referenceAssetIds.length} uploaded, ${referenceImageUrls.length} fallback URLs`);

    // Save scene plans to project
    await sb.from("projects").update({
      text_content: {
        intake_inputs: {
          dialect, videoType: "ugc", videoSize: veoAspectRatio, videoLength: effectiveVideoLength,
          presenterGender, ageRange,
          selectedScript: { ...script, narration: fullScript },
          timeline,
        },
        pipeline: {
          totalScenes: scenePlans.length,
          aspectRatio: veoAspectRatio,
          pipelineModel: "heygen-video-agent",
          referenceAssetIds,
          sceneConfigs: scenePlans.map((scene) => ({
            kind: scene.kind,
            start: scene.start,
            end: scene.end,
            durationSeconds: scene.duration,
            narration: scene.narration,
            visual: scene.visual,
            textOverlay: scene.textOverlay,
            transition: scene.transition,
          })),
        },
      },
      generated_images: scenePlans.map((scene, index) => ({
        url: scene.backgroundUrl,
        videoUrl: null,
        type: scene.kind === "broll" ? "video_broll_scene" : "video_scene",
        sceneIndex: index,
        narration: scene.narration,
        durationMs: scene.duration * 1000,
        videoDurationSeconds: scene.duration,
        visual: scene.visual,
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // If asset uploads failed, append image URLs directly to prompt as fallback
    let finalPrompt = agentPrompt;
    if (referenceImageUrls.length > 0) {
      finalPrompt += `\n\nREFERENCE IMAGE URLs (use these for visual accuracy):\n${referenceImageUrls.map((url, i) => `${i + 1}. ${url}`).join("\n")}`;
    }

    console.log(`[NewVideoAd] Submitting to HeyGen Video Agent with ${referenceAssetIds.length} assets...`);

    // Build callback URL for webhook — HeyGen will POST here when done
    const callbackUrl = `${supabaseUrl}/functions/v1/heygen-video-webhook`;

    const agentBody: Record<string, any> = {
      prompt: finalPrompt,
      config: {
        duration_sec: effectiveVideoLength,
        orientation,
      },
      callback_id: projectId,
      callback_url: callbackUrl,
    };

    if (referenceAssetIds.length > 0) {
      agentBody.files = referenceAssetIds.map((assetId) => ({ asset_id: assetId }));
    }

    console.log(`[NewVideoAd] Agent body: ${JSON.stringify({ ...agentBody, prompt: agentBody.prompt.substring(0, 200) + "..." })}`);

    const heygenResp = await fetch("https://api.heygen.com/v1/video_agent/generate", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "x-api-key": HEYGEN_API_KEY,
      },
      body: JSON.stringify(agentBody),
    });

    if (!heygenResp.ok) {
      const errText = await heygenResp.text();
      throw new Error(`HeyGen Video Agent failed [${heygenResp.status}]: ${errText.substring(0, 500)}`);
    }

    const heygenData = await heygenResp.json();
    const videoId = heygenData?.data?.video_id;
    if (!videoId) {
      throw new Error(`HeyGen Video Agent returned no video_id: ${JSON.stringify(heygenData).substring(0, 300)}`);
    }

    console.log(`[NewVideoAd] HeyGen Video Agent submitted: ${videoId}`);

    // Save video_id to project for polling
    const existingTextContent = (await sb.from("projects").select("text_content").eq("id", projectId).single())?.data?.text_content as any || {};
    existingTextContent.pipeline = existingTextContent.pipeline || {};
    existingTextContent.pipeline.heygenVideoId = videoId;
    await sb.from("projects").update({
      text_content: existingTextContent,
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // No polling needed — HeyGen will call our webhook (heygen-video-webhook)
    // when the video is ready (video_agent.success) or fails (video_agent.fail)

    console.log(`[NewVideoAd] Orchestrator done. HeyGen Video Agent ${videoId} submitted with callback_url.`);
    return new Response(JSON.stringify({
      success: true, pipelineStarted: true, pipelineModel: "heygen-video-agent",
      heygenVideoId: videoId, totalScenes: scenePlans.length,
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
          const videoLen = (proj.data.text_content as any)?.intake_inputs?.videoLength ?? 15;
          const refundAmount = videoLen >= 30 ? 25 : 15;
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
