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

    // Generate key scene images from timeline
    const sceneCount = Math.min(timeline?.length || 5, 6); // max 6 key scenes
    const keyScenes = (timeline || []).filter((_: any, i: number) => {
      if (!timeline || timeline.length <= sceneCount) return true;
      const step = Math.floor(timeline.length / sceneCount);
      return i % step === 0;
    }).slice(0, sceneCount);

    const sceneImages: string[] = [];
    const productImgRef = productImageUrl || productImageBase64;

    for (let i = 0; i < keyScenes.length; i++) {
      const scene = keyScenes[i];
      const scenePrompt = `Create a single frame/scene for a ${videoType} video ad.

SCENE ${i + 1} of ${keyScenes.length}:
TIMESTAMP: ${scene.timestamp}
VISUAL: ${scene.visual}
${scene.textOverlay ? `TEXT OVERLAY: "${scene.textOverlay}"` : ""}
${scene.narration ? `NARRATION CONTEXT: "${scene.narration}"` : ""}

PRODUCT: "${productName}" — ${productDescription}
PRICE: ${price} ${currency}
LANGUAGE: ${language}${dialectNote} — ALL text must be in this language
BRAND COLOR: ${primaryColor}
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO STYLE: ${videoType === "ugc" ? "casual phone-filmed UGC style" : videoType === "review" ? "product review format" : videoType === "unboxing" ? "unboxing reveal excitement" : "polished promotional"}

Make this look like a real video frame, not a graphic design. Cinematic quality with natural lighting.`;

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
          // Upload scene image
          const base64Data = imgBase64.replace(/^data:image\/\w+;base64,/, "");
          const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
          const storagePath = `video-ads/${projectId}/scene-${i}.png`;

          await sb.storage.from("landing-images").upload(storagePath, imageBytes, {
            contentType: "image/png",
            upsert: true,
          });

          const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
          sceneImages.push(urlData.publicUrl);
        }
      } catch (err) {
        console.error(`Scene ${i} error:`, err);
      }

      // Small delay between generations to avoid rate limiting
      if (i < keyScenes.length - 1) {
        await new Promise((r) => setTimeout(r, 2000));
      }
    }

    if (sceneImages.length === 0) {
      // Refund on total failure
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

    // Update project with generated scene images and storyboard
    await sb.from("projects").update({
      status: "ready",
      generated_images: sceneImages.map((url, idx) => ({
        url,
        type: "video_scene",
        sceneIndex: idx,
        timestamp: keyScenes[idx]?.timestamp || "",
      })),
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // Log costs
    for (let i = 0; i < sceneImages.length; i++) {
      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "google/gemini-3.1-flash-image-preview",
        call_type: "video_scene",
        block_index: i,
      });
    }

    console.log(`Video ad generated for ${projectId}: ${sceneImages.length} scenes`);

    return new Response(JSON.stringify({ success: true, scenes: sceneImages }), {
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
