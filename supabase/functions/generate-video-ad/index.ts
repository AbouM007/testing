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
    const voiceId = DIALECT_VOICES[dialect][g];
    console.log(`Dialect voice selected: ${dialect} → ${g} → ${voiceId}`);
    return voiceId;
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

async function generateBible(
  LOVABLE_API_KEY: string,
  params: {
    videoLength: number; videoType: string; productName: string;
    productDescription: string; price: string; currency: string;
    targetCountry: string; language: string; dialectNote: string;
    primaryColor: string; presenterGender: string; ageRange: string;
    productImgRef: string | null;
  }
): Promise<string> {
  const biblePrompt = `You are a professional video ad production designer. Create a detailed visual bible for a ${params.videoLength}-second ${params.videoType} video ad.

PRODUCT: "${params.productName}" — ${params.productDescription}
PRICE: ${params.price} ${params.currency}
TARGET MARKET: ${params.targetCountry}
LANGUAGE: ${params.language}${params.dialectNote}
BRAND COLOR: ${params.primaryColor}
PRESENTER: ${params.presenterGender}, age ${params.ageRange}
VIDEO STYLE: ${params.videoType === "ugc" ? "casual phone-filmed UGC" : params.videoType === "review" ? "product review" : params.videoType === "unboxing" ? "unboxing reveal" : "polished promotional"}

Create a DETAILED and SPECIFIC visual bible:`;

  const messages: any[] = [];
  if (params.productImgRef) {
    messages.push({
      role: "user",
      content: [
        { type: "text", text: biblePrompt },
        { type: "image_url", image_url: { url: params.productImgRef } },
      ],
    });
  } else {
    messages.push({ role: "user", content: biblePrompt });
  }

  const bibleResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      messages: [
        {
          role: "system",
          content: `You are a production designer. Return a visual bible with these sections:
CHARACTER: Detailed physical description.
WARDROBE: Exact clothing.
SETTING: Filming location.
COLOR PALETTE: Colors used.
LIGHTING: Lighting setup.
CAMERA STYLE: Camera angle/movement.
PRODUCT PLACEMENT: How product appears.
MOOD BOARD: Overall visual tone.`,
        },
        ...messages,
      ],
      tools: [{
        type: "function",
        function: {
          name: "return_bible",
          description: "Return the visual bible",
          parameters: {
            type: "object",
            properties: {
              character: { type: "string" }, wardrobe: { type: "string" },
              setting: { type: "string" }, colorPalette: { type: "string" },
              lighting: { type: "string" }, cameraStyle: { type: "string" },
              productPlacement: { type: "string" }, moodBoard: { type: "string" },
            },
            required: ["character", "wardrobe", "setting", "colorPalette", "lighting", "cameraStyle", "productPlacement", "moodBoard"],
            additionalProperties: false,
          },
        },
      }],
      tool_choice: { type: "function", function: { name: "return_bible" } },
    }),
  });

  if (!bibleResp.ok) return "";
  const bibleData = await bibleResp.json();
  const toolCall = bibleData.choices?.[0]?.message?.tool_calls?.[0];
  if (!toolCall) return "";

  const b = JSON.parse(toolCall.function.arguments);
  return `
=== VISUAL CONTINUITY BIBLE ===
CHARACTER: ${b.character}
WARDROBE: ${b.wardrobe}
SETTING: ${b.setting}
COLOR PALETTE: ${b.colorPalette}
LIGHTING: ${b.lighting}
CAMERA: ${b.cameraStyle}
PRODUCT: ${b.productPlacement}
MOOD: ${b.moodBoard}
=== END BIBLE ===`;
}

async function generateSceneImage(
  LOVABLE_API_KEY: string,
  scene: any, i: number, totalScenes: number,
  characterBible: string, videoType: string,
  productName: string, productDescription: string,
  price: string, currency: string, language: string,
  dialectNote: string, productImgRef: string | null,
): Promise<string | null> {
  const scenePrompt = `Create a photorealistic frame for a ${videoType} video ad. Scene ${i + 1} of ${totalScenes}.

${characterBible}

TIMESTAMP: ${scene.timestamp}
VISUAL: ${scene.visual}
${scene.textOverlay ? `TEXT ON SCREEN: "${scene.textOverlay}" (in ${language}${dialectNote})` : ""}
${scene.narration ? `CONTEXT (do NOT render as text): "${scene.narration}"` : ""}

PRODUCT: "${productName}" — ${productDescription}, ${price} ${currency}

CRITICAL RULES:
- Same presenter, setting, lighting in every frame. Photorealistic.
- DO NOT include phone mockups, device screens, or browser frames in the image.
- DO NOT show any UI elements, app interfaces, or digital screen overlays.
- Show REAL physical scenes with REAL people and REAL products only.
- ${videoType === "ugc" ? "Casual, authentic setting — filmed from phone perspective but NO phone visible in frame" : videoType === "review" ? "Desk review setup — product on table, presenter visible" : videoType === "unboxing" ? "Hands visible, box/package, real physical unboxing moment" : "Studio-quality, professional product photography with presenter"}`;

  const messages: any[] = [];
  if (productImgRef && i === 0) {
    messages.push({
      role: "user",
      content: [
        { type: "text", text: scenePrompt },
        { type: "image_url", image_url: { url: productImgRef } },
      ],
    });
  } else {
    messages.push({ role: "user", content: scenePrompt });
  }

  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-3.1-flash-image-preview",
      messages,
      modalities: ["image", "text"],
    }),
  });

  if (!resp.ok) return null;
  const data = await resp.json();
  const img = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!img) return null;
  return img.replace(/^data:image\/\w+;base64,/, "");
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
    const starts = alignment?.character_start_times_seconds as number[] | undefined;
    const ends = alignment?.character_end_times_seconds as number[] | undefined;
    const durationSeconds = Array.isArray(ends) && ends.length > 0
      ? Number(ends[ends.length - 1])
      : Array.isArray(starts) && starts.length > 0
        ? Number(starts[starts.length - 1])
        : 0;

    return {
      audioBuffer: audioBytes.buffer,
      durationSeconds,
    };
  } catch (err) {
    console.error("ElevenLabs TTS error:", err);
    return null;
  }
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

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const ELEVENLABS_API_KEY = Deno.env.get("ELEVENLABS_API_KEY");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const primaryColor = Array.isArray(brandColor) ? brandColor[0] : (brandColor || "#7C3AED");
    const dialectNote = dialect ? ` (${dialect})` : "";
    const productImgRef = productImageUrl || productImageBase64;
    const arabic = isArabicLanguage(language, dialect);

    console.log("Generating visual bible...");
    let characterBible = "";
    try {
      characterBible = await generateBible(LOVABLE_API_KEY, {
        videoLength, videoType, productName, productDescription,
        price, currency, targetCountry, language, dialectNote,
        primaryColor, presenterGender, ageRange, productImgRef,
      });
      if (characterBible) console.log("Bible generated successfully");
    } catch (err) {
      console.warn("Bible generation failed:", err);
    }

    const voiceId = pickVoice(presenterGender, ageRange, language, dialect);
    let speed = pickSpeed(ageRange);

    let fullNarration = cleanNarrationText(script?.narration || "", arabic, productName);
    const wordBudget = estimateWordBudget(videoLength, arabic);
    fullNarration = trimNarrationToBudget(fullNarration, wordBudget);

    if (arabic && fullNarration) {
      const arabicCharCount = (fullNarration.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || []).length;
      const totalChars = fullNarration.replace(/\s/g, "").length;
      const arabicRatio = totalChars > 0 ? arabicCharCount / totalChars : 0;
      console.log(`Narration Arabic ratio: ${(arabicRatio * 100).toFixed(1)}% (${arabicCharCount}/${totalChars} chars)`);
      if (arabicRatio < 0.75) {
        console.warn("WARNING: Narration still contains too much non-Arabic text for Arabic dialect voiceover.");
      }
    }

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
        console.log(`Full voiceover generated (${audioBytes.length} bytes, ${voiceoverDurationSeconds.toFixed(2)}s)`);
      }
    }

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

    interface SceneResult {
      url: string;
      videoUrl?: string;
      timestamp: string;
      visual: string;
      textOverlay?: string;
      narration?: string;
      transition?: string;
      durationMs: number;
    }

    const sceneImages: SceneResult[] = [];

    for (let i = 0; i < keyScenes.length; i++) {
      const scene = keyScenes[i];
      const nextScene = keyScenes[i + 1];
      const startSec = parseTsToSeconds(scene.timestamp);
      const endSec = nextScene ? parseTsToSeconds(nextScene.timestamp) : videoLength;
      const durationMs = Math.max((endSec - startSec) * 1000, 2000);

      console.log(`Generating scene ${i + 1}/${keyScenes.length}...`);

      const imgBase64 = await generateSceneImage(
        LOVABLE_API_KEY, scene, i, keyScenes.length,
        characterBible, videoType, productName, productDescription,
        price, currency, language, dialectNote, productImgRef,
      );

      if (!imgBase64) {
        console.error(`Scene ${i} failed, skipping`);
        continue;
      }

      const imageBytes = Uint8Array.from(atob(imgBase64), (c) => c.charCodeAt(0));
      const imgPath = `video-ads/${projectId}/scene-${i}.png`;
      await sb.storage.from("landing-images").upload(imgPath, imageBytes, {
        contentType: "image/png", upsert: true,
      });
      const { data: imgUrlData } = sb.storage.from("landing-images").getPublicUrl(imgPath);

      sceneImages.push({
        url: imgUrlData.publicUrl,
        timestamp: scene.timestamp,
        visual: scene.visual,
        textOverlay: cleanNarrationText(scene.textOverlay || "", arabic, productName),
        narration: cleanNarrationText(scene.narration || "", arabic, productName),
        transition: scene.transition || "crossfade",
        durationMs,
      });

      if (i < keyScenes.length - 1) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }

    if (sceneImages.length === 0) {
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
        error_summary: "No scene images generated",
      });
      return new Response(JSON.stringify({ error: "Failed to generate video scenes" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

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
          timeline: sceneImages.map((scene) => ({
            timestamp: scene.timestamp,
            visual: scene.visual,
            textOverlay: scene.textOverlay || "",
            narration: scene.narration || "",
            transition: scene.transition || "crossfade",
          })),
        },
        voiceoverDurationSeconds,
      },
      generated_images: sceneImages.map((scene, idx) => ({
        url: scene.url,
        type: "video_scene",
        sceneIndex: idx,
        timestamp: scene.timestamp,
        visual: scene.visual,
        textOverlay: scene.textOverlay || "",
        narration: scene.narration || "",
        transition: scene.transition || "crossfade",
        durationMs: scene.durationMs,
        ...(scene.videoUrl ? { videoUrl: scene.videoUrl } : {}),
        ...(idx === 0 && voiceoverUrl ? { voiceoverUrl } : {}),
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    const costInserts = sceneImages.map((_, i) => ({
      project_id: projectId,
      model: "google/gemini-3.1-flash-image-preview",
      call_type: "video_scene",
      block_index: i,
    }));
    costInserts.push({
      project_id: projectId,
      model: "google/gemini-3-flash-preview",
      call_type: "video_bible",
      block_index: 0,
    });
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

    console.log(`Video ad done: ${sceneImages.length} scenes, voiceover: ${voiceoverUrl ? "yes" : "no"}`);

    return new Response(JSON.stringify({ success: true, scenes: sceneImages.map(s => s.url), voiceoverDurationSeconds }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-ad error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});