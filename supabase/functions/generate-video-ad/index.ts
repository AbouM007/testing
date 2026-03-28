import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/* ── Country → Language + Dialect/Accent mapping ──────────────────────────── */

const ORCHESTRATOR_COUNTRY_DIALECT: Record<string, { language: string; dialect: string }> = {
  // Arabic countries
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
  libya: { language: "Arabic", dialect: "Libyan Arabic" },
  sudan: { language: "Arabic", dialect: "Sudanese Arabic" },
  // English countries
  "united states": { language: "English", dialect: "American English" },
  "united kingdom": { language: "English", dialect: "British English" },
  canada: { language: "English", dialect: "Canadian English" },
  australia: { language: "English", dialect: "Australian English" },
  "new zealand": { language: "English", dialect: "New Zealand English" },
  ireland: { language: "English", dialect: "Irish English" },
  "south africa": { language: "English", dialect: "South African English" },
  nigeria: { language: "English", dialect: "Nigerian English" },
  ghana: { language: "English", dialect: "Ghanaian English" },
  kenya: { language: "English", dialect: "Kenyan English" },
  india: { language: "English", dialect: "Indian English" },
  pakistan: { language: "English", dialect: "Pakistani English" },
  philippines: { language: "English", dialect: "Filipino English" },
  singapore: { language: "English", dialect: "Singaporean English" },
  // French countries
  france: { language: "French", dialect: "Metropolitan French" },
  belgium: { language: "French", dialect: "Belgian French" },
  switzerland: { language: "French", dialect: "Swiss French" },
  senegal: { language: "French", dialect: "Senegalese French" },
  cameroon: { language: "French", dialect: "Cameroonian French" },
  "congo (drc)": { language: "French", dialect: "Congolese French" },
  mali: { language: "French", dialect: "Malian French" },
  haiti: { language: "French", dialect: "Haitian French" },
  madagascar: { language: "French", dialect: "Malagasy French" },
  // Spanish countries
  spain: { language: "Spanish", dialect: "Castilian Spanish" },
  mexico: { language: "Spanish", dialect: "Mexican Spanish" },
  colombia: { language: "Spanish", dialect: "Colombian Spanish" },
  argentina: { language: "Spanish", dialect: "Argentine Spanish" },
  chile: { language: "Spanish", dialect: "Chilean Spanish" },
  peru: { language: "Spanish", dialect: "Peruvian Spanish" },
  venezuela: { language: "Spanish", dialect: "Venezuelan Spanish" },
  cuba: { language: "Spanish", dialect: "Cuban Spanish" },
  // Portuguese countries
  portugal: { language: "Portuguese", dialect: "European Portuguese" },
  brazil: { language: "Portuguese", dialect: "Brazilian Portuguese" },
  angola: { language: "Portuguese", dialect: "Angolan Portuguese" },
  // German countries
  germany: { language: "German", dialect: "Standard German" },
  austria: { language: "German", dialect: "Austrian German" },
  // Others
  turkey: { language: "Turkish", dialect: "Turkish" },
  italy: { language: "Italian", dialect: "Italian" },
  netherlands: { language: "Dutch", dialect: "Dutch" },
  russia: { language: "Russian", dialect: "Russian" },
  japan: { language: "Japanese", dialect: "Japanese" },
  "south korea": { language: "Korean", dialect: "Korean" },
  thailand: { language: "Thai", dialect: "Thai" },
  vietnam: { language: "Vietnamese", dialect: "Vietnamese" },
  indonesia: { language: "Indonesian", dialect: "Indonesian" },
  poland: { language: "Polish", dialect: "Polish" },
  romania: { language: "Romanian", dialect: "Romanian" },
  greece: { language: "Greek", dialect: "Greek" },
};

function resolveDialectFromCountry(targetCountry?: string, dialect?: string, language?: string): { language: string; dialect?: string } {
  if (dialect) return { language: language || dialect.split(" ")[0], dialect };
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && ORCHESTRATOR_COUNTRY_DIALECT[country]) return ORCHESTRATOR_COUNTRY_DIALECT[country];
  if (language) return { language, dialect: undefined };
  return { language: "English", dialect: "American English" };
}

/* ── Presenter appearance ──────────────────────────────── */

const COUNTRY_ETHNICITY: Record<string, { ethnicity: string; clothing: string }> = {
  // Arabic
  "Moroccan Darija": { ethnicity: "Moroccan North African, olive/tan skin, dark brown eyes, dark hair", clothing: "modern casual clothing" },
  "Algerian Arabic": { ethnicity: "Algerian North African, olive/tan skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Tunisian Arabic": { ethnicity: "Tunisian North African, olive/Mediterranean skin, dark eyes", clothing: "modern casual clothing" },
  "Egyptian Arabic": { ethnicity: "Egyptian, light brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Saudi Arabic": { ethnicity: "Saudi Arabian Gulf, light brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Gulf Arabic": { ethnicity: "Gulf Arab Emirati/Khaliji, light brown skin, dark eyes", clothing: "modern casual clothing" },
  "Levantine Arabic": { ethnicity: "Levantine Arab (Syrian/Lebanese/Jordanian), fair to olive skin, dark eyes", clothing: "modern casual clothing" },
  "Libyan Arabic": { ethnicity: "Libyan North African, olive/tan skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Sudanese Arabic": { ethnicity: "Sudanese, dark brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  // English
  "American English": { ethnicity: "American, diverse appearance", clothing: "modern casual clothing" },
  "British English": { ethnicity: "British, fair skin", clothing: "modern casual clothing" },
  "Canadian English": { ethnicity: "Canadian, diverse appearance", clothing: "modern casual clothing" },
  "Australian English": { ethnicity: "Australian, fair/tan skin", clothing: "modern casual clothing" },
  "South African English": { ethnicity: "South African, diverse appearance", clothing: "modern casual clothing" },
  "Nigerian English": { ethnicity: "Nigerian, dark brown skin, dark eyes", clothing: "modern casual clothing" },
  "Ghanaian English": { ethnicity: "Ghanaian, dark brown skin, dark eyes", clothing: "modern casual clothing" },
  "Kenyan English": { ethnicity: "Kenyan, dark brown skin, dark eyes", clothing: "modern casual clothing" },
  "Indian English": { ethnicity: "Indian, brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Pakistani English": { ethnicity: "Pakistani, light brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Filipino English": { ethnicity: "Filipino, light brown skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  // French
  "Metropolitan French": { ethnicity: "French European, fair skin", clothing: "modern casual clothing" },
  "Senegalese French": { ethnicity: "Senegalese, dark brown skin, dark eyes", clothing: "modern casual clothing" },
  "Cameroonian French": { ethnicity: "Cameroonian, dark brown skin, dark eyes", clothing: "modern casual clothing" },
  "Congolese French": { ethnicity: "Congolese, dark brown skin, dark eyes", clothing: "modern casual clothing" },
  "Haitian French": { ethnicity: "Haitian, dark brown skin, dark eyes", clothing: "modern casual clothing" },
  // Spanish
  "Castilian Spanish": { ethnicity: "Spanish European, fair/olive skin, dark hair", clothing: "modern casual clothing" },
  "Mexican Spanish": { ethnicity: "Mexican, tan/olive skin, dark eyes, dark hair", clothing: "modern casual clothing" },
  "Colombian Spanish": { ethnicity: "Colombian, diverse appearance, tan skin", clothing: "modern casual clothing" },
  "Argentine Spanish": { ethnicity: "Argentine, fair/olive skin", clothing: "modern casual clothing" },
  // Portuguese
  "Brazilian Portuguese": { ethnicity: "Brazilian, diverse appearance, tan skin", clothing: "modern casual clothing" },
  "European Portuguese": { ethnicity: "Portuguese European, fair/olive skin", clothing: "modern casual clothing" },
  // Others
  "Turkish": { ethnicity: "Turkish, olive skin, dark hair, dark eyes", clothing: "modern casual clothing" },
  "Standard German": { ethnicity: "German, fair skin, light eyes", clothing: "modern casual clothing" },
  "Italian": { ethnicity: "Italian, olive/fair skin, dark hair", clothing: "modern casual clothing" },
  "Japanese": { ethnicity: "Japanese, East Asian features, fair skin", clothing: "modern casual clothing" },
  "Korean": { ethnicity: "Korean, East Asian features, fair skin", clothing: "modern casual clothing" },
  "Thai": { ethnicity: "Thai, Southeast Asian, tan skin, dark hair", clothing: "modern casual clothing" },
  "Vietnamese": { ethnicity: "Vietnamese, East/Southeast Asian, fair skin", clothing: "modern casual clothing" },
  "Indonesian": { ethnicity: "Indonesian, Southeast Asian, tan skin, dark hair", clothing: "modern casual clothing" },
  "Russian": { ethnicity: "Russian, fair skin, light eyes", clothing: "modern casual clothing" },
};

function getPresenterAppearance(language: string, dialect?: string, targetCountry?: string): { ethnicity: string; clothing: string } {
  if (dialect && COUNTRY_ETHNICITY[dialect]) return COUNTRY_ETHNICITY[dialect];
  const country = (targetCountry || "").trim().toLowerCase();
  // Try to find via the orchestrator dialect map
  if (country && ORCHESTRATOR_COUNTRY_DIALECT[country]) {
    const key = ORCHESTRATOR_COUNTRY_DIALECT[country].dialect;
    if (COUNTRY_ETHNICITY[key]) return COUNTRY_ETHNICITY[key];
  }
  const l = (language || "").toLowerCase();
  if (l.includes("arabic") || l.includes("darija")) return COUNTRY_ETHNICITY["Egyptian Arabic"];
  if (l.includes("french")) return COUNTRY_ETHNICITY["Metropolitan French"];
  if (l.includes("spanish")) return COUNTRY_ETHNICITY["Castilian Spanish"];
  if (l.includes("portuguese")) return COUNTRY_ETHNICITY["Brazilian Portuguese"];
  if (l.includes("turkish")) return COUNTRY_ETHNICITY["Turkish"];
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
  sceneLabel?: string;
  sceneDirection?: string;
  is30sScene?: boolean;
  sb?: any;
  projectId?: string;
}): Promise<string> {
  const { productName, description, narration, price, currency, presenterGender, ageRange, language, dialect, targetCountry, aspectRatio, videoLength, brollVisual, productInteraction, sceneLabel, sceneDirection, is30sScene, sb, projectId } = args;
  const appearance = getPresenterAppearance(language, dialect, targetCountry);
  const setting = getProductSetting(productName, description);
  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const pronoun = presenterGender?.toLowerCase() === "female" ? "she" : "he";
  const possessive = presenterGender?.toLowerCase() === "female" ? "her" : "his";
  const orient = aspectRatio === "16:9" ? "16:9 horizontal/landscape" : aspectRatio === "1:1" ? "1:1 square" : "9:16 vertical/portrait";
  const langLabel = dialect || language;
  const priceTag = price && currency ? `${price} ${currency}` : "";

  // ── A-roll / B-roll / A-roll choreography for 15s standalone videos ──
  const useABA = !is30sScene && videoLength <= 15;

  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  let choreography = "";

  if (LOVABLE_API_KEY) {
    try {
      const segmentStructure = useABA
        ? `This is a 3-SEGMENT video with smooth camera transitions (A-roll → B-roll → A-roll):

SEGMENT 1 — A-ROLL HOOK (0-4 seconds):
- Medium shot, waist-up of the presenter facing camera
- The presenter picks up the product and starts talking excitedly about it
- UGC selfie-style, natural feel

SEGMENT 2 — B-ROLL PRODUCT DEMO (4-10 seconds):
- Camera SMOOTHLY transitions to a CLOSE-UP of the product being used/demonstrated
- The presenter's HANDS are visible actively using the product
- The voiceover CONTINUES in the background — the presenter keeps talking but the camera focuses on the product
- Show the product features, packaging, label, texture, or it being applied/used
- ${brollVisual ? `Product close-up details: ${sanitizePrompt(brollVisual)}` : "Show the product in use, its features and details"}
- ${productInteraction ? `How the product is used: ${sanitizePrompt(productInteraction)}` : "The product is being actively used/demonstrated"}

SEGMENT 3 — A-ROLL CTA (10-15 seconds):
- Camera SMOOTHLY transitions back to the presenter's face (medium shot, waist-up)
- The presenter delivers the final call-to-action directly to camera
- Ends with a confident smile holding the product up`
        : is30sScene
          ? (() => {
              // Determine scene-specific structure from sceneLabel
              const isScene2 = sceneLabel?.includes("SCENE 2");
              if (isScene2) {
                // Scene 2: 7s A-roll + 4s B-roll + 4s A-roll CTA
                return `This is a 3-SEGMENT video with A-roll, B-roll, and A-roll CTA:

SEGMENT 1 — A-ROLL (0-7 seconds):
- Medium shot, waist-up of the presenter facing camera
- The presenter holds the product and continues demonstrating it with confidence
- Same energy and tone as the previous scene — this is a continuation
- UGC selfie-style, natural feel, looking at camera

SEGMENT 2 — B-ROLL PRODUCT DEMO (7-11 seconds):
- Camera SMOOTHLY transitions to a CLOSE-UP of the product being used/demonstrated
- The presenter's HANDS are visible actively using the product
- The voiceover CONTINUES — the presenter keeps talking but camera focuses on the product
- ${brollVisual ? `Product close-up details: ${sanitizePrompt(brollVisual)}` : "Show the product in use, features and details"}
- ${productInteraction ? `How the product is used: ${sanitizePrompt(productInteraction)}` : "The product is being actively used/demonstrated"}

SEGMENT 3 — A-ROLL CTA (11-15 seconds):
- Camera SMOOTHLY transitions back to the presenter's face (medium shot, waist-up)
- The presenter delivers the final call-to-action directly to camera
- After last word, the presenter smiles confidently holding the product up`;
              } else {
                // Scene 1: 60% A-roll (0-9s) + 40% B-roll (9-15s)
                return `This is a 2-SEGMENT video with A-roll and B-roll:

SEGMENT 1 — A-ROLL (0-9 seconds):
- Medium shot, waist-up of the presenter facing camera
- The presenter picks up the product and talks about it excitedly
- This is the HOOK — energetic, attention-grabbing, draw the viewer in
- UGC selfie-style, natural feel, looking at camera

SEGMENT 2 — B-ROLL (9-15 seconds):
- Camera SMOOTHLY transitions to a CLOSE-UP of the product being used/demonstrated
- The presenter's HANDS are visible actively using the product
- The voiceover CONTINUES — the presenter keeps talking but camera focuses on the product
- ${brollVisual ? `Product close-up details: ${sanitizePrompt(brollVisual)}` : "Show the product in use, features and details"}
- ${productInteraction ? `How the product is used: ${sanitizePrompt(productInteraction)}` : "The product is being actively used/demonstrated"}`;
              }
            })()
          : `Break the narration into 3 time segments for a single continuous shot:
- Segment 1: Hook — presenter introduces the product
- Segment 2: Demo — presenter demonstrates/uses the product
- Segment 3: CTA — presenter delivers call to action`;

      const choreographyPrompt = `You are a professional UGC video director. Create a PRECISE second-by-second video direction.

PRODUCT: "${sanitizePrompt(productName)}"
PRODUCT DESCRIPTION: "${sanitizePrompt(description)}"
PRODUCT INTERACTION: ${productInteraction ? sanitizePrompt(productInteraction) : "presenter holds and shows the product"}
PRODUCT CLOSE-UP DETAILS: ${brollVisual ? sanitizePrompt(brollVisual) : "product packaging, label, branding, texture"}
NARRATION SCRIPT: "${sanitizePrompt(narration)}"
VIDEO LENGTH: ${videoLength} seconds
PRESENTER: ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}
SETTING: ${setting}
${sceneLabel ? `SCENE CONTEXT: ${sceneLabel}` : ""}
${sceneDirection ? `SCENE DIRECTION: ${sceneDirection}` : ""}

${segmentStructure}

CRITICAL RULES:
- The voiceover MUST fill 95% of the video — virtually NO silence
- The narration is spoken at a fast, energetic, conversational pace
- Distribute the narration words across ALL segments so the voice NEVER stops
- The product "${sanitizePrompt(productName)}" must be visible in EVERY segment
- After the VERY LAST word, the presenter has only 0.5-1 second of silent smile

For EACH segment specify:
1. The EXACT words being spoken during that segment (distribute the full narration evenly)
2. PRECISE physical actions and camera framing
3. Product state and positioning
4. Facial expression

Return a JSON object:
{
  "segments": [
    {
      "timeRange": "0-4s",
      "segmentType": "aroll_hook",
      "spokenWords": "exact words spoken",
      "cameraFraming": "medium shot waist-up / close-up product / etc",
      "presenterAction": "what the presenter does",
      "productState": "how the product is positioned/used",
      "facialExpression": "specific expression"
    }
  ]
}`;

      const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
      const kieModel = "gemini-2.5-flash";
      const aiResp = await fetch(`https://api.kie.ai/${kieModel}/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${KIE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: kieModel,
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

          // Log choreography cost
          const usage = aiData.usage;
          if (sb && projectId) {
            await sb.from("generation_costs").insert({
              project_id: projectId,
              model: "kie-gemini-2.5-flash",
              call_type: "kie_text_choreography",
              input_tokens: usage?.prompt_tokens || 0,
              output_tokens: usage?.completion_tokens || 0,
              cost_usd: 0.002,
            });
          }

          choreography = "\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):\n";
          for (const seg of segments) {
            const typeLabel = seg.segmentType === "broll_demo" ? "B-ROLL (PRODUCT CLOSE-UP)" :
                              seg.segmentType === "aroll_hook" ? "A-ROLL (PRESENTER ON CAMERA)" :
                              seg.segmentType === "aroll_cta" ? "A-ROLL (PRESENTER ON CAMERA)" : "SEGMENT";
            choreography += `\n[${seg.timeRange}] — ${typeLabel}\n`;
            choreography += `  CAMERA: ${seg.cameraFraming || "medium shot"}\n`;
            choreography += `  SPOKEN: "${seg.spokenWords}"\n`;
            choreography += `  ACTION: ${seg.presenterAction}\n`;
            choreography += `  PRODUCT: ${seg.productState}\n`;
            choreography += `  EXPRESSION: ${seg.facialExpression}\n`;
          }
          console.log(`[Choreography] AI-generated ${useABA ? "A/B/A" : "standard"} direction`);
        }
      } else {
        console.warn(`[Choreography] AI call failed [${aiResp.status}], using fallback`);
      }
    } catch (choreoErr) {
      console.warn("[Choreography] Error:", choreoErr);
    }
  }

  // Fallback choreography
  if (!choreography) {
    const narrationWords = narration.split(/\s+/);

    if (useABA) {
      // 3-segment A/B/A fallback
      const seg1Words = narrationWords.slice(0, Math.ceil(narrationWords.length * 0.3)).join(" ");
      const seg2Words = narrationWords.slice(Math.ceil(narrationWords.length * 0.3), Math.ceil(narrationWords.length * 0.7)).join(" ");
      const seg3Words = narrationWords.slice(Math.ceil(narrationWords.length * 0.7)).join(" ");

      choreography = `\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):

[0-4s] — A-ROLL (PRESENTER ON CAMERA)
  CAMERA: Medium shot, waist-up, UGC selfie angle
  SPOKEN: "${sanitizePrompt(seg1Words)}"
  ACTION: The presenter picks up the product "${sanitizePrompt(productName)}" and holds it next to ${possessive} face, looking at camera with excitement.
  PRODUCT: Held in one hand near face/chest, label visible.
  EXPRESSION: Friendly, excited, sharing a discovery.

[4-10s] — B-ROLL (PRODUCT CLOSE-UP)
  CAMERA: Smooth transition to CLOSE-UP of the product. Hands visible, face may be partially out of frame.
  SPOKEN: "${sanitizePrompt(seg2Words)}" (voiceover continues in background)
  ACTION: ${productInteraction ? sanitizePrompt(productInteraction) : "The presenter actively uses/demonstrates the product — opening, applying, or showing features"}. Hands interact with the product in detail.
  PRODUCT: Center of frame, being actively used. Show texture, label, packaging, features.
  EXPRESSION: Focused hands at work.

[10-15s] — A-ROLL (PRESENTER ON CAMERA)
  CAMERA: Smooth transition back to medium shot, waist-up.
  SPOKEN: "${sanitizePrompt(seg3Words)}" — then smile.
  ACTION: The presenter holds the product up toward camera and delivers final CTA. After last word, smiles confidently.
  PRODUCT: Held up toward camera, label/branding clearly visible.
  EXPRESSION: Confident, warm smile after last word.`;
    } else if (is30sScene) {
      const isScene2Fallback = sceneLabel?.includes("SCENE 2");
      if (isScene2Fallback) {
        // Scene 2 fallback: 7s A-roll + 4s B-roll + 4s A-roll CTA
        const seg1Words = narrationWords.slice(0, Math.ceil(narrationWords.length * 0.47)).join(" ");
        const seg2Words = narrationWords.slice(Math.ceil(narrationWords.length * 0.47), Math.ceil(narrationWords.length * 0.73)).join(" ");
        const seg3Words = narrationWords.slice(Math.ceil(narrationWords.length * 0.73)).join(" ");

        choreography = `\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):

[0-7s] — A-ROLL (PRESENTER ON CAMERA)
  CAMERA: Medium shot, waist-up, UGC selfie angle
  SPOKEN: "${sanitizePrompt(seg1Words)}"
  ACTION: The presenter holds the product "${sanitizePrompt(productName)}" and continues presenting it with confidence, same energy as before.
  PRODUCT: Held in one hand, label visible, near face level.
  EXPRESSION: Confident, enthusiastic, sharing genuine experience.

[7-11s] — B-ROLL (PRODUCT CLOSE-UP)
  CAMERA: Smooth zoom transition to CLOSE-UP of the product. Hands visible, face partially out of frame.
  SPOKEN: "${sanitizePrompt(seg2Words)}" (voiceover continues)
  ACTION: ${productInteraction ? sanitizePrompt(productInteraction) : "The presenter actively uses/demonstrates the product — opening, applying, or showing features"}. Hands interact with the product in detail.
  PRODUCT: Center of frame, being actively used. Show texture, label, packaging, features.
  EXPRESSION: Focused hands at work.

[11-15s] — A-ROLL CTA (PRESENTER ON CAMERA)
  CAMERA: Smooth transition back to medium shot, waist-up.
  SPOKEN: "${sanitizePrompt(seg3Words)}" — then smile.
  ACTION: The presenter holds the product up toward camera and delivers final CTA. After last word, smiles confidently.
  PRODUCT: Held up toward camera, label/branding clearly visible.
  EXPRESSION: Confident, warm smile after last word.`;
      } else {
        // Scene 1 fallback: 60% A-roll (0-9s) + 40% B-roll (9-15s)
        const seg1Words = narrationWords.slice(0, Math.ceil(narrationWords.length * 0.6)).join(" ");
        const seg2Words = narrationWords.slice(Math.ceil(narrationWords.length * 0.6)).join(" ");

        choreography = `\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):

[0-9s] — A-ROLL (PRESENTER ON CAMERA)
  CAMERA: Medium shot, waist-up, UGC selfie angle
  SPOKEN: "${sanitizePrompt(seg1Words)}"
  ACTION: The presenter picks up the product "${sanitizePrompt(productName)}" and holds it near ${possessive} face/chest, talking to camera with excitement and energy.
  PRODUCT: Held in one hand, label visible, near face level.
  EXPRESSION: Friendly, excited, sharing a discovery.

[9-15s] — B-ROLL (PRODUCT CLOSE-UP)
  CAMERA: Smooth zoom transition to CLOSE-UP of the product. Hands visible, face partially out of frame.
  SPOKEN: "${sanitizePrompt(seg2Words)}" (voiceover continues)
  ACTION: ${productInteraction ? sanitizePrompt(productInteraction) : "The presenter actively uses/demonstrates the product — opening, applying, or showing features"}. Hands interact with the product in detail.
  PRODUCT: Center of frame, being actively used. Show texture, label, packaging, features.
  EXPRESSION: Focused hands at work.`;
      }
    } else {
      // Standard 3-segment for other cases
      const wordsPerSeg = Math.ceil(narrationWords.length / 3);
      const seg1Words = narrationWords.slice(0, wordsPerSeg).join(" ");
      const seg2Words = narrationWords.slice(wordsPerSeg, wordsPerSeg * 2).join(" ");
      const seg3Words = narrationWords.slice(wordsPerSeg * 2).join(" ");
      const seg1End = Math.round(videoLength / 3);
      const seg2End = Math.round((videoLength * 2) / 3);

      choreography = `\nDETAILED SECOND-BY-SECOND DIRECTION (follow this EXACTLY):

[0-${seg1End}s] — HOOK
  SPOKEN: "${sanitizePrompt(seg1Words)}"
  ACTION: The presenter picks up the product and holds it next to ${possessive} face, looking at camera.
  PRODUCT: Held in one hand at chest/face level, label visible.
  EXPRESSION: Friendly, enthusiastic.

[${seg1End}-${seg2End}s] — DEMO
  SPOKEN: "${sanitizePrompt(seg2Words)}"
  ACTION: ${productInteraction ? sanitizePrompt(productInteraction) : `The presenter demonstrates the product.`}
  PRODUCT: Being actively used/demonstrated.
  EXPRESSION: Focused, genuine satisfaction.

[${seg2End}-${videoLength}s] — CTA
  SPOKEN: "${sanitizePrompt(seg3Words)}" — then smile.
  ACTION: The presenter holds the product up for final showcase, then stops talking and smiles.
  PRODUCT: Held closer to camera, label visible.
  EXPRESSION: Confident smile.`;
    }
  }

  // ── Build the final video prompt ──
  // CRITICAL: Language/dialect MUST be at the very top of the prompt so it survives
  // the 950-char truncation in generate-veo-video before being sent to Kie.ai/Sora2.
  // Enhanced dialect directives for specific Arabic dialects
  const SCENE_DIALECT_DIRECTIVES: Record<string, string> = {
    "Moroccan Darija": `VOICE/LANGUAGE (NON-NEGOTIABLE): Speak ONLY in Moroccan Darija (الدارجة المغربية). NOT formal Arabic, NOT Egyptian, NOT Gulf. Use Moroccan words: دابا, بزاف, مزيان, واخا, شنو, غادي. Moroccan negation: ما...ش. Must sound like a native Moroccan from Casablanca/Rabat.`,
    "Egyptian Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): Speak ONLY in Egyptian Arabic (مصري). Use: دلوقتي, كده, خالص, اوي. Must sound like a native Egyptian from Cairo.`,
    "Saudi Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): Speak ONLY in Saudi Arabic (سعودي). Use: الحين, وايد, يالله. Must sound like a native Saudi.`,
    "Gulf Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): Speak ONLY in Gulf/Khaliji Arabic. Native Gulf pronunciation and vocabulary.`,
    "Levantine Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): Speak ONLY in Levantine Arabic (شامي). Use: هلق, كتير, منيح. Must sound like a native Levantine speaker.`,
    "Algerian Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): Speak ONLY in Algerian Arabic (الدارجة الجزائرية). Must sound Algerian.`,
    "Tunisian Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): Speak ONLY in Tunisian Arabic (تونسي). Use: توا, برشا, باهي. Must sound Tunisian.`,
  };
  const dialectDirective = (dialect && SCENE_DIALECT_DIRECTIVES[dialect])
    ? SCENE_DIALECT_DIRECTIVES[dialect]
    : dialect
      ? `VOICE/LANGUAGE: Speak ONLY in ${dialect}. Native ${dialect} accent, vocabulary, intonation. NOT English, NOT formal Arabic.`
      : `VOICE/LANGUAGE: Speak ONLY in ${langLabel}. Native accent.`;

  const cameraStyle = useABA
    ? `A-ROLL(0-4s) waist-up→B-ROLL(4-10s) product close-up→A-ROLL(10-15s) CTA. Smooth zoom transitions.`
    : is30sScene
      ? (() => {
          const isS2 = sceneLabel?.includes("SCENE 2");
          return isS2
            ? `A-ROLL(0-7s) waist-up presenter→B-ROLL(7-11s) product close-up→A-ROLL(11-15s) CTA. Smooth zoom transitions between all segments.`
            : `A-ROLL(0-9s) waist-up presenter on camera, energetic hook→B-ROLL(9-15s) smooth zoom to product close-up with hands visible. Smooth transition.`;
        })()
      : `Single continuous waist-up shot, UGC selfie style, no cuts.`;

  // For 30s scenes, add strict continuity directives
  const continuityRules = is30sScene
    ? `\nCONTINUITY (this is one scene of a 2-part video — both parts will be joined seamlessly):
- Use the EXACT SAME voice throughout: same pitch, same tone, same speed, same energy level, same accent, same timbre.
- The presenter is the EXACT SAME person: same face, same body, same clothing, same hair, same skin tone.
- The setting/background must remain IDENTICAL — same room, same lighting, same props.
- The narration provided is a COMPLETE segment — speak ALL of it clearly and end on the last word naturally.
- Do NOT trail off, do NOT leave sentences unfinished, do NOT fade out mid-thought.
- Do NOT change the speaking pace or energy level at the start or end — maintain CONSTANT delivery throughout.
- ZERO background music. NO music track. The audio track must contain ONLY the presenter's voice and natural sounds.
- The narration starts a complete thought and ends a complete thought — deliver it fully.`
    : "";

  const prompt = `${dialectDirective}
NARRATION: "${sanitizePrompt(narration)}"

${videoLength}s UGC video, ${orient}. ${genderLabel}, ${appearance.ethnicity}, age ${ageRange}, ${appearance.clothing}, in ${setting}.
Product: "${sanitizePrompt(productName)}"${priceTag ? ` (${priceTag})` : ""}. ${targetCountry} market.
${cameraStyle}
${sceneLabel ? sceneLabel + ". " : ""}${pronoun.charAt(0).toUpperCase() + pronoun.slice(1)} talks to camera.

RULES: Product stays identical throughout. Visible always. Face visible during A-roll. Voiceover fills 95%, fast energetic pace, 0.5s smile at end only. ABSOLUTELY NO text, NO captions, NO subtitles, NO titles, NO watermarks, NO overlays of ANY kind on the video. The video must be completely clean with zero on-screen text. ZERO background music. NO music track at all. NO ambient music. NO soundtrack. ONLY the presenter's voice and natural product/environment sounds on the audio track. Photorealistic UGC.${continuityRules} ${dialectDirective}`;

  return prompt;
}

/* ── Generate first frame image (status-based: retry only on explicit KIE failure) ──────── */

const FIRST_FRAME_MAX_RETRIES = 3;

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
  referenceFrameUrl?: string;
  sb: any;
}): Promise<string | null> {
  for (let attempt = 1; attempt <= FIRST_FRAME_MAX_RETRIES; attempt++) {
    console.log(`[FirstFrame] Attempt ${attempt}/${FIRST_FRAME_MAX_RETRIES} for ${args.storageSuffix}`);

    const result = await _generateFirstFrameInner(args);

    if (result.status === "success") return result.url;

    if (result.status === "kie_failed") {
      // KIE explicitly declared failure — retry
      console.warn(`[FirstFrame] KIE declared failure on attempt ${attempt}: ${result.reason}`);
      if (attempt < FIRST_FRAME_MAX_RETRIES) {
        const waitMs = attempt * 3000;
        console.log(`[FirstFrame] Waiting ${waitMs}ms before retry...`);
        await new Promise(r => setTimeout(r, waitMs));
      }
      continue;
    }

    // For "error" (network/parse errors) — also retry
    if (result.status === "error") {
      console.warn(`[FirstFrame] Error on attempt ${attempt}: ${result.reason}`);
      if (attempt < FIRST_FRAME_MAX_RETRIES) {
        await new Promise(r => setTimeout(r, attempt * 3000));
      }
      continue;
    }

    // "still_processing" — KIE hasn't declared success or failure after long polling
    // Don't retry, just fall back to product image
    console.warn(`[FirstFrame] Task still processing after extended polling — falling back to product image`);
    return null;
  }

  console.warn(`[FirstFrame] All ${FIRST_FRAME_MAX_RETRIES} attempts failed for ${args.storageSuffix} — falling back to product image`);
  return null;
}

type FirstFrameResult =
  | { status: "success"; url: string }
  | { status: "kie_failed"; reason: string }
  | { status: "still_processing"; reason: string }
  | { status: "error"; reason: string };

async function _generateFirstFrameInner(args: {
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
  referenceFrameUrl?: string;
  sb: any;
}): Promise<FirstFrameResult> {
  const { projectId, productImageUrl, productName, productDescription, presenterGender, ageRange, language, dialect, targetCountry, aspectRatio, frameDescription, storageSuffix, referenceFrameUrl, sb } = args;
  const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
  if (!KIE_API_KEY) {
    console.warn("[FirstFrame] KIE_API_KEY not configured, skipping first frame generation");
    return { status: "error", reason: "KIE_API_KEY not configured" };
  }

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

    // Map aspect ratio to Kie format
    let kieAspectRatio = "9:16";
    if (aspectRatio === "16:9") kieAspectRatio = "16:9";
    else if (aspectRatio === "1:1") kieAspectRatio = "1:1";

    // Build image_input array with product image + optional reference frame
    const imageInputs: string[] = [productImageUrl];
    if (referenceFrameUrl) imageInputs.push(referenceFrameUrl);

    // Step 1: Submit task to Kie.ai Nano Banana 2
    const createResp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${KIE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "nano-banana-2",
        input: {
          prompt: framePrompt,
          image_input: imageInputs,
          aspect_ratio: kieAspectRatio,
          resolution: "1K",
          output_format: "png",
        },
      }),
    });

    if (!createResp.ok) {
      const errText = await createResp.text();
      console.warn(`[FirstFrame] Kie createTask failed [${createResp.status}]: ${errText.substring(0, 300)}`);
      return { status: "error", reason: `createTask failed [${createResp.status}]` };
    }

    const createData = await createResp.json();
    const taskId = createData?.data?.taskId;
    if (!taskId) {
      console.warn(`[FirstFrame] No taskId returned from Kie:`, JSON.stringify(createData).substring(0, 300));
      return { status: "error", reason: "No taskId returned" };
    }

    console.log(`[FirstFrame] Kie task created: ${taskId}, polling for result (status-based, no timeout)...`);

    // Step 2: Poll until KIE declares success or failure (no arbitrary timeout)
    // Max 45 polls × 5s = 225s — generous window, but won't poll forever
    const MAX_POLLS = 45;
    const POLL_INTERVAL_MS = 5000;

    for (let i = 0; i < MAX_POLLS; i++) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

      let pollData: any;
      try {
        const pollResp = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`, {
          headers: { "Authorization": `Bearer ${KIE_API_KEY}` },
        });

        if (!pollResp.ok) {
          console.warn(`[FirstFrame] Poll failed [${pollResp.status}], continuing...`);
          continue;
        }

        pollData = await pollResp.json();
      } catch (pollErr) {
        console.warn(`[FirstFrame] Poll network error, continuing...`, pollErr);
        continue;
      }

      const state = pollData?.data?.state || pollData?.data?.status;

      // Still working — keep polling
      if (state === "waiting" || state === "processing" || state === "running" || state === "queued") {
        if (i % 10 === 0) console.log(`[FirstFrame] Task ${taskId} still ${state} (poll ${i + 1}/${MAX_POLLS})`);
        continue;
      }

      // KIE explicitly declared failure — return so we can retry
      if (state === "fail" || state === "failed" || state === "error") {
        const reason = pollData?.data?.errorMsg || pollData?.data?.failMsg || "unknown";
        console.warn(`[FirstFrame] Kie task ${taskId} FAILED: ${reason}`);
        return { status: "kie_failed", reason };
      }

      if (state === "success" || state === "completed") {
        // Extract image URL from result
        let imageUrl: string | null = null;

        // Try resultJson first
        const resultJsonStr = pollData?.data?.resultJson;
        if (resultJsonStr) {
          try {
            const resultJson = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
            imageUrl = resultJson?.resultUrls?.[0] || resultJson?.url || null;
          } catch (e) {
            console.warn("[FirstFrame] Failed to parse resultJson:", e);
          }
        }
        // Fallback fields
        if (!imageUrl) {
          imageUrl = pollData?.data?.resultUrl || pollData?.data?.imageUrl || pollData?.data?.url || null;
        }

        if (!imageUrl) {
          console.warn(`[FirstFrame] Task succeeded but no image URL found:`, JSON.stringify(pollData?.data).substring(0, 300));
          return { status: "error", reason: "Task succeeded but no image URL" };
        }

        console.log(`[FirstFrame] Kie task ${taskId} succeeded, downloading image...`);

        // Download image and store in Supabase
        const imgResp = await fetch(imageUrl);
        if (!imgResp.ok) {
          console.warn(`[FirstFrame] Failed to download image from ${imageUrl}: ${imgResp.status}`);
          return { status: "error", reason: `Download failed [${imgResp.status}]` };
        }
        const imageBytes = new Uint8Array(await imgResp.arrayBuffer());
        const storagePath = `video-ads/${projectId}/${storageSuffix}`;

        await sb.storage.from("landing-images").upload(storagePath, imageBytes, {
          contentType: "image/png",
          upsert: true,
        });

        const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
        console.log(`[FirstFrame] Generated and stored: ${urlData.publicUrl}`);

        // Log Nano Banana 2 cost: 8 Kie credits = $0.04
        await sb.from("generation_costs").insert({
          project_id: projectId,
          model: "nano-banana-2",
          call_type: "kie_nano_banana_first_frame",
          block_index: 0,
          cost_usd: 0.04,
        });

        return { status: "success", url: urlData.publicUrl };
      }

      // Unknown state — keep polling
      if (i % 10 === 0) console.log(`[FirstFrame] Task ${taskId} unknown state "${state}" (poll ${i + 1}/${MAX_POLLS})`);
    }

    // Poll limit reached without a terminal state — task still processing
    console.warn(`[FirstFrame] Kie task ${taskId} still processing after ${MAX_POLLS * POLL_INTERVAL_MS / 1000}s — not retrying`);
    return { status: "still_processing", reason: `Still processing after ${MAX_POLLS * POLL_INTERVAL_MS / 1000}s` };
  } catch (frameErr) {
    console.warn(`[FirstFrame] Error generating ${storageSuffix}:`, frameErr);
    return { status: "error", reason: frameErr instanceof Error ? frameErr.message : String(frameErr) };
  }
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

    // Check if narration already has a || split marker from the script generator
    const hasMarker = args.narration.includes("||");
    
    if (hasMarker) {
      // Use the pre-defined split point — no AI call needed
      const [part1, part2] = args.narration.split("||").map(s => s.trim());
      console.log(`[ScenePlanner] Using || marker split: part1=${part1.length} chars, part2=${part2.length} chars`);
      return {
        scene1Narration: part1,
        scene2Narration: part2,
        scene1FrameDesc: `${pronoun} is holding and presenting the product near ${args.presenterGender?.toLowerCase() === "female" ? "her" : "his"} face with an excited, friendly expression, showing the packaging/label to the camera.`,
        scene2FrameDesc: `${pronoun} is actively using/applying the product — physically interacting with it, demonstrating how it works, with a focused and satisfied expression.`,
        scene1Direction: "Presenter introduces and shows the product enthusiastically",
        scene2Direction: "Presenter demonstrates and uses the product, then delivers CTA",
      };
    }

    const prompt = `You are a professional UGC video director. Split this 30-second narration into TWO 15-second scenes.

PRODUCT: "${sanitizePrompt(args.productName)}"
DESCRIPTION: "${sanitizePrompt(args.description)}"
PRODUCT INTERACTION: ${args.productInteraction ? sanitizePrompt(args.productInteraction) : "presenter holds and shows the product"}
PRESENTER: ${genderLabel}

FULL NARRATION (30 seconds):
"${sanitizePrompt(args.narration)}"

CRITICAL SPLIT RULES:
- Split the narration ONLY between COMPLETE sentences — NEVER in the middle of a word or sentence
- The split point must be at a period, exclamation mark, or question mark followed by a space
- Each half should be roughly equal in word count
- The LAST word of scene 1 must be a complete word ending a sentence
- The FIRST word of scene 2 must start a new sentence
- There must be NO partial words at the junction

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
  "scene1Narration": "exact words for scene 1 — must end with a complete sentence",
  "scene2Narration": "exact words for scene 2 — must start with a new sentence",
  "scene1FrameDesc": "description of the FIRST FRAME of scene 1 — how the presenter is posed, holding the product, expression (for AI image generation)",
  "scene2FrameDesc": "description of the FIRST FRAME of scene 2 — different pose, actively using/applying the product (for AI image generation)",
  "scene1Direction": "brief directing note for scene 1 video generation",
  "scene2Direction": "brief directing note for scene 2 video generation"
}`;

    const KIE_API_KEY_PLAN = Deno.env.get("KIE_API_KEY");
    const kieModelPlan = "gemini-2.5-flash";
    const aiResp = await fetch(`https://api.kie.ai/${kieModelPlan}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${KIE_API_KEY_PLAN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: kieModelPlan,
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
  pipelineModel?: string;
}) {
  const { supabaseUrl, supabaseServiceKey, projectId, prompt, aspectRatio, durationSeconds, referenceImageUrl, sceneIndex, totalScenes, pipelineModel } = args;
  
  // Route to the correct scene function based on pipelineModel
  const functionName = pipelineModel === "seedance" ? "generate-seedance-scene" : "generate-veo-video";
  const veoFunctionUrl = `${supabaseUrl}/functions/v1/${functionName}`;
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
  const modelLabel = pipelineModel === "seedance" ? "Seedance2" : "Sora2";
  console.log(`[${modelLabel}] Firing ${label} scene ${sceneIndex + 1}/${totalScenes} for project ${projectId} (${durationSeconds}s, ${aspectRatio})`);

  return fetch(veoFunctionUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseServiceKey}` },
    body: JSON.stringify(veoBody),
  })
    .then(async (response) => {
      const responseText = await response.text();
      if (!response.ok) throw new Error(`${modelLabel} start failed [${response.status}]: ${responseText}`);
      console.log(`${modelLabel} scene ${sceneIndex} acknowledged [${response.status}]: ${responseText.slice(0, 300)}`);
    })
    .catch((err) => console.error(`${modelLabel} scene ${sceneIndex} error:`, err));
}

/* ── Main orchestrator ──────────────────────────────── */

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let _projectId: string | null = null;
  try {
    const body = await req.json();
    const {
      projectId, productName, productDescription, description: descAlias, price, currency, brandColor,
      language: rawLanguage, targetCountry, dialect: rawDialect,
      videoType, videoSize, videoLength, presenterGender, ageRange,
      script, pipelineModel: requestedPipelineModel,
    } = body;
    _projectId = projectId;

    const description = productDescription || descAlias || "";

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const resolved = resolveDialectFromCountry(targetCountry, rawDialect, rawLanguage);
    const language = resolved.language;
    const dialect = resolved.dialect;

    let narration = cleanNarrationText(script?.narration || "");
    // Preserve || split marker through cleaning — re-insert if it was in the original
    if ((script?.narration || "").includes("||") && !narration.includes("||")) {
      // The cleanNarrationText may have collapsed || — find the original split and re-insert
      const originalParts = (script?.narration || "").split("||");
      if (originalParts.length === 2) {
        narration = cleanNarrationText(originalParts[0]) + " || " + cleanNarrationText(originalParts[1]);
      }
    }
    const veoAspectRatio = videoSize || "9:16";
    const effectiveVideoLength = videoLength || 15;

    // Get product image
    const { data: existingProject } = await sb.from("projects").select("image_url").eq("id", projectId).single();
    const productImageUrl = existingProject?.image_url || null;

    // Log KIE text costs for script + timeline generation (done client-side before orchestrator)
    await Promise.all([
      sb.from("generation_costs").insert({
        project_id: projectId,
        model: "kie-gemini-2.5-flash",
        call_type: "kie_text_script",
        cost_usd: 0.003,
      }),
      sb.from("generation_costs").insert({
        project_id: projectId,
        model: "kie-gemini-2.5-flash",
        call_type: "kie_text_timeline",
        cost_usd: 0.003,
      }),
    ]);

    // ─── VEO PIPELINE (Grok Imagine): 10s=1 A-roll, 20s/30s=A-roll+B-roll+A-roll via extend ───
    if (requestedPipelineModel === "veo") {
      const appearance = getPresenterAppearance(language, dialect, targetCountry);
      const setting = getProductSetting(productName, description);
      const genderLabel = (presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
      const pronoun = (presenterGender || "female").toLowerCase() === "female" ? "she" : "he";
      const Pronoun = pronoun === "she" ? "She" : "He";
      const possessive = (presenterGender || "female").toLowerCase() === "female" ? "her" : "his";
      // Generate first frame
      let firstFrameUrl: string | null = null;
      if (productImageUrl) {
        firstFrameUrl = await generateFirstFrame({
          projectId, productImageUrl,
          productName, productDescription: description,
          presenterGender: presenterGender || "female",
          ageRange: ageRange || "25-35",
          language, dialect, targetCountry,
          aspectRatio: veoAspectRatio,
          frameDescription: `${Pronoun} is holding and presenting the product. ${Pronoun} looks at the camera with a friendly expression.`,
          storageSuffix: "first-frame.png",
          sb,
        });
        console.log(`[Orchestrator/VEO] First frame: ${firstFrameUrl ? firstFrameUrl.substring(0, 80) : "FAILED — falling back to product image"}`);
      }

      const orient = veoAspectRatio === "16:9" ? "16:9 landscape" : veoAspectRatio === "1:1" ? "1:1 square" : "9:16 portrait";
      const continuityRules = `CONTINUITY: Same voice pitch/tone/speed/accent throughout. Same person, clothing, setting. ZERO background music. ONLY presenter's voice.`;

      // ── Enhanced dialect voice directives for video generation ──
      const DIALECT_VOICE_DIRECTIVES: Record<string, string> = {
        "Moroccan Darija": `VOICE/LANGUAGE (NON-NEGOTIABLE): The presenter MUST speak in Moroccan Darija (الدارجة المغربية) — the REAL everyday spoken dialect of Morocco. NOT Modern Standard Arabic (فصحى). NOT Egyptian Arabic. NOT Gulf Arabic. The pronunciation, vocabulary, and intonation must be 100% Moroccan:
- Use Moroccan words: "دابا" (now), "بزاف" (very/a lot), "مزيان" (good), "واخا" (okay), "كيفاش" (how), "فين" (where), "شنو" (what), "غادي" (going to)
- Moroccan negation: "ما...ش" pattern (ماكاينش, ماغاديش)
- Moroccan pronunciation of "ق" as a glottal stop, "ث" as "ت"
- The accent must sound like someone from Casablanca/Rabat speaking naturally
- If the voice sounds like an Egyptian or a Gulf Arab, the video is REJECTED`,
        "Egyptian Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): The presenter MUST speak in Egyptian Arabic (مصري). Use Egyptian vocabulary: "دلوقتي", "كده", "خالص", "اوي". Egyptian pronunciation and intonation. Must sound like a native from Cairo.`,
        "Saudi Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): The presenter MUST speak in Saudi Arabic (سعودي). Use Saudi vocabulary: "الحين", "وايد", "يالله". Must sound like a native Saudi speaker.`,
        "Gulf Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): The presenter MUST speak in Gulf/Khaliji Arabic. Use Gulf vocabulary and pronunciation. Must sound like a native Gulf speaker.`,
        "Levantine Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): The presenter MUST speak in Levantine Arabic (شامي). Use Levantine vocabulary: "هلق", "كتير", "منيح". Must sound like a native Levantine speaker.`,
        "Algerian Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): The presenter MUST speak in Algerian Arabic (الدارجة الجزائرية). Use Algerian vocabulary and French-Arabic mixing patterns typical of Algeria. Must sound Algerian.`,
        "Tunisian Arabic": `VOICE/LANGUAGE (NON-NEGOTIABLE): The presenter MUST speak in Tunisian Arabic (تونسي). Use Tunisian vocabulary: "توا", "برشا", "باهي". Must sound Tunisian.`,
      };
      const dialectVoiceDirective = (dialect && DIALECT_VOICE_DIRECTIVES[dialect])
        ? DIALECT_VOICE_DIRECTIVES[dialect]
        : `VOICE/LANGUAGE: Speak ONLY in ${dialect || language}. Native ${dialect || language} accent, vocabulary, intonation.`;
      const langDirective = dialectVoiceDirective;

      if (effectiveVideoLength <= 10) {
        // ── 10s: single A-roll, no extends ──
        console.log(`[Orchestrator/VEO] 10s video — single A-roll for project ${projectId}`);

        const videoPrompt = await buildScenePrompt({
          productName, description, narration, price, currency,
          presenterGender: presenterGender || "female", ageRange: ageRange || "25-35",
          language, dialect, targetCountry, aspectRatio: veoAspectRatio,
          videoLength: 10,
          brollVisual: script?.brollVisual, productInteraction: script?.productInteraction,
          sb, projectId,
        });

        const sceneConfig = {
          prompt: videoPrompt, sceneType: "aroll_full", timestamp: "0:00",
          visual: description || "", textOverlay: "", narration,
          durationMs: 10000, durationSeconds: 10,
        };

        await sb.from("projects").update({
          text_content: {
            intake_inputs: {
              dialect, videoType: "ugc", videoSize: videoSize || "9:16", videoLength: effectiveVideoLength,
              presenterGender, ageRange, selectedScript: { ...script, narration },
            },
            pipeline: {
              totalScenes: 1, sceneConfigs: [sceneConfig],
              aspectRatio: veoAspectRatio, pipelineModel: "veo",
              targetDuration: 10, totalExtends: 0, extendStep: 0, lastKieTaskId: null,
            },
          },
          generated_images: [{
            url: firstFrameUrl || productImageUrl || "", videoUrl: null,
            type: "video_scene", sceneType: "aroll_full", sceneIndex: 0,
            timestamp: "0:00", visual: description || "", textOverlay: "",
            narration, transition: "none", durationMs: 10000, videoDurationSeconds: 10,
          }],
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        EdgeRuntime.waitUntil(
          fireVeoJob({
            supabaseUrl, supabaseServiceKey, projectId,
            prompt: videoPrompt, aspectRatio: veoAspectRatio, durationSeconds: 10,
            referenceImageUrl: firstFrameUrl || productImageUrl, sceneIndex: 0, totalScenes: 1,
            pipelineModel: "veo",
          })
        );

        console.log(`Video ad orchestrator done. VEO 10s A-roll queued.`);
        return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: 1, pipelineModel: "veo", targetDuration: 10 }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });

      } else {
        // ── 20s or 30s: 20s = A-roll(10s) + one 10s extend (B-roll 5s + A-roll CTA 5s); 30s = 10 + 10 + 10 ──
        const is30s = effectiveVideoLength >= 30;
        const totalDuration = is30s ? 30 : 20;
        const rawSegments = Array.isArray(script?.segmentNarration)
          ? script.segmentNarration.map((segment: unknown) => typeof segment === "string" ? segment.trim() : "").filter(Boolean)
          : [];
        const cleanNarr = narration.replace(/\|\|/g, ".");
        const sentences = cleanNarr.split(/(?<=[.!?。])\s+/).filter(s => s.trim());
        const total = sentences.length;
        const fallbackArollEnd = Math.max(1, Math.ceil(total * (is30s ? 0.34 : 0.5)));
        const fallbackBrollEnd = Math.max(fallbackArollEnd + 1, Math.ceil(total * (is30s ? 0.67 : 0.75)));
        const fallbackSegments = [
          sentences.slice(0, fallbackArollEnd).join(" "),
          sentences.slice(fallbackArollEnd, fallbackBrollEnd).join(" "),
          sentences.slice(fallbackBrollEnd).join(" "),
        ].map(segment => segment.trim()).filter(Boolean);
        const segmentNarration = rawSegments.length >= 3 ? rawSegments : fallbackSegments;
        const arollNarr = segmentNarration[0] || narration;
        const brollNarr = segmentNarration[1] || "";
        const ctaNarr = segmentNarration[2] || segmentNarration[1] || narration;

        console.log(`[Orchestrator/VEO] ${effectiveVideoLength}s video — ${is30s ? "10s A-roll + 10s B-roll + 10s A-roll CTA" : "10s A-roll + one 10s extend (5s B-roll + 5s A-roll CTA)"} for project ${projectId}`);

        // Build the initial A-roll prompt (10s)
        const arollPrompt = sanitizePrompt(`${langDirective}
NARRATION: "${arollNarr}"
10s UGC video, ${orient}. ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}, ${appearance.clothing}, in ${setting}.
Product: "${productName}". ${targetCountry} market.
A-ROLL HOOK: Medium shot, waist-up. ${Pronoun} picks up "${productName}", holds it near ${possessive} face, talks excitedly to camera. Shows packaging/label. UGC selfie style.
RULES: Product always visible. Voiceover fills 95%, fast energetic pace. NO text/captions/subtitles/watermarks. ZERO background music. ONLY voice. Photorealistic UGC. ${continuityRules} ${langDirective}`);

        const brollPrompt = sanitizePrompt(`${langDirective}
NARRATION (voiceover continues): "${brollNarr}"
B-ROLL PRODUCT DEMONSTRATION (10 seconds): This segment is a DETAILED, CINEMATIC product showcase. NO presenter face — only HANDS and PRODUCT.
- Camera angle: Top-down or 45-degree close-up, studio-quality lighting
- 0-3s: Hands slowly unbox/pick up "${productName}", revealing packaging details, brand logo, texture
- 3-6s: Hands actively USE the product — ${script?.productInteraction ? sanitizePrompt(script.productInteraction) : "open it, apply it, pour it, press buttons, or demonstrate the key feature"}. Show the product IN ACTION.
- 6-10s: Show the RESULT or a different angle — the effect on skin, the poured liquid, the assembled gadget, etc. Slow smooth camera movement around the product.
${script?.brollVisual ? `SPECIFIC VISUALS: ${sanitizePrompt(script.brollVisual)}` : "Show texture, label, packaging, features in extreme detail."}
Product fills 70% of the frame. Soft bokeh background. Voiceover continues in background. NO text overlays. ZERO background music. ${continuityRules}`);

        const ctaPrompt = sanitizePrompt(`${langDirective}
NARRATION: "${ctaNarr}"
A-ROLL CALL TO ACTION: Camera smoothly transitions back to medium shot, waist-up of the presenter. ${Pronoun} holds "${productName}" up toward camera with confident expression. Delivers final call-to-action. After last word, smiles confidently holding product up. UGC selfie style.
NO text overlays. ZERO background music. ${continuityRules} ${langDirective}`);

        const combinedExtendPrompt = sanitizePrompt(`${langDirective}
PART 1 — B-ROLL PRODUCT DEMO (first 5s of this 10s extend):
VOICEOVER: "${brollNarr}"
Camera smoothly transitions to a DETAILED CLOSE-UP of "${productName}". NO presenter face — only HANDS and PRODUCT.
- Hands actively USE the product: ${script?.productInteraction ? sanitizePrompt(script.productInteraction) : "opening, applying, pouring, pressing, or demonstrating the key feature"}.
${script?.brollVisual ? `Show: ${sanitizePrompt(script.brollVisual)}` : "Show texture, label, packaging, branding in extreme detail."}
Product fills 70% of frame. Soft background. Cinematic close-up feel.

PART 2 — A-ROLL CTA (final 5s of this 10s extend):
NARRATION: "${ctaNarr}"
Camera smoothly transitions back to medium shot, waist-up of the presenter. ${Pronoun} holds "${productName}" up toward camera with confident expression and delivers the final call-to-action. After last word, smiles confidently.

RULES: ONE CONTINUOUS 10-second extension. First half is detailed B-roll product demo, second half is A-roll CTA. Keep same presenter, voice, outfit, setting, product. NO cuts in middle of words. NO text overlays. ZERO background music. ${continuityRules}`);

        const sceneConfig = {
          prompt: arollPrompt, sceneType: "aroll_hook", timestamp: "0:00",
          visual: description || "", textOverlay: "", narration,
          durationMs: totalDuration * 1000, durationSeconds: 10,
        };

        await sb.from("projects").update({
          text_content: {
            intake_inputs: {
              dialect, videoType: "ugc", videoSize: videoSize || "9:16", videoLength: effectiveVideoLength,
              presenterGender, ageRange, selectedScript: { ...script, narration },
            },
            pipeline: {
              totalScenes: 1, sceneConfigs: [sceneConfig],
              aspectRatio: veoAspectRatio, pipelineModel: "veo",
              targetDuration: totalDuration, totalExtends: is30s ? 2 : 1, extendStep: 0,
              lastKieTaskId: null,
              extendConfigs: is30s
                ? [
                    { prompt: brollPrompt, extend_times: "10", segmentType: "broll_demo" },
                    { prompt: ctaPrompt, extend_times: "10", segmentType: "aroll_cta" },
                  ]
                : [
                    { prompt: combinedExtendPrompt, extend_times: "10", segmentType: "broll_to_aroll_cta" },
                  ],
            },
          },
          generated_images: [{
            url: firstFrameUrl || productImageUrl || "", videoUrl: null,
            type: "video_scene", sceneType: "aroll_hook", sceneIndex: 0,
            timestamp: "0:00", visual: description || "", textOverlay: "",
            narration, transition: "none",
            durationMs: totalDuration * 1000, videoDurationSeconds: totalDuration,
          }],
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        EdgeRuntime.waitUntil(
          fireVeoJob({
            supabaseUrl, supabaseServiceKey, projectId,
            prompt: arollPrompt, aspectRatio: veoAspectRatio, durationSeconds: 10,
            referenceImageUrl: firstFrameUrl || productImageUrl, sceneIndex: 0, totalScenes: 1,
            pipelineModel: "veo",
          })
        );

        console.log(`Video ad orchestrator done. VEO A-roll(10s) + B-roll(${extendDuration}s) + CTA(${extendDuration}s) queued (target: ${totalDuration}s).`);
        return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: 1, pipelineModel: "veo", targetDuration: totalDuration }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ─── SEEDANCE PIPELINE (different scene architecture: 4/8/12s segments) ───
    if (requestedPipelineModel === "seedance") {
      const isSeedance30s = effectiveVideoLength >= 30;
      const appearance = getPresenterAppearance(language, dialect, targetCountry);
      const setting = getProductSetting(productName, description);
      const genderLabel = (presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
      const pronoun = (presenterGender || "female").toLowerCase() === "female" ? "she" : "he";
      const possessive = (presenterGender || "female").toLowerCase() === "female" ? "her" : "his";

      // ── Generate ONE first frame (reused for all A-roll scenes) ──
      let firstFrameUrl: string | null = null;
      if (productImageUrl) {
        firstFrameUrl = await generateFirstFrame({
          projectId, productImageUrl,
          productName, productDescription: description,
          presenterGender: presenterGender || "female",
          ageRange: ageRange || "25-35",
          language, dialect, targetCountry,
          aspectRatio: veoAspectRatio,
          frameDescription: `${pronoun === "she" ? "She" : "He"} is holding and presenting the product near ${possessive} face with an excited expression, looking at the camera. UGC selfie style.`,
          storageSuffix: "first-frame.png",
          sb,
        });
        console.log(`[Orchestrator/Seedance] First frame: ${firstFrameUrl ? firstFrameUrl.substring(0, 80) : "FAILED — falling back to product image"}`);
      }
      const effectiveFirstFrame = firstFrameUrl || productImageUrl;

      if (isSeedance30s) {
        // ── 30s SEEDANCE: 3 scenes — 12s A-roll + 8s B-roll + 12s A-roll = 32s ──
        console.log(`[Orchestrator/Seedance] 30s video — 3-scene pipeline (12+8+12) for project ${projectId}`);

        // Split narration into 3 parts proportionally (37.5% / 25% / 37.5%)
        const cleanNarr = narration.replace(/\|\|/g, ".");
        const sentences = cleanNarr.split(/(?<=[.!?。])\s+/).filter(s => s.trim());
        const total = sentences.length;
        const s1End = Math.max(1, Math.ceil(total * 0.375));
        const s2End = Math.max(s1End + 1, Math.ceil(total * 0.625));
        const scene0Narr = sentences.slice(0, s1End).join(" ");
        const scene1Narr = sentences.slice(s1End, s2End).join(" ");
        const scene2Narr = sentences.slice(s2End).join(" ") || sentences.slice(s1End).join(" ");

      // Language directive — MUST be first in every prompt so Seedance respects the user's dialect
        const langDirective = `LANGUAGE & VOICE: The presenter speaks ONLY in ${dialect || language}. All voiceover audio MUST be in ${dialect || language}. Do NOT use any other language.`;

        // Build detailed scene prompts
        const scene0Prompt = sanitizePrompt(`${langDirective} ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}, wearing ${appearance.clothing}, in ${setting}. A-ROLL presenter talking to camera. ${pronoun === "she" ? "She" : "He"} picks up the product "${productName}" and introduces it enthusiastically, holding it near ${possessive} face. Medium shot, waist-up, UGC selfie style. TIMELINE: 0-4s: grabs product, holds up, starts talking with energy. 4-8s: shows packaging/label to camera while speaking. 8-12s: gestures with product, demonstrating excitement. Natural, authentic feel. Voiceover fills the entire 12 seconds. Narration: "${scene0Narr}". No text overlays, no watermarks. ZERO background music.`);

        const scene1Prompt = sanitizePrompt(`${langDirective} Close-up product demonstration of "${productName}". Hands visible actively using/opening/applying the product. Show texture, features, packaging details. TIMELINE: 0-3s: hands open or pick up the product. 3-6s: demonstrate the key feature — apply, pour, twist, press, or show close-up detail. 6-8s: show the result or another angle. Clean, well-lit close-up. No face needed. Natural product demonstration style. Narration continues as voiceover: "${scene1Narr}". No text overlays. ZERO background music.`);

        const scene2Prompt = sanitizePrompt(`${langDirective} ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}, wearing ${appearance.clothing}, in ${setting}. A-ROLL presenter on camera — SAME person as scene 1. ${pronoun === "she" ? "She" : "He"} holds product "${productName}" and continues presenting it. TIMELINE: 0-4s: shows product with confidence, continues demonstrating. 4-8s: holds product closer to camera, delivers key benefit. 8-12s: call-to-action delivery, holds product up proudly, ends with confident smile. Medium shot, waist-up, UGC style. Narration: "${scene2Narr}". No text overlays. ZERO background music.`);

        const sceneConfigs = [
          { prompt: scene0Prompt, sceneType: "aroll_intro", timestamp: "0:00", visual: description, textOverlay: "", narration: scene0Narr, durationMs: 12000, durationSeconds: 12 },
          { prompt: scene1Prompt, sceneType: "broll_demo", timestamp: "0:12", visual: description, textOverlay: "", narration: scene1Narr, durationMs: 8000, durationSeconds: 8 },
          { prompt: scene2Prompt, sceneType: "aroll_cta", timestamp: "0:20", visual: description, textOverlay: "", narration: scene2Narr, durationMs: 12000, durationSeconds: 12 },
        ];

        await sb.from("projects").update({
          text_content: {
            intake_inputs: { dialect, videoType: "ugc", videoSize: videoSize || "9:16", videoLength: effectiveVideoLength, presenterGender, ageRange, selectedScript: { ...script, narration } },
            pipeline: { totalScenes: 3, sceneConfigs, aspectRatio: veoAspectRatio, pipelineModel: "seedance", completedScenes: 0 },
          },
          generated_images: [
            { url: effectiveFirstFrame || "", videoUrl: null, type: "video_scene", sceneType: "aroll_intro", sceneIndex: 0, timestamp: "0:00", narration: scene0Narr, durationMs: 12000, videoDurationSeconds: 12 },
            { url: productImageUrl || "", videoUrl: null, type: "video_scene", sceneType: "broll_demo", sceneIndex: 1, timestamp: "0:12", narration: scene1Narr, durationMs: 8000, videoDurationSeconds: 8 },
            { url: effectiveFirstFrame || "", videoUrl: null, type: "video_scene", sceneType: "aroll_cta", sceneIndex: 2, timestamp: "0:20", narration: scene2Narr, durationMs: 12000, videoDurationSeconds: 12 },
          ],
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        // Fire 3 seedance jobs: A-roll scenes use first frame, B-roll uses product image
        EdgeRuntime.waitUntil(
          Promise.all([
            fireVeoJob({ supabaseUrl, supabaseServiceKey, projectId, prompt: scene0Prompt, aspectRatio: veoAspectRatio, durationSeconds: 12, referenceImageUrl: effectiveFirstFrame, sceneIndex: 0, totalScenes: 3, pipelineModel: "seedance" }),
            fireVeoJob({ supabaseUrl, supabaseServiceKey, projectId, prompt: scene1Prompt, aspectRatio: veoAspectRatio, durationSeconds: 8, referenceImageUrl: productImageUrl, sceneIndex: 1, totalScenes: 3, pipelineModel: "seedance" }),
            fireVeoJob({ supabaseUrl, supabaseServiceKey, projectId, prompt: scene2Prompt, aspectRatio: veoAspectRatio, durationSeconds: 12, referenceImageUrl: effectiveFirstFrame, sceneIndex: 2, totalScenes: 3, pipelineModel: "seedance" }),
          ])
        );

        console.log(`[Orchestrator/Seedance] 30s: 3-scene pipeline (12+8+12) queued for project ${projectId}`);
        return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: 3, pipelineModel: "seedance" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });

      } else {
        // ── 15s SEEDANCE: 2 scenes — 12s (7s A-roll + 5s B-roll) + 4s A-roll CTA = 16s ──
        console.log(`[Orchestrator/Seedance] 15s video — 2-scene pipeline (12+4) for project ${projectId}`);

        // Split narration ~75% / 25%
        const words = narration.split(/\s+/);
        const splitIdx = Math.ceil(words.length * 0.75);
        const scene0Narr = words.slice(0, splitIdx).join(" ");
        const scene1Narr = words.slice(splitIdx).join(" ");

        const langDirective15 = `LANGUAGE & VOICE: The presenter speaks ONLY in ${dialect || language}. All voiceover audio MUST be in ${dialect || language}. Do NOT use any other language.`;

        const scene0Prompt = sanitizePrompt(`${langDirective15} ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}, wearing ${appearance.clothing}, in ${setting}. UGC selfie-style video. DETAILED TIMELINE: 0-7s A-ROLL: Medium shot, waist-up. ${pronoun === "she" ? "She" : "He"} picks up product "${productName}", holds it near ${possessive} face, talks excitedly to camera. Shows packaging/label. Energetic hook. 7-12s B-ROLL: Camera smoothly zooms to CLOSE-UP of product being used/demonstrated. ${possessive} hands visible actively using the product — opening, applying, or showing features. Product fills center of frame. Voiceover continues. Narration: "${scene0Narr}". No text overlays, no watermarks. ZERO background music. Photorealistic UGC.`);

        const scene1Prompt = sanitizePrompt(`${langDirective15} ${genderLabel}, ${appearance.ethnicity}, age ${ageRange || "25-35"}, wearing ${appearance.clothing}, in ${setting}. A-ROLL CALL TO ACTION. 4-second clip. ${pronoun === "she" ? "She" : "He"} holds product "${productName}" up toward camera with a confident, warm smile. Delivers final call-to-action. After last word, smiles confidently. Medium shot, waist-up, UGC selfie style. Narration: "${scene1Narr}". No text overlays. ZERO background music. Photorealistic UGC.`);

        const sceneConfigs = [
          { prompt: scene0Prompt, sceneType: "main", timestamp: "0:00", visual: description, textOverlay: "", narration: scene0Narr, durationMs: 12000, durationSeconds: 12 },
          { prompt: scene1Prompt, sceneType: "cta", timestamp: "0:12", visual: description, textOverlay: "", narration: scene1Narr, durationMs: 4000, durationSeconds: 4 },
        ];

        await sb.from("projects").update({
          text_content: {
            intake_inputs: { dialect, videoType: "ugc", videoSize: videoSize || "9:16", videoLength: effectiveVideoLength, presenterGender, ageRange, selectedScript: { ...script, narration } },
            pipeline: { totalScenes: 2, sceneConfigs, aspectRatio: veoAspectRatio, pipelineModel: "seedance", completedScenes: 0 },
          },
          generated_images: [
            { url: effectiveFirstFrame || "", videoUrl: null, type: "video_scene", sceneType: "main", sceneIndex: 0, timestamp: "0:00", narration: scene0Narr, durationMs: 12000, videoDurationSeconds: 12 },
            { url: effectiveFirstFrame || "", videoUrl: null, type: "video_scene", sceneType: "cta", sceneIndex: 1, timestamp: "0:12", narration: scene1Narr, durationMs: 4000, videoDurationSeconds: 4 },
          ],
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        // Fire 2 seedance jobs — both use the same first frame
        EdgeRuntime.waitUntil(
          Promise.all([
            fireVeoJob({ supabaseUrl, supabaseServiceKey, projectId, prompt: scene0Prompt, aspectRatio: veoAspectRatio, durationSeconds: 12, referenceImageUrl: effectiveFirstFrame, sceneIndex: 0, totalScenes: 2, pipelineModel: "seedance" }),
            fireVeoJob({ supabaseUrl, supabaseServiceKey, projectId, prompt: scene1Prompt, aspectRatio: veoAspectRatio, durationSeconds: 4, referenceImageUrl: effectiveFirstFrame, sceneIndex: 1, totalScenes: 2, pipelineModel: "seedance" }),
          ])
        );

        console.log(`[Orchestrator/Seedance] 15s: 2-scene pipeline (12+4) queued for project ${projectId}`);
        return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: 2, pipelineModel: "seedance" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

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

      // Fallback: split at sentence boundaries near the midpoint
      const sentences = narration.split(/(?<=[.!?。])\s+/);
      const midIdx = Math.ceil(sentences.length / 2);
      const scene1Narration = scenePlan?.scene1Narration || sentences.slice(0, midIdx).join(" ");
      const scene2Narration = scenePlan?.scene2Narration || sentences.slice(midIdx).join(" ");

      const scene1FrameDesc = scenePlan?.scene1FrameDesc || `${presenterGender === "female" ? "She" : "He"} is holding and presenting the product shown in the reference image near ${presenterGender === "female" ? "her" : "his"} face with a friendly, excited expression.`;
      const scene2FrameDesc = scenePlan?.scene2FrameDesc || `${presenterGender === "female" ? "She" : "He"} is actively using/applying the product — physically interacting with it, demonstrating how it works, with a focused and satisfied expression.`;

      const scene1Direction = scenePlan?.scene1Direction || "Presenter introduces and shows the product enthusiastically";
      const scene2Direction = scenePlan?.scene2Direction || "Presenter demonstrates and uses the product, then delivers CTA";

      // Step 2: Generate both first frames IN PARALLEL (faster, avoids timeout)
      // Note: scene 2 won't reference scene 1's frame for character consistency,
      // but this is a worthwhile trade-off to prevent edge function timeouts.
      let firstFrame1Url: string | null = null;
      let firstFrame2Url: string | null = null;

      if (productImageUrl) {
        const [frame1Result, frame2Result] = await Promise.all([
          generateFirstFrame({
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
          }),
          generateFirstFrame({
            projectId,
            productImageUrl,
            productName, productDescription: description,
            presenterGender: presenterGender || "female",
            ageRange: ageRange || "25-35",
            language, dialect, targetCountry,
            aspectRatio: veoAspectRatio,
            frameDescription: scene2FrameDesc,
            storageSuffix: "first-frame-scene2.png",
            sb,
          }),
        ]);
        firstFrame1Url = frame1Result;
        firstFrame2Url = frame2Result;
      }

      // Resilient fallback: if one succeeds, use it for both; only fall back to product image if both fail
      if (!firstFrame1Url && firstFrame2Url) {
        console.warn(`[Orchestrator] Frame 1 failed, using frame 2 for both scenes`);
        firstFrame1Url = firstFrame2Url;
      } else if (firstFrame1Url && !firstFrame2Url) {
        console.warn(`[Orchestrator] Frame 2 failed, using frame 1 for both scenes`);
        firstFrame2Url = firstFrame1Url;
      } else if (!firstFrame1Url && !firstFrame2Url) {
        console.warn(`[Orchestrator] Both frames failed, falling back to product image`);
      }

      // Step 5: Build detailed prompts for each scene
      const [prompt1, prompt2] = await Promise.all([
        buildScenePrompt({
          productName, description, narration: scene1Narration, price, currency,
          presenterGender: presenterGender || "female", ageRange: ageRange || "25-35",
          language, dialect, targetCountry, aspectRatio: veoAspectRatio,
          videoLength: 15, is30sScene: true,
          brollVisual: script?.brollVisual, productInteraction: script?.productInteraction,
          sceneLabel: "SCENE 1 of 2 — Hook & Introduction (first 15 seconds of a 30-second video). 60% A-roll (0-9s) then 40% B-roll (9-15s). This scene's narration is COMPLETE — speak every word and end naturally on the last sentence.",
          sceneDirection: scene1Direction,
          sb,
          projectId,
        }),
        buildScenePrompt({
          productName, description, narration: scene2Narration, price, currency,
          presenterGender: presenterGender || "female", ageRange: ageRange || "25-35",
          language, dialect, targetCountry, aspectRatio: veoAspectRatio,
          videoLength: 15, is30sScene: true,
          brollVisual: script?.brollVisual, productInteraction: script?.productInteraction,
          sceneLabel: "SCENE 2 of 2 — Demo & CTA (second 15 seconds of a 30-second video). A-roll(0-7s) then B-roll(7-11s) then A-roll CTA(11-15s). This scene's narration is COMPLETE — speak every word starting from the first sentence.",
          sceneDirection: scene2Direction,
          sb,
          projectId,
        }),
      ]);

      // Step 6: Save pipeline config with 2 scenes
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
          },
          pipeline: {
            totalScenes: 2,
            sceneConfigs,
            aspectRatio: veoAspectRatio,
            pipelineModel: requestedPipelineModel || "sora2",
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
            referenceImageUrl: firstFrame1Url || productImageUrl, sceneIndex: 0, totalScenes: 2,
            pipelineModel: requestedPipelineModel,
          }),
          fireVeoJob({
            supabaseUrl, supabaseServiceKey, projectId,
            prompt: prompt2, aspectRatio: veoAspectRatio, durationSeconds: 15,
            referenceImageUrl: firstFrame2Url || firstFrame1Url || productImageUrl, sceneIndex: 1, totalScenes: 2,
            pipelineModel: requestedPipelineModel,
          }),
        ])
      );

      console.log(`Video ad orchestrator done. 2-scene pipeline queued for 30s video.`);
      return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: 2, pipelineModel: requestedPipelineModel || "sora2" }), {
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
      sb, projectId,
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
      console.log(`[Orchestrator] 15s first frame: ${firstFrameUrl ? firstFrameUrl.substring(0, 80) : "FAILED — falling back to product image"}`);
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
          
        },
        pipeline: {
          totalScenes: 1,
          sceneConfigs: [sceneConfig],
          aspectRatio: veoAspectRatio,
          pipelineModel: requestedPipelineModel || "sora2",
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
        referenceImageUrl: firstFrameUrl || productImageUrl, sceneIndex: 0, totalScenes: 1,
        pipelineModel: requestedPipelineModel,
      })
    );

    const modelLabel = requestedPipelineModel || "sora2";
    console.log(`Video ad orchestrator done. Single ${modelLabel} video queued.`);
    return new Response(JSON.stringify({ success: true, pipelineStarted: true, totalScenes: 1, pipelineModel: modelLabel }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-ad error:", err);
    try {
      if (_projectId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);
        const proj = await sb.from("projects").select("user_id").eq("id", _projectId).single();
        if (proj.data) {
          const projData = await sb.from("projects").select("text_content").eq("id", _projectId).single();
          const vl = (projData?.data?.text_content as any)?.intake_inputs?.videoLength ?? 10;
          const refundAmount = vl >= 30 ? 20 : vl >= 20 ? 15 : 10;
          await sb.rpc("add_credits", { p_user_id: proj.data.user_id, p_amount: refundAmount, p_type: "refund", p_description: `Video ad generation failed — refund (${refundAmount} credits)` });
        }
        const textContent = (await sb.from("projects").select("text_content").eq("id", _projectId).single())?.data?.text_content || {};
        (textContent as any).failureReason = "Something went wrong during video generation. Please try again in a few minutes.";
        await sb.from("projects").update({ status: "failed", text_content: textContent }).eq("id", _projectId);
        await sb.from("generation_failures").insert({ project_id: _projectId, user_id: proj.data?.user_id || "", error_summary: `Orchestrator error: ${err instanceof Error ? err.message : String(err)}` });
      }
    } catch (cleanupErr) {
      console.error("Cleanup after orchestrator error failed:", cleanupErr);
    }

    return new Response(JSON.stringify({ error: "Video generation failed. Please try again later." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
