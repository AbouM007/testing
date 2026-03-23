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
    if (delivery) extras.push(`DELIVERY: ${delivery}`);
    if (variants) extras.push(`AVAILABLE VARIANTS: ${variants}`);
    if (compareToPrice) extras.push(`ORIGINAL PRICE (crossed out): ${compareToPrice} ${currency}`);
    if (specialRequest) extras.push(`SPECIAL REQUEST: ${specialRequest}`);
    const extraContext = extras.length > 0 ? `\n${extras.join("\n")}` : "";

    const hasOffer = !!offer;
    const hasCompare = !!compareToPrice;
    const hasDelivery = !!delivery;
    const hasVariants = !!variants;

    // Determine the RTL/Arabic context
    const isArabic = /arab|darija/i.test(language);

    // Build the image generation prompt
    const productImgRef = productImageUrl || productImageBase64;
    const messages: any[] = [];

    const prompt = `You are a world-class performance marketing designer. Create a COMPLETE, ready-to-publish social media ad image — the kind that gets thousands of clicks on Facebook/Instagram/TikTok. This must contain ALL the information a buyer needs to take action, not just a pretty picture.

PRODUCT: "${productName}"
DESCRIPTION: "${productDescription}"
SELLING PRICE: ${price} ${currency}${hasCompare ? `\nORIGINAL PRICE (show crossed out): ${compareToPrice} ${currency}` : ""}
TARGET MARKET: ${targetCountry}
LANGUAGE: ${language} — ALL visible text MUST be written in ${language}. ZERO English words.
BRAND COLOR: ${primaryColor}
ASPECT RATIO: ${imageSize} (${dim.width}×${dim.height} pixels)${extraContext}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
LAYOUT — INFORMATION-RICH AD CREATIVE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

This is NOT a minimalist brand image. This is a CONVERSION-FOCUSED ad that must include:

▸ ZONE 1 — TOP SECTION (attention grabber):
  - Bold, compelling headline (5-8 words) in ${language} — make it benefit-driven
  - ${hasOffer ? `Prominent offer/discount banner: "${offer}"` : "An urgency element (limited stock, trending, best seller badge)"}

▸ ZONE 2 — CENTER (hero product):
  - Product image takes ~45-50% of the frame
  - Three-point cinematic lighting: key light 45°, soft fill, rim/edge light for separation
  - Shallow depth-of-field, product razor-sharp, background softly blurred
  - If a product image is provided, composite it professionally with dramatic studio lighting
  - Show the product at its most appealing angle

▸ ZONE 3 — PRICE SECTION (conversion driver):
  - Large, unmissable price: "${price} ${currency}" in a bold badge/ribbon/circle using brand color
  ${hasCompare ? `- Show original price "${compareToPrice} ${currency}" with a clear strikethrough line next to/above the new price` : ""}
  ${hasCompare ? `- Add a percentage discount badge (calculate: ${Math.round((1 - parseFloat(price) / parseFloat(compareToPrice)) * 100)}% OFF)` : ""}
  - Price must be the SECOND most prominent element after the product

▸ ZONE 4 — BOTTOM SECTION (trust & action):
  - Clear CTA button or badge in ${language} (e.g., "${isArabic ? "اطلب الآن" : "Order Now"}", "${isArabic ? "اشتري الآن" : "Buy Now"}")
  ${hasDelivery ? `- Delivery info icon + text: "${delivery}"` : "- Add a small delivery/shipping icon with generic fast delivery text in " + language}
  ${hasVariants ? `- Show available variants: "${variants}"` : ""}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
VISUAL STYLE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

BACKGROUND:
- Rich gradient or textured background derived from brand color ${primaryColor}
- Dark-to-light sweep or radial glow behind the product — NOT flat, NOT white
- Subtle geometric shapes, light rays, or bokeh particles for depth and premium feel

TYPOGRAPHY:
- All text must look TYPESET — clean, geometric, professional sans-serif letterforms
- Headline: Extra-bold/black weight, large size, high contrast against background
- Price: Oversized numbers, bold weight, inside a colored shape (pill, circle, starburst, or ribbon)
- CTA: Medium weight, inside a button-like shape with rounded corners
- Supporting text (delivery, variants): Small but crisp and readable
- PERFECT LEGIBILITY on mobile screens — generous spacing, no text over busy areas
${isArabic ? "- Arabic text: proper RTL flow, connected letterforms, Naskh or modern Kufi style" : ""}
- Total text elements: 5-7 pieces of information (headline, price, CTA, delivery, offer/badge, optional subtitle)

COLOR SYSTEM:
- Primary: ${primaryColor} for price badges, CTA buttons, accent shapes
- Derive a lighter tint for subtle backgrounds and a darker shade for text shadows
- Use white or very light text on dark/colored backgrounds for maximum contrast
- Add a subtle glow or shadow behind text blocks for readability

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
QUALITY STANDARDS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
- This should look like a professional Facebook/Instagram ad from a top e-commerce brand
- Information-dense but NOT cluttered — use visual hierarchy and spacing
- Every text element must be PERFECTLY READABLE at phone screen size
- No artifacts, no blurry text, no garbled characters
- The ad must be COMPLETE — a user seeing this image alone should know: what the product is, how much it costs, any active offer, and how to order
- Think of ads you see from successful Shopify/e-commerce brands — that level of completeness`;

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
