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

/* ── Presenter appearance ──────────────────────────────── */

const COUNTRY_ETHNICITY: Record<string, { ethnicity: string; clothing: string }> = {
  "Moroccan Darija": { ethnicity: "Moroccan North African, olive/tan skin, dark brown eyes, dark hair", clothing: "modern casual clothing" },
  "Algerian Arabic": { ethnicity: "Algerian North African, olive/tan skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Tunisian Arabic": { ethnicity: "Tunisian North African, olive/Mediterranean skin, dark eyes", clothing: "modern casual clothing" },
  "Egyptian Arabic": { ethnicity: "Egyptian, light brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Saudi Arabic": { ethnicity: "Saudi Arabian Gulf, light brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Gulf Arabic": { ethnicity: "Gulf Arab Emirati/Khaliji, light brown skin, dark eyes", clothing: "modern casual clothing" },
  "Levantine Arabic": { ethnicity: "Levantine Arab (Syrian/Lebanese/Jordanian), fair to olive skin, dark eyes", clothing: "modern casual clothing" },
};

const COUNTRY_NAME_ETHNICITY: Record<string, string> = {
  morocco: "Moroccan Darija", algeria: "Algerian Arabic", tunisia: "Tunisian Arabic", egypt: "Egyptian Arabic",
  "saudi arabia": "Saudi Arabic", uae: "Gulf Arabic", "united arab emirates": "Gulf Arabic", qatar: "Gulf Arabic",
  kuwait: "Gulf Arabic", bahrain: "Gulf Arabic", oman: "Gulf Arabic", jordan: "Levantine Arabic",
  lebanon: "Levantine Arabic", syria: "Levantine Arabic", palestine: "Levantine Arabic",
};

function getPresenterAppearance(language: string, dialect?: string, targetCountry?: string): { ethnicity: string; clothing: string } {
  if (dialect && COUNTRY_ETHNICITY[dialect]) return COUNTRY_ETHNICITY[dialect];
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && COUNTRY_NAME_ETHNICITY[country]) {
    const key = COUNTRY_NAME_ETHNICITY[country];
    if (COUNTRY_ETHNICITY[key]) return COUNTRY_ETHNICITY[key];
  }
  const l = (language || "").toLowerCase();
  if (l.includes("arabic") || l.includes("darija")) return COUNTRY_ETHNICITY["Egyptian Arabic"];
  if (l.includes("french")) return { ethnicity: "French European, fair skin", clothing: "modern casual clothing" };
  if (l.includes("turkish")) return { ethnicity: "Turkish, olive skin, dark hair", clothing: "modern casual clothing" };
  return { ethnicity: "", clothing: "modern casual clothing" };
}

/** Determine the best setting/background based on the product type */
function getProductSetting(productName: string, description: string): string {
  const text = `${productName} ${description}`.toLowerCase();
  if (/kitchen|cook|bak|food|blender|mixer|oven|pan|pot|spice|oil|knife|cutting|apron/.test(text)) return "a modern clean kitchen with countertops and natural lighting";
  if (/outdoor|garden|camp|hik|fish|bbq|grill|tent|backpack|sunscreen|pool|beach/.test(text)) return "a bright outdoor setting with natural sunlight";
  if (/car|auto|vehicle|tire|engine|steering|dashboard|motor/.test(text)) return "near a car in a garage or driveway, natural daylight";
  if (/gym|fitness|workout|yoga|sport|protein|supplement|exercise|weight/.test(text)) return "a modern home gym or workout area with good lighting";
  if (/baby|kid|child|toy|diaper|stroller|nursery/.test(text)) return "a bright, clean nursery or family living room";
  if (/pet|dog|cat|animal|collar|leash/.test(text)) return "a cozy living room with warm lighting";
  if (/office|desk|laptop|computer|keyboard|mouse|monitor|work|study|pen|notebook/.test(text)) return "a clean modern home office or desk setup";
  if (/bathroom|shower|bath|soap|shampoo|toothbrush|mirror/.test(text)) return "a clean modern bathroom with good lighting";
  if (/skincare|cream|serum|lotion|mask|moistur|beauty|makeup|cosmetic|lipstick|foundation/.test(text)) return "a clean, well-lit vanity or bathroom counter with a mirror";
  if (/phone|tablet|earbuds|headphone|speaker|charger|cable|tech|gadget|camera|watch/.test(text)) return "a modern minimalist desk or table with clean background";
  if (/cloth|shirt|dress|jacket|shoe|sneaker|fashion|wear|jeans|hoodie/.test(text)) return "a stylish bedroom or walk-in closet area";
  if (/coffee|tea|drink|beverage|juice|water|bottle|cup|mug/.test(text)) return "a cozy kitchen counter or cafe-style table";
  if (/clean|detergent|mop|vacuum|broom|laundry|wash/.test(text)) return "a bright, tidy home interior — living room or laundry area";
  return "a modern, clean, well-lit interior room with a neutral background";
}

// Words that trigger OpenAI/Sora content policy rejections
const BLOCKED_WORDS = [
  // violence & weapons
  "steal", "theft", "thief", "pickpocket", "rob", "attack", "violence", "weapon",
  "knife", "gun", "blood", "kill", "murder", "assault", "fight", "danger", "crime",
  "criminal", "hurt", "pain", "scream", "explode", "bomb", "drug", "naked", "nude",
  // surveillance & spy — triggers "hidden camera" policy
  "hidden", "spy", "spying", "surveillance", "covert", "secret", "stealth",
  "camcorder", "recording device", "body cam", "bodycam", "nanny cam",
  // adult / inappropriate
  "sexy", "seductive", "provocative", "lingerie", "underwear", "bikini",
  // medical claims that get flagged
  "cure", "miracle", "heal", "treatment", "medical", "prescription",
  // other flagged terms
  "counterfeit", "fake", "replica", "knockoff", "illegal", "hack", "hacking",
  "exploit", "vulnerable", "underage", "child", "minor",
];

function sanitizePrompt(text: string): string {
  let cleaned = text;
  for (const word of BLOCKED_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, "gi");
    cleaned = cleaned.replace(regex, "");
  }
  // Also strip "hidden" from compound product names like "Hidden Camera" → "Camera"
  cleaned = cleaned.replace(/\bhidden\s+/gi, "").replace(/\s+/g, " ").trim();
  return cleaned;
}

function cleanNarrationText(text: string): string {
  if (!text) return "";
  let cleaned = text.replace(/[•#*_~`]/g, " ").replace(/\[.*?\]/g, "").replace(/[\u{1F600}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  // Strip Arabic diacritics
  cleaned = cleaned.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, "");
  return cleaned;
}

/* ── Build hyper-detailed time-segmented video prompt ──────────────── */

async function buildScenePrompt(args: {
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
  sceneLabel?: string; // e.g. "Scene 1 of 2: Hook & Introduction" or "Scene 2 of 2: Demo & CTA"
  sceneDirection?: string; // additional direction for this specific scene
}): Promise<string> {
  const { productName, description, narration, price, currency, presenterGender, ageRange, language, dialect, targetCountry, aspectRatio, videoLength, brollVisual, productInteraction, sceneLabel, sceneDirection } = args;
  const appearance = getPresenterAppearance(language, dialect, targetCountry);
  const setting = getProductSetting(productName, description);
  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const pronoun = presenterGender?.toLowerCase() === "female" ? "she" : "he";
  const possessive = presenterGender?.toLowerCase() === "female" ? "her" : "his";
  const orient = aspectRatio === "16:9" ? "16:9 horizontal/landscape" : aspectRatio === "1:1" ? "1:1 square" : "9:16 vertical/portrait";
  const langLabel = dialect || language;
  const priceTag = price && currency ? `${price} ${currency}` : "";

  // Use AI to break the narration into precise time-segmented choreography
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  let choreography = "";

  if (LOVABLE_API_KEY) {
    try {
      const choreographyPrompt = `You are a professional video director. Given a narration script and product details, create an EXTREMELY detailed second-by-second video direction.

PRODUCT: "${sanitizePrompt(productName)}"
PRODUCT DESCRIPTION: "${sanitizePrompt(description)}"
PRODUCT INTERACTION: ${productInteraction ? sanitizePrompt(productInteraction) : "presenter holds and shows the product"}
PRODUCT CLOSE-UP DETAILS: ${brollVisual ? sanitizePrompt(brollVisual) : "product packaging, label, branding"}
NARRATION SCRIPT: "${sanitizePrompt(narration)}"
VIDEO LENGTH: ${videoLength} seconds
PRESENTER: ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}
${sceneLabel ? `SCENE CONTEXT: ${sceneLabel}` : ""}
${sceneDirection ? `SCENE DIRECTION: ${sceneDirection}` : ""}

Break the narration into 3 time segments and for EACH segment specify:
1. The EXACT words being spoken during that segment
2. The PRECISE physical actions of the presenter (hand movements, product positioning, facial expressions, body language)
3. The EXACT product state (how it's held, what side faces camera, is it being opened/used/applied)
4. Camera framing details

RULES:
- The product "${sanitizePrompt(productName)}" must be PHYSICALLY PRESENT and visible in EVERY segment
- The presenter must be actively USING or DEMONSTRATING the product, not just holding it passively
- Product interaction must match its type (skincare = apply on skin, drink = taste it, gadget = show screen, etc.)
- After the last spoken word, the presenter must STOP talking, smile, and hold the product up
- Single continuous shot, no cuts, no transitions
- Medium shot waist-up framing throughout

Return your response as a JSON object with this exact structure:
{
  "segments": [
    {
      "timeRange": "0-${Math.round(videoLength/3)}s",
      "spokenWords": "exact words spoken during this segment",
      "presenterAction": "detailed physical action description",
      "productState": "exactly how the product is positioned/used",
      "facialExpression": "specific expression",
      "handPosition": "specific hand/arm positioning"
    }
  ],
  "silentOutro": {
    "timeRange": "Xs-${videoLength}s",
    "presenterAction": "what happens after narration ends",
    "productState": "final product position"
  }
}`;

      const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            { role: "system", content: "You are a meticulous video director. Return ONLY valid JSON, no markdown." },
            { role: "user", content: choreographyPrompt },
          ],
        }),
      });

      if (aiResp.ok) {
        const aiData = await aiResp.json();
        const rawContent = aiData.choices?.[0]?.message?.content || "";
        const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          const segments = parsed.segments || [];
          const silentOutro = parsed.silentOutro;

          choreography = "\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):\n";
          for (const seg of segments) {
            choreography += `\n[${seg.timeRange}]\n`;
            choreography += `  SPOKEN: "${seg.spokenWords}"\n`;
            choreography += `  ACTION: ${seg.presenterAction}\n`;
            choreography += `  PRODUCT: ${seg.productState}\n`;
            choreography += `  EXPRESSION: ${seg.facialExpression}\n`;
            choreography += `  HANDS: ${seg.handPosition}\n`;
          }
          if (silentOutro) {
            choreography += `\n[${silentOutro.timeRange}] — SILENT OUTRO (NO TALKING)\n`;
            choreography += `  ACTION: ${silentOutro.presenterAction}\n`;
            choreography += `  PRODUCT: ${silentOutro.productState}\n`;
          }
          console.log(`[Choreography] AI-generated detailed direction for scene`);
        }
      } else {
        console.warn(`[Choreography] AI call failed [${aiResp.status}], using fallback`);
      }
    } catch (choreoErr) {
      console.warn("[Choreography] Error generating detailed direction, using fallback:", choreoErr);
    }
  }

  // Fallback choreography
  if (!choreography) {
    const seg1End = Math.round(videoLength / 3);
    const seg2End = Math.round((videoLength * 2) / 3);
    const narrationWords = narration.split(/\s+/);
    const wordsPerSeg = Math.ceil(narrationWords.length / 3);
    const seg1Words = narrationWords.slice(0, wordsPerSeg).join(" ");
    const seg2Words = narrationWords.slice(wordsPerSeg, wordsPerSeg * 2).join(" ");
    const seg3Words = narrationWords.slice(wordsPerSeg * 2).join(" ");

    choreography = `\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):

[0-${seg1End}s] — HOOK
  SPOKEN: "${sanitizePrompt(seg1Words)}"
  ACTION: The presenter picks up the product "${sanitizePrompt(productName)}" and holds it next to ${possessive} face, looking directly at camera with an excited/friendly expression.
  PRODUCT: Held in one hand at chest/face level, label clearly visible and readable.
  EXPRESSION: Friendly, enthusiastic, like sharing a secret with a friend.
  HANDS: One hand holds product, other hand may gesture naturally while talking.

[${seg1End}-${seg2End}s] — DEMO
  SPOKEN: "${sanitizePrompt(seg2Words)}"
  ACTION: ${productInteraction ? sanitizePrompt(productInteraction) : `The presenter actively demonstrates the product.`}
  PRODUCT: Being actively used/applied/demonstrated.
  EXPRESSION: Focused and genuine, showing real satisfaction.
  HANDS: Both hands interact with the product.

[${seg2End}-${videoLength}s] — CTA + SILENT OUTRO
  SPOKEN: "${sanitizePrompt(seg3Words)}" — then STOP TALKING.
  ACTION: The presenter holds the product up closer to camera for final showcase, then STOPS talking and smiles.
  PRODUCT: Held closer to camera, label/branding clearly visible.
  EXPRESSION: Confident smile after CTA.
  HANDS: Both hands presenting the product forward toward the camera.`;
  }

  const prompt = `Create a ${videoLength}-second UGC-style video ad in ${orient} format.
${sceneLabel ? `\n${sceneLabel}\n` : ""}
PRESENTER: A real ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}, wearing ${appearance.clothing}, in ${setting}. Waist-up medium shot framing throughout the entire video.

PRODUCT: "${sanitizePrompt(productName)}"
${description ? `DESCRIPTION: ${sanitizePrompt(description)}` : ""}${priceTag ? `\nPRICE: ${priceTag}` : ""}

FILMING STYLE: Single continuous shot, smartphone-selfie UGC style, natural indoor lighting, no cuts, no transitions. The camera stays in a FIXED position — medium shot, waist-up. The presenter talks directly to camera.

VOICEOVER LANGUAGE & DIALECT (CRITICAL — MUST FOLLOW EXACTLY): The presenter speaks ONLY in ${langLabel}${dialect ? `. The dialect is ${dialect} — the voiceover MUST sound like a NATIVE ${dialect} speaker. Every word, intonation, and accent must be authentically ${dialect}. Do NOT use Modern Standard Arabic (فصحى) or any other dialect. The viewer must immediately recognize this as ${dialect} speech` : ""}. The narration below is what ${pronoun} says:
"${sanitizePrompt(narration)}"
${choreography}

ABSOLUTE RULES (VIOLATION = FAILURE):
1. PRODUCT CONSISTENCY: The product from the first frame image must remain IDENTICAL throughout — same shape, color, size, packaging, branding. The product must NEVER change, morph, disappear, or be replaced.
2. PRODUCT VISIBILITY: The product "${sanitizePrompt(productName)}" must be physically present and visible in the presenter's hands for ALL ${videoLength} seconds. It must NEVER leave the frame.
3. FACE VISIBILITY: The presenter's face must be fully visible at all times. Mouth clearly moving in sync with the narration. Eyes looking at camera.
4. CONTINUOUS SPEAKING: The presenter must be talking for 90-95% of the video duration. The voiceover is sped up by 10% so the narration is dense and fills almost the entire video. There should be virtually NO dead silence — only very brief natural pauses between sentences. After the LAST word, the presenter closes ${possessive} mouth, smiles, and holds the product up silently for only 1-2 seconds maximum. NO random mouth movements, NO gibberish after the script ends.
5. VOICE SPEED: The presenter speaks at a slightly FASTER than normal pace — energetic and engaging, like an excited person recommending a product to a friend. NOT slow and dramatic. Quick, natural, conversational pace.
6. NO OVERLAYS: Zero text overlays, zero subtitles, zero watermarks, zero logos, zero graphics of any kind.
7. SINGLE SHOT: One continuous take. No scene cuts, no dissolves, no transitions, no camera angle changes.
8. FRAMING: Medium shot, waist-up. The presenter's head should be in the upper third of the frame. NEVER a close-up of just the face. NEVER a wide shot showing legs.
9. REALISM: Photorealistic quality. Authentic UGC feel — not polished corporate advertising. Natural skin texture, natural lighting with soft shadows.
10. AUDIO: NO background music whatsoever. The ONLY audio must be the presenter's voiceover narration. Zero music, zero sound effects, zero ambient sounds.`;

  return prompt;
}

/* ── Generate first frame image ──────────────────────────── */

async function generateFirstFrame(args: {
  projectId: string;
  productImageUrl: string;
  productName: string;
  productDescription: string;
  presenterGender: string;
  ageRange: string;
  language: string;
  dialect?: string;
  targetCountry: string;
  aspectRatio: string;
  frameDescription: string;
  storageSuffix: string;
  referenceFrameUrl?: string; // Pass scene 1's frame for character consistency in scene 2
  sb: any;
}): Promise<string | null> {
  const { projectId, productImageUrl, productName, productDescription, presenterGender, ageRange, language, dialect, targetCountry, aspectRatio, frameDescription, storageSuffix, referenceFrameUrl, sb } = args;
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) return null;

  try {
    const appearance = getPresenterAppearance(language, dialect, targetCountry);
    const setting = getProductSetting(productName, productDescription);
    const genderLabel = (presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
    const orient = aspectRatio === "16:9" ? "landscape 16:9" : aspectRatio === "1:1" ? "square 1:1" : "portrait 9:16";

    const characterConsistencyNote = referenceFrameUrl
      ? `CRITICAL CHARACTER CONSISTENCY: The presenter must be the EXACT SAME person as in the reference image — same face, same skin tone, same hair style, same clothing, same body type. Only the POSE and PRODUCT INTERACTION should change.`
      : "";

    const framePrompt = `Generate a photorealistic ${orient} image of a ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}, wearing ${appearance.clothing}, in ${setting}. ${frameDescription} The product must look EXACTLY like the product reference image — same shape, color, packaging, branding, and details. Medium shot, waist-up framing, natural lighting, the ${genderLabel} is looking at the camera. UGC selfie-style, authentic feel. No text overlays, no watermarks. ${characterConsistencyNote}`;

    console.log(`[FirstFrame] Generating ${storageSuffix} for project ${projectId}`);

    // Build message content with product image + optional reference frame
    const contentParts: any[] = [
      { type: "text", text: framePrompt },
      { type: "image_url", image_url: { url: productImageUrl } },
    ];
    if (referenceFrameUrl) {
      contentParts.push({ type: "image_url", image_url: { url: referenceFrameUrl } });
    }

    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3.1-flash-image-preview",
        messages: [{ role: "user", content: contentParts }],
        modalities: ["image", "text"],
      }),
    });

    if (aiResp.ok) {
      const aiData = await aiResp.json();
      const base64Image = aiData.choices?.[0]?.message?.images?.[0]?.image_url?.url;

      if (base64Image) {
        const base64Data = base64Image.replace(/^data:image\/\w+;base64,/, "");
        const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
        const storagePath = `video-ads/${projectId}/${storageSuffix}`;

        await sb.storage.from("landing-images").upload(storagePath, imageBytes, {
          contentType: "image/png",
          upsert: true,
        });

        const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
        console.log(`[FirstFrame] Generated and stored: ${urlData.publicUrl}`);
        return urlData.publicUrl;
      } else {
        console.warn(`[FirstFrame] No image returned for ${storageSuffix}`);
      }
    } else {
      const errText = await aiResp.text();
      console.warn(`[FirstFrame] AI failed [${aiResp.status}]: ${errText.substring(0, 200)}`);
    }
  } catch (frameErr) {
    console.warn(`[FirstFrame] Error generating ${storageSuffix}:`, frameErr);
  }
  return null;
}

/* ── AI scene planner for 30s videos ──────────────────── */

async function planScenes(args: {
  narration: string;
  productName: string;
  description: string;
  productInteraction?: string;
  presenterGender: string;
}): Promise<{ scene1Narration: string; scene2Narration: string; scene1FrameDesc: string; scene2FrameDesc: string; scene1Direction: string; scene2Direction: string } | null> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) return null;

  try {
    const genderLabel = args.presenterGender?.toLowerCase() === "female" ? "woman" : "man";
    const pronoun = args.presenterGender?.toLowerCase() === "female" ? "She" : "He";

    const prompt = `You are a professional UGC video director. Split this 30-second narration into TWO 15-second scenes.

PRODUCT: "${sanitizePrompt(args.productName)}"
DESCRIPTION: "${sanitizePrompt(args.description)}"
PRODUCT INTERACTION: ${args.productInteraction ? sanitizePrompt(args.productInteraction) : "presenter holds and shows the product"}
PRESENTER: ${genderLabel}

FULL NARRATION (30 seconds):
"${sanitizePrompt(args.narration)}"

Split the narration at a NATURAL pause point (between sentences). Each half must be roughly equal in word count.

SCENE 1 (first 15 seconds) — "Hook & Introduction":
- The presenter holds the product, shows it to camera, talks about it enthusiastically
- ${pronoun} is holding the product near their face/chest, showing the packaging/label
- Energy: excited, friendly, like discovering something amazing

SCENE 2 (second 15 seconds) — "Demo & CTA":  
- The presenter is now ACTIVELY USING the product (applying it, opening it, demonstrating it)
- ${pronoun} has a different pose — physically interacting with the product, not just holding it
- Energy: focused during demo, then confident for the CTA

Return a JSON object:
{
  "scene1Narration": "exact words for scene 1 (first ~half of narration)",
  "scene2Narration": "exact words for scene 2 (second ~half of narration)",
  "scene1FrameDesc": "description of the FIRST FRAME of scene 1 — how the presenter is posed, holding the product, expression (for AI image generation)",
  "scene2FrameDesc": "description of the FIRST FRAME of scene 2 — different pose, actively using/applying the product (for AI image generation)",
  "scene1Direction": "brief directing note for scene 1 video generation",
  "scene2Direction": "brief directing note for scene 2 video generation"
}`;

    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "You are a meticulous video director. Return ONLY valid JSON, no markdown." },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (aiResp.ok) {
      const aiData = await aiResp.json();
      const rawContent = aiData.choices?.[0]?.message?.content || "";
      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        console.log(`[ScenePlanner] Successfully split narration into 2 scenes`);
        return parsed;
      }
    }
    console.warn("[ScenePlanner] AI call failed, using fallback split");
  } catch (err) {
    console.warn("[ScenePlanner] Error:", err);
  }
  return null;
}

/* ── Fire a single Kie.ai video job ──────────────────── */

function fireVeoJob(args: {
  supabaseUrl: string;
  supabaseServiceKey: string;
  projectId: string;
  prompt: string;
  aspectRatio: string;
  durationSeconds: number;
  referenceImageUrl: string | null;
  sceneIndex: number;
  totalScenes: number;
}) {
  const { supabaseUrl, supabaseServiceKey, projectId, prompt, aspectRatio, durationSeconds, referenceImageUrl, sceneIndex, totalScenes } = args;
  const veoFunctionUrl = `${supabaseUrl}/functions/v1/generate-veo-video`;
  const veoBody = {
    projectId,
    prompt,
    aspectRatio,
    durationSeconds,
    referenceImageUrl,
    sceneIndex,
    totalScenes,
  };

  const label = referenceImageUrl ? "image-to-video" : "text-to-video";
  console.log(`[Sora2] Firing ${label} scene ${sceneIndex + 1}/${totalScenes} for project ${projectId} (${durationSeconds}s, ${aspectRatio})`);

  return fetch(veoFunctionUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
    body: JSON.stringify(veoBody),
  })
    .then(async (response) => {
      const responseText = await response.text();
      if (!response.ok) throw new Error(`Kie.ai start failed [${response.status}]: ${responseText}`);
      console.log(`Kie.ai scene ${sceneIndex} acknowledged [${response.status}]: ${responseText.slice(0, 300)}`);
    })
    .catch((err) => console.error(`Kie.ai scene ${sceneIndex} error:`, err));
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

    const description = productDescription || descAlias || "";

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const resolved = resolveDialectFromCountry(targetCountry, rawDialect, rawLanguage);
    const language = resolved.language;
    const dialect = resolved.dialect;

    let narration = cleanNarrationText(script?.narration || "");
    const veoAspectRatio = videoSize || "9:16";
    const effectiveVideoLength = videoLength || 15;

    // Get product image
    const { data: existingProject } = await sb.from("projects").select("image_url").eq("id", projectId).single();
    const productImageUrl = existingProject?.image_url || null;

    // ─── 30s+ videos: 2-scene pipeline ───
    if (effectiveVideoLength >= 30) {
      console.log(`[Orchestrator] 30s video — using 2-scene pipeline for project ${projectId}`);

      // Step 1: AI scene planner — split narration + generate frame descriptions
      const scenePlan = await planScenes({
        narration,
        productName,
        description,
        productInteraction: script?.productInteraction,
        presenterGender: presenterGender || "female",
      });

      const scene1Narration = scenePlan?.scene1Narration || narration.split(/(?<=[.!?。])\s+/).slice(0, Math.ceil(narration.split(/(?<=[.!?。])\s+/).length / 2)).join(" ");
      const scene2Narration = scenePlan?.scene2Narration || narration.split(/(?<=[.!?。])\s+/).slice(Math.ceil(narration.split(/(?<=[.!?。])\s+/).length / 2)).join(" ");

      const scene1FrameDesc = scenePlan?.scene1FrameDesc || `${presenterGender === "female" ? "She" : "He"} is holding and presenting the product shown in the reference image near ${presenterGender === "female" ? "her" : "his"} face with a friendly, excited expression.`;
      const scene2FrameDesc = scenePlan?.scene2FrameDesc || `${presenterGender === "female" ? "She" : "He"} is actively using/applying the product — physically interacting with it, demonstrating how it works, with a focused and satisfied expression.`;

      const scene1Direction = scenePlan?.scene1Direction || "Presenter introduces and shows the product enthusiastically";
      const scene2Direction = scenePlan?.scene2Direction || "Presenter demonstrates and uses the product, then delivers CTA";

      // Step 2: Generate first frame for Scene 1
      let firstFrame1Url: string | null = null;
      if (productImageUrl) {
        firstFrame1Url = await generateFirstFrame({
          projectId,
          productImageUrl,
          productName, productDescription: description,
          presenterGender: presenterGender || "female",
          ageRange: ageRange || "25-35",
          language, dialect, targetCountry,
          aspectRatio: veoAspectRatio,
          frameDescription: scene1FrameDesc,
          storageSuffix: "first-frame-scene1.png",
          sb,
        });
      }

      // Step 3: Generate first frame for Scene 2 (pass scene 1 frame for character consistency)
      let firstFrame2Url: string | null = null;
      if (productImageUrl) {
        firstFrame2Url = await generateFirstFrame({
          projectId,
          productImageUrl,
          productName, productDescription: description,
          presenterGender: presenterGender || "female",
          ageRange: ageRange || "25-35",
          language, dialect, targetCountry,
          aspectRatio: veoAspectRatio,
          frameDescription: scene2FrameDesc,
          storageSuffix: "first-frame-scene2.png",
          referenceFrameUrl: firstFrame1Url || undefined,
          sb,
        });
      }

      // Step 4: Build detailed prompts for each scene
      const [prompt1, prompt2] = await Promise.all([
        buildScenePrompt({
          productName, description, narration: scene1Narration, price, currency,
          presenterGender: presenterGender || "female", ageRange: ageRange || "25-35",
          language, dialect, targetCountry, aspectRatio: veoAspectRatio,
          videoLength: 15,
          brollVisual: script?.brollVisual, productInteraction: script?.productInteraction,
          sceneLabel: "SCENE 1 of 2 — Hook & Introduction (first 15 seconds of a 30-second video)",
          sceneDirection: scene1Direction,
        }),
        buildScenePrompt({
          productName, description, narration: scene2Narration, price, currency,
          presenterGender: presenterGender || "female", ageRange: ageRange || "25-35",
          language, dialect, targetCountry, aspectRatio: veoAspectRatio,
          videoLength: 15,
          brollVisual: script?.brollVisual, productInteraction: script?.productInteraction,
          sceneLabel: "SCENE 2 of 2 — Demo & CTA (second 15 seconds of a 30-second video)",
          sceneDirection: scene2Direction,
        }),
      ]);

      // Step 5: Save pipeline config with 2 scenes
      const sceneConfigs = [
        {
          prompt: prompt1, sceneType: "hook", timestamp: "0:00",
          visual: description || "", textOverlay: "", narration: scene1Narration,
          durationMs: 15000, durationSeconds: 15,
        },
        {
          prompt: prompt2, sceneType: "demo_cta", timestamp: "0:15",
          visual: description || "", textOverlay: "", narration: scene2Narration,
          durationMs: 15000, durationSeconds: 15,
        },
      ];

      await sb.from("projects").update({
        text_content: {
          intake_inputs: {
            dialect, videoType: "ugc", videoSize: videoSize || "9:16", videoLength: effectiveVideoLength,
            presenterGender, ageRange,
            selectedScript: { ...script, narration },
            conversionOverlay: conversionOverlay ?? false,
          },
          pipeline: {
            totalScenes: 2,
            sceneConfigs,
            aspectRatio: veoAspectRatio,
            pipelineModel: "sora2",
            completedScenes: 0,
          },
        },
        generated_images: [
          {
            url: firstFrame1Url || productImageUrl || "", videoUrl: null,
            type: "video_scene", sceneType: "hook", sceneIndex: 0,
            timestamp: "0:00", visual: description || "", textOverlay: "",
            narration: scene1Narration, transition: "none",
            durationMs: 15000, videoDurationSeconds: 15,
          },
          {
            url: firstFrame2Url || productImageUrl || "", videoUrl: null,
            type: "video_scene", sceneType: "demo_cta", sceneIndex: 1,
            timestamp: "0:15", visual: description || "", textOverlay: "",
            narration: scene2Narration, transition: "none",
            durationMs: 15000, videoDurationSeconds: 15,
          },
        ],
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      // Step 6: Fire both Kie.ai jobs
      EdgeRuntime.waitUntil(
        Promise.all([
          fireVeoJob({
            supabaseUrl, supabaseServiceKey, projectId,
            prompt: prompt1, aspectRatio: veoAspectRatio, durationSeconds: 15,
            referenceImageUrl: firstFrame1Url, sceneIndex: 0, totalScenes: 2,
          }),
          fireVeoJob({
            supabaseUrl, supabaseServiceKey, projectId,
            prompt: prompt2, aspectRatio: veoAspectRatio, durationSeconds: 15,
            referenceImageUrl: firstFrame2Url, sceneIndex: 1, totalScenes: 2,
          }),
        ])
      );

      console.log(`Video ad orchestrator done. 2-scene pipeline queued for 30s video.`);
      return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: 2, pipelineModel: "sora2" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── 15s videos: single scene pipeline (existing logic) ───
    const videoPrompt = await buildScenePrompt({
      productName, description, narration, price, currency,
      presenterGender: presenterGender || "female", ageRange: ageRange || "25-35",
      language, dialect, targetCountry, aspectRatio: veoAspectRatio,
      videoLength: effectiveVideoLength,
      brollVisual: script?.brollVisual, productInteraction: script?.productInteraction,
    });

    let firstFrameUrl: string | null = null;
    if (productImageUrl) {
      firstFrameUrl = await generateFirstFrame({
        projectId,
        productImageUrl,
        productName, productDescription: description,
        presenterGender: presenterGender || "female",
        ageRange: ageRange || "25-35",
        language, dialect, targetCountry,
        aspectRatio: veoAspectRatio,
        frameDescription: `${(presenterGender || "female").toLowerCase() === "female" ? "She" : "He"} is holding and presenting the product shown in the reference image. ${(presenterGender || "female").toLowerCase() === "female" ? "She" : "He"} looks at the camera with a friendly expression.`,
        storageSuffix: "first-frame.png",
        sb,
      });
    }

    const sceneConfig = {
      prompt: videoPrompt, sceneType: "full", timestamp: "0:00",
      visual: description || "", textOverlay: "", narration,
      durationMs: effectiveVideoLength * 1000, durationSeconds: effectiveVideoLength,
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
        url: firstFrameUrl || productImageUrl || "", videoUrl: null,
        type: "video_scene", sceneType: "full", sceneIndex: 0,
        timestamp: "0:00", visual: description || "", textOverlay: "",
        narration, transition: "none",
        durationMs: effectiveVideoLength * 1000, videoDurationSeconds: effectiveVideoLength,
      }],
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    EdgeRuntime.waitUntil(
      fireVeoJob({
        supabaseUrl, supabaseServiceKey, projectId,
        prompt: videoPrompt, aspectRatio: veoAspectRatio, durationSeconds: effectiveVideoLength,
        referenceImageUrl: firstFrameUrl, sceneIndex: 0, totalScenes: 1,
      })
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
