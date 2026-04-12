import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// 4K resolution map — true 4K sizes respecting user-chosen aspect ratios
const SIZE_MAP: Record<string, { width: number; height: number; kieAspect: string }> = {
  "1:1":  { width: 2048, height: 2048, kieAspect: "1:1" },
  "3:4":  { width: 1536, height: 2048, kieAspect: "3:4" },
  "4:5":  { width: 1638, height: 2048, kieAspect: "4:5" },
  "9:16": { width: 1152, height: 2048, kieAspect: "9:16" },
};

const KIE_TEXT_BASE = "https://api.kie.ai";
const KIE_TEXT_MODEL = "gemini-2.5-flash";
const KIE_IMAGE_MODEL = "nano-banana-2";
const KIE_RESOLUTION = "4K";
const KIE_IMAGE_COST_USD = 0.09; // 4K pricing

const MAX_RETRIES = 2;
const MAX_POLLS = 120;
const POLL_INTERVAL_MS = 3000;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let projectId = "";
  try {
    const body = await req.json();
    projectId = body.projectId;
    const {
      productName, productDescription, targetCountry,
      price, currency, language, brandColor, imageSize,
      productImageUrl, productImageBase64,
      offer, delivery, variants, compareToPrice, specialRequest,
    } = body;

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
    if (!KIE_API_KEY) throw new Error("KIE_API_KEY is not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const dim = SIZE_MAP[imageSize] || SIZE_MAP["1:1"];
    const primaryColor = Array.isArray(brandColor) ? brandColor[0] : (brandColor || "#7C3AED");
    const accentColors = Array.isArray(brandColor) && brandColor.length > 1 ? brandColor.slice(1) : [];

    const isArabic = /arab|darija/i.test(language);
    const hasOffer = !!offer;
    const hasCompare = !!compareToPrice;
    const hasDelivery = !!delivery;
    const hasVariants = !!variants;

    // Build extra context
    const extras: string[] = [];
    if (offer) extras.push(`SPECIAL OFFER: ${offer}`);
    if (delivery) extras.push(`DELIVERY: ${delivery}`);
    if (variants) extras.push(`AVAILABLE VARIANTS: ${variants}`);
    if (compareToPrice) extras.push(`ORIGINAL PRICE (crossed out): ${compareToPrice} ${currency}`);
    if (specialRequest) extras.push(`SPECIAL REQUEST: ${specialRequest}`);
    const extraContext = extras.length > 0 ? `\n${extras.join("\n")}` : "";

    const kieTextHeaders = {
      Authorization: `Bearer ${KIE_API_KEY}`,
      "Content-Type": "application/json",
    };

    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    // STEP 1: Generate ad copy using KIE Gemini 2.5 Flash
    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    console.log(`[AdImage] Step 1: Generating ad copy via KIE ${KIE_TEXT_MODEL} for project ${projectId}`);

    const adCopyPrompt = `Create compelling ad copy for this product in ${language}:

PRODUCT: "${productName}"
DESCRIPTION: "${productDescription}"
PRICE: ${price} ${currency}${hasCompare ? `\nORIGINAL PRICE: ${compareToPrice} ${currency}` : ""}
TARGET MARKET: ${targetCountry}
LANGUAGE: ${language}${extraContext}

Return ONLY a JSON object with these fields:
{
  "headline": "Bold attention-grabbing headline (5-8 words) in ${language}",
  "subheadline": "Supporting benefit text (10-15 words) in ${language}",
  "cta": "Call-to-action text in ${language}",
  "badge": "${hasOffer ? offer : "A short urgency badge text"} in ${language}",
  "sellingPoints": ["3 short selling points in ${language}"]${hasCompare ? `,\n  "discountPercent": "${Math.round((1 - parseFloat(price) / parseFloat(compareToPrice)) * 100)}%"` : ""}
}

ALL text MUST be in ${language}. ZERO English words.`;

    let adCopy: any = {};
    try {
      const textRes = await fetch(`${KIE_TEXT_BASE}/${KIE_TEXT_MODEL}/v1/chat/completions`, {
        method: "POST",
        headers: kieTextHeaders,
        body: JSON.stringify({
          model: KIE_TEXT_MODEL,
          messages: [
            { role: "system", content: "You are an expert e-commerce copywriter. Return ONLY valid JSON, no markdown, no explanation." },
            { role: "user", content: adCopyPrompt },
          ],
          temperature: 0.7,
        }),
      });

      if (textRes.ok) {
        const textData = await textRes.json();
        const raw = textData.choices?.[0]?.message?.content || "";
        const cleaned = raw.replace(/```json\s*/g, "").replace(/```/g, "").trim();
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          adCopy = JSON.parse(jsonMatch[0]);
          console.log(`[AdImage] Ad copy generated: headline="${adCopy.headline?.slice(0, 40)}"`);
        }
      } else {
        console.warn(`[AdImage] Text generation failed [${textRes.status}], using fallback copy`);
      }

      // Log text generation cost
      if (projectId) {
        sb.from("generation_costs").insert({
          project_id: projectId, call_type: "ad_copy", model: KIE_TEXT_MODEL,
          block_index: 0, cost_usd: 0.001, // minimal text cost
        }).then(() => {});
      }
    } catch (e) {
      console.warn("[AdImage] Text generation error, proceeding with inline prompt:", e);
    }

    // Fallback ad copy if AI didn't produce it
    const headline = adCopy.headline || (isArabic ? "عرض حصري لا يُفوّت!" : "Don't Miss This Deal!");
    const subheadline = adCopy.subheadline || "";
    const cta = adCopy.cta || (isArabic ? "اطلب الآن" : "Order Now");
    const badge = adCopy.badge || "";
    const discountPercent = adCopy.discountPercent || "";

    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    // STEP 2: Build image prompt and generate via KIE Nano Banana 2
    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

    const imagePrompt = `Create a premium 4K social media ad image for e-commerce. This must be a COMPLETE, READY-TO-PUBLISH marketing creative.

PRODUCT: "${productName}"
AD COPY:
- HEADLINE: "${headline}"
${subheadline ? `- SUBHEADLINE: "${subheadline}"` : ""}
- PRICE: "${price} ${currency}"${hasCompare ? ` (original: "${compareToPrice} ${currency}" shown crossed out, ${discountPercent} OFF badge)` : ""}
- CTA BUTTON: "${cta}"
${badge ? `- PROMO BADGE: "${badge}"` : ""}
${hasDelivery ? `- DELIVERY INFO: "${delivery}"` : ""}
${hasVariants ? `- VARIANTS: "${variants}"` : ""}

BRAND COLOR: ${primaryColor}${accentColors.length > 0 ? ` with accent colors: ${accentColors.join(", ")}` : ""}
IMAGE SIZE: ${dim.width}×${dim.height}px (${imageSize} aspect ratio)
LANGUAGE: ALL text is in ${language}${isArabic ? " — RTL layout, proper Arabic connected letterforms" : ""}

━━━ LAYOUT ZONES ━━━
▸ TOP: Bold headline "${headline}" + ${badge ? `promo badge "${badge}"` : "urgency badge (trending/bestseller)"}
▸ CENTER (45-50%): Product hero shot — cinematic three-point lighting, sharp focus, softly blurred background
▸ PRICE AREA: Large "${price} ${currency}" in bold badge using ${primaryColor}${hasCompare ? ` + crossed-out "${compareToPrice}" + ${discountPercent} OFF discount badge` : ""}
▸ BOTTOM: CTA button "${cta}" in ${primaryColor}${hasDelivery ? ` + delivery icon "${delivery}"` : ""}

━━━ VISUAL STYLE ━━━
- Rich gradient/textured background from ${primaryColor} — dark-to-light sweep, NOT flat white
- Subtle geometric shapes, light rays, bokeh particles for depth
- Typography: professional sans-serif, extra-bold headlines, oversized price numbers
- Price inside a colored shape (pill/circle/starburst) using ${primaryColor}
- CTA inside a button shape with rounded corners
- PERFECT text legibility at mobile size — generous spacing, no text over busy areas
- Studio-quality product photography with dramatic lighting
- Professional Facebook/Instagram ad level quality
- Information-dense but NOT cluttered — clear visual hierarchy`;

    // Handle product image reference
    const productImgRef = productImageUrl || productImageBase64;
    const imageInputs: string[] = [];

    if (productImgRef) {
      if (productImgRef.startsWith("data:")) {
        // Upload base64 to storage for KIE
        try {
          const comma = productImgRef.indexOf(",");
          const b64 = productImgRef.slice(comma + 1).replace(/[\s\r\n]/g, "");
          const binaryStr = atob(b64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let j = 0; j < binaryStr.length; j++) bytes[j] = binaryStr.charCodeAt(j);
          const tempPath = `ad-images/${projectId}/product-ref.png`;
          await sb.storage.from("landing-images").upload(tempPath, bytes.buffer, {
            contentType: "image/png", upsert: true,
          });
          const { data: tempUrl } = sb.storage.from("landing-images").getPublicUrl(tempPath);
          imageInputs.push(tempUrl.publicUrl);
        } catch (e) {
          console.warn("[AdImage] Failed to upload base64 reference:", e);
        }
      } else {
        imageInputs.push(productImgRef);
      }
    }

    console.log(`[AdImage] Step 2: Generating 4K image via KIE ${KIE_IMAGE_MODEL} (${dim.width}×${dim.height})`);

    let resultImageUrl = "";

    for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
      try {
        const createResp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${KIE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: KIE_IMAGE_MODEL,
            input: {
              prompt: imagePrompt,
              image_input: imageInputs.length > 0 ? imageInputs : undefined,
              aspect_ratio: dim.kieAspect,
              resolution: KIE_RESOLUTION,
              output_format: "png",
            },
          }),
        });

        if (!createResp.ok) {
          const errText = await createResp.text().catch(() => "");
          console.error(`[AdImage] createTask failed [${createResp.status}]: ${errText.slice(0, 300)}`);

          if (createResp.status === 402) {
            throw new Error("Image generation service credits exhausted. Please try again later.");
          }
          if (createResp.status === 429) {
            if (attempt <= MAX_RETRIES) { await sleep(5000 * attempt); continue; }
            throw new Error("Image generation service is busy. Please try again shortly.");
          }
          if (attempt <= MAX_RETRIES) { await sleep(3000 * attempt); continue; }
          throw new Error(`Image generation failed after ${attempt} attempts`);
        }

        const createData = await createResp.json();
        const taskId = createData?.data?.taskId;
        if (!taskId) {
          if (attempt <= MAX_RETRIES) { await sleep(3000); continue; }
          throw new Error("Image generation failed — no task ID returned");
        }

        console.log(`[AdImage] Task ${taskId} created, polling for completion...`);

        // Poll for result
        for (let p = 0; p < MAX_POLLS; p++) {
          await sleep(POLL_INTERVAL_MS);

          const pollResp = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`, {
            headers: { Authorization: `Bearer ${KIE_API_KEY}` },
          });

          if (!pollResp.ok) {
            if (p % 10 === 0) console.warn(`[AdImage] Poll failed [${pollResp.status}]`);
            continue;
          }

          const pollData = await pollResp.json();
          const state = pollData?.data?.state || pollData?.data?.status;

          if (state === "waiting" || state === "processing" || state === "running" || state === "queued") {
            if (p % 10 === 0) console.log(`[AdImage] Task ${taskId} — ${state} (poll ${p + 1}/${MAX_POLLS})`);
            continue;
          }

          if (state === "fail" || state === "failed" || state === "error") {
            console.error(`[AdImage] Task failed:`, pollData?.data?.errorMsg || "unknown");
            break;
          }

          if (state === "success" || state === "completed") {
            const resultJsonStr = pollData?.data?.resultJson;
            if (resultJsonStr) {
              try {
                const resultJson = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
                resultImageUrl = resultJson?.resultUrls?.[0] || resultJson?.url || "";
              } catch { /* ignore */ }
            }
            if (!resultImageUrl) {
              resultImageUrl = pollData?.data?.resultUrl || pollData?.data?.imageUrl || pollData?.data?.url || "";
            }
            break;
          }

          if (p % 10 === 0) console.log(`[AdImage] Unknown state "${state}" (poll ${p + 1})`);
        }

        if (resultImageUrl) break;

        if (attempt <= MAX_RETRIES) {
          console.warn(`[AdImage] Attempt ${attempt} failed, retrying...`);
          await sleep(3000 * attempt);
          continue;
        }
        throw new Error("Image generation timed out");
      } catch (e: any) {
        if (attempt > MAX_RETRIES) throw e;
        console.warn(`[AdImage] Attempt ${attempt} error:`, e.message);
        await sleep(3000 * attempt);
      }
    }

    if (!resultImageUrl) {
      throw new Error("No image generated after all attempts");
    }

    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    // STEP 3: Download from KIE and upload to our storage (streaming)
    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    console.log(`[AdImage] Downloading 4K image from KIE: ${resultImageUrl.slice(0, 100)}`);

    const imgResp = await fetch(resultImageUrl);
    if (!imgResp.ok || !imgResp.body) {
      throw new Error(`Failed to download generated image: ${imgResp.status}`);
    }

    const storagePath = `ad-images/${projectId}/ad.png`;
    const contentType = imgResp.headers.get("content-type") || "image/png";

    const { error: uploadErr } = await sb.storage
      .from("landing-images")
      .upload(storagePath, imgResp.body, {
        contentType, upsert: true, cacheControl: "3600", duplex: "half",
      } as any);

    if (uploadErr) {
      console.error("[AdImage] Upload error:", uploadErr);
      throw new Error("Failed to save generated image");
    }

    const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
    const publicUrl = urlData.publicUrl;

    // Update project
    await sb.from("projects").update({
      status: "ready",
      generated_images: [{ url: publicUrl, size: imageSize, type: "ad", resolution: "4K" }],
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // Log image generation cost
    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: KIE_IMAGE_MODEL,
      call_type: "ad_image",
      block_index: 0,
      cost_usd: KIE_IMAGE_COST_USD,
      raw_usage: { provider: "kie.ai", resolution: KIE_RESOLUTION },
    });

    console.log(`[AdImage] 4K ad image ready for ${projectId}: ${publicUrl}`);

    // Send project-ready email
    try {
      const { data: projInfo } = await sb.from("projects").select("name, user_id").eq("id", projectId).single();
      const ownerId = projInfo?.user_id;
      const { data: ownerProfile } = ownerId ? await sb.from("profiles").select("email").eq("id", ownerId).single() : { data: null };
      if (ownerProfile?.email) {
        const SU = Deno.env.get("SUPABASE_URL")!;
        const SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
        const er = await fetch(`${SU}/functions/v1/send-transactional-email`, {
          method: "POST",
          headers: { Authorization: `Bearer ${SK}`, apikey: AK, "Content-Type": "application/json" },
          body: JSON.stringify({
            templateName: "project-ready",
            recipientEmail: ownerProfile.email,
            idempotencyKey: `project-ready-${projectId}`,
            templateData: { projectName: projInfo?.name || "Your project", projectId },
          }),
        });
        if (!er.ok) { const t = await er.text().catch(() => ""); console.error("[AdImage] Project ready email error:", er.status, t); }
      }
    } catch (emailErr) {
      console.error("[AdImage] Failed to send project-ready email:", emailErr);
    }

    return new Response(JSON.stringify({ success: true, imageUrl: publicUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("generate-ad-image error:", err);

    // Refund credits and mark failed
    try {
      if (projectId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);

        const { data: proj } = await sb.from("projects").select("user_id").eq("id", projectId).single();
        if (proj?.user_id) {
          await sb.rpc("add_credits", {
            p_user_id: proj.user_id, p_amount: 3,
            p_type: "refund", p_description: "Ad image generation failed — refund",
          });
        }
        await sb.from("projects").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", projectId);
        await sb.from("generation_failures").insert({
          project_id: projectId, user_id: proj?.user_id || "",
          error_summary: `Ad image error: ${err.message?.slice(0, 200)}`,
        });
      }
    } catch (cleanupErr) {
      console.error("Cleanup error:", cleanupErr);
    }

    // User-friendly error message
    const userMessage = /credit|payment|402/i.test(err.message)
      ? "Image generation service is temporarily unavailable. Please try again later."
      : "Ad image generation failed. Your credits have been refunded. Please try again.";

    return new Response(JSON.stringify({ error: userMessage, code: "generation_error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
