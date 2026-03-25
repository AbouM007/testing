import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/* ── Country → Dialect mapping ──────────────────────────── */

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

function isArabicLanguage(language?: string, dialect?: string): boolean {
  if (dialect) return true;
  const l = (language || "").toLowerCase();
  return l.includes("arabic") || l.includes("darija");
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

function sanitizePrompt(text: string): string {
  return text.replace(/\b(steal|theft|thief|pickpocket|rob|attack|violence|weapon|knife|gun|blood|kill|murder|assault|fight|danger|crime|criminal|hurt|pain|scream|explode|bomb|drug|naked|nude)\b/gi, "").replace(/\s+/g, " ").trim();
}

function cleanNarrationText(text: string): string {
  if (!text) return "";
  return text.replace(/[•#*_~`]/g, " ").replace(/\[.*?\]/g, "").replace(/[\u{1F600}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

/* ── Build single comprehensive video prompt ──────────────── */

function buildVideoPrompt(args: {
  productName: string;
  description: string;
  narration: string;
  price?: string;
  currency?: string;
  presenterGender: string;
  ageRange: string;
  language: string;
  dialect?: string;
  targetCountry: string;
  aspectRatio: string;
  videoLength: number;
  brollVisual?: string;
  productInteraction?: string;
}): string {
  const { productName, description, narration, price, currency, presenterGender, ageRange, language, dialect, targetCountry, aspectRatio, videoLength, brollVisual, productInteraction } = args;
  const appearance = getPresenterAppearance(language, dialect, targetCountry);
  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const orient = aspectRatio === "16:9" ? "16:9 horizontal/landscape" : aspectRatio === "1:1" ? "1:1 square" : "9:16 vertical/portrait";
  const langLabel = dialect || language;
  const priceTag = price && currency ? `\nPRICE: ${price} ${currency}` : "";

  // Build detailed time-segmented product usage choreography
  const thirdSec = Math.round(videoLength / 3);
  const seg1End = thirdSec;
  const seg2End = thirdSec * 2;

  const productInteractionBlock = productInteraction
    ? `\nDETAILED PRODUCT CHOREOGRAPHY (follow this EXACTLY):
- Seconds 0-${seg1End} (HOOK): The presenter holds the product "${sanitizePrompt(productName)}" in one hand, packaging clearly facing the camera. She/he looks at the camera and starts talking. The product label/branding must be readable.
- Seconds ${seg1End}-${seg2End} (DEMO): ${sanitizePrompt(productInteraction)}. Show the product being ACTIVELY USED — not just held. The presenter's hands interact with the product (opening it, applying it, pressing buttons, turning it on, etc.). The camera stays on the presenter but the product usage is the visual focus.
- Seconds ${seg2End}-${videoLength} (CTA): The presenter holds the product up closer to the camera for a final showcase, smiles confidently, and delivers the call-to-action. The product should fill ~30% of the frame.`
    : `\nPRODUCT USAGE TIMELINE:
- Seconds 0-${seg1End}: Presenter holds the product "${sanitizePrompt(productName)}" up, packaging/label facing camera, and starts talking.
- Seconds ${seg1End}-${seg2End}: Presenter actively demonstrates/uses the product (opens, applies, activates, tests it). Not just holding — USING it.
- Seconds ${seg2End}-${videoLength}: Presenter holds product closer to camera for final showcase and delivers CTA with a confident smile.`;

  const brollBlock = brollVisual
    ? `\nPRODUCT CLOSE-UP DETAILS: ${sanitizePrompt(brollVisual)}`
    : "";

  const prompt = `Create a ${videoLength}-second UGC-style video ad in ${orient} format.

PRESENTER: A real ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}, wearing ${appearance.clothing}, inside ${appearance.setting}.

PRODUCT: "${sanitizePrompt(productName)}"
${description ? `DESCRIPTION: ${sanitizePrompt(description)}` : ""}${priceTag}

VIDEO STRUCTURE:
- Single continuous shot, smartphone-selfie style, medium shot (waist-up), natural lighting.
- The presenter talks directly to the camera while demonstrating the product.
- The product "${sanitizePrompt(productName)}" must be physically present and VISIBLE in the presenter's hands for the ENTIRE ${videoLength} seconds.
${productInteractionBlock}
${brollBlock}

VOICEOVER SCRIPT (the presenter speaks this narration in ${langLabel}):
"${sanitizePrompt(narration)}"

CRITICAL RULES:
- The product from the first frame image must remain IDENTICAL throughout — same shape, color, packaging, branding. Do NOT change or morph the product.
- The presenter's face must be fully visible at all times, mouth clearly moving with the narration.
- The presenter must STOP talking when the narration ends. After the last word, she/he smiles silently and holds the product up.
- No text overlays, no subtitles, no watermarks, no logos.
- No scene cuts or transitions — single continuous shot.
- Photorealistic, authentic UGC feel. Not polished corporate advertising.`;

  return prompt;
}

/* ── Main orchestrator ──────────────────────────────── */

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const {
      projectId, productName, productDescription, description: descAlias, price, currency, brandColor,
      language: rawLanguage, targetCountry, dialect: rawDialect,
      videoType, videoSize, videoLength, presenterGender, ageRange,
      script, conversionOverlay,
    } = body;

    // Support both "description" and "productDescription" field names
    const description = productDescription || descAlias || "";

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const resolved = resolveDialectFromCountry(targetCountry, rawDialect, rawLanguage);
    const language = resolved.language;
    const dialect = resolved.dialect;

    // Process narration
    let narration = cleanNarrationText(script?.narration || "");

    const veoAspectRatio = videoSize || "9:16";
    const effectiveVideoLength = videoLength || 15;

    // Build the single comprehensive prompt
    const videoPrompt = buildVideoPrompt({
      productName,
      description,
      narration,
      price,
      currency,
      presenterGender: presenterGender || "female",
      ageRange: ageRange || "25-35",
      language,
      dialect,
      targetCountry,
      aspectRatio: veoAspectRatio,
      videoLength: effectiveVideoLength,
      brollVisual: script?.brollVisual,
      productInteraction: script?.productInteraction,
    });

    // Get product image
    const { data: existingProject } = await sb.from("projects").select("image_url").eq("id", projectId).single();
    const productImageUrl = existingProject?.image_url || null;

    // Generate first frame: presenter holding the actual product
    let firstFrameUrl: string | null = null;
    if (productImageUrl) {
      const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
      if (LOVABLE_API_KEY) {
        try {
          const appearance = getPresenterAppearance(language, dialect, targetCountry);
          const genderLabel = (presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
          const orient = veoAspectRatio === "16:9" ? "landscape 16:9" : veoAspectRatio === "1:1" ? "square 1:1" : "portrait 9:16";

          const framePrompt = `Generate a photorealistic ${orient} image of a ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}, wearing ${appearance.clothing}, standing inside ${appearance.setting}. She/he is holding and presenting the product shown in the reference image. The product must look EXACTLY like the reference image — same shape, color, packaging, branding, and details. Medium shot, waist-up framing, natural lighting, the ${genderLabel} is looking at the camera with a friendly expression. UGC selfie-style, authentic feel. No text overlays, no watermarks.`;

          console.log(`[FirstFrame] Generating presenter+product image for project ${projectId}`);

          const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${LOVABLE_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "google/gemini-3.1-flash-image-preview",
              messages: [{
                role: "user",
                content: [
                  { type: "text", text: framePrompt },
                  { type: "image_url", image_url: { url: productImageUrl } },
                ],
              }],
              modalities: ["image", "text"],
            }),
          });

          if (aiResp.ok) {
            const aiData = await aiResp.json();
            const base64Image = aiData.choices?.[0]?.message?.images?.[0]?.image_url?.url;

            if (base64Image) {
              // Upload the generated first frame to storage
              const base64Data = base64Image.replace(/^data:image\/\w+;base64,/, "");
              const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
              const storagePath = `video-ads/${projectId}/first-frame.png`;

              await sb.storage.from("landing-images").upload(storagePath, imageBytes, {
                contentType: "image/png",
                upsert: true,
              });

              const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
              firstFrameUrl = urlData.publicUrl;
              console.log(`[FirstFrame] Generated and stored: ${firstFrameUrl}`);
            } else {
              console.warn("[FirstFrame] No image returned from AI, falling back to text-to-video");
            }
          } else {
            const errText = await aiResp.text();
            console.warn(`[FirstFrame] AI image generation failed [${aiResp.status}]: ${errText.substring(0, 200)}`);
          }
        } catch (frameErr) {
          console.warn("[FirstFrame] Error generating first frame, falling back to text-to-video:", frameErr);
        }
      }
    }

    // Save pipeline config and single scene placeholder
    const sceneConfig = {
      prompt: videoPrompt,
      sceneType: "full",
      timestamp: "0:00",
      visual: description || "",
      textOverlay: "",
      narration,
      durationMs: effectiveVideoLength * 1000,
      durationSeconds: effectiveVideoLength,
    };

    await sb.from("projects").update({
      text_content: {
        intake_inputs: {
          dialect, videoType: "ugc", videoSize: videoSize || "9:16", videoLength: effectiveVideoLength,
          presenterGender, ageRange,
          selectedScript: { ...script, narration },
          conversionOverlay: conversionOverlay ?? false,
        },
        pipeline: {
          totalScenes: 1,
          sceneConfigs: [sceneConfig],
          aspectRatio: veoAspectRatio,
          pipelineModel: "sora2",
        },
      },
      generated_images: [{
        url: firstFrameUrl || productImageUrl || "",
        videoUrl: null,
        type: "video_scene",
        sceneType: "full",
        sceneIndex: 0,
        timestamp: "0:00",
        visual: description || "",
        textOverlay: "",
        narration,
        transition: "none",
        durationMs: effectiveVideoLength * 1000,
        videoDurationSeconds: effectiveVideoLength,
      }],
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // Fire generate-veo-video (Kie.ai Sora2 image-to-video with generated first frame)
    const veoFunctionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
    const veoBody = {
      projectId,
      prompt: videoPrompt,
      aspectRatio: veoAspectRatio,
      durationSeconds: effectiveVideoLength,
      referenceImageUrl: firstFrameUrl,
    };

    console.log(`[Sora2] Firing ${firstFrameUrl ? "image-to-video (with generated first frame)" : "text-to-video"} generation for project ${projectId} (${effectiveVideoLength}s, ${veoAspectRatio})`);

    EdgeRuntime.waitUntil(
      fetch(veoFunctionUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
        body: JSON.stringify(veoBody),
      })
        .then(async (response) => {
          const responseText = await response.text();
          if (!response.ok) throw new Error(`Kie.ai start failed [${response.status}]: ${responseText}`);
          console.log(`Kie.ai task acknowledged [${response.status}]: ${responseText.slice(0, 300)}`);
        })
        .catch((err) => console.error("Kie.ai background start error:", err)),
    );

    console.log(`Video ad orchestrator done. Single Sora2 video queued.`);

    return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: 1, pipelineModel: "sora2" }), {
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
