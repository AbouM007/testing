import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SIZE_MAP: Record<string, { width: number; height: number }> = {
  "1:1": { width: 1024, height: 1024 },
  "3:4": { width: 768, height: 1024 },
  "4:5": { width: 819, height: 1024 },
  "9:16": { width: 576, height: 1024 },
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const {
      projectId, productName, productDescription, targetCountry,
      price, currency, language, brandColor, imageSize,
      productImageUrl, productImageBase64,
      offer, delivery, variants, compareToPrice, specialRequest,
    } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const dim = SIZE_MAP[imageSize] || SIZE_MAP["1:1"];
    const primaryColor = Array.isArray(brandColor) ? brandColor[0] : (brandColor || "#7C3AED");

    // Build extra context from advanced fields
    const extras: string[] = [];
    if (offer) extras.push(`SPECIAL OFFER: ${offer}`);
    if (delivery) extras.push(`DELIVERY INFO: ${delivery}`);
    if (variants) extras.push(`VARIANTS: ${variants}`);
    if (compareToPrice) extras.push(`COMPARE TO PRICE: ${compareToPrice} ${currency} (show crossed-out)`);
    if (specialRequest) extras.push(`SPECIAL REQUEST: ${specialRequest}`);
    const extraContext = extras.length > 0 ? `\n\nADDITIONAL DETAILS:\n${extras.join("\n")}` : "";

    // Build the image generation prompt
    const productImgRef = productImageUrl || productImageBase64;
    const messages: any[] = [];

    const prompt = `You are an elite creative director at a top-tier advertising agency. Generate a stunning, scroll-stopping product advertisement image that looks like it was crafted by a professional design team.

PRODUCT: "${productName}"
DESCRIPTION: "${productDescription}"
PRICE: ${price} ${currency}
TARGET MARKET: ${targetCountry}
LANGUAGE: ${language} (ALL visible text MUST be in ${language})
BRAND COLOR: ${primaryColor}
DIMENSIONS: ${dim.width}x${dim.height} pixels (${imageSize} aspect ratio)${extraContext}

━━━ VISUAL DIRECTION ━━━
PHOTOGRAPHY & LIGHTING:
- Hero product shot with three-point cinematic lighting (key light at 45°, soft fill, rim light for edge separation)
- Shallow depth-of-field with creamy bokeh on background — product razor-sharp
- Studio-grade color grading: rich shadows, lifted blacks, warm midtones
- Subtle specular highlights to convey premium material quality
- If product image is provided, treat it as the hero — enhance with dramatic lighting and professional compositing

COMPOSITION & LAYOUT:
- Product occupies 55-65% of frame, positioned with intentional asymmetry (rule-of-thirds or golden ratio)
- Generous breathing room — NO visual clutter
- Clear visual hierarchy: Product → Price → Headline (eye travels naturally)
- Background: sophisticated gradient or abstract atmospheric texture using brand color palette (dark-to-light sweep, NOT flat)
- Optional: subtle geometric accent shapes or light flares to add depth and premium feel

━━━ TYPOGRAPHY DIRECTION ━━━
TEXT ELEMENTS (maximum 3 total):
1. HEADLINE: Bold, punchy tagline (3-5 words max) — use a heavy/black weight sans-serif style. Large, confident sizing. Placed where it doesn't compete with product.
2. PRICE BADGE: Eye-catching price display using brand color as background with high-contrast white/light text. Can use a pill shape, circle, or angled ribbon. Make the number BIG and unmissable.
3. OPTIONAL CTA or subtext: Small supporting text if needed (e.g., "Order Now" or offer details)

TYPOGRAPHY RULES:
- Text must be PERFECTLY LEGIBLE — generous letter-spacing, clean edges, no distortion
- Strong contrast ratios (white on dark, or dark on light) — test against background
- Text should look TYPESET, not hand-drawn — clean, geometric, professional letterforms
- ${language === "ar" || language === "Arabic" ? "Use proper Arabic script with correct right-to-left flow and connected letterforms" : ""}
- NO English text if language is not English — translate EVERYTHING including CTAs

━━━ QUALITY STANDARDS ━━━
- This should look like a $5,000 agency-produced ad, not a template
- Think Apple, Nike, or luxury brand advertising quality
- High-resolution, crisp edges, no artifacts or muddy areas
- Color palette should feel cohesive and intentional — derive accent tints from brand color
- Mobile-first: must be instantly readable at phone screen size on social feeds`;

    if (productImgRef) {
      messages.push({
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: productImgRef } },
        ],
      });
    } else {
      messages.push({ role: "user", content: prompt });
    }

    console.log(`Generating ad image for project ${projectId}, size: ${imageSize}`);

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
      const errText = await aiResponse.text();
      console.error("AI gateway error:", aiResponse.status, errText);

      // Refund credits on failure
      await sb.rpc("add_credits", {
        p_user_id: (await sb.from("projects").select("user_id").eq("id", projectId).single()).data?.user_id,
        p_amount: 3,
        p_type: "refund",
        p_description: "Ad image generation failed — refund",
      });
      await sb.from("projects").update({ status: "failed" }).eq("id", projectId);

      return new Response(JSON.stringify({ error: "AI generation failed" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = await aiResponse.json();
    const generatedImageBase64 = aiData.choices?.[0]?.message?.images?.[0]?.image_url?.url;

    if (!generatedImageBase64) {
      console.error("No image in AI response");
      await sb.from("projects").update({ status: "failed" }).eq("id", projectId);
      // Refund
      const proj = await sb.from("projects").select("user_id").eq("id", projectId).single();
      if (proj.data) {
        await sb.rpc("add_credits", {
          p_user_id: proj.data.user_id,
          p_amount: 3,
          p_type: "refund",
          p_description: "Ad image generation failed — no image returned",
        });
      }
      return new Response(JSON.stringify({ error: "No image generated" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Upload to storage
    const base64Data = generatedImageBase64.replace(/^data:image\/\w+;base64,/, "");
    const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
    const storagePath = `ad-images/${projectId}/ad.png`;

    const { error: uploadErr } = await sb.storage
      .from("landing-images")
      .upload(storagePath, imageBytes, { contentType: "image/png", upsert: true });

    if (uploadErr) {
      console.error("Upload error:", uploadErr);
    }

    const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
    const publicUrl = urlData.publicUrl;

    // Update project
    await sb.from("projects").update({
      status: "ready",
      generated_images: [{ url: publicUrl, size: imageSize, type: "ad" }],
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // Log cost
    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: "google/gemini-3.1-flash-image-preview",
      call_type: "ad_image",
      block_index: 0,
    });

    console.log(`Ad image generated for ${projectId}: ${publicUrl}`);

    return new Response(JSON.stringify({ success: true, imageUrl: publicUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-ad-image error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
