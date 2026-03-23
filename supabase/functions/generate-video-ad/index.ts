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
  "Moroccan Darija":   { male: "PmGnwGtnBs40iau7JfoF", female: "OfGMGmhShO8iL9jCkXy8" }, // Jawad (native Darija), Ghizlane (native Darija)
  "Egyptian Arabic":   { male: "JBFqnCBsd6RMkjVDRZzb", female: "EXAVITQu4vr4xnSDxMaL" },
  "Saudi Arabic":      { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Levantine Arabic":  { male: "onwK4e9ZLuTAKqWW03F9", female: "EXAVITQu4vr4xnSDxMaL" },
  "Gulf Arabic":       { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Tunisian Arabic":   { male: "onwK4e9ZLuTAKqWW03F9", female: "XrExE9yKIg1WjnnlVkGX" },
  "Algerian Arabic":   { male: "jpofSqItAIlT4TLP5CrK", female: "OfGMGmhShO8iL9jCkXy8" },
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
  if (dialect || language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija")) return "ar";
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

function pickSpeed(ageRange: string): number {
  if (ageRange?.startsWith("18")) return 1.05;
  if (ageRange?.startsWith("45")) return 0.95;
  return 1.0;
}

function cleanNarrationText(text: string): string {
  if (!text) return "";
  return text.replace(/[•#*_~`]/g, " ").replace(/\[.*?\]/g, "").replace(/[\u{1F600}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeArabicForTTS(text: string, arabic: boolean): string {
  if (!arabic || !text) return text;
  return text.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "").replace(/ـ/g, "").replace(/\s+/g, " ").trim();
}

function stripForeignText(text: string, arabic: boolean, brandName?: string): string {
  if (!arabic || !text) return text;
  const brandPattern = brandName ? brandName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
  const parts = text.split(new RegExp(`(${brandPattern || '\\x00'})`, 'gi'));
  return parts.map(part => {
    if (brandName && part.toLowerCase() === brandName.toLowerCase()) return part;
    return part.replace(/[A-Za-z]+/g, '').replace(/\s+/g, ' ');
  }).join('').replace(/\s+/g, ' ').trim();
}

function estimateWordBudget(videoLength: number, arabic: boolean): number {
  // Budget should fill ~85% of the video duration at 1.2x playback speed
  const effectiveSeconds = videoLength / 1.2;
  const wordsPerSec = arabic ? 2.2 : 2.5;
  const raw = Math.floor(effectiveSeconds * wordsPerSec * 0.85);
  if (videoLength <= 15) return Math.min(raw, arabic ? 28 : 32);
  if (videoLength <= 30) return Math.min(raw, arabic ? 50 : 58);
  return Math.min(raw, arabic ? 95 : 110);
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

function sanitizePrompt(text: string): string {
  return text.replace(/\b(steal|theft|thief|pickpocket|rob|attack|violence|weapon|knife|gun|blood|kill|murder|assault|fight|danger|crime|criminal|hurt|pain|scream|explode|bomb|drug|naked|nude)\b/gi, "").replace(/\s+/g, " ").trim();
}

async function generateFullVoiceover(apiKey: string, text: string, voiceId: string, speed: number, languageCode?: string): Promise<{ audioBuffer: ArrayBuffer; durationSeconds: number } | null> {
  try {
    const ttsBody: Record<string, any> = {
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.30, similarity_boost: 0.80, style: 0.55, use_speaker_boost: true, speed },
    };
    if (languageCode) ttsBody.language_code = languageCode;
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

function buildVideoPrompt(args: any): string {
  const { productName, price, brandColor, sceneVisual, presenterGender, ageRange, videoType, aspectRatio, language, dialect, targetCountry, productInteraction, isSingleScene } = args;
  const appearance = getPresenterAppearance(language, dialect, targetCountry);
  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";

  // Compact orientation
  const orient = aspectRatio === "9:16" ? "VERTICAL 9:16 portrait" : aspectRatio === "16:9" ? "HORIZONTAL 16:9 landscape" : "4:3 portrait";
  const continuity = isSingleScene ? "ONE CONTINUOUS SHOT, no cuts." : "Same presenter, outfit, environment, lighting across scenes.";

  // UGC-specific style instructions
  const ugcStyle = videoType?.toLowerCase().includes("ugc")
    ? "Shot on a real smartphone camera by the presenter herself, selfie-style close-up POV with slightly shaky handheld feel. Raw unpolished look like a real TikTok or Instagram Reel filmed at home. Natural ambient window lighting, NO studio lighting, NO professional camera movement."
    : "Cinematic smartphone-quality video, natural lighting, authentic home setting.";

  const parts = [
    `${orient} video. ${continuity}`,
    `Real ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}, wearing ${appearance.clothing}.`,
    `She is casually talking to camera and presenting "${productName}" (${price}).`,
    `Action: ${productInteraction}.`,
    `Scene: ${sceneVisual}.`,
    `Setting: ${appearance.setting}.`,
    ugcStyle,
    `Brand accent: ${brandColor || "#7C3AED"}.`,
    `NO text overlays. NO subtitles. NO extra people. NO scene transitions.`,
  ];

  return parts.filter(Boolean).join(" ");
}
async function generatePresenterStartFrame(
  sb: any, projectId: string, gender: string, ageRange: string,
  language: string, dialect?: string, targetCountry?: string,
  productName?: string, productDescription?: string, aspectRatio?: string,
): Promise<string | null> {
  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) { console.warn("No LOVABLE_API_KEY for presenter image"); return null; }

    const appearance = getPresenterAppearance(language, dialect, targetCountry);
    const genderLabel = gender?.toLowerCase() === "female" ? "woman" : "man";
    const arDimensions = aspectRatio === "16:9" ? "landscape 16:9" : aspectRatio === "1:1" ? "square 1:1" : "vertical 9:16 portrait";

    const prompt = `Generate a photorealistic image of a real ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}, wearing ${appearance.clothing}. She is looking directly at the camera with a warm, friendly smile, about to start talking. She is in ${appearance.setting}. The framing is a selfie-style close-up like a TikTok/Instagram video thumbnail. Natural ambient lighting, warm tones. ${arDimensions} aspect ratio. NO text, NO watermarks, NO logos, NO product in frame — JUST the presenter looking at the camera ready to speak. Photorealistic, high quality, shot on smartphone.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3.1-flash-image-preview",
        messages: [{ role: "user", content: prompt }],
        modalities: ["image", "text"],
      }),
    });

    if (!response.ok) {
      console.error(`Presenter image generation failed [${response.status}]:`, await response.text());
      return null;
    }

    const data = await response.json();
    const imageDataUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    if (!imageDataUrl || !imageDataUrl.startsWith("data:image")) {
      console.error("No image in AI response");
      return null;
    }

    // Extract base64 and upload to storage
    const base64Data = imageDataUrl.split(",")[1];
    const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
    const storagePath = `video-ads/${projectId}/presenter-start-frame.png`;
    await sb.storage.from("landing-images").upload(storagePath, imageBytes, {
      contentType: "image/png",
      upsert: true,
    });
    const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);

    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: "google/gemini-3.1-flash-image-preview",
      call_type: "presenter_start_frame",
      block_index: 0,
    });

    return urlData.publicUrl;
  } catch (err) {
    console.error("Presenter image generation error:", err);
    return null;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const { projectId, productName, description, price, brandColor, language, targetCountry, dialect, videoType, videoSize, videoLength, presenterGender, ageRange, script, timeline } = body;

    const elevenKey = Deno.env.get("ELEVENLABS_API_KEY");
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const arabic = isArabicLanguage(language, dialect);
    let fullNarration = cleanNarrationText(script?.narration || "");
    fullNarration = arabic ? normalizeArabicForTTS(fullNarration, true) : fullNarration;
    fullNarration = stripForeignText(fullNarration, arabic, productName);
    const wordBudget = estimateWordBudget(videoLength || 15, arabic);
    fullNarration = trimNarrationToBudget(fullNarration, wordBudget);

    const voiceId = pickVoice(presenterGender || "female", ageRange || "25-35", language, dialect, targetCountry);
    const languageCode = getLanguageCode(language, dialect);
    const speed = pickSpeed(ageRange || "25-35");

    let referenceImageUrl: string | null = null;
    const { data: existingProject } = await sb.from("projects").select("image_url").eq("id", projectId).single();
    referenceImageUrl = existingProject?.image_url || null;

    let voiceoverUrl: string | null = null;
    let voiceoverDurationSeconds = 0;
    // We'll generate per-scene voiceovers below after building sceneConfigs

    const veoAspectRatio = videoSize || "9:16";
    const maxScenes = videoLength <= 15 ? 1 : videoLength <= 30 ? 2 : 4;
    const isSingleSceneVideo = maxScenes === 1;
    const sceneSource = Array.isArray(timeline) ? timeline.slice(0, maxScenes) : [];
    const narrationSegments = isSingleSceneVideo
      ? [fullNarration]
      : sceneSource.length > 0
        ? sceneSource.map((scene: any) => cleanNarrationText(scene.narration || fullNarration))
        : [fullNarration];
    const sceneConfigs: any[] = [];

    for (let i = 0; i < Math.max(1, sceneSource.length || 1); i++) {
      const scene = sceneSource[i] || { timestamp: "0:00", visual: description, textOverlay: "", narration: narrationSegments[i] || fullNarration };
      const sceneNarration = isSingleSceneVideo ? fullNarration : (narrationSegments[i] || fullNarration);
      const durationMs = 15000;
      const prompt = buildVideoPrompt({
        productName,
        description,
        price,
        brandColor,
        sceneVisual: sanitizePrompt(scene.visual || description || ""),
        narration: sceneNarration,
        presenterGender,
        ageRange,
        videoType,
        aspectRatio: veoAspectRatio,
        language,
        dialect,
        targetCountry,
        productInteraction: script?.productInteraction || `The presenter naturally demonstrates ${productName} to the camera.`,
        isSingleScene: isSingleSceneVideo,
      });

      sceneConfigs.push({
        prompt,
        timestamp: scene.timestamp || `0:0${i}`,
        visual: scene.visual || "",
        textOverlay: cleanNarrationText(scene.textOverlay || ""),
        narration: sceneNarration,
        durationMs,
      });
    }

    // Generate per-scene voiceovers for lip-sync
    const sceneVoiceovers: Array<{ url: string; durationSeconds: number } | null> = [];
    if (elevenKey) {
      for (let i = 0; i < sceneConfigs.length; i++) {
        const sceneNarration = cleanNarrationText(sceneConfigs[i].narration || fullNarration);
        if (!sceneNarration) {
          sceneVoiceovers.push(null);
          continue;
        }
        const voiceover = await generateFullVoiceover(elevenKey, sceneNarration, voiceId, speed, languageCode);
        if (voiceover) {
          const voiceoverPath = `video-ads/${projectId}/voiceover-scene-${i}.mp3`;
          await sb.storage.from("landing-images").upload(voiceoverPath, new Uint8Array(voiceover.audioBuffer), {
            contentType: "audio/mpeg",
            upsert: true,
          });
          const { data: voUrl } = sb.storage.from("landing-images").getPublicUrl(voiceoverPath);
          sceneVoiceovers.push({ url: voUrl.publicUrl, durationSeconds: voiceover.durationSeconds });
          voiceoverDurationSeconds += voiceover.durationSeconds;
          console.log(`Scene ${i} voiceover: ${voUrl.publicUrl} (${voiceover.durationSeconds.toFixed(1)}s)`);
        } else {
          sceneVoiceovers.push(null);
        }
      }
    }

    // Also store a combined voiceover URL (scene 0's for single-scene, or first one for player fallback)
    voiceoverUrl = sceneVoiceovers[0]?.url || null;

    // For UGC/review videos, generate an AI presenter start frame instead of using product image
    // This enables Kling image-to-video (supports 15s) instead of text-to-video (max 10s)
    const isUgcStyle = (videoType || "").toLowerCase().includes("ugc") || (videoType || "").toLowerCase().includes("review");
    let pipelineReferenceImage: string | null = isUgcStyle ? null : (referenceImageUrl || null);

    if (isUgcStyle) {
      console.log("UGC style: generating AI presenter start frame for image-to-video (15s)");
      const presenterImage = await generatePresenterStartFrame(
        sb, projectId, presenterGender || "female", ageRange || "25-35",
        language, dialect, targetCountry, productName, description, veoAspectRatio
      );
      if (presenterImage) {
        pipelineReferenceImage = presenterImage;
        console.log(`Presenter start frame generated: ${presenterImage}`);
      } else {
        console.warn("Failed to generate presenter image, falling back to text-to-video (10s max)");
      }
    }

    const pipelineConfig = {
      totalScenes: sceneConfigs.length,
      sceneConfigs,
      aspectRatio: veoAspectRatio,
      referenceImageUrl: pipelineReferenceImage,
      voiceoverUrl: voiceoverUrl || null,
      sceneVoiceovers: sceneVoiceovers.map(v => v ? { url: v.url, durationSeconds: v.durationSeconds } : null),
      voiceoverDurationSeconds,
      completedScenes: 0,
    };

    await sb.from("projects").update({
      text_content: {
        intake_inputs: {
          dialect, videoType, videoSize, videoLength, presenterGender, ageRange,
          selectedScript: { ...script, narration: fullNarration },
          timeline: sceneConfigs.map((s) => ({ timestamp: s.timestamp, visual: s.visual, textOverlay: s.textOverlay || "", narration: s.narration || "", transition: "crossfade" })),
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
        voiceoverUrl: sceneVoiceovers[i]?.url || voiceoverUrl || null,
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    await sb.from("generation_costs").insert([{ project_id: projectId, model: "google/gemini-3.1-flash-image-preview", call_type: "video_reference_image", block_index: 0 }]);

    const veoFunctionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
    const scene0Body = {
      projectId,
      sceneIndex: 0,
      prompt: sceneConfigs[0].prompt,
      aspectRatio: veoAspectRatio,
      durationSeconds: 15,
      imageUrl: pipelineReferenceImage || undefined,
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

    console.log(`Video ad orchestrator done in <150s. ${sceneConfigs.length} scenes queued.`);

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
