import { createClient } from "npm:@supabase/supabase-js@2";
import { encode as base64Encode } from "https://deno.land/std@0.168.0/encoding/base64.ts";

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

class NonRetryablePipelineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonRetryablePipelineError";
  }
}

/* ── Generic retry + model fallback utility ─────────── */

async function withRetryAndFallback<T>(
  fn: (model: string) => Promise<T>,
  models: string[],
  retriesPerModel: number = 3,
  label: string = "call"
): Promise<T> {
  for (const model of models) {
    for (let attempt = 1; attempt <= retriesPerModel; attempt++) {
      try {
        return await fn(model);
      } catch (err) {
        console.warn(`[${label}] ${model} attempt ${attempt}/${retriesPerModel} failed:`, err);
        if (attempt < retriesPerModel) await new Promise(r => setTimeout(r, attempt * 3000));
      }
    }
    console.warn(`[${label}] All ${retriesPerModel} retries exhausted for model ${model}, trying next...`);
  }
  throw new Error(`${label} failed across all models: ${models.join(" → ")}`);
}

/* ── Country → Dialect mapping ──────────────────────────── */

const COUNTRY_DIALECT: Record<string, { language: string; dialect: string }> = {
  morocco: { language: "Arabic (Darija)", dialect: "Moroccan Darija" },
  algeria: { language: "Arabic", dialect: "Algerian Arabic" },
  tunisia: { language: "Arabic", dialect: "Tunisian Arabic" },
  egypt: { language: "Arabic", dialect: "Egyptian Arabic" },
  "saudi arabia": { language: "Arabic", dialect: "Saudi Arabic" },
  uae: { language: "Arabic", dialect: "Gulf Arabic" },
  "united arab emirates": { language: "Arabic", dialect: "Gulf Arabic" },
  qatar: { language: "Arabic", dialect: "Gulf Arabic" },
  kuwait: { language: "Arabic", dialect: "Gulf Arabic" },
  jordan: { language: "Arabic", dialect: "Levantine Arabic" },
  lebanon: { language: "Arabic", dialect: "Levantine Arabic" },
  syria: { language: "Arabic", dialect: "Levantine Arabic" },
  palestine: { language: "Arabic", dialect: "Levantine Arabic" },
  iraq: { language: "Arabic", dialect: "Gulf Arabic" },
  "united states": { language: "English", dialect: "American English" },
  "united kingdom": { language: "English", dialect: "British English" },
  france: { language: "French", dialect: "Metropolitan French" },
  spain: { language: "Spanish", dialect: "Castilian Spanish" },
  brazil: { language: "Portuguese", dialect: "Brazilian Portuguese" },
  germany: { language: "German", dialect: "Standard German" },
  turkey: { language: "Turkish", dialect: "Turkish" },
};

/* ── Country → HeyGen Voice Accent mapping ──────────────── */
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
  france: "French (France)",
  spain: "Spanish (Spain)",
  brazil: "Portuguese (Brazil)",
  germany: "German (Germany)",
  turkey: "Turkish (Turkey)",
};

function resolveAccent(targetCountry?: string): string {
  const country = (targetCountry || "").trim().toLowerCase();
  return COUNTRY_ACCENT[country] || "Auto";
}

const DIALECT_DIRECTIVES: Record<string, string> = {
  "Moroccan Darija": `Read the script EXACTLY as a native Moroccan Darija speaker from Casablanca would say it in a casual conversation with a friend.
Pronunciation: pronounce 'ق' as a glottal stop (not 'qaf'), merge French-borrowed words naturally (تليفون, فارماسي, طوموبيل).
Rhythm: use the natural Moroccan melodic speech pattern — rising intonation mid-sentence, soft falling at the end.
Contractions: use natural Darija contractions (ماشي not ليس, كيفاش not كيف, فين not أين).
Fillers: weave in natural Moroccan fillers like 'يعني', 'والله', 'أ صاحبي' where they'd naturally appear.
Vocabulary: use دابا, بزاف, مزيان, واخا, شنو, غادي — NOT formal MSA equivalents.
Tone: warm, excited, genuine — like recommending something amazing to a close friend over coffee. NOT formal Arabic. NOT news-style. NOT robotic text-to-speech.`,

  "Egyptian Arabic": `Read the script EXACTLY as a native Egyptian from Cairo would say it — casual, street-smart, warm.
Pronunciation: pronounce 'ج' as a hard 'g' (not 'j'), 'ق' as a glottal stop. Use Egyptian vowel patterns.
Rhythm: quick, expressive, with the signature Egyptian melodic cadence — rising excitement mid-phrase, punchy endings.
Fillers: use natural Egyptian fillers like 'يعني', 'بجد', 'طبعاً', 'والنبي' where natural.
Vocabulary: use دلوقتي, كده, خالص, أوي, عايز — NOT formal MSA.
Tone: enthusiastic Cairo street energy — like a friend excitedly showing you something at a market. NOT news anchor. NOT robotic.`,

  "Saudi Arabic": `Read the script EXACTLY as a native Saudi from Riyadh would say it — confident, warm, with natural Najdi or Hijazi cadence.
Pronunciation: use Saudi pronunciation patterns — softened consonants, Saudi vowel lengthening.
Rhythm: measured but warm Saudi pace — not rushed, with natural pauses at emphatic points.
Fillers: use يالله, ماشاء الله, وش رايك where natural.
Vocabulary: use Saudi words and expressions naturally.
Tone: genuine, confident, like a trusted friend recommending a product. NOT formal. NOT robotic.`,

  "Gulf Arabic": `Read the script EXACTLY as a native Gulf/Khaliji speaker would say it — with authentic Khaliji drawl and warm confidence.
Pronunciation: use Gulf pronunciation with characteristic Khaliji softening of consonants and vowel patterns.
Rhythm: the signature Khaliji relaxed but confident pace with natural melodic rises.
Fillers: use يالله, ماشاء الله, شلونك where natural.
Vocabulary: native Gulf vocabulary and expressions.
Tone: warm, confident Gulf style — like recommending to a friend at a majlis. NOT formal. NOT robotic.`,

  "Levantine Arabic": `Read the script EXACTLY as a native Levantine speaker from Amman/Beirut/Damascus would say it — quick, rhythmic, expressive.
Pronunciation: use Levantine pronunciation — softer consonants, characteristic Shami vowel patterns.
Rhythm: quick rhythmic Levantine pace with natural musical intonation — rising and falling expressively.
Fillers: use يعني, هيك, كتير, والله where natural.
Vocabulary: use هلق/هلأ, كتير, منيح, شو — NOT formal MSA.
Tone: friendly, expressive Levantine energy — animated and genuine. NOT formal. NOT robotic.`,

  "Algerian Arabic": `Read the script EXACTLY as a native Algerian from Algiers would say it — with natural Algerian Darija cadence and French-Arabic code-switching.
Pronunciation: use Algerian pronunciation patterns, naturally integrate French words where Algerians would.
Rhythm: the natural Algerian speech flow — energetic, direct, with characteristic intonation.
Fillers: use واش, بزاف, صحيت where natural.
Vocabulary: use Algerian Darija vocabulary. NOT formal MSA.
Tone: warm, direct, genuine — like talking to a neighbor. NOT formal. NOT robotic.`,

  "Tunisian Arabic": `Read the script EXACTLY as a native Tunisian from Tunis would say it — with authentic Tunisian cadence and natural French-Arabic mixing.
Pronunciation: use Tunisian pronunciation patterns, naturally blend French words where Tunisians would.
Rhythm: the characteristic Tunisian melodic speech pattern — quick and expressive.
Fillers: use يعيشك, برشا, توا where natural.
Vocabulary: use توا, برشا, باهي, ياخي — NOT formal MSA.
Tone: friendly, expressive Tunisian warmth — genuine and enthusiastic. NOT formal. NOT robotic.`,
};

const COUNTRY_ETHNICITY: Record<string, { ethnicity: string; clothing: string }> = {
  "Moroccan Darija": { ethnicity: "Moroccan North African, olive/tan skin, dark brown eyes, dark hair, Moroccan facial features", clothing: "modern casual clothing typical of young Moroccans" },
  "Egyptian Arabic": { ethnicity: "Egyptian, light brown/olive skin, dark eyes, dark hair, Egyptian facial features", clothing: "modern casual clothing typical of young Egyptians" },
  "Saudi Arabic": { ethnicity: "Saudi Arabian/Khaliji, light brown skin, dark eyes, dark hair, Arabian Gulf facial features, Arab Middle-Eastern look", clothing: "modern casual clothing typical of young Saudis" },
  "Gulf Arabic": { ethnicity: "Gulf Arab/Khaliji, light brown skin, dark eyes, dark hair, Arabian Gulf facial features, Arab Middle-Eastern look", clothing: "modern casual clothing typical of young Gulf Arabs" },
  "Levantine Arabic": { ethnicity: "Levantine Arab, fair to olive skin, dark eyes, dark hair, Levantine facial features", clothing: "modern casual clothing typical of young Levantines" },
  "Algerian Arabic": { ethnicity: "Algerian North African, olive/tan skin, dark eyes, dark hair, North African facial features", clothing: "modern casual clothing typical of young Algerians" },
  "Tunisian Arabic": { ethnicity: "Tunisian North African, olive/tan skin, dark eyes, dark hair, North African facial features", clothing: "modern casual clothing typical of young Tunisians" },
  "American English": { ethnicity: "American, diverse appearance", clothing: "modern casual clothing" },
  "British English": { ethnicity: "British, fair skin", clothing: "modern casual clothing" },
  "Metropolitan French": { ethnicity: "French European, fair skin", clothing: "modern casual clothing" },
  "Castilian Spanish": { ethnicity: "Spanish European, fair/olive skin, dark hair", clothing: "modern casual clothing" },
  "Brazilian Portuguese": { ethnicity: "Brazilian, diverse appearance, tan skin", clothing: "modern casual clothing" },
  "Standard German": { ethnicity: "German, fair skin, light eyes", clothing: "modern casual clothing" },
  "Turkish": { ethnicity: "Turkish, olive skin, dark hair, dark eyes, Turkish facial features", clothing: "modern casual clothing typical of young Turks" },
  "Iraqi Arabic": { ethnicity: "Iraqi Arab, olive/light brown skin, dark eyes, dark hair, Iraqi facial features", clothing: "modern casual clothing typical of young Iraqis" },
};

function resolveDialect(targetCountry?: string, dialect?: string, language?: string) {
  if (dialect) return { language: language || dialect.split(" ")[0], dialect };
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && COUNTRY_DIALECT[country]) return COUNTRY_DIALECT[country];
  if (language) return { language, dialect: undefined };
  return { language: "English", dialect: "American English" };
}

function getPresenterAppearance(dialect?: string) {
  if (dialect && COUNTRY_ETHNICITY[dialect]) return COUNTRY_ETHNICITY[dialect];
  return { ethnicity: "", clothing: "modern casual clothing" };
}

function getProductSetting(productName: string, description: string): string {
  const text = `${productName} ${description}`.toLowerCase();
  if (/kitchen|cook|food|blender|mixer/.test(text)) return "a modern clean kitchen";
  if (/outdoor|garden|camp/.test(text)) return "a bright outdoor setting";
  if (/skincare|cream|serum|beauty|makeup/.test(text)) return "a clean, well-lit vanity";
  if (/phone|tablet|tech|gadget/.test(text)) return "a modern minimalist desk";
  if (/gym|fitness|workout/.test(text)) return "a modern home gym";
  return "a modern, clean, well-lit interior room";
}

function normalizeNarration(narration: string) {
  return narration
    .replace(/[•#*_~`]/g, " ")
    .replace(/\[.*?\]/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, "")
    .trim();
}

/* ── Arabic dialect detection ─────────────────────────── */

function isArabicDialect(dialect?: string, language?: string): boolean {
  const d = (dialect || "").toLowerCase();
  const l = (language || "").toLowerCase();
  return d.includes("arabic") || d.includes("darija") || l.includes("arabic") || l.includes("darija");
}

/* ── Darijat Voice-Over Generation (Arabic dialects) ─── */

const DARIJAT_VOICE_MAP: Record<string, { male: string; female: string }> = {
  "Moroccan Darija":   { male: "جابر",   female: "رحمة" },
  "Egyptian Arabic":   { male: "عماد",   female: "مريم" },
  "Saudi Arabic":      { male: "شريف",   female: "سارة" },
  "Gulf Arabic":       { male: "نايف",   female: "مروة" },
  "Levantine Arabic":  { male: "إدريس", female: "صفاء" },
  "Algerian Arabic":   { male: "عثمان",  female: "صبرينة" },
  "Tunisian Arabic":   { male: "مصطفى", female: "هديل" },
  "Iraqi Arabic":      { male: "طلال",   female: "دعاء" },
};

const DARIJAT_STYLE_MAP: Record<string, string> = {
  "Moroccan Darija": "تتحدث بلهجة مغربية دارجة طبيعية كأنك تنصح صاحبك بمنتج مزيان، بحماس وود",
  "Egyptian Arabic": "تتحدث بلهجة مصرية قاهرية طبيعية بحماس وطاقة، زي ما بتكلم صاحبك عن حاجة حلوة",
  "Saudi Arabic": "تتحدث بلهجة سعودية نجدية طبيعية بثقة وود، مثل نصيحة لصديق",
  "Gulf Arabic": "تتحدث بلهجة خليجية طبيعية بثقة وهدوء، مثل توصية في مجلس",
  "Levantine Arabic": "تتحدث بلهجة شامية طبيعية بحيوية وتعبير، مثل ما بتحكي لرفيقك عن شي حلو",
  "Algerian Arabic": "تتحدث بلهجة جزائرية دارجة طبيعية بحماس وود",
  "Tunisian Arabic": "تتحدث بلهجة تونسية طبيعية بحيوية وود",
  "Iraqi Arabic": "تتحدث بلهجة عراقية طبيعية بحماس وود",
};

function resolveDarijatVoice(dialect?: string, gender?: string): { voiceName: string; style: string } {
  const genderKey = (gender || "female").toLowerCase() === "male" ? "male" : "female";
  const dialectKey = dialect || "Moroccan Darija";
  
  const voices = DARIJAT_VOICE_MAP[dialectKey] || DARIJAT_VOICE_MAP["Moroccan Darija"];
  const voiceName = voices[genderKey];
  const style = DARIJAT_STYLE_MAP[dialectKey] || DARIJAT_STYLE_MAP["Moroccan Darija"];
  
  return { voiceName, style };
}

async function generateDarijatVoice(narration: string, dialect?: string, gender?: string): Promise<ArrayBuffer> {
  const DARIJAT_API_KEY = Deno.env.get("DARIJAT_API_KEY");
  if (!DARIJAT_API_KEY) {
    throw new Error("DARIJAT_API_KEY is not configured");
  }

  const { voiceName, style } = resolveDarijatVoice(dialect, gender);
  console.log(`[Darijat] Generating voice-over: voice=${voiceName}, dialect=${dialect}, gender=${gender}, text length=${narration.length}`);

  const response = await fetch("https://tts.darijat.com/api/v1/external/generate-audio", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${DARIJAT_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: narration,
      voice_name: voiceName,
      human_simulation: true,
      style_instruction: style,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Darijat TTS failed [${response.status}]: ${errText.substring(0, 300)}`);
  }

  // Darijat may return audio directly or JSON with audio URL
  const contentType = response.headers.get("content-type") || "";
  
  if (contentType.includes("audio/")) {
    // Direct audio bytes
    const audioBuffer = await response.arrayBuffer();
    console.log(`[Darijat] Voice-over generated (direct audio): ${audioBuffer.byteLength} bytes`);
    return audioBuffer;
  }
  
  // JSON response — extract audio URL and fetch it
  const data = await response.json();
  const audioUrl = data.audio_url || data.url || data.data?.audio_url || data.data?.url;
  
  if (!audioUrl) {
    throw new Error(`Darijat TTS returned no audio URL: ${JSON.stringify(data).substring(0, 300)}`);
  }
  
  console.log(`[Darijat] Voice-over URL received: ${audioUrl.substring(0, 120)}`);
  
  const audioResp = await fetch(audioUrl);
  if (!audioResp.ok) {
    throw new Error(`Failed to download Darijat audio [${audioResp.status}]`);
  }
  
  const audioBuffer = await audioResp.arrayBuffer();
  console.log(`[Darijat] Voice-over downloaded: ${audioBuffer.byteLength} bytes`);
  return audioBuffer;
}

async function uploadAudioToSupabase(audioBuffer: ArrayBuffer, projectId: string, sb: any): Promise<string> {
  const audioBytes = new Uint8Array(audioBuffer);
  const storagePath = `${projectId}/voice-over-${Date.now()}.mp3`;

  const { error } = await sb.storage.from("video-assets").upload(storagePath, audioBytes, {
    contentType: "audio/mpeg",
    upsert: true,
  });

  if (error) {
    throw new Error(`Failed to upload audio to storage: ${error.message}`);
  }

  const { data: urlData } = sb.storage.from("video-assets").getPublicUrl(storagePath);
  console.log(`[ElevenLabs] Audio uploaded to storage: ${urlData.publicUrl}`);
  return urlData.publicUrl as string;
}

/* ── Upload audio file to HeyGen as asset ─────────────── */

async function uploadHeyGenAudioAsset(audioUrl: string, apiKey: string): Promise<string> {
  console.log(`[HeyGen] Uploading audio asset: ${audioUrl.substring(0, 120)}`);

  const audioResp = await fetch(audioUrl);
  if (!audioResp.ok) {
    throw new Error(`Could not fetch audio from storage [${audioResp.status}]`);
  }

  const audioBytes = new Uint8Array(await audioResp.arrayBuffer());

  const uploadResp = await fetch("https://upload.heygen.com/v1/asset", {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "audio/mpeg",
      Accept: "application/json",
    },
    body: audioBytes,
  });

  const uploadText = await uploadResp.text();
  console.log(`[HeyGen] Audio asset upload response [${uploadResp.status}]: ${uploadText.substring(0, 400)}`);

  let uploadData: any;
  try {
    uploadData = JSON.parse(uploadText);
  } catch {
    throw new Error("HeyGen audio asset upload returned non-JSON");
  }

  const assetId = uploadData?.data?.id;
  if (!uploadResp.ok || !assetId) {
    throw new Error(`HeyGen audio asset upload failed [${uploadResp.status}]: ${uploadData?.message || "unknown"}`);
  }

  return assetId as string;
}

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
    return { bytes: rawBytes, contentType: detectedMime, normalized: false };
  }

  try {
    const imagescript = await import("https://deno.land/x/imagescript@1.3.0/mod.ts");
    const decoded = await imagescript.Image.decode(rawBytes);
    const encodedPng = await decoded.encode();
    return {
      bytes: new Uint8Array(encodedPng),
      contentType: "image/png",
      normalized: true,
      originalType: detectedMime,
    };
  } catch (decodeErr) {
    console.warn(`[HeyGen] imagescript decode failed (${detectedMime}), trying re-fetch as JPEG...`, decodeErr);
  }

  try {
    const retryResp = await fetch(url, {
      headers: { Accept: "image/jpeg,image/png" },
    });
    if (retryResp.ok) {
      const retryBytes = new Uint8Array(await retryResp.arrayBuffer());
      const retryMime = sniffImageMimeType(retryBytes, "image/jpeg");
      if (retryMime === "image/png" || retryMime === "image/jpeg") {
        console.log(`[HeyGen] Re-fetch succeeded as ${retryMime}`);
        return { bytes: retryBytes, contentType: retryMime, normalized: true, originalType: detectedMime };
      }
    }
  } catch (e) {
    console.warn("[HeyGen] Re-fetch fallback failed:", e);
  }

  console.warn("[HeyGen] All normalization failed, sending raw bytes as image/png");
  return { bytes: rawBytes, contentType: "image/png", normalized: false };
}

/* ── Upload image to HeyGen as asset ──────────────────── */

async function uploadHeyGenAssetFromUrl(url: string, apiKey: string, label: string) {
  console.log(`[HeyGen] Uploading asset for ${label}: ${url.substring(0, 120)}`);

  const sourceResp = await fetch(url, {
    headers: {
      Accept: "image/png,image/jpeg,image/webp,image/*,*/*;q=0.8",
    },
  });
  if (!sourceResp.ok) {
    throw new Error(`Could not fetch ${label} source [${sourceResp.status}]`);
  }

  const normalized = await normalizeHeyGenUpload(url, sourceResp);
  console.log(
    `[HeyGen] Prepared ${label} for upload: contentType=${normalized.contentType}, normalized=${normalized.normalized ? "yes" : "no"}${normalized.normalized ? `, originalType=${normalized.originalType}` : ""}`,
  );

  const uploadResp = await fetch("https://upload.heygen.com/v1/asset", {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": normalized.contentType,
      Accept: "application/json",
    },
    body: normalized.bytes,
  });

  const uploadText = await uploadResp.text();
  console.log(`[HeyGen] Asset upload response for ${label} [${uploadResp.status}]: ${uploadText.substring(0, 400)}`);

  let uploadData: any;
  try {
    uploadData = JSON.parse(uploadText);
  } catch {
    throw new Error(`HeyGen asset upload returned non-JSON for ${label}`);
  }

  const assetId = uploadData?.data?.id;
  if (!uploadResp.ok || !assetId) {
    throw new Error(`HeyGen asset upload failed for ${label} [${uploadResp.status}]: ${uploadData?.message || "unknown"}`);
  }

  return assetId as string;
}

/* ── Product Interaction Logic Engine ────────────────── */

function resolveProductInteraction(productName: string, description: string, userInteraction?: string): {
  pose: string; hold: boolean; scale: "large" | "worn" | "small" | "medium";
} {
  if (userInteraction) {
    // Map user-provided interaction to structured format
    return { pose: userInteraction, hold: true, scale: "medium" };
  }

  const text = `${productName} ${description}`.toLowerCase();

  // Large/furniture → place beside, gesture
  if (/furniture|sofa|chair|table|desk|bed|fridge|washer|oven|microwave|tv|television|monitor/.test(text))
    return { pose: "standing next to and gesturing toward", hold: false, scale: "large" };
  // Apparel → wearing
  if (/shirt|dress|jacket|hoodie|shoes|sneakers|clothing|wear|pants|jeans|skirt|coat|sweater|t-shirt|abaya|djellaba|kaftan/.test(text))
    return { pose: "wearing", hold: false, scale: "worn" };
  // Skincare/beauty → applying
  if (/cream|serum|lotion|moisturizer|lipstick|foundation|makeup|sunscreen|oil|mask|cleanser/.test(text))
    return { pose: "applying on face/skin, holding near face", hold: true, scale: "small" };
  // Drinks → holding and tasting
  if (/drink|juice|coffee|tea|water|bottle|supplement|shake|smoothie/.test(text))
    return { pose: "holding near mouth, about to taste", hold: true, scale: "small" };
  // Electronics/phones → showing screen
  if (/phone|tablet|headphone|earbuds|watch|gadget|speaker|charger|camera/.test(text))
    return { pose: "holding and showing to camera", hold: true, scale: "small" };
  // Food/snacks → holding and showing
  if (/food|snack|chocolate|candy|chips|cookie|cake/.test(text))
    return { pose: "holding near face, excited to taste", hold: true, scale: "small" };
  // Bags/accessories → wearing or holding
  if (/bag|backpack|purse|wallet|belt|scarf|hat|cap|sunglasses|jewelry|necklace|bracelet|ring/.test(text))
    return { pose: "wearing or holding up to show", hold: true, scale: "small" };
  // Default
  return { pose: "holding near chest, showing to camera", hold: true, scale: "medium" };
}

/* ── Avatar Diversity Injector ───────────────────────── */

const APPEARANCE_SEEDS: Record<string, { female: string[]; male: string[] }> = {
  "North African": {
    female: [
      "curly dark hair, warm olive skin, almond-shaped brown eyes, round face with high cheekbones",
      "straight long dark hair, tan skin, large expressive dark eyes, oval face",
      "wavy shoulder-length hair, light olive skin, dark brown eyes, angular jawline",
      "thick curly hair pulled back, bronze skin, deep brown eyes, full lips",
      "medium-length wavy hair, warm brown skin, hazel eyes, delicate features",
      "short stylish bob cut, olive skin, dark eyes with thick lashes, defined cheekbones",
      "long braided hair, golden-tan skin, dark brown eyes, soft round features",
      "voluminous curly hair, fair olive skin, green-brown eyes, slender face",
    ],
    male: [
      "short dark hair with slight curl, olive skin, brown eyes, strong jawline with light stubble",
      "buzz cut, tan skin, dark brown eyes, angular face with defined cheekbones",
      "medium-length wavy hair, warm brown skin, dark eyes, short well-trimmed beard",
      "clean-shaven, olive skin, hazel eyes, oval face with prominent brow",
      "curly hair faded on sides, bronze skin, deep brown eyes, square jaw",
      "short cropped hair, light olive skin, dark eyes, slim face with goatee",
      "thick dark hair combed back, tan skin, brown eyes, round face with dimples",
      "natural curly hair, golden-brown skin, dark brown eyes, athletic build visible",
    ],
  },
  "Middle Eastern": {
    female: [
      "long straight dark hair, fair olive skin, large dark brown eyes, elegant features",
      "shoulder-length wavy hair, light brown skin, dark eyes, soft rounded face",
      "thick dark hair with natural volume, olive skin, almond eyes, high cheekbones",
      "sleek long hair, fair skin with warm undertone, brown eyes, delicate nose",
      "medium curly hair, tan skin, large expressive dark eyes, full lips",
      "wavy dark hair past shoulders, light olive skin, dark brown eyes, oval face",
    ],
    male: [
      "short dark hair, light brown skin, dark eyes, well-groomed short beard",
      "medium hair styled back, olive skin, brown eyes, strong jaw with trimmed beard",
      "buzz cut, fair olive skin, dark brown eyes, clean-shaven angular face",
      "thick dark hair, tan skin, deep brown eyes, full neat beard",
      "short cropped hair, light skin with warm undertone, hazel eyes, stubble",
      "wavy dark hair, olive skin, dark eyes, square face with trimmed mustache",
    ],
  },
  "Western": {
    female: [
      "blonde wavy hair, fair skin, blue eyes, oval face",
      "brown straight hair, light skin, green eyes, defined cheekbones",
      "red curly hair, fair skin with freckles, hazel eyes, round face",
      "dark brown long hair, olive-toned skin, brown eyes, angular features",
    ],
    male: [
      "short brown hair, fair skin, blue eyes, strong jawline",
      "dark hair styled up, light skin, green eyes, clean-shaven",
      "blonde short hair, fair skin, grey-blue eyes, stubble",
      "curly brown hair, olive-toned skin, brown eyes, short beard",
    ],
  },
  "Turkish": {
    female: [
      "long dark brown hair, olive skin, dark brown eyes, high cheekbones",
      "wavy black hair, fair olive skin, brown eyes, elegant features",
      "medium-length auburn-tinted hair, warm skin, dark eyes, oval face",
    ],
    male: [
      "short dark hair, olive skin, dark brown eyes, well-groomed stubble",
      "medium hair combed to side, tan skin, brown eyes, strong jawline with short beard",
      "buzz cut, olive skin, dark eyes, clean-shaven angular face",
    ],
  },
};

function getRegionFromDialect(dialect?: string): string {
  if (!dialect) return "Western";
  const d = dialect.toLowerCase();
  if (d.includes("moroccan") || d.includes("algerian") || d.includes("tunisian")) return "North African";
  if (d.includes("turkish")) return "Turkish";
  if (d.includes("american") || d.includes("british") || d.includes("french") || d.includes("spanish") || d.includes("german") || d.includes("portuguese")) return "Western";
  return "Middle Eastern";
}

function getRandomAppearanceSeed(dialect?: string, gender?: string): string {
  const region = getRegionFromDialect(dialect);
  const pool = APPEARANCE_SEEDS[region] || APPEARANCE_SEEDS["Western"];
  const genderKey = (gender || "female").toLowerCase() === "male" ? "male" : "female";
  const seeds = pool[genderKey];
  // Use crypto for better randomness
  const randomBytes = new Uint8Array(4);
  crypto.getRandomValues(randomBytes);
  const index = (randomBytes[0] + randomBytes[1] * 256) % seeds.length;
  return seeds[index];
}

function buildProductInteractionPrompt(interaction: { pose: string; hold: boolean; scale: "large" | "worn" | "small" | "medium" }, genderLabel: string, productName: string): string {
  switch (interaction.scale) {
    case "large":
      return `The ${genderLabel} is ${interaction.pose} the product "${productName}", which is placed on a surface nearby. The product is LARGE relative to the person — it should be clearly visible in the background or beside the ${genderLabel}. The ${genderLabel} gestures toward it enthusiastically while looking directly at the camera.`;
    case "worn":
      return `The ${genderLabel} is WEARING the product "${productName}". The clothing/accessory is clearly visible and fits naturally. The ${genderLabel} shows it off confidently, looking directly at the camera with an excited expression.`;
    case "small":
      return `The ${genderLabel} is ${interaction.pose}. The product "${productName}" is SMALL — held close to the face/chest in a selfie-style composition. The product must be clearly visible in the ${genderLabel}'s hand(s), looking directly at the camera.`;
    default: // medium
      return `The ${genderLabel} is ${interaction.pose}. The product "${productName}" is held near the chest, clearly visible. Medium shot, the ${genderLabel} looks directly at the camera with an excited, genuine expression.`;
  }
}

/* ── Generate first frame via KIE Nano Banana 2 ──────── */

async function generateFirstFrame(args: {
  projectId: string;
  productImageUrl: string;
  productName: string;
  description: string;
  presenterGender: string;
  ageRange: string;
  dialect?: string;
  targetCountry: string;
  aspectRatio: string;
  productInteraction?: string;
  brollVisual?: string;
  sb: any;
}): Promise<string | null> {
  const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
  if (!KIE_API_KEY) {
    console.warn("[HG-FirstFrame] KIE_API_KEY not configured, skipping");
    return null;
  }

  const MAX_RETRIES = 3;
  const POLLS_PER_WINDOW = 18;
  const POLL_INTERVAL_MS = 5000;

  const createFirstFrameTask = async (framePrompt: string, kieAspectRatio: string) => {
    const createResp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KIE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "nano-banana-2",
        input: {
          prompt: framePrompt,
          image_input: [args.productImageUrl],
          aspect_ratio: kieAspectRatio,
          resolution: "1K",
          output_format: "png",
        },
      }),
    });

    if (!createResp.ok) {
      throw new Error(`createTask failed [${createResp.status}]`);
    }

    const createData = await createResp.json();
    const taskId = createData?.data?.taskId;
    if (!taskId) {
      throw new Error("No taskId returned");
    }

    return taskId as string;
  };

  const pollFirstFrameTask = async (taskId: string) => {
    let imageUrl: string | null = null;

    for (let i = 0; i < POLLS_PER_WINDOW; i++) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

      try {
        const pollResp = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`, {
          headers: { Authorization: `Bearer ${KIE_API_KEY}` },
        });
        if (!pollResp.ok) continue;

        const pollData = await pollResp.json();
        const state = pollData?.data?.state || pollData?.data?.status;

        if (state === "waiting" || state === "processing" || state === "running" || state === "queued") {
          if (i % 10 === 0) console.log(`[HG-FirstFrame] Still ${state} for task ${taskId} (poll ${i + 1}/${POLLS_PER_WINDOW})`);
          continue;
        }

        if (state === "fail" || state === "failed" || state === "error") {
          return {
            status: "failed" as const,
            reason: pollData?.data?.errorMsg || "unknown",
            imageUrl: null,
          };
        }

        if (state === "success" || state === "completed") {
          const resultJsonStr = pollData?.data?.resultJson;
          if (resultJsonStr) {
            try {
              const resultJson = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
              imageUrl = resultJson?.resultUrls?.[0] || resultJson?.url || null;
            } catch {
              // ignore malformed provider payload and try fallback fields below
            }
          }
          if (!imageUrl) {
            imageUrl = pollData?.data?.resultUrl || pollData?.data?.imageUrl || pollData?.data?.url || null;
          }

          if (imageUrl) {
            return { status: "success" as const, imageUrl };
          }

          return {
            status: "failed" as const,
            reason: "Task completed without an image URL",
            imageUrl: null,
          };
        }
      } catch {
        continue;
      }
    }

    return { status: "pending" as const, imageUrl: null };
  };

  const storeFirstFrame = async (imageUrl: string) => {
    const imgResp = await fetch(imageUrl);
    if (!imgResp.ok) {
      throw new Error(`Download failed [${imgResp.status}]`);
    }

    const imageBytes = new Uint8Array(await imgResp.arrayBuffer());
    const storagePath = `video-ads/${args.projectId}/hg-first-frame.png`;

    await args.sb.storage.from("landing-images").upload(storagePath, imageBytes, {
      contentType: "image/png",
      upsert: true,
    });

    const { data: urlData } = args.sb.storage.from("landing-images").getPublicUrl(storagePath);
    console.log(`[HG-FirstFrame] Generated and stored: ${urlData.publicUrl}`);

    await args.sb.from("generation_costs").insert({
      project_id: args.projectId,
      model: "nano-banana-2",
      call_type: "kie_nano_banana_first_frame",
      block_index: 0,
      cost_usd: 0.04,
    });

    return urlData.publicUrl as string;
  };

  let currentTaskId: string | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    console.log(`[HG-FirstFrame] Attempt ${attempt}/${MAX_RETRIES}`);
    try {
      const appearance = getPresenterAppearance(args.dialect);
      const setting = getProductSetting(args.productName, args.description);
      const genderLabel = (args.presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
      const orient = args.aspectRatio === "16:9" ? "landscape 16:9" : args.aspectRatio === "1:1" ? "square 1:1" : "portrait 9:16";

      const countryName = (args.targetCountry || "").trim();

      // Avatar diversity: random appearance seed
      const appearanceSeed = getRandomAppearanceSeed(args.dialect, args.presenterGender);

      // Product interaction logic
      const interaction = resolveProductInteraction(args.productName, args.description, args.productInteraction);
      const interactionPrompt = buildProductInteractionPrompt(interaction, genderLabel, args.productName);

      const framePrompt = `Generate a photorealistic ${orient} image of a ${genderLabel} from ${countryName || "the target region"}. The ${genderLabel} MUST look authentically like a native person from ${countryName}: ${appearance.ethnicity}. SPECIFIC APPEARANCE: ${appearanceSeed}. Age ${args.ageRange || "25-35"}, wearing ${appearance.clothing}. Setting: ${setting}. ${interactionPrompt} The product must look EXACTLY like the product reference image — same packaging, same colors, same labels. Medium shot, waist-up framing, natural lighting. UGC selfie-style, authentic feel. CRITICAL: The person MUST have the ethnic features, skin tone, and appearance of someone native to ${countryName}. Do NOT use a European/Western-looking person unless the target country is European/Western. No text overlays, no watermarks.`;

      let kieAspectRatio = "9:16";
      if (args.aspectRatio === "16:9") kieAspectRatio = "16:9";
      else if (args.aspectRatio === "1:1") kieAspectRatio = "1:1";

      if (!currentTaskId) {
        currentTaskId = await createFirstFrameTask(framePrompt, kieAspectRatio);
        console.log(`[HG-FirstFrame] Task created: ${currentTaskId}, polling...`);
      } else {
        console.log(`[HG-FirstFrame] Reusing pending task ${currentTaskId} instead of creating a new retry task`);
      }

      const pollResult = await pollFirstFrameTask(currentTaskId);

      if (pollResult.status === "success" && pollResult.imageUrl) {
        return await storeFirstFrame(pollResult.imageUrl);
      }

      if (pollResult.status === "failed") {
        console.warn(`[HG-FirstFrame] Task ${currentTaskId} FAILED: ${pollResult.reason || "unknown"}`);
        currentTaskId = null;
        if (attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, attempt * 3000));
          continue;
        }
        return null;
      }

      console.log(`[HG-FirstFrame] Task ${currentTaskId} is still pending after polling window; continuing to wait instead of launching a duplicate retry`);

      if (attempt < MAX_RETRIES) {
        continue;
      }

      return null;
    } catch (err) {
      console.warn(`[HG-FirstFrame] Error on attempt ${attempt}:`, err);
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3000));
    }
  }

  console.warn("[HG-FirstFrame] All attempts failed — falling back to product image");
  return null;
}

/* ── Generate detailed timeline via KIE LLM ──────────── */

const TIMELINE_MODEL_CHAIN = [
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-1.5-pro",
];

async function generateTimeline(args: {
  narration: string;
  productName: string;
  description: string;
  language: string;
  dialect?: string;
  videoLength: number;
  presenterGender: string;
  ageRange: string;
  videoType: string;
  videoSize: string;
  productInteraction?: string;
  projectId: string;
  sb: any;
}): Promise<any[] | null> {
  const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
  if (!KIE_API_KEY) {
    console.warn("[HG-Timeline] KIE_API_KEY not configured, skipping");
    return null;
  }

  const dialectNote = args.dialect ? ` (${args.dialect} dialect)` : "";

  function isArabic(lang?: string, dial?: string): boolean {
    const d = (dial || "").toLowerCase();
    const l = (lang || "").toLowerCase();
    return l.includes("arabic") || l.includes("darija") || d.includes("arabic") || d.includes("darija");
  }

  const arabic = isArabic(args.language, args.dialect);

  const dialectInstructions: Record<string, string> = {
    "Moroccan Darija": "Write ALL narration in authentic Moroccan Darija. Use words like: دابا، بزاف، مزيان، واش. NOT فصحى.",
    "Egyptian Arabic": "Write ALL narration in Egyptian Arabic. Use words like: دلوقتي، كتير، حلو، عايز. NOT فصحى.",
    "Gulf Arabic": "Write ALL narration in Gulf Arabic. Use words like: الحين، وايد، زين. NOT فصحى.",
    "Levantine Arabic": "Write ALL narration in Levantine Arabic. Use words like: هلق، كتير، منيح. NOT فصحى.",
  };
  const dialectInstr = args.dialect && dialectInstructions[args.dialect] ? dialectInstructions[args.dialect] : "";

  const scriptEnforcement = arabic
    ? `\n\nCRITICAL: ALL narration MUST be in Arabic script. ${dialectInstr} Write plain natural text without diacritics.`
    : `\n\nCRITICAL: Keep narration in ${args.language}. Do not mix languages.`;

  const prompt = `Create a scene-based production plan for a ${args.videoLength}-second ${args.videoType} video ad.

SCRIPT: "${args.narration}"
PRODUCT: "${args.productName}"
PRODUCT DESCRIPTION: "${args.description}"
PRODUCT INTERACTION: ${args.productInteraction || "Determine the most natural way to interact with this product"}
LANGUAGE: ${args.language}${dialectNote}
VIDEO SIZE: ${args.videoSize}
PRESENTER: ${args.presenterGender}, age ${args.ageRange}
VIDEO LENGTH LIMIT: ${args.videoLength} seconds maximum

Divide the video into 3-5 SCENES (NOT second-by-second). Each scene is a logical part of the ad. For each scene include:
- Scene label (e.g. "Scene 1: Hook", "Scene 2: Product Demo")
- Visual description (camera angle, setting, presenter actions, product placement)
- The narration text that the presenter says during this scene
- Optional text overlay
- Transition to the next scene

SCENE STRUCTURE RULES:
- Scene 1 should be a strong hook that grabs attention
- Middle scenes should demonstrate and showcase the product
- Last scene should be a clear CTA
- Distribute the ENTIRE narration across all scenes — every word must be assigned to a scene
- Do NOT specify exact timestamps or durations — let the presenter speak naturally and the scenes will flow organically
- Do NOT assign per-second narration timing. The presenter will speak at their natural pace — scenes are logical groupings, not time-locked segments.
- If the script is short, the presenter should speak at natural speed and let HeyGen handle pacing — do NOT pad with artificial pauses.
- Each scene's narration should be a complete thought / sentence(s) — never split mid-sentence

CRITICAL — NO STATIC IMAGES:
- Every visual description MUST describe MOTION VIDEO — a person talking, demonstrating, B-roll of the product being used, camera movements, etc.
- NEVER describe showing a static product photo or still image at any point
- Product showcase moments must be the presenter physically holding, rotating, or demonstrating the product — NOT cutting to a product photograph

NATURAL SPEECH STYLE:
- The narration for each scene should be written as natural speech — the way a real person from ${args.targetCountry} would actually SAY these words, not how they'd be written formally.

B-ROLL SCENE DESCRIPTIONS:
- When a scene includes B-roll or product demonstration, describe EXACTLY what the product looks like and HOW it is being used — e.g., 'Close-up of hands squeezing the white tube of cream and applying it to forearm skin' NOT just 'product being used'.
- B-roll descriptions must reference the EXACT product from the uploaded assets — same packaging, colors, labels.${scriptEnforcement}`;

  const MAX_RETRIES_PER_MODEL = 3;

  for (const kieModel of TIMELINE_MODEL_CHAIN) {
    console.log(`[HG-Timeline] Trying model: ${kieModel}`);

    for (let attempt = 1; attempt <= MAX_RETRIES_PER_MODEL; attempt++) {
      console.log(`[HG-Timeline] Model ${kieModel}, attempt ${attempt}/${MAX_RETRIES_PER_MODEL}`);
      try {
        const response = await fetch(`https://api.kie.ai/${kieModel}/v1/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${KIE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: kieModel,
            messages: [
              { role: "system", content: "You are a professional video ad director creating scene-based production plans. Always respond using the requested tool." },
              { role: "user", content: prompt },
            ],
            tools: [{
              type: "function",
              function: {
                name: "return_timeline",
                description: "Return the video timeline",
                parameters: {
                  type: "object",
                  properties: {
                    timeline: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          timestamp: { type: "string", description: "Scene label e.g. Scene 1: Hook" },
                          visual: { type: "string", description: "Visual/camera description for this scene" },
                          textOverlay: { type: "string" },
                          narration: { type: "string", description: "The narration text spoken during this scene" },
                          transition: { type: "string" },
                        },
                        required: ["timestamp", "visual", "narration"],
                        additionalProperties: false,
                      },
                    },
                  },
                  required: ["timeline"],
                  additionalProperties: false,
                },
              },
            }],
            tool_choice: { type: "function", function: { name: "return_timeline" } },
          }),
        });

        if (!response.ok) {
          console.warn(`[HG-Timeline] KIE API failed [${response.status}] on model ${kieModel} attempt ${attempt}`);
          if (attempt < MAX_RETRIES_PER_MODEL) { await new Promise(r => setTimeout(r, attempt * 3000)); continue; }
          break; // try next model
        }

        const data = await response.json();
        let parsed: any = null;

        const msg = data.choices?.[0]?.message;
        const finishReason = data.choices?.[0]?.finish_reason;
        console.log(`[HG-Timeline] Response model=${kieModel} attempt=${attempt}: finish_reason=${finishReason}, has_tool_calls=${!!msg?.tool_calls?.length}, has_content=${!!msg?.content}`);

        if (finishReason === "content_filter") {
          console.warn(`[HG-Timeline] Model ${kieModel} blocked by content_filter — falling back to next model`);
          break;
        }

        const toolCall = msg?.tool_calls?.[0];
        if (toolCall?.function?.arguments) {
          try {
            parsed = JSON.parse(toolCall.function.arguments);
          } catch (e) {
            console.warn(`[HG-Timeline] Failed to parse tool call arguments on model ${kieModel} attempt ${attempt}:`, e);
          }
        }

        if (!parsed) {
          const msgContent = msg?.content;
          const textContent = typeof msgContent === "string" ? msgContent : Array.isArray(msgContent) ? msgContent.map((p: any) => p?.text || "").join("\n") : "";
          if (textContent.trim()) {
            console.log(`[HG-Timeline] No tool call, attempting fallback parse from text content`);
            const patterns = [
              /```(?:json)?\s*([\s\S]*?)```/,
              /(\{[\s\S]*"timeline"[\s\S]*\})/,
              /(\[[\s\S]*\])/,
            ];
            for (const pattern of patterns) {
              const jsonMatch = textContent.match(pattern);
              if (jsonMatch?.[1]) {
                try {
                  const extracted = JSON.parse(jsonMatch[1].trim());
                  if (Array.isArray(extracted)) parsed = { timeline: extracted };
                  else if (extracted.timeline) parsed = extracted;
                  else parsed = { timeline: [extracted] };
                  if (parsed?.timeline?.length) {
                    console.log(`[HG-Timeline] Fallback parse succeeded`);
                    break;
                  }
                } catch {
                  continue;
                }
              }
            }
          }
        }

        if (!parsed?.timeline?.length) {
          console.warn(`[HG-Timeline] Empty timeline on model ${kieModel} attempt ${attempt}`);
          if (attempt < MAX_RETRIES_PER_MODEL) { await new Promise(r => setTimeout(r, attempt * 3000)); continue; }
          break;
        }

        console.log(`[HG-Timeline] ✅ Generated timeline with ${parsed.timeline.length} entries using model ${kieModel}`);

        const usage = data.usage;
        await args.sb.from("generation_costs").insert({
          project_id: args.projectId,
          model: `kie-${kieModel}`,
          call_type: "kie_text_timeline",
          input_tokens: usage?.prompt_tokens || 0,
          output_tokens: usage?.completion_tokens || 0,
          cost_usd: kieModel.includes("pro") ? 0.01 : 0.003,
        });

        return parsed.timeline;
      } catch (err) {
        console.error(`[HG-Timeline] Error on model ${kieModel} attempt ${attempt}:`, err);
        if (attempt < MAX_RETRIES_PER_MODEL) await new Promise(r => setTimeout(r, attempt * 3000));
      }
    }
  }

  console.warn(`[HG-Timeline] All models exhausted (${TIMELINE_MODEL_CHAIN.join(" → ")})`);
  return null;
}

/* ── AI-generated HeyGen prompt ─────────────────────── */

async function generateHeyGenPrompt(args: {
  productName: string;
  description: string;
  narration: string;
  tone: string;
  sellingPoints: string[];
  productInteraction: string;
  brollVisual: string;
  language: string;
  dialect?: string;
  targetCountry: string;
  presenterGender: string;
  ageRange: string;
  videoLength: number;
  videoSize: string;
  timeline: any[] | null;
  accent: string;
  showCaptions: boolean;
  showDesignElements: boolean;
  projectId: string;
  sb: any;
}): Promise<string | null> {
  const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
  if (!KIE_API_KEY) return null;

  const genderLabel = args.presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const orientLabel = args.videoSize === "16:9" ? "LANDSCAPE (16:9 horizontal)" : "PORTRAIT (9:16 vertical)";
  const langLabel = args.dialect || args.language;
  const dialectNote = DIALECT_DIRECTIVES[args.dialect || ""] || `Speak in ${langLabel} with native accent, vocabulary, and intonation.`;

  let timelineSection = "";
  if (args.timeline && args.timeline.length > 0) {
    timelineSection = "SCENE BREAKDOWN:\n";
    for (let i = 0; i < args.timeline.length; i++) {
      const entry = args.timeline[i];
      timelineSection += `[${entry.timestamp || `Scene ${i + 1}`}] ${entry.visual}${entry.narration ? ` — Narration: "${entry.narration}"` : ""}${entry.textOverlay ? ` — Text: ${entry.textOverlay}` : ""}\n`;
    }
  }

  const metaPrompt = `You are a senior HeyGen video production director. Write a complete, specific HeyGen video generation prompt for a ${args.videoLength}-second UGC product ad.

Use ALL the context below to write a tailored, creative prompt — NOT a generic template. Every visual direction must be specific to this product and script.

PRODUCT: "${args.productName}"
DESCRIPTION: "${args.description}"

SCRIPT CONTEXT:
- Strategy/tone: "${args.tone}"
- Full narration (WORD-FOR-WORD — never change this): "${args.narration}"
- Key selling points: ${args.sellingPoints.map(sp => `"${sp}"`).join(", ")}
- How presenter interacts with product: "${args.productInteraction}"
- B-roll visual ideas: "${args.brollVisual}"

${timelineSection}
TARGET: ${args.targetCountry} | VOICE: ${args.accent} accent, natural conversational pace

VOICE CONFIGURATION (CRITICAL — THIS IS THE #1 PRIORITY):
- You MUST select a voice that speaks ${args.dialect || args.language} natively.
- The accent MUST be ${args.accent}. Do NOT use a generic Arabic voice for a Moroccan script.
- The voice must sound authentically from ${args.targetCountry}.
- If no voice matches ${args.accent} exactly, pick the closest regional match — NEVER use a different language's voice.

LANGUAGE: ${dialectNote}
PRESENTER: ${genderLabel}, age ${args.ageRange}, from ${args.targetCountry}
FORMAT: ${orientLabel} | LENGTH: ${args.videoLength} seconds

Your prompt MUST include ALL of the following sections:
1. VOICE SETTINGS — accent: "${args.accent}", speed: natural conversational pace (do NOT artificially speed up or slow down)
2. LANGUAGE — ${dialectNote}
3. SCRIPT — the exact narration above word-for-word
4. PRESENTER APPEARANCE — authentic look from ${args.targetCountry}, age ${args.ageRange}
5. PRODUCT INTERACTION — use this exact interaction: "${args.productInteraction}"
6. B-ROLL DIRECTIONS — Generate B-roll that shows the EXACT product from the uploaded reference images being actively used/demonstrated. Specific shots: "${args.brollVisual}". The B-roll MUST show: (1) Close-up of hands physically using/applying/opening the EXACT product from the assets, (2) The product in its real-world usage context matching the selling points (e.g., skincare being applied to skin, a blender mixing ingredients). The product in B-roll MUST match the uploaded product image exactly — same packaging, same colors, same labels. NO generic stock footage. NO similar-looking substitute products. NO static product photos with zoom/pan effects. Each B-roll clip should demonstrate a specific benefit from the selling points. Keep B-roll clips SHORT (2-4 seconds) and always return to presenter.
7. SCENE FLOW — follow the scene breakdown above naturally. The presenter speaks the ENTIRE script continuously at natural pace. Scenes flow organically — there must be ZERO silent gaps between scenes.
8. VIDEO FORMAT — ${orientLabel} orientation (enforce throughout)
9. FIRST FRAME — presenter must match the provided reference image exactly (same pose, same product, same setting)
10. PRODUCT IDENTITY — product MUST match the uploaded reference image exactly (same packaging, colors, labels)
11. MOTION REQUIREMENT — ABSOLUTE BAN on static images. Every frame must be live motion video. Product demos must be the presenter actively holding and demonstrating it — NEVER a still photo.
12. CAPTIONS — ${args.showCaptions ? "Add dynamic word-by-word captions in bold white text with semi-transparent dark background, synchronized with speech" : "NO captions, NO subtitles"}
13. ${args.showDesignElements !== false ? "Subtle branded design elements allowed" : "NO overlays, NO design elements, NO graphics — raw authentic video only"}
14. NO background music — presenter voice only
15. Speaking pace — natural conversational speed, like a real person talking to a friend. ZERO dead air. ZERO silent gaps between sentences.
16. VOICE DELIVERY — The avatar must read the script the way a REAL ${args.targetCountry} native would naturally say these words out loud. Match the local speech rhythm, pronunciation patterns, and emotional cadence of ${args.dialect || args.language}. The delivery must sound indistinguishable from a real native speaker recording a selfie video. NOT robotic. NOT text-to-speech. HUMAN and NATURAL.

Make the prompt creative and specific to "${args.productName}". The visual directions should uniquely reflect how this exact product should be demonstrated based on the script strategy "${args.tone}".`;

  const KIE_MODELS = ["gemini-2.5-flash", "gemini-2.5-pro"];

  // Use withRetryAndFallback for resilient prompt generation
  try {
    const result = await withRetryAndFallback(
      async (model: string) => {
        const resp = await fetch(`https://api.kie.ai/${model}/v1/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${KIE_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            max_tokens: 2048,
            temperature: 0.6,
            messages: [
              { role: "system", content: "You are a senior HeyGen video production director. Write precise, detailed, product-specific video generation prompts. Always respond using the requested tool." },
              { role: "user", content: metaPrompt },
            ],
            tools: [{
              type: "function",
              function: {
                name: "return_heygen_prompt",
                description: "Return the complete HeyGen video generation prompt",
                parameters: {
                  type: "object",
                  properties: {
                    prompt: { type: "string", description: "The complete, detailed HeyGen video generation prompt tailored to this product and script" },
                  },
                  required: ["prompt"],
                  additionalProperties: false,
                },
              },
            }],
            tool_choice: { type: "function", function: { name: "return_heygen_prompt" } },
          }),
        });

        if (!resp.ok) {
          throw new Error(`KIE ${model} returned ${resp.status}`);
        }

        const data = await resp.json();
        const toolCall = data?.choices?.[0]?.message?.tool_calls?.[0];
        if (toolCall?.function?.arguments) {
          const parsed = JSON.parse(toolCall.function.arguments);
          if (parsed?.prompt?.trim()) {
            console.log(`[HG-Prompt] AI-generated HeyGen prompt via ${model} (${parsed.prompt.length} chars)`);

            await args.sb.from("generation_costs").insert({
              project_id: args.projectId,
              model: `kie-${model}`,
              call_type: "kie_text_heygen_prompt",
              input_tokens: data.usage?.prompt_tokens || 0,
              output_tokens: data.usage?.completion_tokens || 0,
              cost_usd: model.includes("pro") ? 0.01 : 0.003,
            });

            return parsed.prompt.trim();
          }
        }

        throw new Error(`${model} returned empty prompt`);
      },
      KIE_MODELS,
      2,
      "HG-Prompt"
    );
    return result;
  } catch (err) {
    console.warn("[HG-Prompt] All models failed — falling back to static template:", err);
    return null;
  }
}

/* ── Build HeyGen prompt with timeline data ──────────── */

function buildHeyGenPromptWithTimeline(args: {
  productName: string;
  description: string;
  narration: string;
  language: string;
  dialect?: string;
  targetCountry: string;
  presenterGender: string;
  ageRange: string;
  videoLength: number;
  timeline: any[] | null;
  productInteraction?: string;
  accent: string;
  showCaptions?: boolean;
  showDesignElements?: boolean;
  videoSize?: string;
}) {
  const {
    productName, description, narration, language, dialect,
    targetCountry, presenterGender, ageRange, videoLength, timeline, productInteraction, accent, showCaptions, showDesignElements, videoSize,
  } = args;

  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const langLabel = dialect || language;
  const dialectNote =
    DIALECT_DIRECTIVES[dialect || ""] ||
    `Speak in ${langLabel}. Use native accent, vocabulary, and intonation.`;

  let timelineSection = "";
  if (timeline && timeline.length > 0) {
    timelineSection = "\n\nSCENE-BY-SCENE PRODUCTION PLAN (follow this flow naturally — do NOT force exact timings):\n";
    for (let i = 0; i < timeline.length; i++) {
      const entry = timeline[i];
      const sceneLabel = entry.timestamp || `Scene ${i + 1}`;
      timelineSection += `\n[${sceneLabel}]\n`;
      timelineSection += `  VISUAL: ${entry.visual}\n`;
      if (entry.narration) timelineSection += `  NARRATION: "${entry.narration}"\n`;
      if (entry.textOverlay) timelineSection += `  TEXT OVERLAY: ${entry.textOverlay}\n`;
      if (entry.transition) timelineSection += `  TRANSITION TO NEXT: ${entry.transition}\n`;
    }
    timelineSection += `\nIMPORTANT: These scenes describe the FLOW of the video. Let the presenter speak at a natural pace — do NOT force specific durations per scene. The total video should be approximately ${args.videoLength} seconds.\n`;
  }

  const orientLabel = videoSize === "16:9" ? "LANDSCAPE (16:9 horizontal)" : "PORTRAIT (9:16 vertical)";

  return `Create a ${videoLength}-second UGC-style product advertisement video in ${orientLabel} format.

VOICE SETTINGS (CRITICAL — configure the avatar voice with these exact settings):
- ACCENT: ${accent}
- SPEED: Natural conversational pace (do NOT artificially speed up or slow down — let the presenter speak at the pace a real native speaker would use)
- The presenter MUST use a ${accent} accent. The voice must sound authentically local to ${targetCountry}.
- You MUST select a voice that speaks ${dialect || language} natively. The accent MUST be ${accent}.
- If no voice matches ${accent} exactly, pick the closest regional match — NEVER use a different language's voice.
- READING STYLE: The avatar must read the script the way a REAL ${targetCountry} person would naturally say these words out loud. Match the local speech rhythm, pronunciation patterns, and emotional cadence of ${dialect || language}. The delivery must sound indistinguishable from a real native speaker recording a selfie video — warm, genuine, human. NOT robotic. NOT text-to-speech.

LANGUAGE (CRITICAL): ${dialectNote}

PRODUCT: "${productName}"
PRODUCT DESCRIPTION: ${description}
${productInteraction ? `PRODUCT INTERACTION: ${productInteraction}` : ""}

SCRIPT TO FOLLOW (speak these exact words):
"${narration}"

PRESENTER: A ${genderLabel}, age ${ageRange}, from ${targetCountry}. Natural, authentic, relatable appearance.

VIDEO FORMAT: ${orientLabel} — the entire video MUST be shot and rendered in ${videoSize === "16:9" ? "horizontal landscape (wider than tall)" : "vertical portrait (taller than wide)"} orientation. Do NOT change the orientation mid-video.

FIRST FRAME / OPENING SHOT (CRITICAL):
- The video MUST open with the first-frame reference image provided in the assets. Use it as the starting visual — the presenter in that exact pose, holding the exact product, in the same setting.
- The presenter must begin talking immediately from this first frame with perfect lip sync. The opening must feel like the presenter naturally starts speaking from this pose.

PRODUCT IDENTITY (CRITICAL):
- The product shown in the video MUST be the EXACT product from the reference images provided in the assets. Do NOT substitute, replace, or use a generic/similar product. The product's shape, color, packaging, label, and branding must match the uploaded product image EXACTLY.
- Every time the product appears on screen, it MUST be recognizably the same product from the assets — same packaging, same colors, same label.

VIDEO STYLE:
- UGC / selfie-style, natural feel — like a real person reviewing a product
- The presenter talks directly to camera, holding and showing the product
- ${videoSize === "16:9" ? "Wide framing with presenter slightly off-center, showing more environment" : "Medium shot, waist-up framing"}
- Clean, well-lit interior setting appropriate for the product
- The presenter should pick up the product, show it, and demonstrate it naturally
- Energetic and enthusiastic delivery — like sharing a genuine discovery with friends
- End with a confident call-to-action and smile
${timelineSection}
SPEAKING PACE (CRITICAL):
- The presenter MUST speak at a NORMAL, natural conversational speed — like a real person excitedly telling a friend about a product. NOT slow, NOT robotic, NOT overly enunciated.
- Speech must be CONTINUOUS and FLOWING. The presenter should only pause briefly at commas and periods — NO long pauses, NO dramatic silences, NO gaps between sentences.
- The presenter speaks the ENTIRE script continuously at natural pace. Scenes flow organically — there must be ZERO silent gaps between scenes.
- The entire script must be delivered within the ${videoLength}-second duration. If the script is short, speak at normal pace and fill remaining time with natural product demonstration — do NOT slow down the speech to fill time.
- Target speaking rate: natural fast-casual conversation pace. Think excited social media creator, NOT news anchor.
- ZERO dead air — the presenter is either speaking or transitioning between sentences with minimal breath pauses.

ABSOLUTE BAN ON STATIC IMAGES (CRITICAL — THIS IS THE #1 RULE):
- NEVER, under ANY circumstance, show a static image, still photograph, frozen frame, or motionless picture of the product or anything else at any point in the video. This is strictly FORBIDDEN.
- Every single frame of the entire ${videoLength}-second video must contain REAL MOTION VIDEO — people moving, hands gesturing, product being rotated, camera panning, etc.
- If you want to showcase the product close-up, it MUST be as LIVE VIDEO: the presenter actively holding it, rotating it in their hands, demonstrating it, opening it, applying it — with real continuous motion. NEVER a still product photo with a zoom/pan effect applied on top.
- B-roll segments MUST be real video footage showing the EXACT same product (matching the uploaded assets) being actively used, unboxed, applied, or demonstrated by real hands — NOT stock footage, NOT generic similar products, NOT static images with artificial motion/ken-burns effects applied.
- Each B-roll clip MUST demonstrate a specific benefit or feature of the product: close-up of hands physically using/applying/opening the product, the product in its real-world usage context (e.g., skincare being applied to skin, a blender mixing ingredients, a phone showing its screen). Product packaging/labels MUST be visible and match the uploaded reference images exactly.
- B-roll should show hands-on interaction: unboxing, applying, pouring, rotating, wearing — NOT passive shots of the product sitting on a surface.
- Keep B-roll segments SHORT (2-4 seconds maximum each) and always return to the presenter talking to camera. The majority of the video should be presenter-on-camera.
- ANY frame that looks like a photograph or still image is a FAILURE. The entire video must feel like continuous, natural, handheld video recording.

ADDITIONAL RULES:
- ${showCaptions ? 'Add dynamic word-by-word captions/subtitles at the bottom of the video that follow the narration in real-time. Use bold white text with a semi-transparent dark background for readability. The captions must be synchronized with the speech.' : 'NO captions, NO subtitles on the video'}
- ${showDesignElements !== false ? '' : 'Do NOT include any design elements, graphics, overlays, lower-thirds, animated text, motion graphics, transitions effects, or any visual design embellishments. Keep the video raw and natural — only the presenter and the product, nothing else on screen.'}
- NO text overlays, NO watermarks on the video
- NO background music — only the presenter's voice
- The voiceover should fill 95%+ of the video — minimal silence`;
}

/* ── Main handler ──────────────────────────────────── */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let projectId: string | null = null;
  let heygenDispatched = false;
  let currentStep = "unknown";

  try {
    const body = await req.json();
    projectId = body.projectId;
    currentStep = body.step || "timeline";

    if (!projectId) throw new Error("Missing projectId");

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const HEYGEN_API_KEY = Deno.env.get("HEYGEN_API_KEY");

    if (!HEYGEN_API_KEY) throw new Error("HEYGEN_API_KEY is not configured");

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Helper: fire next step as a separate edge function call
    const fireNextStep = (nextStep: string) => {
      console.log(`[HG-Pipeline] 🔗 Chaining to step: ${nextStep}`);
      fetch(`${SUPABASE_URL}/functions/v1/generate-hg-video-ad`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ projectId, step: nextStep }),
      }).catch((err) => console.error(`[HG-Pipeline] Fire-and-forget ${nextStep} error:`, err));
    };

    // Read project data (needed by all steps)
    const { data: project, error: projErr } = await sb
      .from("projects")
      .select("id, user_id, name, description, target_country, language, image_url, text_content, brand_color, updated_at")
      .eq("id", projectId)
      .single();

    if (projErr || !project) throw new Error("Project not found");

    const existingTextContent = (project.text_content || {}) as any;
    const intakeInputs = existingTextContent?.intake_inputs || {};
    const hgPipeline = existingTextContent?.hg_pipeline || {};
    const invocationId = crypto.randomUUID();

    const claimStep = async (stepName: "timeline" | "first_frame" | "elevenlabs_voice" | "heygen") => {
      const claimedTextContent = {
        ...existingTextContent,
        hg_pipeline: {
          ...hgPipeline,
          step_state: {
            ...(hgPipeline.step_state || {}),
            [stepName]: {
              status: "running",
              invocationId,
              startedAt: new Date().toISOString(),
            },
          },
        },
      };

      const { data, error } = await sb
        .from("projects")
        .update({
          text_content: claimedTextContent,
          updated_at: new Date().toISOString(),
        })
        .eq("id", projectId)
        .eq("updated_at", project.updated_at)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      return !!data;
    };

    const completeStepState = (stepName: "timeline" | "first_frame" | "elevenlabs_voice" | "heygen") => ({
      ...(hgPipeline.step_state || {}),
      [stepName]: {
        status: "completed",
        invocationId,
        completedAt: new Date().toISOString(),
      },
    });

    // ════════════════════════════════════════════════════════════════
    // STEP 1/3 — TIMELINE GENERATION
    // ════════════════════════════════════════════════════════════════
    if (currentStep === "timeline") {
      const claimed = await claimStep("timeline");
      if (!claimed) {
        console.log(`[HG-Pipeline] Skipping duplicate timeline invocation for project ${projectId}`);
        return json({ success: true, skipped: true, step: "timeline", reason: "already-running-or-updated" });
      }

      const productName = body.productName || project.name;
      const description = body.productDescription || body.description || project.description;
      const rawLanguage = body.language || project.language;
      const targetCountry = body.targetCountry || project.target_country;
      const rawDialect = body.dialect || intakeInputs.dialect;
      const videoSize = body.videoSize || intakeInputs.videoSize || "9:16";
      const videoLength = body.videoLength || intakeInputs.videoLength || 15;
      const presenterGender = body.presenterGender || intakeInputs.presenterGender || "female";
      const ageRange = body.ageRange || intakeInputs.ageRange || "25-35";
      const script = body.script || intakeInputs.selectedScript;
      const productImageUrl = body.productImageUrl || project.image_url;
      const showCaptions = body.showCaptions ?? intakeInputs.showCaptions;
      const showDesignElements = body.showDesignElements ?? intakeInputs.showDesignElements;

      const resolved = resolveDialect(targetCountry, rawDialect, rawLanguage);
      const narration = normalizeNarration(script?.narration || "");

      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "kie-gemini-2.5-flash",
        call_type: "kie_text_script",
        cost_usd: 0.003,
      });

      console.log(`[HG-Pipeline] Step 1/3 (Timeline): Generating timeline for project ${projectId}`);

      const timeline = await generateTimeline({
        narration,
        productName,
        description,
        language: resolved.language,
        dialect: resolved.dialect,
        videoLength,
        presenterGender,
        ageRange,
        videoType: "ugc",
        videoSize,
        productInteraction: script?.productInteraction,
        projectId,
        sb,
      });

      if (!timeline || timeline.length === 0) {
        throw new Error("Timeline generation failed after all attempts");
      }
      console.log(`[HG-Pipeline] Step 1/3 (Timeline): ${timeline.length} scenes ✅`);

      const updatedTextContent = {
        ...existingTextContent,
        intake_inputs: {
          ...intakeInputs,
          dialect: resolved.dialect,
          videoType: "ugc",
          videoSize,
          videoLength,
          presenterGender,
          ageRange,
          selectedScript: { ...script, narration },
          showCaptions,
          showDesignElements,
        },
        hg_pipeline: {
          ...hgPipeline,
          timeline,
          resolvedLanguage: resolved.language,
          resolvedDialect: resolved.dialect,
          narration,
          productImageUrl,
          targetCountry,
          productName,
          description,
          step_state: completeStepState("timeline"),
        },
      };

      await sb.from("projects").update({
        text_content: updatedTextContent,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      fireNextStep("first_frame");
      return json({ success: true, step: "timeline", projectId });
    }

    // ════════════════════════════════════════════════════════════════
    // STEP 2/3 — FIRST FRAME IMAGE GENERATION
    // ════════════════════════════════════════════════════════════════
    if (currentStep === "first_frame") {
      const claimed = await claimStep("first_frame");
      if (!claimed) {
        console.log(`[HG-Pipeline] Skipping duplicate first_frame invocation for project ${projectId}`);
        return json({ success: true, skipped: true, step: "first_frame", reason: "already-running-or-updated" });
      }

      const productImageUrl = hgPipeline.productImageUrl || project.image_url;
      const productName = hgPipeline.productName || project.name;
      const description = hgPipeline.description || project.description;
      const presenterGender = intakeInputs.presenterGender || "female";
      const ageRange = intakeInputs.ageRange || "25-35";
      const dialect = hgPipeline.resolvedDialect || intakeInputs.dialect;
      const targetCountry = hgPipeline.targetCountry || project.target_country;
      const videoSize = intakeInputs.videoSize || "9:16";
      const selectedScript = intakeInputs.selectedScript || {};

      console.log(`[HG-Pipeline] Step 2/3 (First Frame): Generating for project ${projectId}`);

      let firstFrameUrl: string | null = null;
      if (productImageUrl) {
        firstFrameUrl = await generateFirstFrame({
          projectId,
          productImageUrl,
          productName,
          description,
          presenterGender,
          ageRange,
          dialect,
          targetCountry,
          aspectRatio: videoSize,
          productInteraction: selectedScript.productInteraction,
          brollVisual: selectedScript.brollVisual,
          sb,
        });

        if (!firstFrameUrl) {
          throw new Error("First frame generation failed after 3 attempts");
        }
        console.log(`[HG-Pipeline] Step 2/3 (First Frame): Generated ✅`);
      }

      const updatedTextContent = {
        ...existingTextContent,
        hg_pipeline: {
          ...hgPipeline,
          firstFrameUrl: firstFrameUrl || productImageUrl,
          step_state: completeStepState("first_frame"),
        },
      };

      await sb.from("projects").update({
        text_content: updatedTextContent,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      // Arabic dialects → route through ElevenLabs voice step; others → straight to HeyGen
      const resolvedDialect = hgPipeline.resolvedDialect || intakeInputs.dialect;
      const resolvedLanguage = hgPipeline.resolvedLanguage || project.language;
      if (isArabicDialect(resolvedDialect, resolvedLanguage)) {
        console.log(`[HG-Pipeline] Arabic dialect detected (${resolvedDialect}) → routing to elevenlabs_voice step`);
        fireNextStep("elevenlabs_voice");
      } else {
        fireNextStep("heygen");
      }
      return json({ success: true, step: "first_frame", projectId });
    }

    // ════════════════════════════════════════════════════════════════
    // STEP 2.5/4 — DARIJAT VOICE GENERATION (Arabic only)
    // ════════════════════════════════════════════════════════════════
    if (currentStep === "elevenlabs_voice") {
      const claimed = await claimStep("elevenlabs_voice");
      if (!claimed) {
        console.log(`[HG-Pipeline] Skipping duplicate elevenlabs_voice invocation for project ${projectId}`);
        return json({ success: true, skipped: true, step: "elevenlabs_voice", reason: "already-running-or-updated" });
      }

      const narration = hgPipeline.narration || "";
      const resolvedDialect = hgPipeline.resolvedDialect || intakeInputs.dialect;
      const presenterGender = intakeInputs.presenterGender || "female";

      console.log(`[HG-Pipeline] Step 2.5 (Darijat Voice): Generating voice-over for project ${projectId}, dialect=${resolvedDialect}`);

      let voiceAudioUrl: string | null = null;
      const DARIJAT_MAX_RETRIES = 3;
      for (let darijatAttempt = 1; darijatAttempt <= DARIJAT_MAX_RETRIES; darijatAttempt++) {
        try {
          const audioBuffer = await generateDarijatVoice(narration, resolvedDialect, presenterGender);
          voiceAudioUrl = await uploadAudioToSupabase(audioBuffer, projectId!, sb);
          console.log(`[HG-Pipeline] Step 2.5 (Darijat Voice): Generated ✅ (attempt ${darijatAttempt}) — ${voiceAudioUrl}`);

          // Track cost (~$0.002 per generation (Darijat is cheaper)
          await sb.from("generation_costs").insert({
            project_id: projectId,
            model: "darijat-v2.5",
            call_type: "darijat_tts",
            cost_usd: 0.002,
          });
          break; // Success — exit retry loop
        } catch (err) {
          console.warn(`[HG-Pipeline] Darijat voice attempt ${darijatAttempt}/${DARIJAT_MAX_RETRIES} failed:`, err);
          if (darijatAttempt < DARIJAT_MAX_RETRIES) {
            const waitMs = darijatAttempt * 5000; // 5s, 10s
            console.log(`[HG-Pipeline] Retrying Darijat in ${waitMs / 1000}s...`);
            await new Promise((r) => setTimeout(r, waitMs));
          } else {
            console.warn(`[HG-Pipeline] Darijat voice failed after ${DARIJAT_MAX_RETRIES} attempts, falling back to HeyGen built-in VO`);
          }
        }
      }

      const updatedTextContent = {
        ...existingTextContent,
        hg_pipeline: {
          ...hgPipeline,
          voiceAudioUrl: voiceAudioUrl || null,
          step_state: completeStepState("elevenlabs_voice"),
        },
      };

      await sb.from("projects").update({
        text_content: updatedTextContent,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      fireNextStep("heygen");
      return json({ success: true, step: "elevenlabs_voice", projectId, hasVoice: !!voiceAudioUrl });
    }

    // ════════════════════════════════════════════════════════════════
    // STEP 3/3 — HEYGEN VIDEO DISPATCH
    // ════════════════════════════════════════════════════════════════
    if (currentStep === "heygen") {
      const claimed = await claimStep("heygen");
      if (!claimed) {
        console.log(`[HG-Pipeline] Skipping duplicate heygen invocation for project ${projectId}`);
        return json({ success: true, skipped: true, step: "heygen", reason: "already-running-or-updated" });
      }

      const productImageUrl = hgPipeline.productImageUrl || project.image_url;
      const firstFrameUrl = hgPipeline.firstFrameUrl || productImageUrl;
      const timeline = hgPipeline.timeline;
      const narration = hgPipeline.narration || "";
      const productName = hgPipeline.productName || project.name;
      const description = hgPipeline.description || project.description;
      const targetCountry = hgPipeline.targetCountry || project.target_country;
      const resolvedLanguage = hgPipeline.resolvedLanguage || project.language;
      const resolvedDialect = hgPipeline.resolvedDialect || intakeInputs.dialect;
      const presenterGender = intakeInputs.presenterGender || "female";
      const ageRange = intakeInputs.ageRange || "25-35";
      const videoLength = intakeInputs.videoLength || 15;
      const videoSize = intakeInputs.videoSize || "9:16";
      const showCaptions = intakeInputs.showCaptions === true;
      const showDesignElements = intakeInputs.showDesignElements !== false;
      const script = intakeInputs.selectedScript || {};
      const voiceAudioUrl = hgPipeline.voiceAudioUrl || null;

      if (!timeline || timeline.length === 0) {
        throw new Error("No timeline found — previous step may have failed");
      }

      console.log(`[HG-Pipeline] Step 3/3 (HeyGen): Dispatching video for project ${projectId}`);

      const accent = resolveAccent(targetCountry);
      console.log(`[HG-Pipeline] Accent: ${accent}, Speed: natural`);

      // Try AI-generated prompt first, fall back to static template
      let prompt: string;
      const aiPrompt = await generateHeyGenPrompt({
        productName,
        description,
        narration,
        tone: script?.tone || "UGC",
        sellingPoints: script?.sellingPoints || [],
        productInteraction: script?.productInteraction || "",
        brollVisual: script?.brollVisual || "",
        language: resolvedLanguage,
        dialect: resolvedDialect,
        targetCountry,
        presenterGender,
        ageRange,
        videoLength,
        videoSize,
        timeline,
        accent,
        showCaptions,
        showDesignElements,
        projectId,
        sb,
      });

      if (aiPrompt) {
        prompt = aiPrompt;
        console.log("[HG-Pipeline] Using AI-generated HeyGen prompt");
      } else {
        prompt = buildHeyGenPromptWithTimeline({
          productName,
          description,
          narration,
          language: resolvedLanguage,
          dialect: resolvedDialect,
          targetCountry,
          presenterGender,
          ageRange,
          videoLength,
          timeline,
          productInteraction: script?.productInteraction,
          accent,
          showCaptions,
          showDesignElements,
          videoSize,
        });
        console.log("[HG-Pipeline] Using static template HeyGen prompt (AI generation failed)");
      }

      const callbackUrl = `${SUPABASE_URL}/functions/v1/heygen-webhook`;
      const MAX_STEP_RETRIES = 3;
      let videoId: string | null = null;

      // ═══════════════════════════════════════════════════════════
      // PATH A: Studio API (Arabic + Darijat audio available)
      // Full control: talking_photo + audio lip-sync + background
      // ═══════════════════════════════════════════════════════════
      if (voiceAudioUrl) {
        console.log(`[HG-Pipeline] Using Studio API (v2) — Darijat audio available`);

        // Upload first frame as a Photo Avatar (3-step process)
        let talkingPhotoId: string | null = null;

        for (let attempt = 1; attempt <= MAX_STEP_RETRIES; attempt++) {
          try {
            if (firstFrameUrl) {
              // Step 1: Upload image as asset to get image_key
              const imageAssetId = await uploadHeyGenAssetFromUrl(firstFrameUrl, HEYGEN_API_KEY, "talking_photo");
              console.log(`[HG-Pipeline] Asset uploaded, image_key: ${imageAssetId}`);

              // Step 2: Create an avatar group from the uploaded asset
              const groupResp = await fetch("https://api.heygen.com/v2/photo_avatar/avatar_group/create", {
                method: "POST",
                headers: {
                  "X-API-KEY": HEYGEN_API_KEY,
                  "Content-Type": "application/json",
                  Accept: "application/json",
                },
                body: JSON.stringify({
                  name: `creax_${projectId}_${Date.now()}`,
                  image_key: `image/${imageAssetId}/original.png`,
                }),
              });

              const groupText = await groupResp.text();
              console.log(`[HG-Pipeline] Avatar group creation [${groupResp.status}]: ${groupText.substring(0, 500)}`);

              let groupData: any;
              try { groupData = JSON.parse(groupText); } catch { throw new Error("Avatar group API returned non-JSON"); }

              if (!groupResp.ok || groupData.error) {
                // Try alternate image_key format without /original
                const groupResp2 = await fetch("https://api.heygen.com/v2/photo_avatar/avatar_group/create", {
                  method: "POST",
                  headers: {
                    "X-API-KEY": HEYGEN_API_KEY,
                    "Content-Type": "application/json",
                    Accept: "application/json",
                  },
                  body: JSON.stringify({
                    name: `creax_${projectId}_${Date.now()}`,
                    image_key: imageAssetId,
                  }),
                });
                const groupText2 = await groupResp2.text();
                console.log(`[HG-Pipeline] Avatar group creation retry with raw ID [${groupResp2.status}]: ${groupText2.substring(0, 500)}`);
                try { groupData = JSON.parse(groupText2); } catch { throw new Error("Avatar group API returned non-JSON (retry)"); }
                if (!groupResp2.ok || groupData.error) {
                  throw new Error(`Avatar group creation failed: ${groupData.error?.message || groupData.message || groupText2.substring(0, 200)}`);
                }
              }

              const groupId = groupData.data?.id || groupData.data?.group_id;
              console.log(`[HG-Pipeline] Avatar group created: ${groupId}`);

              if (!groupId) {
                throw new Error(`No group_id returned: ${groupText.substring(0, 200)}`);
              }

              // Step 3: Wait briefly then list avatars in the group to get the look/talking_photo_id
              await new Promise((r) => setTimeout(r, 3000));

              const listResp = await fetch(`https://api.heygen.com/v2/avatar_group/${groupId}/avatars`, {
                method: "GET",
                headers: {
                  "X-API-KEY": HEYGEN_API_KEY,
                  Accept: "application/json",
                },
              });

              const listText = await listResp.text();
              console.log(`[HG-Pipeline] Avatar list for group ${groupId} [${listResp.status}]: ${listText.substring(0, 500)}`);

              let listData: any;
              try { listData = JSON.parse(listText); } catch { throw new Error("Avatar list API returned non-JSON"); }

              const avatars = listData.data?.avatars || listData.data || [];
              if (Array.isArray(avatars) && avatars.length > 0) {
                talkingPhotoId = avatars[0].talking_photo_id || avatars[0].id;
              }

              if (!talkingPhotoId) {
                // Fallback: use the group ID itself as talking_photo_id
                talkingPhotoId = groupId;
                console.log(`[HG-Pipeline] Using group ID as talking_photo_id fallback: ${talkingPhotoId}`);
              }

              console.log(`[HG-Pipeline] Talking photo ID resolved: ${talkingPhotoId}`);
            }
            break;
          } catch (uploadErr) {
            console.warn(`[HG-Pipeline] Talking photo creation failed (attempt ${attempt}/${MAX_STEP_RETRIES}):`, uploadErr);
            if (attempt >= MAX_STEP_RETRIES) {
              throw new Error(`Talking photo creation failed: ${uploadErr instanceof Error ? uploadErr.message : String(uploadErr)}`);
            }
            await new Promise((r) => setTimeout(r, attempt * 3000));
          }
        }

        if (!talkingPhotoId) {
          throw new Error("No talking photo — creation failed");
        }

        // Build video_inputs for Studio API
        const dimensions = videoSize === "9:16"
          ? { width: 1080, height: 1920 }
          : videoSize === "1:1"
            ? { width: 1080, height: 1080 }
            : { width: 1920, height: 1080 };

        // Scene structure: single scene with talking photo + Darijat audio
        const videoInput: any = {
          character: {
            type: "talking_photo",
            talking_photo_id: talkingPhotoId,
            scale: 1.0,
          },
          voice: {
            type: "audio",
            audio_url: voiceAudioUrl,
          },
        };

        // Add background
        if (productImageUrl) {
          videoInput.background = {
            type: "image",
            url: productImageUrl,
            fit: "cover",
          };
        } else {
          videoInput.background = {
            type: "color",
            value: "#1a1a1a",
          };
        }

        const studioPayload = {
          video_inputs: [videoInput],
          dimension: dimensions,
          callback_id: projectId,
          callback_url: callbackUrl,
          caption: showCaptions,
        };

        console.log(`[HG-Pipeline] Studio API payload: ${JSON.stringify(studioPayload).length} chars, dimension: ${dimensions.width}x${dimensions.height}`);

        for (let attempt = 1; attempt <= MAX_STEP_RETRIES; attempt++) {
          try {
            const studioResp = await fetch("https://api.heygen.com/v2/video/generate", {
              method: "POST",
              headers: {
                "X-API-KEY": HEYGEN_API_KEY,
                "Content-Type": "application/json",
                Accept: "application/json",
              },
              body: JSON.stringify(studioPayload),
            });

            const studioRespText = await studioResp.text();
            console.log(`[HG-Pipeline] Studio API Response [${studioResp.status}] (attempt ${attempt}): ${studioRespText.substring(0, 500)}`);

            let studioData: any;
            try {
              studioData = JSON.parse(studioRespText);
            } catch {
              throw new Error(`Studio API returned non-JSON [${studioResp.status}]`);
            }

            if (!studioResp.ok || studioData.error) {
              const errMsg = studioData.error?.message || studioData.message || studioData.error || "unknown";
              throw new Error(`Studio API error [${studioResp.status}]: ${errMsg}`);
            }

            videoId = studioData.data?.video_id;
            if (!videoId) {
              throw new Error("Studio API did not return a video_id");
            }

            heygenDispatched = true;
            console.log(`[HG-Pipeline] Studio API dispatched: video_id=${videoId} ✅`);
            break;
          } catch (studioErr) {
            console.warn(`[HG-Pipeline] Studio API dispatch failed (attempt ${attempt}/${MAX_STEP_RETRIES}):`, studioErr);
            if (attempt >= MAX_STEP_RETRIES) {
              throw new Error(`HeyGen Studio API failed after ${MAX_STEP_RETRIES} attempts: ${studioErr instanceof Error ? studioErr.message : String(studioErr)}`);
            }
            await new Promise((r) => setTimeout(r, attempt * 5000));
          }
        }

      // ═══════════════════════════════════════════════════════════
      // PATH B: Video Agent (non-Arabic — autonomous voice)
      // ═══════════════════════════════════════════════════════════
      } else {
        console.log(`[HG-Pipeline] Using Video Agent API (no ElevenLabs audio)`);

        let files: Array<{ asset_id: string }> = [];

        for (let attempt = 1; attempt <= MAX_STEP_RETRIES; attempt++) {
          try {
            files = [];
            if (productImageUrl) {
              const productAssetId = await uploadHeyGenAssetFromUrl(productImageUrl, HEYGEN_API_KEY, "product_image");
              files.push({ asset_id: productAssetId });
            }
            if (firstFrameUrl && firstFrameUrl !== productImageUrl) {
              const firstFrameAssetId = await uploadHeyGenAssetFromUrl(firstFrameUrl, HEYGEN_API_KEY, "first_frame_image");
              files.push({ asset_id: firstFrameAssetId });
            }
            console.log(`[HG-Pipeline] Asset upload succeeded: ${files.length} files ✅`);
            break;
          } catch (uploadErr) {
            console.warn(`[HG-Pipeline] Asset upload failed (attempt ${attempt}/${MAX_STEP_RETRIES}):`, uploadErr);
            if (attempt >= MAX_STEP_RETRIES) {
              throw new Error(`Asset upload to HeyGen failed after ${MAX_STEP_RETRIES} attempts: ${uploadErr instanceof Error ? uploadErr.message : String(uploadErr)}`);
            }
            await new Promise((r) => setTimeout(r, attempt * 3000));
          }
        }

        console.log(`[HG-Pipeline] Calling HeyGen Video Agent. Prompt: ${prompt.length} chars, Files: ${files.length}`);

        const heygenOrientation = videoSize === "16:9" ? "landscape" : videoSize === "1:1" ? "square" : "portrait";
        const heygenPayload = {
          prompt,
          files: files.length > 0 ? files : undefined,
          callback_id: projectId,
          callback_url: callbackUrl,
          config: {
            duration_sec: videoLength,
            orientation: heygenOrientation,
          },
        };

        for (let attempt = 1; attempt <= MAX_STEP_RETRIES; attempt++) {
          try {
            const heygenResp = await fetch("https://api.heygen.com/v1/video_agent/generate", {
              method: "POST",
              headers: {
                "X-API-KEY": HEYGEN_API_KEY,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(heygenPayload),
            });

            const heygenRespText = await heygenResp.text();
            console.log(`[HG-Pipeline] HeyGen Response [${heygenResp.status}] (attempt ${attempt}): ${heygenRespText.substring(0, 500)}`);

            let heygenData: any;
            try {
              heygenData = JSON.parse(heygenRespText);
            } catch {
              throw new Error(`HeyGen returned non-JSON [${heygenResp.status}]`);
            }

            if (!heygenResp.ok || heygenData.error) {
              throw new Error(`HeyGen API error [${heygenResp.status}]: ${heygenData.error?.message || heygenData.error || heygenData.message || "unknown"}`);
            }

            videoId = heygenData.data?.video_id;
            if (!videoId) {
              throw new Error("HeyGen did not return a video_id");
            }

            heygenDispatched = true;
            console.log(`[HG-Pipeline] HeyGen dispatched: video_id=${videoId} ✅`);
            break;
          } catch (hgErr) {
            console.warn(`[HG-Pipeline] HeyGen dispatch failed (attempt ${attempt}/${MAX_STEP_RETRIES}):`, hgErr);
            if (attempt >= MAX_STEP_RETRIES) {
              throw new Error(`HeyGen Video Agent API failed after ${MAX_STEP_RETRIES} attempts: ${hgErr instanceof Error ? hgErr.message : String(hgErr)}`);
            }
            await new Promise((r) => setTimeout(r, attempt * 5000));
          }
        }
      }

      const apiType = voiceAudioUrl ? "heygen-studio-v2" : "heygen-video-agent";
      const heygenCostUsd = Math.round(videoLength * 0.0333 * 1000) / 1000;
      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: apiType,
        call_type: "heygen_video_generation",
        cost_usd: heygenCostUsd,
      });

      await sb.from("projects").update({
        text_content: {
          intake_inputs: { ...intakeInputs },
          pipeline: {
            totalScenes: 1,
            pipelineModel: apiType,
            heygenVideoId: videoId,
            heygenApiType: apiType,
            timeline: timeline || [],
          },
          hg_pipeline: {
            ...hgPipeline,
            firstFrameUrl,
            timeline,
            narration,
            resolvedLanguage,
            resolvedDialect,
            targetCountry,
            productName,
            description,
            step_state: completeStepState("heygen"),
          },
        },
        generated_images: [
          {
            url: firstFrameUrl || "",
            videoUrl: null,
            type: "video_scene",
            sceneType: "full",
            sceneIndex: 0,
            timestamp: "0:00",
            visual: description || "",
            textOverlay: "",
            narration,
            transition: "none",
            durationMs: videoLength * 1000,
            videoDurationSeconds: videoLength,
          },
        ],
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[HG-Pipeline] ✅ Complete! Video ID: ${videoId}, API: ${apiType}, Pipeline: timeline(${timeline?.length || 0}) + firstFrame(${firstFrameUrl ? "yes" : "no"}) + ${apiType}`);

      return json({ success: true, videoId, step: "heygen", pipelineModel: apiType });
    }

    return json({ error: `Unknown step: ${currentStep}` }, 400);
  } catch (err) {
    console.error(`[HG-Pipeline] Error in step "${currentStep}":`, err);

    try {
      if (projectId) {
        const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
        const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

        if (heygenDispatched) {
          console.warn(`[HG-Pipeline] Error after HeyGen dispatch (webhook will handle outcome): ${err}`);
        } else {
          const proj = await sb.from("projects").select("user_id, text_content").eq("id", projectId).single();
          if (proj.data) {
            const vl = (proj.data.text_content as any)?.intake_inputs?.videoLength ?? 15;
            const refundAmount = vl >= 45 ? 40 : vl >= 30 ? 30 : 15;

            await sb.rpc("add_credits", {
              p_user_id: proj.data.user_id,
              p_amount: refundAmount,
              p_type: "refund",
              p_description: `HG Video ad failed at step "${currentStep}" — refund (${refundAmount} credits)`,
            });

            const textContent = proj.data.text_content || {};
            (textContent as any).failureReason = `HeyGen pipeline failed at step "${currentStep}": ${err instanceof Error ? err.message : String(err)}`;

            await sb.from("projects").update({ status: "failed", text_content: textContent }).eq("id", projectId);
            await sb.from("generation_failures").insert({
              project_id: projectId,
              user_id: proj.data.user_id,
              error_summary: `HG pipeline step "${currentStep}": ${err instanceof Error ? err.message : String(err)}`,
            });
          }
        }
      }
    } catch (cleanupErr) {
      console.error("Cleanup error:", cleanupErr);
    }

    return json({ error: "HG Video generation failed. Please try again later." }, 500);
  }
});
