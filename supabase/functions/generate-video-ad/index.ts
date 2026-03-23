import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const DIALECT_VOICES: Record<string, { male: string; female: string }> = {
  "Moroccan Darija":   { male: "onwK4e9ZLuTAKqWW03F9", female: "OfGMGmhShO8iL9jCkXy8" },
  "Egyptian Arabic":   { male: "JBFqnCBsd6RMkjVDRZzb", female: "EXAVITQu4vr4xnSDxMaL" },
  "Saudi Arabic":      { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Levantine Arabic":  { male: "onwK4e9ZLuTAKqWW03F9", female: "EXAVITQu4vr4xnSDxMaL" },
  "Gulf Arabic":       { male: "nPczCjzI2devNBz1zQrb", female: "FGY2WhTYpPnrIDTdsKH5" },
  "Tunisian Arabic":   { male: "onwK4e9ZLuTAKqWW03F9", female: "XrExE9yKIg1WjnnlVkGX" },
  "Algerian Arabic":   { male: "onwK4e9ZLuTAKqWW03F9", female: "OfGMGmhShO8iL9jCkXy8" },
};

const DEFAULT_VOICES = {
  male: {
    young:   "TX3LPaxmHKxFdv7VOQHJ",
    mid:     "onwK4e9ZLuTAKqWW03F9",
    mature:  "JBFqnCBsd6RMkjVDRZzb",
  },
  female: {
    young:   "pFZP5JQG7iQjIQuC4Bku",
    mid:     "EXAVITQu4vr4xnSDxMaL",
    mature:  "FGY2WhTYpPnrIDTdsKH5",
  },
};

function isArabicLanguage(language?: string, dialect?: string): boolean {
  return Boolean(dialect) || language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija") || false;
}

function pickVoice(gender: string, ageRange: string, language?: string, dialect?: string): string {
  if (dialect && DIALECT_VOICES[dialect]) {
    const g = gender?.toLowerCase() === "female" ? "female" : "male";
    return DIALECT_VOICES[dialect][g];
  }
  if (language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija")) {
    const g = gender?.toLowerCase() === "female" ? "female" : "male";
    return DIALECT_VOICES["Egyptian Arabic"][g];
  }
  const g = gender?.toLowerCase() === "female" ? "female" : "male";
  const bucket = ageRange?.startsWith("18") ? "young"
    : ageRange?.startsWith("25") ? "mid"
    : ageRange?.startsWith("35") ? "mid"
    : "mature";
  return DEFAULT_VOICES[g][bucket];
}

function pickSpeed(ageRange: string): number {
  if (ageRange?.startsWith("18")) return 1.05;
  if (ageRange?.startsWith("45")) return 0.95;
  return 1.0;
}

function cleanNarrationText(text: string, arabic: boolean, productName?: string): string {
  if (!text) return "";
  let cleaned = text
    .replace(/[•#*_~`]/g, " ")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (arabic) {
    const escapedProductName = productName ? productName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "";
    const placeholder = "__PRODUCT_NAME__";
    if (escapedProductName) {
      cleaned = cleaned.replace(new RegExp(escapedProductName, "gi"), placeholder);
    }
    cleaned = cleaned.replace(/[A-Za-z]+/g, " ").replace(/\s+/g, " ").trim();
    if (escapedProductName) {
      cleaned = cleaned.replace(new RegExp(placeholder, "g"), productName || "");
    }
    cleaned = cleaned
      .replace(/\s+([،.?!:؛])/g, "$1")
      .replace(/([،؛])(?=\S)/g, "$1 ");
  }

  return cleaned.trim();
}

function estimateWordBudget(videoLength: number, arabic: boolean): number {
  if (videoLength <= 15) return arabic ? 28 : 30;
  if (videoLength <= 30) return arabic ? 55 : 60;
  return arabic ? 110 : 120;
}

function trimNarrationToBudget(text: string, budget: number): string {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= budget) return text;
  const trimmed = words.slice(0, budget).join(" ").trim();
  return trimmed.replace(/[،,:؛\-\s]+$/g, "").concat("...");
}

/** Strip violent/unsafe words from prompts to avoid Veo safety filters */
function sanitizePrompt(text: string): string {
  return text
    .replace(/\b(steal|theft|thief|pickpocket|rob|attack|violence|weapon|knife|gun|blood|kill|murder|assault|fight|danger|crime|criminal|hurt|pain|scream|explode|bomb|drug|naked|nude)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function generateFullVoiceover(
  elevenlabsApiKey: string,
  fullNarration: string,
  voiceId: string,
  speed: number,
): Promise<{ audioBuffer: ArrayBuffer; durationSeconds: number } | null> {
  try {
    console.log(`Generating voiceover: ${fullNarration.length} chars, voice=${voiceId}, speed=${speed}`);
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": elevenlabsApiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: fullNarration,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.25,
            use_speaker_boost: true,
            speed,
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error(`ElevenLabs TTS failed [${response.status}]: ${errText}`);
      return null;
    }

    const payload = await response.json();
    const audioBase64 = payload.audio_base64 as string | undefined;
    const alignment = payload.normalized_alignment || payload.alignment;
    if (!audioBase64) return null;

    const audioBytes = Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0));
    const ends = alignment?.character_end_times_seconds as number[] | undefined;
    const starts = alignment?.character_start_times_seconds as number[] | undefined;
    const durationSeconds = Array.isArray(ends) && ends.length > 0
      ? Number(ends[ends.length - 1])
      : Array.isArray(starts) && starts.length > 0
        ? Number(starts[starts.length - 1])
        : 0;

    return { audioBuffer: audioBytes.buffer, durationSeconds };
  } catch (err) {
    console.error("ElevenLabs TTS error:", err);
    return null;
  }
}

/** Build a rich Veo prompt for a single scene */
function buildVeoPrompt(params: {
  scene: any;
  sceneIndex: number;
  totalScenes: number;
  videoType: string;
  productName: string;
  productDescription: string;
  price: string;
  currency: string;
  presenterGender: string;
  ageRange: string;
  language: string;
  dialectNote: string;
  primaryColor: string;
}): string {
  const {
    scene, sceneIndex, totalScenes, videoType,
    productName, productDescription, price, currency,
    presenterGender, ageRange, language, dialectNote, primaryColor,
  } = params;

  const styleMap: Record<string, string> = {
    ugc: "casual user-generated content style, filmed from phone perspective, authentic and relatable",
    review: "product review style, presenter at desk showing and discussing the product",
    unboxing: "unboxing style, hands visible opening a package, revealing the product with excitement",
    promotional: "professional promotional video, studio-quality lighting, polished and premium feel",
  };
  const style = styleMap[videoType] || styleMap.promotional;

  const presenterDesc = `${presenterGender === "female" ? "A woman" : "A man"} in her/his ${ageRange || "25-34"} age range`;

  const cleanVisual = sanitizePrompt(scene.visual || "product showcase");

  const prompt = [
    `Scene ${sceneIndex + 1} of ${totalScenes} for a ${videoType} video ad.`,
    `${presenterDesc} presents "${productName}" (${productDescription}, ${price} ${currency}).`,
    `Visual: ${cleanVisual}.`,
    scene.textOverlay ? `The scene should convey: "${sanitizePrompt(scene.textOverlay)}".` : "",
    `Style: ${style}.`,
    `Brand color accent: ${primaryColor}. Language context: ${language}${dialectNote}.`,
    `Cinematic smooth camera motion. Photorealistic. The presenter should be expressive and natural, showing genuine enthusiasm.`,
    `Do NOT show any phone screens, device mockups, browser frames, or UI elements. Only real physical scenes with real people and real products.`,
  ].filter(Boolean).join(" ");

  return prompt;
}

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

    const ELEVENLABS_API_KEY = Deno.env.get("ELEVENLABS_API_KEY");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const primaryColor = Array.isArray(brandColor) ? brandColor[0] : (brandColor || "#7C3AED");
    const dialectNote = dialect ? ` (${dialect})` : "";
    const arabic = isArabicLanguage(language, dialect);

    const voiceId = pickVoice(presenterGender, ageRange, language, dialect);
    let speed = pickSpeed(ageRange);

    let fullNarration = cleanNarrationText(script?.narration || "", arabic, productName);
    const wordBudget = estimateWordBudget(videoLength, arabic);
    fullNarration = trimNarrationToBudget(fullNarration, wordBudget);

    if (arabic && fullNarration) {
      const arabicCharCount = (fullNarration.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || []).length;
      const totalChars = fullNarration.replace(/\s/g, "").length;
      const arabicRatio = totalChars > 0 ? arabicCharCount / totalChars : 0;
      console.log(`Narration Arabic ratio: ${(arabicRatio * 100).toFixed(1)}%`);
    }

    // === VOICEOVER GENERATION ===
    let voiceoverUrl: string | null = null;
    let voiceoverDurationSeconds = 0;
    if (ELEVENLABS_API_KEY && fullNarration) {
      console.log(`Generating voiceover: lang=${language}, dialect=${dialect || "none"}, voice=${voiceId}`);
      let ttsResult = await generateFullVoiceover(ELEVENLABS_API_KEY, fullNarration, voiceId, speed);

      if (ttsResult && ttsResult.durationSeconds > videoLength) {
        const shrinkRatio = Math.max(0.88, videoLength / ttsResult.durationSeconds);
        speed = Math.min(1.18, Math.max(speed, Number((1 / shrinkRatio).toFixed(2))));
        console.log(`Voiceover too long (${ttsResult.durationSeconds.toFixed(2)}s > ${videoLength}s). Retrying with speed=${speed}`);
        ttsResult = await generateFullVoiceover(ELEVENLABS_API_KEY, fullNarration, voiceId, speed);
      }

      if (ttsResult && ttsResult.durationSeconds > videoLength) {
        const tighterBudget = Math.max(8, Math.floor(wordBudget * 0.85));
        fullNarration = trimNarrationToBudget(fullNarration, tighterBudget);
        console.log(`Voiceover still too long. Retrying with shorter narration (${tighterBudget} words max).`);
        ttsResult = await generateFullVoiceover(ELEVENLABS_API_KEY, fullNarration, voiceId, speed);
      }

      if (ttsResult) {
        voiceoverDurationSeconds = ttsResult.durationSeconds;
        const audioBytes = new Uint8Array(ttsResult.audioBuffer);
        const audioPath = `video-ads/${projectId}/voiceover.mp3`;
        await sb.storage.from("landing-images").upload(audioPath, audioBytes, {
          contentType: "audio/mpeg", upsert: true,
        });
        const { data: audioUrlData } = sb.storage.from("landing-images").getPublicUrl(audioPath);
        voiceoverUrl = audioUrlData.publicUrl;
        console.log(`Voiceover generated (${audioBytes.length} bytes, ${voiceoverDurationSeconds.toFixed(2)}s)`);
      }
    }

    // === PREPARE SCENES ===
    const maxScenes = videoLength <= 15 ? 3 : videoLength <= 30 ? 5 : 8;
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

    // Map aspect ratio for Veo
    const aspectRatioMap: Record<string, string> = {
      "9:16": "9:16",
      "3:4": "9:16", // Veo supports 9:16, use closest
      "16:9": "16:9",
      "1:1": "9:16",
      "4:5": "9:16",
    };
    const veoAspectRatio = aspectRatioMap[videoSize] || "9:16";

    // === GENERATE VIDEOS WITH VEO (DIRECT TEXT-TO-VIDEO) ===
    interface SceneResult {
      videoUrl: string;
      timestamp: string;
      visual: string;
      textOverlay?: string;
      narration?: string;
      transition?: string;
      durationMs: number;
    }

    const sceneResults: SceneResult[] = [];
    const veoFunctionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;

    for (let i = 0; i < keyScenes.length; i++) {
      const scene = keyScenes[i];
      const nextScene = keyScenes[i + 1];
      const startSec = parseTsToSeconds(scene.timestamp);
      const endSec = nextScene ? parseTsToSeconds(nextScene.timestamp) : videoLength;
      const durationMs = Math.max((endSec - startSec) * 1000, 2000);
      const clipSeconds = Math.min(Math.max(Math.round(durationMs / 1000), 4), 8);

      const prompt = buildVeoPrompt({
        scene, sceneIndex: i, totalScenes: keyScenes.length,
        videoType, productName, productDescription, price, currency,
        presenterGender, ageRange, language, dialectNote, primaryColor,
      });

      console.log(`Generating video scene ${i + 1}/${keyScenes.length} via Veo...`);

      try {
        const veoResp = await fetch(veoFunctionUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${supabaseServiceKey}`,
          },
          body: JSON.stringify({
            projectId,
            sceneIndex: i,
            prompt,
            aspectRatio: veoAspectRatio,
            durationSeconds: clipSeconds,
            // No imageUrl — pure text-to-video
          }),
        });

        const veoData = await veoResp.json();

        if (!veoResp.ok || !veoData?.videoUrl) {
          console.error(`Veo scene ${i} failed:`, veoData?.error || veoResp.status);
          // Scene failed — skip but continue with remaining scenes
          continue;
        }

        console.log(`Scene ${i + 1} video generated: ${veoData.videoUrl}`);

        sceneResults.push({
          videoUrl: veoData.videoUrl,
          timestamp: scene.timestamp,
          visual: scene.visual,
          textOverlay: cleanNarrationText(scene.textOverlay || "", arabic, productName),
          narration: cleanNarrationText(scene.narration || "", arabic, productName),
          transition: scene.transition || "crossfade",
          durationMs,
        });

      } catch (err) {
        console.error(`Veo scene ${i} exception:`, err);
        continue;
      }
    }

    // === HANDLE RESULTS ===
    if (sceneResults.length === 0) {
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
        error_summary: "No video scenes generated by Veo",
      });
      return new Response(JSON.stringify({ error: "Failed to generate video scenes" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === UPDATE PROJECT ===
    await sb.from("projects").update({
      status: "ready",
      text_content: {
        intake_inputs: {
          dialect,
          videoType,
          videoSize,
          videoLength,
          presenterGender,
          ageRange,
          selectedScript: {
            ...script,
            narration: fullNarration,
          },
          timeline: sceneResults.map((scene) => ({
            timestamp: scene.timestamp,
            visual: scene.visual,
            textOverlay: scene.textOverlay || "",
            narration: scene.narration || "",
            transition: scene.transition || "crossfade",
          })),
        },
        voiceoverDurationSeconds,
      },
      generated_images: sceneResults.map((scene, idx) => ({
        url: scene.videoUrl, // Use video URL as primary URL too
        videoUrl: scene.videoUrl,
        type: "video_scene",
        sceneIndex: idx,
        timestamp: scene.timestamp,
        visual: scene.visual,
        textOverlay: scene.textOverlay || "",
        narration: scene.narration || "",
        transition: scene.transition || "crossfade",
        durationMs: scene.durationMs,
        ...(idx === 0 && voiceoverUrl ? { voiceoverUrl } : {}),
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // === COST TRACKING ===
    const costInserts = sceneResults.map((_, i) => ({
      project_id: projectId,
      model: "google/veo-3.1-generate-preview",
      call_type: "veo_video_scene",
      block_index: i,
    }));
    if (voiceoverUrl) {
      costInserts.push({
        project_id: projectId,
        model: "elevenlabs/multilingual_v2",
        call_type: "video_voiceover",
        block_index: 0,
      });
    }
    for (const c of costInserts) {
      await sb.from("generation_costs").insert(c);
    }

    console.log(`Video ad done: ${sceneResults.length} video scenes, voiceover: ${voiceoverUrl ? "yes" : "no"}`);

    return new Response(JSON.stringify({
      success: true,
      scenes: sceneResults.map(s => s.videoUrl),
      voiceoverDurationSeconds,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-ad error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
