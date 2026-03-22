import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { encode as base64Encode } from "https://deno.land/std@0.168.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Voice mapping by gender — multilingual voices that support Arabic, French, etc.
const VOICE_MAP: Record<string, { male: string; female: string }> = {
  default: { male: "onwK4e9ZLuTAKqWW03F9", female: "EXAVITQu4vr4xnSDxMaL" }, // Daniel / Sarah
};

function pickVoice(gender: string): string {
  const g = gender?.toLowerCase() === "female" ? "female" : "male";
  return VOICE_MAP.default[g];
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

Create a DETAILED and SPECIFIC visual bible that ensures every frame looks like it belongs to the same video:`;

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
          content: `You are a production designer. Return a visual bible with these EXACT sections:
CHARACTER: Detailed physical description (skin tone, hair color/style, eye color, facial features, body type, height). Be EXTREMELY specific so the same person appears in every frame.
WARDROBE: Exact clothing description (colors, fabrics, fit, accessories).
SETTING: Primary filming location description (room type, wall colors, furniture, lighting setup, floor type).
COLOR PALETTE: Exact colors used throughout (backgrounds, accents, text colors).
LIGHTING: Lighting setup (direction, warmth, intensity, shadows).
CAMERA STYLE: Camera angle, distance, movement style, lens feel.
PRODUCT PLACEMENT: How the product appears, its positioning, any props around it.
MOOD BOARD: Overall visual tone, texture, grain, filter style.`,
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
              character: { type: "string" },
              wardrobe: { type: "string" },
              setting: { type: "string" },
              colorPalette: { type: "string" },
              lighting: { type: "string" },
              cameraStyle: { type: "string" },
              productPlacement: { type: "string" },
              moodBoard: { type: "string" },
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

  const bible = JSON.parse(toolCall.function.arguments);
  return `
=== VISUAL CONTINUITY BIBLE (FOLLOW EXACTLY FOR EVERY FRAME) ===
CHARACTER: ${bible.character}
WARDROBE: ${bible.wardrobe}
SETTING: ${bible.setting}
COLOR PALETTE: ${bible.colorPalette}
LIGHTING: ${bible.lighting}
CAMERA: ${bible.cameraStyle}
PRODUCT: ${bible.productPlacement}
MOOD: ${bible.moodBoard}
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

SCENE DETAILS:
TIMESTAMP: ${scene.timestamp}
VISUAL DIRECTION: ${scene.visual}
${scene.textOverlay ? `TEXT ON SCREEN: "${scene.textOverlay}" (render clearly in ${language}${dialectNote})` : ""}
${scene.narration ? `CONTEXT (do NOT render as text): "${scene.narration}"` : ""}

PRODUCT: "${productName}" — ${productDescription}
PRICE: ${price} ${currency}

CRITICAL: Same presenter, same setting, same lighting in every frame. Photorealistic quality.
${videoType === "ugc" ? "Phone-filmed selfie style" : videoType === "review" ? "Desk review setup" : videoType === "unboxing" ? "Hands visible, box/package" : "Studio-quality, professional"}`;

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

  const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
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

  if (!aiResponse.ok) return null;

  const aiData = await aiResponse.json();
  const imgBase64 = aiData.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!imgBase64) return null;

  return imgBase64.replace(/^data:image\/\w+;base64,/, "");
}

async function generateVoiceover(
  elevenlabsApiKey: string,
  text: string,
  voiceId: string,
): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": elevenlabsApiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.3,
            use_speaker_boost: true,
          },
        }),
      }
    );

    if (!response.ok) {
      console.error(`ElevenLabs TTS failed: ${response.status}`);
      return null;
    }

    return await response.arrayBuffer();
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

    // ── STEP 1: Generate Character & Scene Bible ──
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

    // ── STEP 2: Determine voice ──
    const voiceId = pickVoice(presenterGender);

    // ── STEP 3: Generate scene images + voiceover in parallel per scene ──
    const sceneCount = Math.min(timeline?.length || 5, 8);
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
      audioUrl: string | null;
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

      console.log(`Processing scene ${i + 1}/${keyScenes.length}...`);

      // Generate image and voiceover in parallel
      const [imgBase64, audioBuffer] = await Promise.all([
        generateSceneImage(
          LOVABLE_API_KEY, scene, i, keyScenes.length,
          characterBible, videoType, productName, productDescription,
          price, currency, language, dialectNote, productImgRef,
        ),
        (ELEVENLABS_API_KEY && scene.narration)
          ? generateVoiceover(ELEVENLABS_API_KEY, scene.narration, voiceId)
          : Promise.resolve(null),
      ]);

      if (!imgBase64) {
        console.error(`Scene ${i} image generation failed, skipping`);
        continue;
      }

      // Upload image
      const imageBytes = Uint8Array.from(atob(imgBase64), (c) => c.charCodeAt(0));
      const imgPath = `video-ads/${projectId}/scene-${i}.png`;
      await sb.storage.from("landing-images").upload(imgPath, imageBytes, {
        contentType: "image/png", upsert: true,
      });
      const { data: imgUrlData } = sb.storage.from("landing-images").getPublicUrl(imgPath);

      // Upload audio if generated
      let audioUrl: string | null = null;
      if (audioBuffer) {
        const audioBytes = new Uint8Array(audioBuffer);
        const audioPath = `video-ads/${projectId}/narration-${i}.mp3`;
        await sb.storage.from("landing-images").upload(audioPath, audioBytes, {
          contentType: "audio/mpeg", upsert: true,
        });
        const { data: audioUrlData } = sb.storage.from("landing-images").getPublicUrl(audioPath);
        audioUrl = audioUrlData.publicUrl;
        console.log(`Scene ${i} voiceover generated (${audioBytes.length} bytes)`);
      }

      sceneImages.push({
        url: imgUrlData.publicUrl,
        audioUrl,
        timestamp: scene.timestamp,
        visual: scene.visual,
        textOverlay: scene.textOverlay,
        narration: scene.narration,
        transition: scene.transition || "crossfade",
        durationMs,
      });

      // Rate limit between scenes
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

    // ── STEP 4: Store enriched scene data ──
    await sb.from("projects").update({
      status: "ready",
      generated_images: sceneImages.map((scene, idx) => ({
        url: scene.url,
        audioUrl: scene.audioUrl || "",
        type: "video_scene",
        sceneIndex: idx,
        timestamp: scene.timestamp,
        visual: scene.visual,
        textOverlay: scene.textOverlay || "",
        narration: scene.narration || "",
        transition: scene.transition || "crossfade",
        durationMs: scene.durationMs,
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // Log generation costs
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
    if (ELEVENLABS_API_KEY) {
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

    console.log(`Video ad generated: ${sceneImages.length} scenes, ${sceneImages.filter(s => s.audioUrl).length} with voiceover`);

    return new Response(JSON.stringify({ success: true, scenes: sceneImages.map(s => s.url) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-ad error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
