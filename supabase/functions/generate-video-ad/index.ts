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
  // Moroccan Darija: "Jawad" (male, native Moroccan Darija) & "Ghizlane" (female, native Moroccan Darija)
  "Moroccan Darija":   { male: "PmGnwGtnBs40iau7JfoF", female: "OfGMGmhShO8iL9jCkXy8" },
  "Egyptian Arabic":   { male: "JBFqnCBsd6RMkjVDRZzb", female: "EXAVITQu4vr4xnSDxMaL" },
  "Saudi Arabic":      { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Levantine Arabic":  { male: "onwK4e9ZLuTAKqWW03F9", female: "EXAVITQu4vr4xnSDxMaL" },
  "Gulf Arabic":       { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Tunisian Arabic":   { male: "onwK4e9ZLuTAKqWW03F9", female: "GLRyn2pNxpZ4FAjmlY3z" }, // Rima M (Tunisian accent)
  "Algerian Arabic":   { male: "PmGnwGtnBs40iau7JfoF", female: "OfGMGmhShO8iL9jCkXy8" }, // Use Moroccan voices (closest Maghreb match)
};

const COUNTRY_VOICE_PREFERENCES: Record<string, keyof typeof DIALECT_VOICES> = {
  morocco: "Moroccan Darija",
  algeria: "Algerian Arabic",
  tunisia: "Tunisian Arabic",
  egypt: "Egyptian Arabic",
  "saudi arabia": "Saudi Arabic",
  uae: "Gulf Arabic",
  "united arab emirates": "Gulf Arabic",
  qatar: "Gulf Arabic",
  kuwait: "Gulf Arabic",
  bahrain: "Gulf Arabic",
  oman: "Gulf Arabic",
  jordan: "Levantine Arabic",
  lebanon: "Levantine Arabic",
  syria: "Levantine Arabic",
  palestine: "Levantine Arabic",
};

const DEFAULT_VOICES = {
  male:   { young: "TX3LPaxmHKxFdv7VOQHJ", mid: "onwK4e9ZLuTAKqWW03F9", mature: "JBFqnCBsd6RMkjVDRZzb" },
  female: { young: "pFZP5JQG7iQjIQuC4Bku", mid: "EXAVITQu4vr4xnSDxMaL", mature: "FGY2WhTYpPnrIDTdsKH5" },
};

function getLanguageCode(language?: string, dialect?: string): string | undefined {
  // Do NOT pass language_code for Arabic dialects — letting the dialect-specific voice
  // speak naturally without forcing MSA (Modern Standard Arabic) via language_code: "ar".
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

/* ── Dialect-specific voice settings ──────────────────────────────── */

const DARIJA_VOICE_SETTINGS = {
  stability: 0.20,
  similarity_boost: 0.90,
  style: 0.35,
  use_speaker_boost: true,
};

const DEFAULT_VOICE_SETTINGS = {
  stability: 0.30,
  similarity_boost: 0.80,
  style: 0.55,
  use_speaker_boost: true,
};

function getVoiceSettings(dialect?: string): { stability: number; similarity_boost: number; style: number; use_speaker_boost: boolean } {
  if (dialect?.includes("Moroccan") || dialect?.includes("Darija")) return DARIJA_VOICE_SETTINGS;
  if (dialect?.includes("Algerian")) return DARIJA_VOICE_SETTINGS; // Similar Maghreb dialect
  return DEFAULT_VOICE_SETTINGS;
}

function pickSpeed(dialect?: string): number {
  if (dialect?.includes("Moroccan") || dialect?.includes("Darija") || dialect?.includes("Algerian")) return 1.10;
  return 1.15;
}

/* ── Darijat TTS (tts.darijat.com) for Arabic dialects ─────────── */

const DARIJAT_VOICES: Record<string, { male: string; female: string }> = {
  "Moroccan Darija":   { male: "جابر", female: "رحمة" },
  "Algerian Arabic":   { male: "جابر", female: "رحمة" },       // Closest Maghreb match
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

async function generateDarijatVoiceover(
  apiKey: string, text: string, voiceName: string, dialect: string,
): Promise<{ audioBuffer: ArrayBuffer; durationSeconds: number } | null> {
  try {
    const styleInstruction = DARIJAT_STYLE_MAP[dialect] || "صوت اعلاني حماسي";
    console.log(`Darijat TTS: voice=${voiceName}, dialect=${dialect}, chars=${text.length}, text=${text.substring(0, 80)}...`);

    // Darijat API is synchronous — response waits until audio is fully generated.
    // Their docs require at least 120s timeout. Using AbortController for safety.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 150000); // 150s timeout

    const resp = await fetch("https://tts.darijat.com/api/v1/external/generate-audio", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({
        text,
        voice_name: voiceName,        // Must match exact name from darijat.com (e.g. مريم، عماد، جابر)
        human_simulation: true,
        style_instruction: styleInstruction,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`Darijat TTS error [${resp.status}]: ${errText}`);
      // Darijat auto-refunds API points on failure, so no credits lost
      return null;
    }

    const contentType = resp.headers.get("content-type") || "";

    // Handle JSON response (may contain audio_url or audio_base64)
    if (contentType.includes("application/json")) {
      const data = await resp.json();
      if (!data.success && data.success !== undefined) {
        console.error("Darijat TTS returned unsuccessful:", data.message);
        return null;
      }

      // If the response has an audio URL, fetch the audio
      const audioUrl = data.audio_url || data.url || data.file_url;
      if (audioUrl) {
        const audioResp = await fetch(audioUrl);
        if (!audioResp.ok) {
          console.error(`Failed to fetch Darijat audio from URL: ${audioResp.status}`);
          return null;
        }
        const audioBuffer = await audioResp.arrayBuffer();
        // Estimate duration: ~16KB per second for MP3 128kbps
        const estimatedDuration = audioBuffer.byteLength / 16000;
        return { audioBuffer, durationSeconds: estimatedDuration };
      }

      // If the response has base64 audio
      const audioBase64 = data.audio_base64 || data.audio || data.data;
      if (audioBase64 && typeof audioBase64 === "string") {
        const audioBytes = Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0));
        const estimatedDuration = audioBytes.byteLength / 16000;
        return { audioBuffer: audioBytes.buffer, durationSeconds: estimatedDuration };
      }

      console.error("Darijat TTS: unexpected JSON response format:", Object.keys(data));
      return null;
    }

    // Handle binary audio response
    if (contentType.includes("audio/")) {
      const audioBuffer = await resp.arrayBuffer();
      const estimatedDuration = audioBuffer.byteLength / 16000;
      return { audioBuffer, durationSeconds: estimatedDuration };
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

/* ── Phonetic normalization (kept for fallback to ElevenLabs) ──── */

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
  // Strip ALL Latin text from Arabic narrations to prevent ElevenLabs from switching to English.
  // The TTS voice should only receive Arabic script.
  return text.replace(/[A-Za-z]+/g, '').replace(/\s+/g, ' ').trim();
}

function estimateWordBudget(videoLength: number, arabic: boolean): number {
  // Budget should fill ~95% of the video duration at normal 1.0x playback speed
  const effectiveSeconds = videoLength * 0.95;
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

/* ── Country → Dialect auto-resolution ──────────────────────── */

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
    // Only set language_code for non-Arabic languages. For Arabic dialects,
    // we let the dialect-specific voice speak naturally without forcing MSA.
    if (languageCode) ttsBody.language_code = languageCode;
    // Request stitching: provide adjacent scene text for natural prosody flow
    if (previousText) ttsBody.previous_text = previousText;
    if (nextText) ttsBody.next_text = nextText;
    console.log(`TTS request: voice=${voiceId}, speed=${speed}, lang=${languageCode || "auto"}, prev=${!!previousText}, next=${!!nextText}, text=${text.substring(0, 80)}...`);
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
  morocco: "Moroccan Darija", algeria: "Algerian Arabic", tunisia: "Tunisian Arabic", egypt: "Egyptian Arabic", "saudi arabia": "Saudi Arabic", uae: "Gulf Arabic", "united arab emirates": "Gulf Arabic", qatar: "Gulf Arabic", kuwait: "Gulf Arabic", bahrain: "Gulf Arabic", oman: "Gulf Arabic", jordan: "Levantine Arabic", lebanon: "Levantine Arabic", syria: "Levantine Arabic", palestine: "Levantine Arabic",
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

function getVeoLanguageInstruction(language?: string, dialect?: string): string {
  const d = (dialect || "").toLowerCase();
  if (d.includes("moroccan") || d.includes("darija")) return "The presenter MUST speak in Moroccan Darija (الدارجة المغربية), the spoken Moroccan Arabic dialect. NOT Modern Standard Arabic.";
  if (d.includes("algerian")) return "The presenter MUST speak in Algerian Arabic dialect. NOT Modern Standard Arabic.";
  if (d.includes("tunisian")) return "The presenter MUST speak in Tunisian Arabic dialect. NOT Modern Standard Arabic.";
  if (d.includes("egyptian")) return "The presenter MUST speak in Egyptian Arabic (مصري). NOT Modern Standard Arabic.";
  if (d.includes("saudi")) return "The presenter MUST speak in Saudi Arabic dialect (سعودي).";
  if (d.includes("gulf") || d.includes("khaliji")) return "The presenter MUST speak in Gulf Arabic dialect (خليجي).";
  if (d.includes("levant")) return "The presenter MUST speak in Levantine Arabic dialect (شامي).";
  const l = (language || "").toLowerCase();
  if (l.includes("arabic")) return "The presenter MUST speak in Arabic.";
  if (l.includes("french")) return "The presenter MUST speak in French (français).";
  if (l.includes("spanish")) return "The presenter MUST speak in Spanish (español).";
  if (l.includes("english")) return "The presenter MUST speak in English.";
  if (l.includes("turkish")) return "The presenter MUST speak in Turkish (Türkçe).";
  if (language) return `The presenter MUST speak in ${language}.`;
  return "";
}

type ProductInteractionMode = "surface" | "hold" | "wear" | "apply" | "use";

function inferProductInteractionMode(productName?: string, description?: string, productInteraction?: string): ProductInteractionMode {
  const text = `${productName || ""} ${description || ""} ${productInteraction || ""}`.toLowerCase();

  if (/(cream|serum|lotion|mask|cleanser|moisturizer|sunscreen|lipstick|foundation|concealer|perfume|oil|gel|patch|skincare|cosmetic|makeup)/.test(text)) {
    return "apply";
  }

  if (/(watch|ring|bracelet|necklace|earring|glasses|sunglasses|shoe|sneaker|shirt|dress|hoodie|jacket|bag|backpack|headphones|headset|hat|cap)/.test(text)) {
    return "wear";
  }

  if (/(shower|toothbrush|razor|trimmer|massager|roller|brush|dryer|curler|epilator|spray|vacuum|mop|blender|mixer|steamer|filter|device|tool|gadget|appliance)/.test(text)) {
    return "use";
  }

  if (/(phone|bottle|jar|tube|box|remote|speaker|controller|supplement|product in hand|hold|handheld)/.test(text)) {
    return "hold";
  }

  return "surface";
}

function getProductInteractionGuidance(mode: ProductInteractionMode, productName: string, customDirection?: string): string {
  const custom = customDirection ? ` CUSTOM PRODUCT ACTION: ${customDirection}.` : "";

  switch (mode) {
    case "apply":
      return `PRODUCT ACTION: "${productName}" should be demonstrated naturally on the presenter or on visible skin/face when appropriate. The action must look premium and hygienic, with small precise movements. Keep the full mouth and jaw visible at all times, and never let the product or hands cover the lips.${custom}`;
    case "wear":
      return `PRODUCT ACTION: "${productName}" should be worn naturally by the presenter as intended. Show it elegantly in use on the body while the presenter keeps talking to camera. Avoid awkward touching, fidgeting, or repeated hand contact.${custom}`;
    case "use":
      return `PRODUCT ACTION: "${productName}" should be used in the natural real-life way for this category. The presenter may hold or operate it professionally when needed, but with controlled realistic hand placement and no jittery repeated touching. Keep the face fully visible while using it.${custom}`;
    case "hold":
      return `PRODUCT ACTION: "${productName}" may be held in the hands for most of the scene if that is the natural showcase method, but the grip must look professional, steady, and intentional. Keep the item below chin level unless briefly repositioned, and never block the mouth.${custom}`;
    default:
      return `PRODUCT ACTION: "${productName}" is displayed cleanly on a nearby surface for most of the scene, with only brief natural hand interaction. Keep the setup premium and uncluttered, and never let the product cover the presenter's face or mouth.${custom}`;
  }
}

function getSceneAngleInstruction(index: number, mode: ProductInteractionMode): string {
  const sceneSets: Record<ProductInteractionMode, string[]> = {
    surface: [
      "Front-facing medium close-up, looking directly into the camera, with the product displayed neatly on a nearby table or surface.",
      "Slightly angled 3/4 view, same person, same outfit, same room, same lighting, with the product still visible in the same setup from a new camera angle.",
      "Medium shot with the presenter gesturing naturally toward the product on the surface.",
    ],
    hold: [
      "Front-facing medium close-up, looking directly into the camera, holding the product steadily at chest level below the chin.",
      "Slightly angled 3/4 view, same person, same outfit, same room, same lighting, still holding the product professionally with a new camera angle.",
      "Medium shot with the presenter rotating the product slightly in hand for a cleaner showcase.",
    ],
    wear: [
      "Front-facing medium close-up, looking directly into the camera, wearing the product naturally as intended.",
      "Slightly angled 3/4 view, same person, same outfit, same room, same lighting, with the worn product still clearly visible from a new angle.",
      "Medium shot that shows the product being worn elegantly without distracting gestures.",
    ],
    apply: [
      "Front-facing medium close-up, looking directly into the camera, naturally applying or demonstrating the product on visible skin while keeping the lips fully visible.",
      "Slightly angled 3/4 view, same person, same outfit, same room, same lighting, continuing the skincare or beauty demonstration professionally.",
      "Closer beauty-style shot with careful product placement on skin and a clean premium composition.",
    ],
    use: [
      "Front-facing medium close-up, looking directly into the camera, using the product in the realistic intended way with controlled hand placement.",
      "Slightly angled 3/4 view, same person, same outfit, same room, same lighting, continuing the same realistic use from a new angle.",
      "Medium shot that shows the product in practical use while the presenter remains camera-aware and professional.",
    ],
  };

  const instructions = sceneSets[mode] || sceneSets.surface;
  return instructions[index] || instructions[instructions.length - 1];
}

function buildVideoPrompt(args: any): string {
  const {
    productName,
    presenterGender,
    ageRange,
    aspectRatio,
    language,
    dialect,
    targetCountry,
  } = args;
  const appearance = getPresenterAppearance(language, dialect, targetCountry);
  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const orient = aspectRatio === "9:16" ? "9:16 vertical" : aspectRatio === "16:9" ? "16:9 horizontal" : "1:1 square";

  // KEEP UNDER 700 CHARS — Wan 2.5 truncates at 800
  return `${orient} UGC video. Real ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}, ${appearance.clothing}. Talking to camera about "${productName}" in ${appearance.setting}. Smartphone selfie style, natural lighting, medium close-up. Face fully visible, mouth moving, lips never covered. No text, no subtitles, no transitions, no extra people. Realistic premium product interaction.`;
}

async function generateSceneStartFrames(
  sb: any,
  projectId: string,
  sceneCount: number,
  gender: string,
  ageRange: string,
  language: string,
  dialect?: string,
  targetCountry?: string,
  productName?: string,
  productDescription?: string,
  aspectRatio?: string,
  productImageUrl?: string | null,
  productInteraction?: string,
): Promise<(string | null)[]> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) {
    console.warn("No LOVABLE_API_KEY for presenter images");
    return new Array(sceneCount).fill(null);
  }

  const appearance = getPresenterAppearance(language, dialect, targetCountry);
  const genderLabel = gender?.toLowerCase() === "female" ? "woman" : "man";
  const arDimensions = aspectRatio === "16:9" ? "landscape 16:9" : aspectRatio === "1:1" ? "square 1:1" : "vertical 9:16 portrait";
  const productDetails = productDescription ? `It must match this exact approved product description: ${productDescription}.` : "";
  const interactionMode = inferProductInteractionMode(productName, productDescription, productInteraction);

  const results: (string | null)[] = [];

  for (let i = 0; i < sceneCount; i++) {
    try {
      const angleInstruction = getSceneAngleInstruction(i, interactionMode);

      const prompt = `Generate a photorealistic smartphone-video frame of a real ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}, wearing ${appearance.clothing}, inside ${appearance.setting}. The presenter looks at the camera and is about to speak.

ANGLE/COMPOSITION FOR THIS FRAME: ${angleInstruction}

CRITICAL — SAME PERSON ACROSS ALL FRAMES:
- This is frame ${i + 1} of ${sceneCount} for the SAME video.
- The presenter must be the EXACT SAME PERSON in every frame — same face, same hairstyle, same skin tone, same outfit, same body type. Only the viewing angle and product position change.

CRITICAL PRODUCT FIDELITY:
- The attached reference image shows the EXACT product "${productName || "product"}" that MUST appear.
- Copy this product EXACTLY — same shape, colors, packaging, labels, proportions.
- ${productDetails}

FACE VISIBILITY: The entire face must be unobstructed — no hand, hair, product, phone, or prop may cover the lips, mouth, cheeks, or jawline. Hands must stay below chin level.

Framing: ${arDimensions} aspect ratio. Natural ambient lighting, authentic UGC TikTok/Reels feel. NO text, NO watermarks, NO logos. Photorealistic, high quality, shot on smartphone.`;

      const messageContent = productImageUrl
        ? [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: productImageUrl } },
          ]
        : prompt;

      console.log(`Generating start frame ${i + 1}/${sceneCount} for project ${projectId}`);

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
        console.error(`No image in AI response for frame ${i}`);
        results.push(null);
        continue;
      }

      const base64Data = imageDataUrl.split(",")[1];
      const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
      const storagePath = `video-ads/${projectId}/scene-${i}-start-frame.png`;
      await sb.storage.from("landing-images").upload(storagePath, imageBytes, {
        contentType: "image/png",
        upsert: true,
      });
      const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);

      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "google/gemini-3.1-flash-image-preview",
        call_type: "scene_start_frame",
        block_index: i,
      });

      console.log(`Scene ${i} start frame: ${urlData.publicUrl}`);
      results.push(urlData.publicUrl);
    } catch (err) {
      console.error(`Scene ${i} frame generation error:`, err);
      results.push(null);
    }
  }

  return results;
}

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

    // Auto-resolve dialect from country if not explicitly provided
    const resolved = resolveDialectFromCountry(targetCountry, rawDialect, rawLanguage);
    const language = resolved.language;
    const dialect = resolved.dialect;

    const arabic = isArabicLanguage(language, dialect);
    const isDarija = dialect?.includes("Moroccan") || dialect?.includes("Darija") || dialect?.includes("Algerian");
    let fullNarration = cleanNarrationText(script?.narration || "");
    fullNarration = arabic ? normalizeArabicForTTS(fullNarration, true) : fullNarration;
    // Apply Darija-specific phonetic normalization for better TTS pronunciation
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

    let voiceoverUrl: string | null = null;
    let voiceoverDurationSeconds = 0;

    const veoAspectRatio = videoSize || "9:16";
    const is15s = (videoLength || 15) <= 15;
    const totalSceneCount = is15s ? 2 : (videoLength || 15) <= 30 ? 3 : 6;
    const sceneConfigs: any[] = [];
    const basePrompt = buildVideoPrompt({
      productName,
      description,
      price,
      brandColor,
      sceneVisual: sanitizePrompt(description || `A presenter talking about ${productName}`),
      presenterGender,
      ageRange,
      videoType,
      aspectRatio: veoAspectRatio,
      language,
      dialect,
      targetCountry,
      isSingleScene: is15s,
      productInteraction: script?.productInteraction,
    });

    // Split narration into parts for each scene so each gets its own voiceover for lip-sync
    // ALWAYS split at sentence boundaries to avoid mid-sentence cuts
    const splitAtSentenceBoundary = (text: string, parts: number): string[] => {
      // Find all sentence boundaries
      const endRe = /[.!?،؟]\s*/g;
      const sentences: string[] = [];
      let lastIdx = 0;
      let m;
      while ((m = endRe.exec(text)) !== null) {
        const sent = text.substring(lastIdx, m.index + m[0].length).trim();
        if (sent) sentences.push(sent);
        lastIdx = m.index + m[0].length;
      }
      // Catch any trailing text after the last sentence-end marker
      const trailing = text.substring(lastIdx).trim();
      if (trailing) sentences.push(trailing);

      // If we couldn't find sentence boundaries, fall back to the whole text
      if (sentences.length <= 1) return [text];
      // If fewer sentences than parts, reduce part count
      const actualParts = Math.min(parts, sentences.length);

      // Distribute sentences across parts as evenly as possible by character length
      const totalLen = sentences.reduce((s, t) => s + t.length, 0);
      const targetLen = totalLen / actualParts;
      const result: string[] = [];
      let current: string[] = [];
      let currentLen = 0;

      for (let i = 0; i < sentences.length; i++) {
        current.push(sentences[i]);
        currentLen += sentences[i].length;

        const remainingParts = actualParts - result.length - 1;
        const remainingSentences = sentences.length - i - 1;

        // Move to next part if we've hit target length AND there are enough sentences left for remaining parts
        if (remainingParts > 0 && currentLen >= targetLen && remainingSentences >= remainingParts) {
          result.push(current.join(" "));
          current = [];
          currentLen = 0;
        }
      }
      // Push the last accumulated part
      if (current.length > 0) {
        result.push(current.join(" "));
      }

      return result.filter(Boolean);
    };

    if (is15s) {
      // 15s = 2 scenes. Split at sentence boundary near 67%.
      const parts = splitAtSentenceBoundary(fullNarration, 2);
      const narration0 = parts[0] || fullNarration;
      const narration1 = parts.length > 1 ? parts.slice(1).join(" ") : "";

      sceneConfigs.push({
        prompt: basePrompt,
        timestamp: "0:00",
        visual: description || "",
        textOverlay: "",
        narration: narration0,
        durationMs: 10000,
        durationSeconds: 10,
      });
      if (narration1) {
        sceneConfigs.push({
          prompt: basePrompt + " CONTINUATION of the same shot — same presenter, same outfit, same location, same framing, same lighting. The presenter continues speaking naturally, starting a new thought. Seamless visual match with the previous clip.",
          timestamp: "0:10",
          visual: description || "",
          textOverlay: "",
          narration: narration1,
          durationMs: 5000,
          durationSeconds: 5,
        });
      }
    } else {
      // For 30s/60s: split narration at sentence boundaries across scenes
      const parts = splitAtSentenceBoundary(fullNarration, totalSceneCount);
      for (let i = 0; i < parts.length; i++) {
        sceneConfigs.push({
          prompt: basePrompt + (i > 0 ? " CONTINUATION of the same shot — same presenter, same outfit, same location, same framing, same lighting. The presenter continues speaking naturally, starting a new thought. Seamless visual match with the previous clip." : ""),
          timestamp: `0:${(i * 10).toString().padStart(2, "0")}`,
          visual: description || "",
          textOverlay: "",
          narration: parts[i],
          durationMs: 10000,
          durationSeconds: 10,
        });
      }
    }

    // Generate voiceover for EACH scene (each scene gets its own audio for lip-sync)
    // Arabic dialects → Darijat TTS (native dialect voices)
    // Non-Arabic languages → ElevenLabs (with request stitching)
    const sceneVoiceovers: Array<{ url: string; durationSeconds: number } | null> = [];
    const sceneNarrations = sceneConfigs.map(sc => cleanNarrationText(sc.narration || ""));
    const useDarijat = arabic && darijatKey && dialect && DARIJAT_VOICES[dialect];

    if (useDarijat) {
      // ── Darijat TTS path for Arabic dialects ──
      const darijatVoiceName = pickDarijatVoice(presenterGender || "female", dialect!);
      console.log(`Using Darijat TTS for ${dialect} (voice: ${darijatVoiceName})`);

      for (let i = 0; i < sceneConfigs.length; i++) {
        const sceneNarration = sceneNarrations[i];
        if (!sceneNarration) { sceneVoiceovers.push(null); continue; }

        // Clean Arabic text (remove diacritics, foreign chars) but NO phonetic hacks needed — Darijat handles dialects natively
        const cleanedNarration = stripForeignText(normalizeArabicForTTS(sceneNarration, true), true, productName);

        let voiceover = await generateDarijatVoiceover(darijatKey, cleanedNarration, darijatVoiceName, dialect!);
        if (!voiceover) {
          // Fallback to ElevenLabs if Darijat fails
          console.warn(`Darijat failed for scene ${i}, falling back to ElevenLabs`);
          if (elevenKey) {
            const normalizedNarration = isDarija ? normalizeDarijaForTTS(sceneNarration) : sceneNarration;
            const prevText = i > 0 ? sceneNarrations[i - 1] : undefined;
            const nxtText = i < sceneNarrations.length - 1 ? sceneNarrations[i + 1] : undefined;
            voiceover = await generateFullVoiceover(elevenKey, normalizedNarration, voiceId, initialSpeed, languageCode, voiceSettings, prevText, nxtText);
          }
          if (!voiceover) { sceneVoiceovers.push(null); continue; }
        }

        sceneConfigs[i].durationSeconds = Math.ceil(voiceover.durationSeconds);
        sceneConfigs[i].durationMs = Math.ceil(voiceover.durationSeconds * 1000);

        const voiceoverPath = `video-ads/${projectId}/voiceover-scene-${i}.mp3`;
        await sb.storage.from("landing-images").upload(voiceoverPath, new Uint8Array(voiceover.audioBuffer), {
          contentType: "audio/mpeg",
          upsert: true,
        });
        const { data: voUrl } = sb.storage.from("landing-images").getPublicUrl(voiceoverPath);
        sceneVoiceovers.push({ url: voUrl.publicUrl, durationSeconds: voiceover.durationSeconds });
        voiceoverDurationSeconds += voiceover.durationSeconds;
        console.log(`Scene ${i} voiceover (Darijat): ${voUrl.publicUrl} (${voiceover.durationSeconds.toFixed(1)}s)`);
      }
    } else if (elevenKey) {
      // ── ElevenLabs path for non-Arabic languages ──
      console.log(`Using ElevenLabs TTS for ${language} (voice: ${voiceId})`);

      for (let i = 0; i < sceneConfigs.length; i++) {
        const sceneNarration = sceneNarrations[i];
        if (!sceneNarration) { sceneVoiceovers.push(null); continue; }

        const normalizedNarration = isDarija ? normalizeDarijaForTTS(sceneNarration) : sceneNarration;
        const prevText = i > 0 ? sceneNarrations[i - 1] : undefined;
        const nxtText = i < sceneNarrations.length - 1 ? sceneNarrations[i + 1] : undefined;
        const targetSceneDuration = sceneConfigs[i].durationSeconds || 10;

        let voiceover = await generateFullVoiceover(elevenKey, normalizedNarration, voiceId, initialSpeed, languageCode, voiceSettings, prevText, nxtText);
        if (!voiceover) { sceneVoiceovers.push(null); continue; }

        // Speed adjustment pass
        const tolerance = 0.15;
        const durationDiff = Math.abs(voiceover.durationSeconds - targetSceneDuration);
        if (voiceover.durationSeconds > 0 && durationDiff > targetSceneDuration * tolerance) {
          const adjustedSpeed = initialSpeed * (voiceover.durationSeconds / targetSceneDuration);
          const clampedSpeed = Math.max(0.7, Math.min(1.5, adjustedSpeed));
          console.log(`Scene ${i}: voiceover ${voiceover.durationSeconds.toFixed(1)}s vs target ${targetSceneDuration}s — regenerating at speed ${clampedSpeed.toFixed(2)}`);
          const retryVoiceover = await generateFullVoiceover(elevenKey, normalizedNarration, voiceId, clampedSpeed, languageCode, voiceSettings, prevText, nxtText);
          if (retryVoiceover) { voiceover = retryVoiceover; }
        }

        sceneConfigs[i].durationSeconds = Math.ceil(voiceover.durationSeconds);
        sceneConfigs[i].durationMs = Math.ceil(voiceover.durationSeconds * 1000);

        const voiceoverPath = `video-ads/${projectId}/voiceover-scene-${i}.mp3`;
        await sb.storage.from("landing-images").upload(voiceoverPath, new Uint8Array(voiceover.audioBuffer), {
          contentType: "audio/mpeg",
          upsert: true,
        });
        const { data: voUrl } = sb.storage.from("landing-images").getPublicUrl(voiceoverPath);
        sceneVoiceovers.push({ url: voUrl.publicUrl, durationSeconds: voiceover.durationSeconds });
        voiceoverDurationSeconds += voiceover.durationSeconds;
        console.log(`Scene ${i} voiceover (ElevenLabs): ${voUrl.publicUrl} (${voiceover.durationSeconds.toFixed(1)}s)`);
      }
    }

    voiceoverUrl = sceneVoiceovers[0]?.url || null;

    const isUgcStyle = (videoType || "").toLowerCase().includes("ugc") || (videoType || "").toLowerCase().includes("review");

    // Generate per-scene start frames (each scene gets its own image with different angle)
    let sceneImageUrls: (string | null)[] = new Array(sceneConfigs.length).fill(null);

    if (isUgcStyle) {
      console.log(`UGC style: generating ${sceneConfigs.length} per-scene start frames`);
      sceneImageUrls = await generateSceneStartFrames(
        sb,
        projectId,
        sceneConfigs.length,
        presenterGender || "female",
        ageRange || "25-35",
        language,
        dialect,
        targetCountry,
        productName,
        description,
        veoAspectRatio,
        referenceImageUrl,
        script?.productInteraction,
      );
      console.log(`Generated ${sceneImageUrls.filter(Boolean).length}/${sceneConfigs.length} scene start frames`);

      // Fall back to product image for any scenes that failed
      sceneImageUrls = sceneImageUrls.map(url => url || referenceImageUrl || null);
    } else {
      // Non-UGC: use the product image for all scenes
      sceneImageUrls = sceneImageUrls.map(() => referenceImageUrl || null);
    }

    const pipelineConfig = {
      totalScenes: sceneConfigs.length,
      sceneConfigs,
      aspectRatio: veoAspectRatio,
      sceneImageUrls, // per-scene start frame URLs
      voiceoverUrl: voiceoverUrl || null,
      sceneVoiceovers: sceneVoiceovers.map(v => v ? { url: v.url, durationSeconds: v.durationSeconds } : null),
      voiceoverDurationSeconds,
      completedScenes: 0,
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
        sceneIndex: i,
        timestamp: sc.timestamp,
        visual: sc.visual,
        textOverlay: sc.textOverlay || "",
        narration: sc.narration || "",
        transition: "crossfade",
        durationMs: sc.durationMs,
        voiceoverUrl: sceneVoiceovers[i]?.url || voiceoverUrl || null,
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    await sb.from("generation_costs").insert([{ project_id: projectId, model: "google/gemini-3.1-flash-image-preview", call_type: "video_scene_frames", block_index: 0 }]);

    const veoFunctionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
    const scene0VoiceoverUrl = sceneVoiceovers[0]?.url || voiceoverUrl || undefined;
    const scene0Body = {
      projectId,
      sceneIndex: 0,
      prompt: sceneConfigs[0].prompt,
      aspectRatio: veoAspectRatio,
      durationSeconds: sceneConfigs[0].durationSeconds || 10,
      imageUrl: sceneImageUrls[0] || undefined,
      audioUrl: scene0VoiceoverUrl,
      pipeline: true,
      totalScenes: sceneConfigs.length,
    };

    console.log(`Pipeline: starting scene 0/${sceneConfigs.length} in background task`);

    EdgeRuntime.waitUntil(
      fetch(veoFunctionUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${supabaseServiceKey}`,
        },
        body: JSON.stringify(scene0Body),
      })
        .then(async (response) => {
          const responseText = await response.text();
          if (!response.ok) {
            throw new Error(`Scene 0 start failed [${response.status}]: ${responseText}`);
          }
          console.log(`Scene 0 start acknowledged [${response.status}]: ${responseText.slice(0, 300)}`);
        })
        .catch((err) => {
          console.error("Scene 0 background start error:", err);
        }),
    );

    console.log(`Video ad orchestrator done. ${sceneConfigs.length} scenes queued.`);

    return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: sceneConfigs.length }), {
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
          await sb.rpc("add_credits", {
            p_user_id: proj.data.user_id,
            p_amount: 12,
            p_type: "refund",
            p_description: "Video ad generation failed — refund",
          });
        }
        await sb.from("projects").update({ status: "failed" }).eq("id", projectId);
        await sb.from("generation_failures").insert({
          project_id: projectId,
          user_id: proj.data?.user_id || "",
          error_summary: `Orchestrator error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    } catch (cleanupErr) {
      console.error("Cleanup after orchestrator error failed:", cleanupErr);
    }

    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
