import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/* ── Voice mapping ────────────────────────────────────────────────── */

const DIALECT_VOICES: Record<string, { male: string; female: string }> = {
  "Moroccan Darija":   { male: "PmGnwGtnBs40iau7JfoF", female: "OfGMGmhShO8iL9jCkXy8" }, // Jawad (native Darija), Ghizlane (native Darija)
  "Egyptian Arabic":   { male: "JBFqnCBsd6RMkjVDRZzb", female: "EXAVITQu4vr4xnSDxMaL" },
  "Saudi Arabic":      { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Levantine Arabic":  { male: "onwK4e9ZLuTAKqWW03F9", female: "EXAVITQu4vr4xnSDxMaL" },
  "Gulf Arabic":       { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Tunisian Arabic":   { male: "onwK4e9ZLuTAKqWW03F9", female: "XrExE9yKIg1WjnnlVkGX" },
  "Algerian Arabic":   { male: "jpofSqItAIlT4TLP5CrK", female: "OfGMGmhShO8iL9jCkXy8" }, // Ilyass (Algerian)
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

/* Map dialect to ElevenLabs language_code to force correct pronunciation */
function getLanguageCode(language?: string, dialect?: string): string | undefined {
  if (dialect || language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija")) {
    return "ar";
  }
  if (language?.toLowerCase().includes("french")) return "fr";
  if (language?.toLowerCase().includes("spanish")) return "es";
  if (language?.toLowerCase().includes("english")) return "en";
  return undefined;
}

function resolvePreferredDialect(targetCountry?: string, dialect?: string, language?: string): keyof typeof DIALECT_VOICES | null {
  if (dialect && DIALECT_VOICES[dialect]) return dialect as keyof typeof DIALECT_VOICES;

  const normalizedCountry = (targetCountry || "").trim().toLowerCase();
  if (normalizedCountry && COUNTRY_VOICE_PREFERENCES[normalizedCountry]) {
    return COUNTRY_VOICE_PREFERENCES[normalizedCountry];
  }

  if (language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija")) {
    return "Egyptian Arabic";
  }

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

function pickSpeed(ageRange: string): number {
  if (ageRange?.startsWith("18")) return 1.05;
  if (ageRange?.startsWith("45")) return 0.95;
  return 1.0;
}

/* ── Text helpers ─────────────────────────────────────────────────── */

function cleanNarrationText(text: string): string {
  if (!text) return "";
  return text
    .replace(/[•#*_~`]/g, " ")       // markdown formatting
    .replace(/\[.*?\]/g, "")          // stage directions like [pause]
    .replace(/[\u{1F600}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "") // emojis
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeArabicForTTS(text: string, arabic: boolean): string {
  if (!arabic || !text) return text;
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/ـ/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Strip any leaked non-target-language text from narration */
function stripForeignText(text: string, arabic: boolean, brandName?: string): string {
  if (!arabic || !text) return text;
  // For Arabic scripts: keep Arabic chars, diacritics, punctuation, digits, spaces, and brand name
  const brandPattern = brandName ? brandName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
  const parts = text.split(new RegExp(`(${brandPattern || '\\x00'})`, 'gi'));
  return parts.map(part => {
    // Keep brand name as-is
    if (brandName && part.toLowerCase() === brandName.toLowerCase()) return part;
    // Strip Latin characters (A-Za-z) but keep everything else (Arabic, digits, punctuation)
    return part.replace(/[A-Za-z]+/g, '').replace(/\s+/g, ' ');
  }).join('').replace(/\s+/g, ' ').trim();
}

function estimateWordBudget(videoLength: number, arabic: boolean): number {
  // Reduced ~25% to prevent voice cutoffs at 1.2x playback speed
  const effectiveSeconds = videoLength / 1.2;
  const wordsPerSec = arabic ? 2.0 : 2.2;
  const raw = Math.floor(effectiveSeconds * wordsPerSec * 0.80);
  if (videoLength <= 15) return Math.min(raw, arabic ? 18 : 20);
  if (videoLength <= 30) return Math.min(raw, arabic ? 32 : 38);
  return Math.min(raw, arabic ? 65 : 75);
}

function trimNarrationToBudget(text: string, budget: number): string {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= budget) return text;
  // Trim to budget then back up to last sentence-ending punctuation
  const trimmed = words.slice(0, budget).join(" ");
  const lastSentenceEnd = trimmed.search(/[.!?،؟][^.!?،؟]*$/);
  if (lastSentenceEnd > trimmed.length * 0.5) {
    // Found a sentence boundary in the second half — use it
    return trimmed.substring(0, lastSentenceEnd + 1).trim();
  }
  return trimmed.trim().replace(/[،,:؛\-\s]+$/g, "").concat(".");
}

function isArabicLanguage(language?: string, dialect?: string): boolean {
  if (dialect) return true;
  const l = (language || "").toLowerCase();
  return l.includes("arabic") || l.includes("darija");
}

function sanitizePrompt(text: string): string {
  return text
    .replace(/\b(steal|theft|thief|pickpocket|rob|attack|violence|weapon|knife|gun|blood|kill|murder|assault|fight|danger|crime|criminal|hurt|pain|scream|explode|bomb|drug|naked|nude)\b/gi, "")
    .replace(/\s+/g, " ").trim();
}

/* ── Voiceover (ElevenLabs) ───────────────────────────────────────── */

async function generateFullVoiceover(
  apiKey: string, text: string, voiceId: string, speed: number, languageCode?: string,
): Promise<{ audioBuffer: ArrayBuffer; durationSeconds: number } | null> {
  try {
    const ttsBody: Record<string, any> = {
      text,
      model_id: "eleven_multilingual_v2",
      // Lower stability = more expressive/natural, higher style = more character
      voice_settings: { stability: 0.30, similarity_boost: 0.80, style: 0.55, use_speaker_boost: true, speed },
    };
    // Force correct language/dialect pronunciation
    if (languageCode) {
      ttsBody.language_code = languageCode;
    }

    console.log(`ElevenLabs TTS: voice=${voiceId}, lang=${languageCode || "auto"}, speed=${speed}, textLen=${text.length}`);
    console.log(`TTS text (first 200 chars): ${text.substring(0, 200)}`);

    const resp = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(ttsBody),
      },
    );
    if (!resp.ok) { console.error(`ElevenLabs TTS [${resp.status}]: ${await resp.text()}`); return null; }
    const payload = await resp.json();
    const audioBase64 = payload.audio_base64 as string | undefined;
    if (!audioBase64) return null;
    const alignment = payload.normalized_alignment || payload.alignment;
    const audioBytes = Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0));
    const ends = alignment?.character_end_times_seconds as number[] | undefined;
    const starts = alignment?.character_start_times_seconds as number[] | undefined;
    const dur = Array.isArray(ends) && ends.length ? Number(ends[ends.length - 1])
      : Array.isArray(starts) && starts.length ? Number(starts[starts.length - 1]) : 0;
    return { audioBuffer: audioBytes.buffer, durationSeconds: dur };
  } catch (err) { console.error("ElevenLabs error:", err); return null; }
}

/* ── Ethnicity / appearance from dialect & country ─────────────── */

const COUNTRY_ETHNICITY: Record<string, { ethnicity: string; clothing: string; setting: string }> = {
  "Moroccan Darija":   { ethnicity: "Moroccan North African, olive/tan skin, dark brown eyes, dark hair", clothing: "modern Moroccan casual clothing", setting: "typical Moroccan home or riad-style interior" },
  "Algerian Arabic":   { ethnicity: "Algerian North African, olive/tan skin, dark eyes, dark hair", clothing: "modern Algerian casual clothing", setting: "typical North African home interior" },
  "Tunisian Arabic":   { ethnicity: "Tunisian North African, olive/Mediterranean skin, dark eyes", clothing: "modern Tunisian casual clothing", setting: "Mediterranean-style interior" },
  "Egyptian Arabic":   { ethnicity: "Egyptian, light brown skin, dark eyes, dark hair", clothing: "modern Egyptian casual clothing", setting: "typical Egyptian urban home" },
  "Saudi Arabic":      { ethnicity: "Saudi Arabian Gulf, light brown skin, dark eyes, dark hair", clothing: "modern Saudi casual (no thobe unless specified)", setting: "modern Saudi home interior" },
  "Gulf Arabic":       { ethnicity: "Gulf Arab Emirati/Khaliji, light brown skin, dark eyes", clothing: "modern Gulf casual clothing", setting: "modern Gulf-style home" },
  "Levantine Arabic":  { ethnicity: "Levantine Arab (Syrian/Lebanese/Jordanian), fair to olive skin, dark eyes", clothing: "modern Levantine casual clothing", setting: "modern Middle-Eastern home" },
};

const COUNTRY_NAME_ETHNICITY: Record<string, string> = {
  morocco: "Moroccan Darija", algeria: "Algerian Arabic", tunisia: "Tunisian Arabic",
  egypt: "Egyptian Arabic", "saudi arabia": "Saudi Arabic", uae: "Gulf Arabic",
  "united arab emirates": "Gulf Arabic", qatar: "Gulf Arabic", kuwait: "Gulf Arabic",
  bahrain: "Gulf Arabic", oman: "Gulf Arabic", jordan: "Levantine Arabic",
  lebanon: "Levantine Arabic", syria: "Levantine Arabic", palestine: "Levantine Arabic",
};

function getPresenterAppearance(language: string, dialect?: string, targetCountry?: string): {
  ethnicity: string; clothing: string; setting: string;
} {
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

function getPresenterEthnicity(language: string, dialect?: string, targetCountry?: string): string {
  return getPresenterAppearance(language, dialect, targetCountry).ethnicity;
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

/** Build a fixed voice identity description that stays identical across all scenes */
function buildVoiceIdentity(presenterGender: string, ageRange: string, language?: string, dialect?: string): string {
  const gender = presenterGender?.toLowerCase() === "female" ? "female" : "male";
  const pitchDesc = gender === "female"
    ? (ageRange?.startsWith("18") ? "medium-high pitched, youthful" : "warm medium-pitched")
    : (ageRange?.startsWith("18") ? "medium pitched, youthful" : "deep warm");
  const d = (dialect || "").toLowerCase();
  let accentDesc = "";
  if (d.includes("moroccan") || d.includes("darija")) accentDesc = "Moroccan Arabic accent";
  else if (d.includes("egyptian")) accentDesc = "Egyptian Arabic accent";
  else if (d.includes("algerian")) accentDesc = "Algerian Arabic accent";
  else if (d.includes("saudi")) accentDesc = "Saudi Arabic accent";
  else if (d.includes("gulf")) accentDesc = "Gulf Arabic accent";
  else if (d.includes("levant")) accentDesc = "Levantine Arabic accent";
  else if (d.includes("tunisian")) accentDesc = "Tunisian Arabic accent";
  else if (language?.toLowerCase().includes("french")) accentDesc = "French accent";
  else if (language?.toLowerCase().includes("english")) accentDesc = "natural English accent";
  else accentDesc = `native ${language || "local"} accent`;

  return `VOICE IDENTITY (MUST be IDENTICAL in every scene): A ${gender} voice, ${pitchDesc}, with a natural ${accentDesc}. Speaking pace is energetic but clear, like a real person casually talking to their phone camera. The voice has a warm, friendly, authentic tone — NOT robotic, NOT overly dramatic, NOT a different person. This is the SAME single person's voice throughout the ENTIRE video. The vocal timbre, pitch, speed, and accent MUST remain perfectly consistent across all scenes.`;
}

/* ── Reference image (Gemini) ─────────────────────────────────────── */

async function generateReferenceImage(
  LOVABLE_API_KEY: string,
  params: {
    videoType: string; productName: string; productDescription: string;
    price: string; currency: string; presenterGender: string;
    ageRange: string; primaryColor: string; language: string;
    dialectNote: string; productImgRef: string | null; aspectRatio: string;
    targetCountry?: string; productInteraction?: string;
  },
): Promise<string | null> {
  const styleMap: Record<string, string> = {
    ugc: "selfie-style phone camera angle, casual home setting, natural daylight, the person is talking directly to camera like recording a social media video",
    review: "sitting at a desk facing camera, product in front, clean background, soft lighting, talking to camera",
    unboxing: "holding a package, excited expression, warm lighting, talking to camera",
    promotional: "professional studio setting, premium lighting, clean background, presenting to camera",
  };
  const style = styleMap[params.videoType] || styleMap.promotional;

  const appearance = getPresenterAppearance(params.language, params.dialectNote, params.targetCountry);
  const ethnicityDesc = appearance.ethnicity ? ` with authentic ${appearance.ethnicity} ethnicity, appearance, skin tone, and facial features` : "";
  const presenterDesc = `${params.presenterGender === "female" ? "A young woman" : "A young man"}${ethnicityDesc} in ${params.ageRange || "25-34"} age range, wearing ${appearance.clothing}`;

  const orientationDesc = params.aspectRatio === "9:16" || params.aspectRatio === "3:4"
    ? "VERTICAL/PORTRAIT orientation (taller than wide, like a phone screen held upright, 9:16 aspect ratio)"
    : "HORIZONTAL/LANDSCAPE orientation (wider than tall, 16:9 aspect ratio)";

  // Use AI-analyzed product interaction instead of generic "holding"
  const productAction = params.productInteraction
    ? `The presenter ${params.productInteraction}`
    : `The presenter naturally interacts with "${params.productName}" (${params.productDescription})`;

  const prompt = `Create a photorealistic reference frame for a ${params.videoType} video ad in ${orientationDesc}.
${presenterDesc} is talking directly to the camera. ${productAction}.
Setting: ${appearance.setting || style}.
Brand color accent: ${params.primaryColor}.
The presenter's mouth is slightly open as if mid-sentence, looking directly at the camera with energy and enthusiasm.
CRITICAL: The person MUST look authentically ${appearance.ethnicity || "local"} — correct skin tone, facial features, and hair for their origin. The product interaction must look completely natural and realistic — exactly how a real person would handle this type of product. The image MUST be in ${orientationDesc}. Photorealistic. No phone mockups, device screens, browser frames, or UI elements.`;

  const messages: any[] = [];
  if (params.productImgRef) {
    messages.push({
      role: "user",
      content: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: params.productImgRef } },
      ],
    });
  } else {
    messages.push({ role: "user", content: prompt });
  }

  const models = ["google/gemini-3.1-flash-image-preview", "google/gemini-3-pro-image-preview"];

  for (const model of models) {
    console.log(`Generating reference image with ${model}...`);
    try {
      const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages, modalities: ["image", "text"] }),
      });

      if (!resp.ok) {
        console.error(`Reference image failed with ${model} [${resp.status}]`);
        continue;
      }

      const data = await resp.json();
      const img = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      if (!img) { console.error(`No image in response from ${model}`); continue; }
      return img.replace(/^data:image\/\w+;base64,/, "");
    } catch (err) {
      console.error(`Reference image error with ${model}:`, err);
      continue;
    }
  }
  return null;
}

/* ── Video prompt builder (Kling 3.0 Pro) ────────────────────────── */

function buildVideoPrompt(params: {
  scene: any; sceneIndex: number; totalScenes: number; videoType: string;
  productName: string; productDescription: string; price: string; currency: string;
  presenterGender: string; ageRange: string; language: string; dialectNote: string; primaryColor: string;
  aspectRatio: string; targetCountry?: string;
  sceneNarration?: string;
  productInteraction?: string;
}): string {
  const {
    scene, sceneIndex, totalScenes, videoType,
    productName, productDescription, price, currency,
    presenterGender, ageRange, language, dialectNote, primaryColor, aspectRatio,
    targetCountry, sceneNarration, productInteraction,
  } = params;

  const isVertical = aspectRatio === "9:16" || aspectRatio === "3:4";
  const orientationInstr = isVertical
    ? "VERTICAL 9:16 portrait video (phone held upright, taller than wide). Frame the presenter in a vertical close-up composition."
    : "HORIZONTAL 16:9 landscape video (widescreen).";

  const styleMap: Record<string, string> = {
    ugc: "filmed on a real smartphone, selfie-style close-up angle, authentic casual home setting, natural ambient daylight from a window, slight camera shake and imperfections like a real TikTok or Instagram Reel — NOT studio-produced",
    review: "authentic product review filmed at a real desk, natural room lighting with slight warm tones, the presenter is casually showing the real physical product to the camera, genuine and unscripted feel",
    unboxing: "real unboxing moment, hands visible opening an actual package, genuine excited reactions, filmed on a phone, natural room background with slight clutter for authenticity",
    promotional: "professional but natural promotional video, soft studio-like lighting that still feels real, the presenter speaks confidently but naturally — no overly polished or CGI feel",
  };
  const style = styleMap[videoType] || styleMap.ugc;
  const appearance = getPresenterAppearance(language, dialectNote, targetCountry);
  const ethnicityDesc = appearance.ethnicity ? ` with authentic ${appearance.ethnicity} ethnicity, natural skin tone, and real facial features` : "";
  const presenterDesc = `${presenterGender === "female" ? "A real young woman" : "A real young man"}${ethnicityDesc} in her/his ${ageRange || "25-34"} age range, wearing ${appearance.clothing}`;
  const cleanVisual = sanitizePrompt(scene.visual || "product showcase");

  const interactionDesc = productInteraction
    ? `PRODUCT INTERACTION: The presenter ${productInteraction}. This must look completely natural — exactly how a real person would handle this type of product.`
    : `The presenter naturally interacts with "${productName}" in a realistic way appropriate for the product type.`;

  const voiceIdentity = (params as any).voiceIdentity || "";

  return [
    `${orientationInstr}`,
    `A hyper-realistic ${videoType} video ad clip. Scene ${sceneIndex + 1} of ${totalScenes}. This is ONE CONTINUOUS SHOT — no cuts, no transitions, no scene changes.`,
    `${presenterDesc} is TALKING DIRECTLY TO THE CAMERA, actively speaking and presenting "${productName}" (${productDescription}, ${price} ${currency}).`,
    `${interactionDesc}`,
    `The presenter's mouth is moving naturally with realistic lip-sync speech movements. Their lips, jaw, and facial micro-expressions move exactly like a real person talking throughout the entire clip.`,
    `What the presenter is doing: ${cleanVisual}.`,
    `Setting: ${appearance.setting}. Style: ${style}. Brand color accent: ${primaryColor}.`,
    voiceIdentity,
    `CRITICAL REQUIREMENTS:`,
    `1. ONE CONTINUOUS UNBROKEN SHOT — the camera must NOT cut, jump, or change angle at any point. The entire clip is a single take.`,
    `2. The video MUST look like it was filmed by a REAL person on a REAL phone — NOT computer generated, NOT AI-looking, NOT synthetic.`,
    `3. The presenter MUST look like a REAL human being with natural skin texture, pores, subtle blemishes, natural hair movement, and realistic eye reflections.`,
    `4. The product MUST look like a REAL physical object with accurate materials, textures, shadows, and reflections — NOT a 3D render or CGI object.`,
    `5. PRODUCT HANDLING: The product must be interacted with in a physically realistic way matching how a real person would use this exact product type.`,
    `6. Natural lighting with slight imperfections: soft shadows, ambient light bounce, slight color temperature variation.`,
    `7. Camera should have subtle natural micro-movements, slight depth of field — like real phone footage.`,
    `8. Keep the EXACT same person, wardrobe, hairstyle, and setting throughout — this must match the reference image perfectly.`,
    `9. The video MUST be in ${isVertical ? "VERTICAL PORTRAIT (9:16)" : "HORIZONTAL LANDSCAPE (16:9)"} format — do NOT letterbox or pillarbox.`,
    `10. ABSOLUTELY NO text, titles, subtitles, captions, watermarks, UI elements, or any written words on the video.`,
    `11. NO phone screens, device mockups, browser frames, or digital interfaces visible.`,
    `12. The background should have natural depth and slight blur (bokeh) like real phone camera footage.`,
    sceneNarration ? `13. LIP-SYNC: The presenter is saying these EXACT words with perfectly synchronized lip and mouth movements: "${sceneNarration}". The mouth shapes must match the syllables naturally — lips opening, closing, tongue movements all visible and realistic.` : `13. The presenter is actively talking with natural, realistic mouth and lip movements throughout.`,
    `14. CONTINUITY: The presenter's position, expression flow, energy level, and gestures must feel like a natural continuation — as if this were one unbroken recording.`,
    `15. VIDEO TYPE "${videoType.toUpperCase()}": ${style}. This determines the entire mood, setting, and camera style.`,
    `16. PRESENTER: ${presenterGender}, age range ${ageRange}. Must look authentically ${appearance.ethnicity || "local"}.`,
  ].filter(Boolean).join(" ");
}

function buildNegativePrompt(): string {
  return "scene cuts, transitions, jump cuts, multiple camera angles, split screen, text overlay, subtitles, captions, watermarks, logos, CGI, 3D render, animation, cartoon, illustration, painting, drawing, unrealistic skin, plastic skin, mannequin, wax figure, blurry face, distorted face, extra fingers, deformed hands, letterboxing, pillarboxing, black bars, phone mockup, browser frame, UI elements";
}

/* ── Main handler ─────────────────────────────────────────────────── */

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const {
      projectId, productName, productDescription, targetCountry,
      language, dialect, videoType, videoSize, videoLength,
      presenterGender, ageRange, script, timeline,
      productImageUrl, productImageBase64, brandColor,
      price, currency,
    } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const ELEVENLABS_API_KEY = Deno.env.get("ELEVENLABS_API_KEY");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const primaryColor = Array.isArray(brandColor) ? brandColor[0] : (brandColor || "#7C3AED");
    const dialectNote = dialect ? ` (${dialect})` : "";
    const arabic = isArabicLanguage(language, dialect);
    const productImgRef = productImageUrl || productImageBase64;

    const voiceId = pickVoice(presenterGender, ageRange, language, dialect, targetCountry);
    const languageCode = getLanguageCode(language, dialect);
    let speed = pickSpeed(ageRange);

    let fullNarration = cleanNarrationText(script?.narration || "");
    const productInteraction = script?.productInteraction || "";
    const wordBudget = estimateWordBudget(videoLength, arabic);
    fullNarration = trimNarrationToBudget(fullNarration, wordBudget);

    // Strip any leaked foreign language text
    fullNarration = stripForeignText(fullNarration, arabic, productName);
    fullNarration = normalizeArabicForTTS(fullNarration, arabic);

    console.log(`Voice setup: voiceId=${voiceId}, languageCode=${languageCode}, dialect=${dialect || "none"}, country=${targetCountry || "none"}`);
    console.log(`Narration to TTS (first 300 chars): ${fullNarration.substring(0, 300)}`);

    if (arabic && fullNarration) {
      const arabicCharCount = (fullNarration.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || []).length;
      const totalChars = fullNarration.replace(/\s/g, "").length;
      console.log(`Arabic ratio: ${((totalChars > 0 ? arabicCharCount / totalChars : 0) * 100).toFixed(1)}%`);
    }

    /* ── Step 1: Generate reference image for visual continuity ─── */

    let referenceImageUrl: string | null = null;
    try {
      const refBase64 = await generateReferenceImage(LOVABLE_API_KEY, {
        videoType, productName, productDescription, price, currency,
        presenterGender, ageRange, primaryColor, language, dialectNote, productImgRef,
        aspectRatio: videoSize || "9:16", targetCountry, productInteraction,
      });
      if (refBase64) {
        const refBytes = Uint8Array.from(atob(refBase64), (c) => c.charCodeAt(0));
        const refPath = `video-ads/${projectId}/reference.png`;
        await sb.storage.from("landing-images").upload(refPath, refBytes, {
          contentType: "image/png", upsert: true,
        });
        const { data: refUrlData } = sb.storage.from("landing-images").getPublicUrl(refPath);
        referenceImageUrl = refUrlData.publicUrl;
        console.log(`Reference image saved: ${referenceImageUrl}`);
      }
    } catch (err) {
      console.warn("Reference image generation failed, continuing without:", err);
    }

    /* ── Step 2: Generate voiceover ─────────────────────────────── */

    let voiceoverUrl: string | null = null;
    let voiceoverDurationSeconds = 0;
    if (ELEVENLABS_API_KEY && fullNarration) {
      console.log(`Generating voiceover: lang=${language}, dialect=${dialect || "none"}, voice=${voiceId}, langCode=${languageCode}`);
      let ttsResult = await generateFullVoiceover(ELEVENLABS_API_KEY, fullNarration, voiceId, speed, languageCode);

      if (ttsResult && ttsResult.durationSeconds > videoLength) {
        speed = Math.min(1.18, Math.max(speed, Number((1 / Math.max(0.88, videoLength / ttsResult.durationSeconds)).toFixed(2))));
        console.log(`Voiceover too long. Retrying speed=${speed}`);
        ttsResult = await generateFullVoiceover(ELEVENLABS_API_KEY, fullNarration, voiceId, speed, languageCode);
      }

      if (ttsResult && ttsResult.durationSeconds > videoLength) {
        const tighterBudget = Math.max(8, Math.floor(wordBudget * 0.85));
        fullNarration = trimNarrationToBudget(fullNarration, tighterBudget);
        ttsResult = await generateFullVoiceover(ELEVENLABS_API_KEY, fullNarration, voiceId, speed, languageCode);
      }

      if (ttsResult) {
        voiceoverDurationSeconds = ttsResult.durationSeconds;
        const audioBytes = new Uint8Array(ttsResult.audioBuffer);
        const audioPath = `video-ads/${projectId}/voiceover.mp3`;
        await sb.storage.from("landing-images").upload(audioPath, audioBytes, { contentType: "audio/mpeg", upsert: true });
        const { data: audioUrlData } = sb.storage.from("landing-images").getPublicUrl(audioPath);
        voiceoverUrl = audioUrlData.publicUrl;
        console.log(`Voiceover: ${audioBytes.length} bytes, ${voiceoverDurationSeconds.toFixed(2)}s`);
      }
    }

    /* ── Step 3: Prepare scenes — fewer, longer clips (10s each) ── */

    // Use fewer clips, each maximized to 10 seconds for continuity (Kling supports 3-15s)
    const maxScenes = videoLength <= 15 ? 2 : videoLength <= 30 ? 4 : 8;
    const sceneCount = Math.min(timeline?.length || maxScenes, maxScenes);
    const keyScenes = (timeline || []).filter((_: any, i: number) => {
      if (!timeline || timeline.length <= sceneCount) return true;
      const step = Math.floor(timeline.length / sceneCount);
      return i % step === 0;
    }).slice(0, sceneCount);

    const parseTsToSeconds = (ts: string) => {
      const parts = ts.split(":").map(Number);
      return parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0];
    };

    const aspectRatioMap: Record<string, string> = {
      "9:16": "9:16", "3:4": "9:16", "16:9": "16:9", "1:1": "9:16", "4:5": "9:16",
    };
    const veoAspectRatio = aspectRatioMap[videoSize] || "9:16";
    console.log(`Video aspect ratio: input=${videoSize}, veo=${veoAspectRatio}`);

    /* ── Step 4: Sequential Veo generation with extend-style continuity ─ */

    interface SceneResult {
      sceneIndex: number;
      videoUrl: string;
      referenceImageUrl?: string;
      timestamp: string;
      visual: string;
      textOverlay?: string;
      narration?: string;
      transition?: string;
      durationMs: number;
    }

    const veoFunctionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;

    /* ── Distribute narration across scenes ────────────────────── */

    const distributeNarration = (narration: string, scenesArr: any[], totalVideoLength: number): string[] => {
      if (!narration) return new Array(scenesArr.length).fill("");

      // Split into sentences first (supports Arabic and Latin punctuation)
      const sentences = narration
        .split(/(?<=[.!?،؟。])\s+/)
        .map(s => s.trim())
        .filter(Boolean);
      if (sentences.length === 0) return new Array(scenesArr.length).fill("");

      // Calculate duration proportions per scene
      const durations = scenesArr.map((scene: any, i: number) => {
        const nextScene = scenesArr[i + 1];
        const startSec = parseTsToSeconds(scene.timestamp);
        const endSec = nextScene ? parseTsToSeconds(nextScene.timestamp) : totalVideoLength;
        return Math.max(endSec - startSec, 1);
      });
      const totalDur = durations.reduce((a: number, b: number) => a + b, 0);

      // Calculate cumulative duration thresholds for each scene boundary
      const thresholds: number[] = [];
      let cumDur = 0;
      for (let i = 0; i < scenesArr.length; i++) {
        cumDur += durations[i];
        thresholds.push(cumDur / totalDur);
      }

      // Assign whole sentences to scenes based on word-count proportion
      const totalWords = sentences.reduce((sum, s) => sum + s.split(/\s+/).length, 0);
      const segments: string[] = new Array(scenesArr.length).fill("");
      let sceneIdx = 0;
      let wordsAssigned = 0;

      for (const sentence of sentences) {
        const sentenceWords = sentence.split(/\s+/).length;
        // Move to next scene if we've passed the threshold (but never skip the last scene)
        while (sceneIdx < scenesArr.length - 1 && (wordsAssigned / totalWords) >= thresholds[sceneIdx]) {
          sceneIdx++;
        }
        segments[sceneIdx] = segments[sceneIdx] ? segments[sceneIdx] + " " + sentence : sentence;
        wordsAssigned += sentenceWords;
      }

      return segments;
    };

    const narrationSegments = distributeNarration(fullNarration, keyScenes, videoLength);

    // Build a fixed voice identity string used in EVERY scene prompt
    const voiceIdentity = buildVoiceIdentity(presenterGender, ageRange, language, dialect);

    /* ── Build all scene configs upfront ────────────────────────── */

    const sceneConfigs: Array<{
      prompt: string;
      timestamp: string;
      visual: string;
      textOverlay: string;
      narration: string;
      durationMs: number;
    }> = [];

    for (let i = 0; i < keyScenes.length; i++) {
      const scene = keyScenes[i];
      const nextScene = keyScenes[i + 1];
      const startSec = parseTsToSeconds(scene.timestamp);
      const endSec = nextScene ? parseTsToSeconds(nextScene.timestamp) : videoLength;
      const durationMs = Math.max((endSec - startSec) * 1000, 2000);

      const continuityNote = i > 0
        ? `CRITICAL CONTINUITY: This is a DIRECT CONTINUATION of the previous scene. The presenter is the EXACT SAME person with the EXACT SAME appearance, clothing, hair, and setting. The camera angle and lighting remain consistent. This should feel like ONE CONTINUOUS TAKE, not a separate clip. The transition should be invisible — maintain the same energy, posture flow, and environment. Do NOT change anything about the person or setting.`
        : `This is the OPENING of the video. Establish the presenter and setting clearly.`;

      const prompt = buildVideoPrompt({
        scene, sceneIndex: i, totalScenes: keyScenes.length,
        videoType, productName, productDescription, price, currency,
        presenterGender, ageRange, language, dialectNote, primaryColor,
        aspectRatio: veoAspectRatio, targetCountry,
        sceneNarration: narrationSegments[i] || "",
        productInteraction,
        voiceIdentity,
      } as any) + ` ${continuityNote}`;

      sceneConfigs.push({
        prompt,
        timestamp: scene.timestamp,
        visual: scene.visual || "",
        textOverlay: cleanNarrationText(scene.textOverlay || ""),
        narration: cleanNarrationText(scene.narration || ""),
        durationMs,
      });
    }

    /* ── Save pipeline config to project and fire scene 0 ────── */

    const pipelineConfig = {
      totalScenes: sceneConfigs.length,
      sceneConfigs,
      aspectRatio: veoAspectRatio,
      referenceImageUrl: referenceImageUrl || null,
      voiceoverUrl: voiceoverUrl || null,
      voiceoverDurationSeconds,
      completedScenes: 0,
    };

    // Save pipeline + initial empty generated_images placeholders
    await sb.from("projects").update({
      text_content: {
        intake_inputs: {
          dialect, videoType, videoSize, videoLength, presenterGender, ageRange,
          selectedScript: { ...script, narration: fullNarration },
          timeline: sceneConfigs.map((s) => ({
            timestamp: s.timestamp, visual: s.visual,
            textOverlay: s.textOverlay || "", narration: s.narration || "",
            transition: "crossfade",
          })),
        },
        pipeline: pipelineConfig,
        voiceoverDurationSeconds,
      },
      generated_images: sceneConfigs.map((sc, i) => ({
        url: referenceImageUrl || "",
        videoUrl: null,
        type: "video_scene",
        sceneIndex: i,
        timestamp: sc.timestamp,
        visual: sc.visual,
        textOverlay: sc.textOverlay || "",
        narration: sc.narration || "",
        transition: "crossfade",
        durationMs: sc.durationMs,
        ...(i === 0 && voiceoverUrl ? { voiceoverUrl } : {}),
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // Log setup costs (ref image + voiceover)
    const setupCosts: any[] = [
      { project_id: projectId, model: "google/gemini-3.1-flash-image-preview", call_type: "video_reference_image", block_index: 0 },
    ];
    if (voiceoverUrl) {
      setupCosts.push({ project_id: projectId, model: "elevenlabs/multilingual_v2", call_type: "video_voiceover", block_index: 0 });
    }
    await sb.from("generation_costs").insert(setupCosts);

    // Fire scene 0 (fire-and-forget — the Veo function will chain to subsequent scenes)
    const scene0Body = {
      projectId,
      sceneIndex: 0,
      prompt: sceneConfigs[0].prompt,
      aspectRatio: veoAspectRatio,
      durationSeconds: 10,
      imageUrl: referenceImageUrl || undefined,
      // Pipeline params for chaining
      pipeline: true,
      totalScenes: sceneConfigs.length,
    };

    console.log(`Pipeline: firing scene 0/${sceneConfigs.length} (fire-and-forget)`);

    fetch(veoFunctionUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${supabaseServiceKey}`,
      },
      body: JSON.stringify(scene0Body),
    }).catch(err => console.warn("Scene 0 fire-and-forget error (expected for long polls):", err));

    console.log(`Video ad orchestrator done in <150s. ${sceneConfigs.length} scenes queued.`);

    return new Response(JSON.stringify({
      success: true,
      pipelineStarted: true,
      totalScenes: sceneConfigs.length,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("generate-video-ad error:", err);
    // Try to mark project as failed and refund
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
            p_user_id: proj.data.user_id, p_amount: 12,
            p_type: "refund", p_description: "Video ad generation failed — refund",
          });
        }
        await sb.from("projects").update({ status: "failed" }).eq("id", projectId);
        await sb.from("generation_failures").insert({
          project_id: projectId,
          user_id: proj.data?.user_id || "",
          error_summary: `Orchestrator error: ${err.message}`,
        });
      }
    } catch (cleanupErr) {
      console.error("Cleanup after orchestrator error failed:", cleanupErr);
    }
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
