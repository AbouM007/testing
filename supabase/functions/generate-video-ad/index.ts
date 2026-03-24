import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/* ── Voice mapping ────────────────────────────────────────────────── */

const DIALECT_VOICES: Record<string, { male: string; female: string }> = {
  "Moroccan Darija":   { male: "PmGnwGtnBs40iau7JfoF", female: "OfGMGmhShO8iL9jCkXy8" },
  "Egyptian Arabic":   { male: "JBFqnCBsd6RMkjVDRZzb", female: "EXAVITQu4vr4xnSDxMaL" },
  "Saudi Arabic":      { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Levantine Arabic":  { male: "onwK4e9ZLuTAKqWW03F9", female: "EXAVITQu4vr4xnSDxMaL" },
  "Gulf Arabic":       { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Tunisian Arabic":   { male: "onwK4e9ZLuTAKqWW03F9", female: "GLRyn2pNxpZ4FAjmlY3z" },
  "Algerian Arabic":   { male: "PmGnwGtnBs40iau7JfoF", female: "OfGMGmhShO8iL9jCkXy8" },
};

const COUNTRY_VOICE_PREFERENCES: Record<string, keyof typeof DIALECT_VOICES> = {
  morocco: "Moroccan Darija", algeria: "Algerian Arabic", tunisia: "Tunisian Arabic",
  egypt: "Egyptian Arabic", "saudi arabia": "Saudi Arabic", uae: "Gulf Arabic",
  "united arab emirates": "Gulf Arabic", qatar: "Gulf Arabic", kuwait: "Gulf Arabic",
  bahrain: "Gulf Arabic", oman: "Gulf Arabic", jordan: "Levantine Arabic",
  lebanon: "Levantine Arabic", syria: "Levantine Arabic", palestine: "Levantine Arabic",
};

const DEFAULT_VOICES = {
  male:   { young: "TX3LPaxmHKxFdv7VOQHJ", mid: "onwK4e9ZLuTAKqWW03F9", mature: "JBFqnCBsd6RMkjVDRZzb" },
  female: { young: "pFZP5JQG7iQjIQuC4Bku", mid: "EXAVITQu4vr4xnSDxMaL", mature: "FGY2WhTYpPnrIDTdsKH5" },
};

function getLanguageCode(language?: string, dialect?: string): string | undefined {
  if (dialect) return undefined;
  if (language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija")) return undefined;
  if (language?.toLowerCase().includes("french")) return "fr";
  if (language?.toLowerCase().includes("spanish")) return "es";
  if (language?.toLowerCase().includes("english")) return "en";
  return undefined;
}

function resolvePreferredDialect(targetCountry?: string, dialect?: string, language?: string): keyof typeof DIALECT_VOICES | null {
  if (dialect && DIALECT_VOICES[dialect]) return dialect as keyof typeof DIALECT_VOICES;
  const normalizedCountry = (targetCountry || "").trim().toLowerCase();
  if (normalizedCountry && COUNTRY_VOICE_PREFERENCES[normalizedCountry]) return COUNTRY_VOICE_PREFERENCES[normalizedCountry];
  if (language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija")) return "Egyptian Arabic";
  return null;
}

function pickVoice(gender: string, ageRange: string, language?: string, dialect?: string, targetCountry?: string): string {
  const preferredDialect = resolvePreferredDialect(targetCountry, dialect, language);
  if (preferredDialect) {
    const g = gender?.toLowerCase() === "female" ? "female" : "male";
    return DIALECT_VOICES[preferredDialect][g];
  }
  const g = gender?.toLowerCase() === "female" ? "female" : "male";
  const bucket = ageRange?.startsWith("18") ? "young" : ageRange?.startsWith("25") || ageRange?.startsWith("35") ? "mid" : "mature";
  return DEFAULT_VOICES[g][bucket];
}

/* ── Voice settings ──────────────────────────────── */

const DARIJA_VOICE_SETTINGS = { stability: 0.20, similarity_boost: 0.90, style: 0.35, use_speaker_boost: true };
const DEFAULT_VOICE_SETTINGS = { stability: 0.30, similarity_boost: 0.80, style: 0.55, use_speaker_boost: true };

function getVoiceSettings(dialect?: string) {
  if (dialect?.includes("Moroccan") || dialect?.includes("Darija") || dialect?.includes("Algerian")) return DARIJA_VOICE_SETTINGS;
  return DEFAULT_VOICE_SETTINGS;
}

function pickSpeed(dialect?: string): number {
  if (dialect?.includes("Moroccan") || dialect?.includes("Darija") || dialect?.includes("Algerian")) return 1.10;
  return 1.15;
}

/* ── Darijat TTS ─────────────────────────────────── */

const DARIJAT_VOICES: Record<string, { male: string; female: string }> = {
  "Moroccan Darija":   { male: "جابر", female: "رحمة" },
  "Algerian Arabic":   { male: "جابر", female: "رحمة" },
  "Tunisian Arabic":   { male: "عماد", female: "صبرينة" },
  "Egyptian Arabic":   { male: "عماد", female: "سارة" },
  "Saudi Arabic":      { male: "شريف", female: "سارة" },
  "Gulf Arabic":       { male: "نايف", female: "مروة" },
  "Levantine Arabic":  { male: "عماد", female: "مريم" },
};

const DARIJAT_STYLE_MAP: Record<string, string> = {
  "Moroccan Darija":  "صوت اعلاني حماسي لهجة مغربية",
  "Algerian Arabic":  "صوت اعلاني حماسي لهجة جزائرية",
  "Tunisian Arabic":  "صوت اعلاني حماسي لهجة تونسية",
  "Egyptian Arabic":  "صوت اعلاني حماسي لهجة مصرية",
  "Saudi Arabic":     "صوت اعلاني حماسي لهجة سعودية",
  "Gulf Arabic":      "صوت اعلاني حماسي لهجة خليجية",
  "Levantine Arabic": "صوت اعلاني حماسي لهجة شامية",
};

function pickDarijatVoice(gender: string, dialect: string): string {
  const voices = DARIJAT_VOICES[dialect] || DARIJAT_VOICES["Egyptian Arabic"];
  return gender?.toLowerCase() === "female" ? voices.female : voices.male;
}

/** Parse MP3 frame headers to get actual duration instead of byteLength/16000 */
function parseMp3Duration(buffer: ArrayBuffer): number | null {
  try {
    const data = new Uint8Array(buffer);
    // Look for Xing/Info header (VBR) or estimate from first frame
    // Simple CBR estimation: find first valid MP3 frame, get bitrate, compute duration
    for (let i = 0; i < Math.min(data.length, 4096); i++) {
      if (data[i] === 0xFF && (data[i + 1] & 0xE0) === 0xE0) {
        // Found frame sync
        const version = (data[i + 1] >> 3) & 0x03; // 0=2.5, 2=2, 3=1
        const layer = (data[i + 1] >> 1) & 0x03;    // 1=III, 2=II, 3=I
        const bitrateIdx = (data[i + 2] >> 4) & 0x0F;
        const sampleRateIdx = (data[i + 2] >> 2) & 0x03;

        if (version === 0x01 || layer === 0 || bitrateIdx === 0 || bitrateIdx === 15 || sampleRateIdx === 3) continue;

        // MPEG1 Layer III bitrate table
        const bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
        const bitrate = bitrates[bitrateIdx];
        if (!bitrate) continue;

        const duration = (buffer.byteLength * 8) / (bitrate * 1000);
        if (duration > 0 && duration < 300) return duration;
        break;
      }
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

async function generateDarijatVoiceover(
  apiKey: string, text: string, voiceName: string, dialect: string,
): Promise<{ audioBuffer: ArrayBuffer; durationSeconds: number } | null> {
  try {
    const styleInstruction = DARIJAT_STYLE_MAP[dialect] || "صوت اعلاني حماسي";
    console.log(`Darijat TTS: voice=${voiceName}, dialect=${dialect}, chars=${text.length}, text=${text.substring(0, 80)}...`);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 150000);

    const resp = await fetch("https://tts.darijat.com/api/v1/external/generate-audio", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({
        text,
        voice_name: voiceName,
        human_simulation: true,
        style_instruction: styleInstruction,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`Darijat TTS error [${resp.status}]: ${errText}`);
      return null;
    }

    const contentType = resp.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const data = await resp.json();
      if (!data.success && data.success !== undefined) {
        console.error("Darijat TTS returned unsuccessful:", data.message);
        return null;
      }

      const audioUrl = data.audio_url || data.url || data.file_url;
      if (audioUrl) {
        const audioResp = await fetch(audioUrl);
        if (!audioResp.ok) return null;
        const audioBuffer = await audioResp.arrayBuffer();
        const duration = parseMp3Duration(audioBuffer) || audioBuffer.byteLength / 16000;
        return { audioBuffer, durationSeconds: duration };
      }

      const audioBase64 = data.audio_base64 || data.audio || data.data;
      if (audioBase64 && typeof audioBase64 === "string") {
        const audioBytes = Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0));
        const duration = parseMp3Duration(audioBytes.buffer) || audioBytes.byteLength / 16000;
        return { audioBuffer: audioBytes.buffer, durationSeconds: duration };
      }

      console.error("Darijat TTS: unexpected JSON response format:", Object.keys(data));
      return null;
    }

    if (contentType.includes("audio/")) {
      const audioBuffer = await resp.arrayBuffer();
      const duration = parseMp3Duration(audioBuffer) || audioBuffer.byteLength / 16000;
      return { audioBuffer, durationSeconds: duration };
    }

    console.error("Darijat TTS: unexpected content-type:", contentType);
    return null;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      console.error("Darijat TTS: request timed out after 150s");
    } else {
      console.error("Darijat TTS error:", err);
    }
    return null;
  }
}

/* ── Text processing helpers ──────────────────────────────── */

function normalizeDarijaForTTS(text: string): string {
  if (!text) return text;
  let result = text;
  result = result.replace(/(?<!\S)ل([بتثجحخدذرزسشصضطظعغفقكلمنهوي])/g, "ال$1");
  result = result.replace(/([^.!?،؟\s])\s*$/g, "$1.");
  return result.replace(/\s+/g, " ").trim();
}

function cleanNarrationText(text: string): string {
  if (!text) return "";
  return text.replace(/[•#*_~`]/g, " ").replace(/\[.*?\]/g, "").replace(/[\u{1F600}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeArabicForTTS(text: string, arabic: boolean): string {
  if (!arabic || !text) return text;
  return text.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "").replace(/ـ/g, "").replace(/\s+/g, " ").trim();
}

function stripForeignText(text: string, arabic: boolean, _brandName?: string): string {
  if (!arabic || !text) return text;
  return text.replace(/[A-Za-z]+/g, '').replace(/\s+/g, ' ').trim();
}

function estimateWordBudget(videoLength: number, arabic: boolean): number {
  const effectiveSeconds = videoLength * 0.90; // Increased from 0.95 — fill 90% of video
  const wordsPerSec = arabic ? 2.2 : 2.5;
  const raw = Math.floor(effectiveSeconds * wordsPerSec);
  if (videoLength <= 15) return Math.min(raw, arabic ? 42 : 48);
  if (videoLength <= 30) return Math.min(raw, arabic ? 75 : 85);
  return Math.min(raw, arabic ? 130 : 150);
}

function trimNarrationToBudget(text: string, budget: number): string {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= budget) return text;
  const trimmed = words.slice(0, budget).join(" ");
  const lastSentenceEnd = trimmed.search(/[.!?،؟][^.!?،؟]*$/);
  if (lastSentenceEnd > trimmed.length * 0.5) return trimmed.substring(0, lastSentenceEnd + 1).trim();
  return trimmed.trim().replace(/[،,:؛\-\s]+$/g, "").concat(".");
}

function isArabicLanguage(language?: string, dialect?: string): boolean {
  if (dialect) return true;
  const l = (language || "").toLowerCase();
  return l.includes("arabic") || l.includes("darija");
}

/* ── Country → Dialect ──────────────────────────── */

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
  libya: { language: "Arabic", dialect: "Egyptian Arabic" },
  sudan: { language: "Arabic", dialect: "Egyptian Arabic" },
};

function resolveDialectFromCountry(targetCountry?: string, dialect?: string, language?: string): { language: string; dialect?: string } {
  if (dialect) return { language: language || "Arabic", dialect };
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && ORCHESTRATOR_COUNTRY_DIALECT[country]) return ORCHESTRATOR_COUNTRY_DIALECT[country];
  return { language: language || "English", dialect: undefined };
}

function sanitizePrompt(text: string): string {
  return text.replace(/\b(steal|theft|thief|pickpocket|rob|attack|violence|weapon|knife|gun|blood|kill|murder|assault|fight|danger|crime|criminal|hurt|pain|scream|explode|bomb|drug|naked|nude)\b/gi, "").replace(/\s+/g, " ").trim();
}

async function generateFullVoiceover(
  apiKey: string, text: string, voiceId: string, speed: number, languageCode?: string,
  voiceSettings?: { stability: number; similarity_boost: number; style: number; use_speaker_boost: boolean },
  previousText?: string, nextText?: string,
): Promise<{ audioBuffer: ArrayBuffer; durationSeconds: number } | null> {
  try {
    const settings = voiceSettings || DEFAULT_VOICE_SETTINGS;
    const ttsBody: Record<string, any> = {
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { ...settings, speed },
    };
    if (languageCode) ttsBody.language_code = languageCode;
    if (previousText) ttsBody.previous_text = previousText;
    if (nextText) ttsBody.next_text = nextText;
    console.log(`TTS request: voice=${voiceId}, speed=${speed}, lang=${languageCode || "auto"}, text=${text.substring(0, 80)}...`);
    const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(ttsBody),
    });
    if (!resp.ok) { console.error(`ElevenLabs TTS [${resp.status}]: ${await resp.text()}`); return null; }
    const payload = await resp.json();
    const audioBase64 = payload.audio_base64 as string | undefined;
    if (!audioBase64) return null;
    const alignment = payload.normalized_alignment || payload.alignment;
    const audioBytes = Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0));
    const ends = alignment?.character_end_times_seconds as number[] | undefined;
    const starts = alignment?.character_start_times_seconds as number[] | undefined;
    const dur = Array.isArray(ends) && ends.length ? Number(ends[ends.length - 1]) : Array.isArray(starts) && starts.length ? Number(starts[starts.length - 1]) : 0;
    return { audioBuffer: audioBytes.buffer, durationSeconds: dur };
  } catch (err) {
    console.error("ElevenLabs error:", err);
    return null;
  }
}

/* ── Presenter appearance ──────────────────────────────── */

const COUNTRY_ETHNICITY: Record<string, { ethnicity: string; clothing: string; setting: string }> = {
  "Moroccan Darija": { ethnicity: "Moroccan North African, olive/tan skin, dark brown eyes, dark hair", clothing: "modern Moroccan casual clothing", setting: "typical Moroccan home or riad-style interior" },
  "Algerian Arabic": { ethnicity: "Algerian North African, olive/tan skin, dark eyes, dark hair", clothing: "modern Algerian casual clothing", setting: "typical North African home interior" },
  "Tunisian Arabic": { ethnicity: "Tunisian North African, olive/Mediterranean skin, dark eyes", clothing: "modern Tunisian casual clothing", setting: "Mediterranean-style interior" },
  "Egyptian Arabic": { ethnicity: "Egyptian, light brown skin, dark eyes, dark hair", clothing: "modern Egyptian casual clothing", setting: "typical Egyptian urban home" },
  "Saudi Arabic": { ethnicity: "Saudi Arabian Gulf, light brown skin, dark eyes, dark hair", clothing: "modern Saudi casual (no thobe unless specified)", setting: "modern Saudi home interior" },
  "Gulf Arabic": { ethnicity: "Gulf Arab Emirati/Khaliji, light brown skin, dark eyes", clothing: "modern Gulf casual clothing", setting: "modern Gulf-style home" },
  "Levantine Arabic": { ethnicity: "Levantine Arab (Syrian/Lebanese/Jordanian), fair to olive skin, dark eyes", clothing: "modern Levantine casual clothing", setting: "modern Middle-Eastern home" },
};

const COUNTRY_NAME_ETHNICITY: Record<string, string> = {
  morocco: "Moroccan Darija", algeria: "Algerian Arabic", tunisia: "Tunisian Arabic", egypt: "Egyptian Arabic",
  "saudi arabia": "Saudi Arabic", uae: "Gulf Arabic", "united arab emirates": "Gulf Arabic", qatar: "Gulf Arabic",
  kuwait: "Gulf Arabic", bahrain: "Gulf Arabic", oman: "Gulf Arabic", jordan: "Levantine Arabic",
  lebanon: "Levantine Arabic", syria: "Levantine Arabic", palestine: "Levantine Arabic",
};

function getPresenterAppearance(language: string, dialect?: string, targetCountry?: string): { ethnicity: string; clothing: string; setting: string } {
  if (dialect && COUNTRY_ETHNICITY[dialect]) return COUNTRY_ETHNICITY[dialect];
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && COUNTRY_NAME_ETHNICITY[country]) {
    const key = COUNTRY_NAME_ETHNICITY[country];
    if (COUNTRY_ETHNICITY[key]) return COUNTRY_ETHNICITY[key];
  }
  const l = (language || "").toLowerCase();
  if (l.includes("arabic") || l.includes("darija")) return COUNTRY_ETHNICITY["Egyptian Arabic"];
  if (l.includes("french")) return { ethnicity: "French European, fair skin", clothing: "modern French casual", setting: "Parisian-style interior" };
  if (l.includes("turkish")) return { ethnicity: "Turkish, olive skin, dark hair", clothing: "modern Turkish casual", setting: "modern Turkish home" };
  return { ethnicity: "", clothing: "modern casual clothing", setting: "modern clean interior" };
}

type ProductInteractionMode = "surface" | "hold" | "wear" | "apply" | "use";

function inferProductInteractionMode(productName?: string, description?: string, productInteraction?: string): ProductInteractionMode {
  const text = `${productName || ""} ${description || ""} ${productInteraction || ""}`.toLowerCase();
  if (/(cream|serum|lotion|mask|cleanser|moisturizer|sunscreen|lipstick|foundation|concealer|perfume|oil|gel|patch|skincare|cosmetic|makeup)/.test(text)) return "apply";
  if (/(watch|ring|bracelet|necklace|earring|glasses|sunglasses|shoe|sneaker|shirt|dress|hoodie|jacket|bag|backpack|headphones|headset|hat|cap)/.test(text)) return "wear";
  if (/(shower|toothbrush|razor|trimmer|massager|roller|brush|dryer|curler|epilator|spray|vacuum|mop|blender|mixer|steamer|filter|device|tool|gadget|appliance)/.test(text)) return "use";
  if (/(phone|bottle|jar|tube|box|remote|speaker|controller|supplement|product in hand|hold|handheld)/.test(text)) return "hold";
  return "surface";
}

function getSceneAngleInstruction(index: number, mode: ProductInteractionMode, sceneType: "aroll" | "broll"): string {
  if (sceneType === "broll") {
    // B-roll: product-focused, no presenter face needed
    const brollAngles: string[] = [
      "Close-up shot of hands naturally using/applying/holding the product. Focus on the product interaction, showing texture, features, or packaging details. No face needed.",
      "Medium close-up of the product in use — hands demonstrating how it works, pouring, applying, or showcasing key features. Clean, well-lit composition.",
      "Overhead or 45-degree angle showing the product being used in its natural context. Focus on the experience of using the product.",
    ];
    return brollAngles[index % brollAngles.length];
  }

  // A-roll: presenter talking to camera
  const arollAngles: Record<ProductInteractionMode, string[]> = {
    surface: [
      "Front-facing medium close-up, looking directly into the camera, with the product displayed neatly on a nearby table or surface.",
      "Slightly angled 3/4 view, same person, same outfit, same room, same lighting, with the product still visible.",
    ],
    hold: [
      "Front-facing medium close-up, looking directly into the camera, holding the product steadily at chest level below the chin.",
      "Slightly angled 3/4 view, same person, same outfit, same room, still holding the product professionally.",
    ],
    wear: [
      "Front-facing medium close-up, looking directly into the camera, wearing the product naturally as intended.",
      "Slightly angled 3/4 view, same person, same outfit, same room, with the worn product visible.",
    ],
    apply: [
      "Front-facing medium close-up, looking directly into the camera, with the product nearby ready to demonstrate.",
      "Slightly angled 3/4 view, same person, same outfit, same room, with the product visible.",
    ],
    use: [
      "Front-facing medium close-up, looking directly into the camera, with the product ready to demonstrate.",
      "Slightly angled 3/4 view, same person, same outfit, same room, with the product in frame.",
    ],
  };

  const instructions = arollAngles[mode] || arollAngles.surface;
  return instructions[index % instructions.length];
}

function buildArollPrompt(args: any): string {
  const { productName, presenterGender, ageRange, aspectRatio, language, dialect, targetCountry } = args;
  const appearance = getPresenterAppearance(language, dialect, targetCountry);
  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const orient = aspectRatio === "9:16" ? "9:16 vertical" : aspectRatio === "16:9" ? "16:9 horizontal" : "1:1 square";
  return `${orient} UGC video. Real ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}, ${appearance.clothing}. Talking to camera about "${productName}" in ${appearance.setting}. Smartphone selfie style, natural lighting, medium shot waist-up framing, camera positioned at arm's length distance. Face fully visible, mouth moving, lips never covered. No text, no subtitles, no transitions, no extra people. Realistic premium product interaction.`;
}

function buildBrollPrompt(args: any): string {
  const { productName, description, aspectRatio, brollVisual } = args;
  const orient = aspectRatio === "9:16" ? "9:16 vertical" : aspectRatio === "16:9" ? "16:9 horizontal" : "1:1 square";
  const visual = brollVisual || `Close-up of hands using ${productName}. ${description || ""}`;
  return `${orient} product demonstration video. ${sanitizePrompt(visual)}. Close-up, well-lit, natural setting. Focus on the product being used naturally. No face needed, hands only or product alone. Smooth camera movement, premium feel. No text, no subtitles, no watermarks. Photorealistic.`;
}

/* ── Start frame generation ──────────────────────────────── */

async function generateSceneStartFrames(
  sb: any, projectId: string, sceneConfigs: Array<{ sceneType: string; prompt: string }>,
  gender: string, ageRange: string, language: string, dialect?: string, targetCountry?: string,
  productName?: string, productDescription?: string, aspectRatio?: string,
  productImageUrl?: string | null, productInteraction?: string,
): Promise<(string | null)[]> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) return new Array(sceneConfigs.length).fill(null);

  const appearance = getPresenterAppearance(language, dialect, targetCountry);
  const genderLabel = gender?.toLowerCase() === "female" ? "woman" : "man";
  const arDimensions = aspectRatio === "16:9" ? "landscape 16:9" : aspectRatio === "1:1" ? "square 1:1" : "vertical 9:16 portrait";
  const interactionMode = inferProductInteractionMode(productName, productDescription, productInteraction);
  const results: (string | null)[] = [];

  for (let i = 0; i < sceneConfigs.length; i++) {
    try {
      const sceneType = sceneConfigs[i].sceneType as "aroll" | "broll";
      const angleInstruction = getSceneAngleInstruction(i, interactionMode, sceneType);

      let prompt: string;
      if (sceneType === "broll") {
        // B-roll: product-only image
        prompt = `Generate a photorealistic product demonstration photo. ${angleInstruction}

CRITICAL PRODUCT FIDELITY:
- The attached reference image shows the EXACT product "${productName || "product"}" that MUST appear.
- Copy this product EXACTLY — same shape, colors, packaging, labels, proportions.
- ${productDescription ? `Product: ${productDescription}` : ""}

NO FACE needed. Show hands interacting with the product naturally. Clean, well-lit, premium composition.
Framing: ${arDimensions} aspect ratio. Natural ambient lighting, authentic feel. NO text, NO watermarks. Photorealistic.`;
      } else {
        // A-roll: presenter facing camera
        prompt = `Generate a photorealistic smartphone-video frame of a real ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}, wearing ${appearance.clothing}, inside ${appearance.setting}. The presenter looks at the camera and is about to speak. Medium shot, waist-up framing, camera at arm's length distance.

ANGLE/COMPOSITION FOR THIS FRAME: ${angleInstruction}

CRITICAL — SAME PERSON ACROSS ALL A-ROLL FRAMES:
- The presenter must be the EXACT SAME PERSON in every A-roll frame — same face, hairstyle, skin tone, outfit, body type.

CRITICAL PRODUCT FIDELITY:
- The attached reference image shows the EXACT product "${productName || "product"}" that MUST appear.
- Copy this product EXACTLY — same shape, colors, packaging, labels, proportions.

FACE VISIBILITY: The entire face must be unobstructed. Hands must stay below chin level.
Framing: ${arDimensions} aspect ratio. Natural ambient lighting, authentic UGC feel. NO text, NO watermarks. Photorealistic.`;
      }

      const messageContent = productImageUrl
        ? [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: productImageUrl } }]
        : prompt;

      console.log(`Generating ${sceneType} start frame ${i + 1}/${sceneConfigs.length} for project ${projectId}`);

      const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "google/gemini-3.1-flash-image-preview",
          messages: [{ role: "user", content: messageContent }],
          modalities: ["image", "text"],
        }),
      });

      if (!response.ok) {
        console.error(`Frame ${i} generation failed [${response.status}]:`, await response.text());
        results.push(null);
        continue;
      }

      const data = await response.json();
      const imageDataUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      if (!imageDataUrl || !imageDataUrl.startsWith("data:image")) {
        results.push(null);
        continue;
      }

      const base64Data = imageDataUrl.split(",")[1];
      const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
      const storagePath = `video-ads/${projectId}/scene-${i}-start-frame.png`;
      await sb.storage.from("landing-images").upload(storagePath, imageBytes, { contentType: "image/png", upsert: true });
      const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);

      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "google/gemini-3.1-flash-image-preview",
        call_type: sceneType === "broll" ? "broll_start_frame" : "scene_start_frame",
        block_index: i,
      });

      console.log(`Scene ${i} (${sceneType}) start frame: ${urlData.publicUrl}`);
      results.push(urlData.publicUrl);
    } catch (err) {
      console.error(`Scene ${i} frame generation error:`, err);
      results.push(null);
    }
  }

  return results;
}

/* ── Audio splitting helper ──────────────────────────────── */

function splitAudioByTextRatios(audioBuffer: ArrayBuffer, textLengths: number[]): ArrayBuffer[] {
  const totalTextLen = textLengths.reduce((s, l) => s + l, 0);
  if (totalTextLen === 0) return [audioBuffer];

  const totalBytes = audioBuffer.byteLength;
  const segments: ArrayBuffer[] = [];
  let offset = 0;

  const data = new Uint8Array(audioBuffer);

  // Find first MP3 frame to skip ID3/headers
  let audioStart = 0;
  for (let i = 0; i < Math.min(data.length, 8192); i++) {
    if (data[i] === 0xFF && (data[i + 1] & 0xE0) === 0xE0) {
      audioStart = i;
      break;
    }
  }

  for (let i = 0; i < textLengths.length; i++) {
    const ratio = textLengths[i] / totalTextLen;
    let endOffset: number;

    if (i === textLengths.length - 1) {
      endOffset = totalBytes;
    } else {
      const rawEnd = audioStart + Math.round((totalBytes - audioStart) * (textLengths.slice(0, i + 1).reduce((s, l) => s + l, 0) / totalTextLen));
      // Align to next MP3 frame sync (0xFF 0xFB/0xF3/0xF2/0xE0+)
      endOffset = rawEnd;
      for (let j = rawEnd; j < Math.min(rawEnd + 2048, totalBytes - 1); j++) {
        if (data[j] === 0xFF && (data[j + 1] & 0xE0) === 0xE0) {
          endOffset = j;
          break;
        }
      }
    }

    segments.push(audioBuffer.slice(offset, endOffset));
    offset = endOffset;
  }

  return segments;
}

/* ── Main orchestrator ──────────────────────────────── */

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const { projectId, productName, description, price, brandColor, language: rawLanguage, targetCountry, dialect: rawDialect, videoType, videoSize, videoLength, presenterGender, ageRange, script, conversionOverlay } = body;

    const elevenKey = Deno.env.get("ELEVENLABS_API_KEY");
    const darijatKey = Deno.env.get("DARIJAT_API_KEY");
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const resolved = resolveDialectFromCountry(targetCountry, rawDialect, rawLanguage);
    const language = resolved.language;
    const dialect = resolved.dialect;
    const arabic = isArabicLanguage(language, dialect);
    const isDarija = dialect?.includes("Moroccan") || dialect?.includes("Darija") || dialect?.includes("Algerian");

    // Process full narration
    let fullNarration = cleanNarrationText(script?.narration || "");
    fullNarration = arabic ? normalizeArabicForTTS(fullNarration, true) : fullNarration;
    if (isDarija) fullNarration = normalizeDarijaForTTS(fullNarration);
    fullNarration = stripForeignText(fullNarration, arabic, productName);
    const wordBudget = estimateWordBudget(videoLength || 15, arabic);
    fullNarration = trimNarrationToBudget(fullNarration, wordBudget);

    const voiceId = pickVoice(presenterGender || "female", ageRange || "25-35", language, dialect, targetCountry);
    const languageCode = getLanguageCode(language, dialect);
    const voiceSettings = getVoiceSettings(dialect);
    const initialSpeed = pickSpeed(dialect);

    let referenceImageUrl: string | null = null;
    const { data: existingProject } = await sb.from("projects").select("image_url").eq("id", projectId).single();
    referenceImageUrl = existingProject?.image_url || null;

    const veoAspectRatio = videoSize || "9:16";

    // ── Build 3-scene A-B-A structure ──────────────────────────
    // Extract segments from script (provided by generate-video-scripts)
    const scriptSegments = script?.segments as Array<{ type: string; text: string }> | undefined;
    let segments: Array<{ type: "aroll" | "broll"; text: string }>;

    if (scriptSegments && scriptSegments.length === 3) {
      segments = scriptSegments.map((seg, i) => ({
        type: (i === 1 ? "broll" : "aroll") as "aroll" | "broll",
        text: cleanNarrationText(seg.text || ""),
      }));
    } else {
      // Fallback: split narration into 3 parts heuristically (40/30/30)
      const sentences = fullNarration.split(/[.!?،؟]\s*/).filter(Boolean);
      const total = sentences.length;
      const s1End = Math.max(1, Math.ceil(total * 0.4));
      const s2End = Math.max(s1End + 1, Math.ceil(total * 0.7));
      segments = [
        { type: "aroll", text: sentences.slice(0, s1End).join(". ") + "." },
        { type: "broll", text: sentences.slice(s1End, s2End).join(". ") + "." },
        { type: "aroll", text: sentences.slice(s2End).join(". ") + "." },
      ];
    }

    // Clean segments
    segments = segments.map(seg => ({
      ...seg,
      text: arabic ? stripForeignText(normalizeArabicForTTS(seg.text, true), true, productName) : seg.text,
    }));
    if (isDarija) {
      segments = segments.map(seg => ({ ...seg, text: normalizeDarijaForTTS(seg.text) }));
    }

    const brollVisual = script?.brollVisual || `Close-up of hands using ${productName}. ${description || ""}`;

    // Build scene configs
    const sceneConfigs: any[] = segments.map((seg, i) => {
      const prompt = seg.type === "broll"
        ? buildBrollPrompt({ productName, description, aspectRatio: veoAspectRatio, brollVisual })
        : buildArollPrompt({ productName, description, price, brandColor, presenterGender, ageRange, videoType, aspectRatio: veoAspectRatio, language, dialect, targetCountry }) +
          (i > 0 ? " CONTINUATION — same presenter, same outfit, same location, same lighting. Seamless visual match." : "");

      return {
        prompt,
        sceneType: seg.type,
        timestamp: `0:${(i * 5).toString().padStart(2, "0")}`,
        visual: seg.type === "broll" ? brollVisual : (description || ""),
        textOverlay: "",
        narration: seg.text,
        durationMs: 5000, // Will be updated after voiceover
        durationSeconds: 5,
      };
    });

    // ── Determine pipeline model ──────────────────────────────
    // Non-Arabic: use OVI (native speech, no voiceover needed)
    // Arabic: use Wan 2.5 + lip-sync (external voiceover)
    const useOviPipeline = !arabic;
    const pipelineModelName = useOviPipeline ? "ovi" : "wan";
    console.log(`Pipeline model: ${pipelineModelName} (arabic=${arabic}, dialect=${dialect || "none"})`);

    // ── Generate voiceover (Wan/Arabic path only) ──────────────
    let voiceoverUrl: string | null = null;
    let voiceoverDurationSeconds = 0;
    let fullVoiceover: { audioBuffer: ArrayBuffer; durationSeconds: number } | null = null;
    const sceneVoiceovers: Array<{ url: string; durationSeconds: number } | null> = [];

    if (!useOviPipeline) {
      // Arabic path: generate voiceover with Darijat or ElevenLabs
      const useDarijat = arabic && darijatKey && dialect && DARIJAT_VOICES[dialect];

      if (useDarijat) {
        const darijatVoiceName = pickDarijatVoice(presenterGender || "female", dialect!);
        console.log(`Using Darijat TTS for ${dialect} (voice: ${darijatVoiceName}), full narration`);
        const cleanedNarration = stripForeignText(normalizeArabicForTTS(fullNarration, true), true, productName);
        fullVoiceover = await generateDarijatVoiceover(darijatKey, cleanedNarration, darijatVoiceName, dialect!);

        if (!fullVoiceover && elevenKey) {
          console.warn(`Darijat failed, falling back to ElevenLabs for full narration`);
          const normalizedNarration = isDarija ? normalizeDarijaForTTS(fullNarration) : fullNarration;
          fullVoiceover = await generateFullVoiceover(elevenKey, normalizedNarration, voiceId, initialSpeed, languageCode, voiceSettings);
        }
      } else if (elevenKey) {
        console.log(`Using ElevenLabs TTS for ${language} (voice: ${voiceId}), full narration`);
        const normalizedNarration = isDarija ? normalizeDarijaForTTS(fullNarration) : fullNarration;
        fullVoiceover = await generateFullVoiceover(elevenKey, normalizedNarration, voiceId, initialSpeed, languageCode, voiceSettings);

        // Speed adjustment if needed
        if (fullVoiceover) {
          const targetDuration = (videoLength || 15) * 0.88;
          const tolerance = 0.15;
          if (Math.abs(fullVoiceover.durationSeconds - targetDuration) > targetDuration * tolerance) {
            const adjustedSpeed = initialSpeed * (fullVoiceover.durationSeconds / targetDuration);
            const clampedSpeed = Math.max(0.7, Math.min(1.5, adjustedSpeed));
            console.log(`Full voiceover ${fullVoiceover.durationSeconds.toFixed(1)}s vs target ${targetDuration.toFixed(1)}s — regenerating at speed ${clampedSpeed.toFixed(2)}`);
            const retryVoiceover = await generateFullVoiceover(elevenKey, normalizedNarration, voiceId, clampedSpeed, languageCode, voiceSettings);
            if (retryVoiceover) fullVoiceover = retryVoiceover;
          }
        }
      }

      // Upload full voiceover and split into segments
      if (fullVoiceover) {
        voiceoverDurationSeconds = fullVoiceover.durationSeconds;

        const fullVoPath = `video-ads/${projectId}/voiceover-full.mp3`;
        await sb.storage.from("landing-images").upload(fullVoPath, new Uint8Array(fullVoiceover.audioBuffer), { contentType: "audio/mpeg", upsert: true });
        const { data: fullVoUrl } = sb.storage.from("landing-images").getPublicUrl(fullVoPath);
        voiceoverUrl = fullVoUrl.publicUrl;
        console.log(`Full voiceover: ${voiceoverUrl} (${voiceoverDurationSeconds.toFixed(1)}s)`);

        const textLengths = segments.map(s => s.text.length);
        const audioSegments = splitAudioByTextRatios(fullVoiceover.audioBuffer, textLengths);
        const totalTextLen = textLengths.reduce((s, l) => s + l, 0);

        for (let i = 0; i < segments.length; i++) {
          const segAudio = audioSegments[i];
          if (!segAudio || segAudio.byteLength === 0) {
            sceneVoiceovers.push(null);
            continue;
          }

          const segDuration = voiceoverDurationSeconds * (textLengths[i] / totalTextLen);
          sceneConfigs[i].durationSeconds = Math.ceil(segDuration);
          sceneConfigs[i].durationMs = Math.ceil(segDuration * 1000);

          const segPath = `video-ads/${projectId}/voiceover-scene-${i}.mp3`;
          await sb.storage.from("landing-images").upload(segPath, new Uint8Array(segAudio), { contentType: "audio/mpeg", upsert: true });
          const { data: segUrl } = sb.storage.from("landing-images").getPublicUrl(segPath);
          sceneVoiceovers.push({ url: segUrl.publicUrl, durationSeconds: segDuration });
          console.log(`Scene ${i} (${segments[i].type}) voiceover segment: ${segUrl.publicUrl} (${segDuration.toFixed(1)}s)`);
        }
      } else {
        for (let i = 0; i < segments.length; i++) {
          sceneVoiceovers.push(null);
        }
      }
    } else {
      // OVI path: no voiceover generation needed — OVI handles speech natively
      console.log(`[OVI] Skipping voiceover generation — speech will be embedded via <S>...<E> tags`);
      for (let i = 0; i < segments.length; i++) {
        sceneVoiceovers.push(null);
      }
    }

    // ── Generate per-scene start frames ──────────────────────
    const isUgcStyle = (videoType || "").toLowerCase().includes("ugc") || (videoType || "").toLowerCase().includes("review");
    let sceneImageUrls: (string | null)[] = new Array(sceneConfigs.length).fill(null);

    if (isUgcStyle) {
      console.log(`UGC style: generating ${sceneConfigs.length} per-scene start frames (A-B-A)`);
      sceneImageUrls = await generateSceneStartFrames(
        sb, projectId, sceneConfigs,
        presenterGender || "female", ageRange || "25-35", language, dialect, targetCountry,
        productName, description, veoAspectRatio, referenceImageUrl, script?.productInteraction,
      );
      console.log(`Generated ${sceneImageUrls.filter(Boolean).length}/${sceneConfigs.length} scene start frames`);
      // For A-roll, fall back to product image; for B-roll, allow text-to-video (null image)
      sceneImageUrls = sceneImageUrls.map((url, i) =>
        url || (sceneConfigs[i].sceneType === "aroll" ? (referenceImageUrl || null) : null)
      );
    } else {
      sceneImageUrls = sceneImageUrls.map(() => referenceImageUrl || null);
    }

    // ── Save pipeline config and fire scene 0 ──────────────────
    const pipelineConfig = {
      totalScenes: sceneConfigs.length,
      sceneConfigs,
      aspectRatio: veoAspectRatio,
      sceneImageUrls,
      voiceoverUrl: voiceoverUrl || null,
      sceneVoiceovers: sceneVoiceovers.map(v => v ? { url: v.url, durationSeconds: v.durationSeconds } : null),
      voiceoverDurationSeconds,
      completedScenes: 0,
      pipelineModel: pipelineModelName,
    };

    await sb.from("projects").update({
      text_content: {
        intake_inputs: {
          dialect, videoType: "ugc", videoSize: videoSize || "9:16", videoLength, presenterGender, ageRange,
          selectedScript: { ...script, narration: fullNarration },
          conversionOverlay: conversionOverlay ?? false,
        },
        pipeline: pipelineConfig,
        voiceoverDurationSeconds,
      },
      generated_images: sceneConfigs.map((sc, i) => ({
        url: sceneImageUrls[i] || referenceImageUrl || "",
        videoUrl: null,
        type: "video_scene",
        sceneType: sc.sceneType,
        sceneIndex: i,
        timestamp: sc.timestamp,
        visual: sc.visual,
        textOverlay: sc.textOverlay || "",
        narration: sc.narration || "",
        transition: "crossfade",
        durationMs: sc.durationMs,
        voiceoverUrl: sceneVoiceovers[i]?.url || null,
        videoDurationSeconds: sc.durationSeconds,
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    await sb.from("generation_costs").insert([{ project_id: projectId, model: "google/gemini-3.1-flash-image-preview", call_type: "video_scene_frames", block_index: 0 }]);

    // Fire scene 0
    const veoFunctionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
    const scene0 = sceneConfigs[0];
    const scene0Body: Record<string, any> = {
      projectId,
      sceneIndex: 0,
      prompt: scene0.prompt,
      aspectRatio: veoAspectRatio,
      durationSeconds: scene0.durationSeconds || 5,
      imageUrl: sceneImageUrls[0] || undefined,
      sceneType: scene0.sceneType,
      pipelineModel: pipelineModelName,
      pipeline: true,
      totalScenes: sceneConfigs.length,
    };

    if (useOviPipeline) {
      // OVI: pass narration text for speech embedding
      scene0Body.narrationText = scene0.narration || undefined;
    } else {
      // Wan: pass audio URL for lip-sync
      scene0Body.audioUrl = sceneVoiceovers[0]?.url || undefined;
    }

    console.log(`Pipeline (${pipelineModelName}): starting scene 0/${sceneConfigs.length} (${scene0.sceneType}) in background task`);

    EdgeRuntime.waitUntil(
      fetch(veoFunctionUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
        body: JSON.stringify(scene0Body),
      })
        .then(async (response) => {
          const responseText = await response.text();
          if (!response.ok) throw new Error(`Scene 0 start failed [${response.status}]: ${responseText}`);
          console.log(`Scene 0 start acknowledged [${response.status}]: ${responseText.slice(0, 300)}`);
        })
        .catch((err) => console.error("Scene 0 background start error:", err)),
    );

    console.log(`Video ad orchestrator done. ${sceneConfigs.length} scenes (A-B-A, ${pipelineModelName}) queued.`);

    return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: sceneConfigs.length, pipelineModel: pipelineModelName }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-ad error:", err);
    try {
      const body = await req.clone().json().catch(() => ({}));
      const projectId = body?.projectId;
      if (projectId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);
        const proj = await sb.from("projects").select("user_id").eq("id", projectId).single();
        if (proj.data) {
          await sb.rpc("add_credits", { p_user_id: proj.data.user_id, p_amount: 12, p_type: "refund", p_description: "Video ad generation failed — refund" });
        }
        await sb.from("projects").update({ status: "failed" }).eq("id", projectId);
        await sb.from("generation_failures").insert({ project_id: projectId, user_id: proj.data?.user_id || "", error_summary: `Orchestrator error: ${err instanceof Error ? err.message : String(err)}` });
      }
    } catch (cleanupErr) {
      console.error("Cleanup after orchestrator error failed:", cleanupErr);
    }

    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
