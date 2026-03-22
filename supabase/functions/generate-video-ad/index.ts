import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const primaryColor = Array.isArray(brandColor) ? brandColor[0] : (brandColor || "#7C3AED");
    const dialectNote = dialect ? ` (${dialect})` : "";
    const productImgRef = productImageUrl || productImageBase64;

    // ── STEP 1: Generate a Character & Scene Bible for continuity ──
    const biblePrompt = `You are a professional video ad production designer. Create a detailed visual bible for a ${videoLength}-second ${videoType} video ad.

PRODUCT: "${productName}" — ${productDescription}
PRICE: ${price} ${currency}
TARGET MARKET: ${targetCountry}
LANGUAGE: ${language}${dialectNote}
BRAND COLOR: ${primaryColor}
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO STYLE: ${videoType === "ugc" ? "casual phone-filmed UGC" : videoType === "review" ? "product review" : videoType === "unboxing" ? "unboxing reveal" : "polished promotional"}

Create a DETAILED and SPECIFIC visual bible that ensures every frame looks like it belongs to the same video:`;

    const bibleMessages: any[] = [];
    if (productImgRef) {
      bibleMessages.push({
        role: "user",
        content: [
          { type: "text", text: biblePrompt },
          { type: "image_url", image_url: { url: productImgRef } },
        ],
      });
    } else {
      bibleMessages.push({ role: "user", content: biblePrompt });
    }

    let characterBible = "";
    try {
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
            ...bibleMessages,
          ],
          tools: [{
            type: "function",
            function: {
              name: "return_bible",
              description: "Return the visual bible",
              parameters: {
                type: "object",
                properties: {
                  character: { type: "string", description: "Detailed physical description of the presenter" },
                  wardrobe: { type: "string", description: "Exact clothing and accessories" },
                  setting: { type: "string", description: "Filming location details" },
                  colorPalette: { type: "string", description: "Colors used throughout" },
                  lighting: { type: "string", description: "Lighting setup" },
                  cameraStyle: { type: "string", description: "Camera angle and movement" },
                  productPlacement: { type: "string", description: "How product appears" },
                  moodBoard: { type: "string", description: "Overall visual tone" },
                },
                required: ["character", "wardrobe", "setting", "colorPalette", "lighting", "cameraStyle", "productPlacement", "moodBoard"],
                additionalProperties: false,
              },
            },
          }],
          tool_choice: { type: "function", function: { name: "return_bible" } },
        }),
      });

      if (bibleResp.ok) {
        const bibleData = await bibleResp.json();
        const toolCall = bibleData.choices?.[0]?.message?.tool_calls?.[0];
        if (toolCall) {
          const bible = JSON.parse(toolCall.function.arguments);
          characterBible = `
=== VISUAL CONTINUITY BIBLE (FOLLOW EXACTLY FOR EVERY FRAME) ===
CHARACTER: ${bible.character}
WARDROBE: ${bible.wardrobe}
SETTING: ${bible.setting}
COLOR PALETTE: ${bible.colorPalette}
LIGHTING: ${bible.lighting}
CAMERA: ${bible.cameraStyle}
PRODUCT: ${bible.productPlacement}
MOOD: ${bible.moodBoard}
=== END BIBLE — Every frame MUST match this description exactly ===`;
          console.log("Character bible generated successfully");
        }
      }
    } catch (err) {
      console.warn("Bible generation failed, continuing without:", err);
    }

    // ── STEP 2: Generate scene images with bible for continuity ──
    const sceneCount = Math.min(timeline?.length || 5, 8);
    const keyScenes = (timeline || []).filter((_: any, i: number) => {
      if (!timeline || timeline.length <= sceneCount) return true;
      const step = Math.floor(timeline.length / sceneCount);
      return i % step === 0;
    }).slice(0, sceneCount);

    const sceneImages: { url: string; timestamp: string; visual: string; textOverlay?: string; narration?: string; transition?: string; durationMs: number }[] = [];

    // Calculate duration for each scene
    const parseTsToSeconds = (ts: string) => {
      const parts = ts.split(":").map(Number);
      return parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0];
    };

    for (let i = 0; i < keyScenes.length; i++) {
      const scene = keyScenes[i];
      const nextScene = keyScenes[i + 1];
      const startSec = parseTsToSeconds(scene.timestamp);
      const endSec = nextScene ? parseTsToSeconds(nextScene.timestamp) : videoLength;
      const durationMs = (endSec - startSec) * 1000;

      const scenePrompt = `Create a photorealistic frame for a ${videoType} video ad. This is Scene ${i + 1} of ${keyScenes.length}.

${characterBible}

SCENE DETAILS:
TIMESTAMP: ${scene.timestamp}
VISUAL DIRECTION: ${scene.visual}
${scene.textOverlay ? `TEXT ON SCREEN: "${scene.textOverlay}" (render this text clearly visible in the image, in ${language}${dialectNote})` : ""}
${scene.narration ? `CONTEXT (do NOT render as text): "${scene.narration}"` : ""}

PRODUCT: "${productName}" — ${productDescription}
PRICE: ${price} ${currency}

CRITICAL CONTINUITY RULES:
- The presenter MUST look IDENTICAL to the character bible description above
- The setting MUST be the SAME location described in the bible
- The lighting MUST match the bible exactly
- The color palette MUST be consistent
- This should look like a REAL frame from a continuous video, shot in one session
- Photorealistic quality, natural motion blur, cinematic framing
- ${videoType === "ugc" ? "Phone-filmed selfie style, slightly shaky, casual" : videoType === "review" ? "Desk/table review setup, well-lit, product centered" : videoType === "unboxing" ? "Hands visible, box/package, excitement captured" : "Studio-quality, professional lighting, brand-forward"}`;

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

      try {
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

        if (!aiResponse.ok) {
          console.error(`Scene ${i} generation failed:`, aiResponse.status);
          continue;
        }

        const aiData = await aiResponse.json();
        const imgBase64 = aiData.choices?.[0]?.message?.images?.[0]?.image_url?.url;
        if (imgBase64) {
          const base64Data = imgBase64.replace(/^data:image\/\w+;base64,/, "");
          const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
          const storagePath = `video-ads/${projectId}/scene-${i}.png`;

          await sb.storage.from("landing-images").upload(storagePath, imageBytes, {
            contentType: "image/png",
            upsert: true,
          });

          const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
          sceneImages.push({
            url: urlData.publicUrl,
            timestamp: scene.timestamp,
            visual: scene.visual,
            textOverlay: scene.textOverlay,
            narration: scene.narration,
            transition: scene.transition || "crossfade",
            durationMs: Math.max(durationMs, 2000),
          });
        }
      } catch (err) {
        console.error(`Scene ${i} error:`, err);
      }

      if (i < keyScenes.length - 1) {
        await new Promise((r) => setTimeout(r, 2000));
      }
    }

    if (sceneImages.length === 0) {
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
        error_summary: "No scene images generated",
      });

      return new Response(JSON.stringify({ error: "Failed to generate video scenes" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── STEP 3: Store enriched scene data for the video player ──
    await sb.from("projects").update({
      status: "ready",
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
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    for (let i = 0; i < sceneImages.length; i++) {
      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "google/gemini-3.1-flash-image-preview",
        call_type: "video_scene",
        block_index: i,
      });
    }
    // Log the bible generation cost too
    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: "google/gemini-3-flash-preview",
      call_type: "video_bible",
      block_index: 0,
    });

    console.log(`Video ad generated for ${projectId}: ${sceneImages.length} scenes with continuity bible`);

    return new Response(JSON.stringify({ success: true, scenes: sceneImages.map(s => s.url) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-ad error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
