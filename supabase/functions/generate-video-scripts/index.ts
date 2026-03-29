import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/* ── Country → Language + Dialect/Accent auto-mapping ──────────────────────────── */

const COUNTRY_DIALECT_MAP: Record<string, { language: string; dialect: string }> = {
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
  // English countries with accents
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
  jamaica: { language: "English", dialect: "Jamaican English" },
  // French countries
  france: { language: "French", dialect: "Metropolitan French" },
  belgium: { language: "French", dialect: "Belgian French" },
  switzerland: { language: "French", dialect: "Swiss French" },
  senegal: { language: "French", dialect: "Senegalese French" },
  "côte d'ivoire": { language: "French", dialect: "Ivorian French" },
  cameroon: { language: "French", dialect: "Cameroonian French" },
  "congo (drc)": { language: "French", dialect: "Congolese French" },
  mali: { language: "French", dialect: "Malian French" },
  "burkina faso": { language: "French", dialect: "Burkinabé French" },
  niger: { language: "French", dialect: "Nigerien French" },
  guinea: { language: "French", dialect: "Guinean French" },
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
  "dominican republic": { language: "Spanish", dialect: "Dominican Spanish" },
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

function resolveDialect(targetCountry?: string, dialect?: string, language?: string): { language: string; dialect?: string } {
  if (dialect) return { language: language || dialect.split(" ")[0], dialect };
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && COUNTRY_DIALECT_MAP[country]) return COUNTRY_DIALECT_MAP[country];
  // If language was provided but no dialect, use language as-is
  if (language) return { language, dialect: undefined };
  return { language: "English", dialect: "American English" };
}

function isArabicLanguage(language?: string, dialect?: string): boolean {
  const d = (dialect || "").toLowerCase();
  const l = (language || "").toLowerCase();
  return l.includes("arabic") || l.includes("darija") || d.includes("arabic") || d.includes("darija");
}

/** Strip ALL Arabic diacritics/tashkeel from text */
function stripDiacritics(text: string): string {
  return text.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, "");
}

/** Check if text contains a significant amount of Arabic script characters */
function isArabicText(text: string): boolean {
  const arabicChars = (text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
  const latinChars = (text.match(/[a-zA-Z]/g) || []).length;
  // Arabic text should have significantly more Arabic chars than Latin
  return arabicChars > latinChars * 2;
}

function getVoiceoverTarget(videoLength: number, isHgFlow = false): { speakingSec: number; wordsEn: [number, number]; wordsAr: [number, number] } {
  if (isHgFlow) {
    // HeyGen uses natural speech pacing (~2.3 words/sec), NO speedup
    if (videoLength <= 10) return { speakingSec: 9, wordsEn: [18, 22], wordsAr: [18, 22] };
    if (videoLength <= 15) return { speakingSec: 14, wordsEn: [28, 34], wordsAr: [26, 32] };
    if (videoLength <= 20) return { speakingSec: 19, wordsEn: [38, 44], wordsAr: [35, 42] };
    if (videoLength <= 30) return { speakingSec: 28, wordsEn: [55, 65], wordsAr: [50, 60] };
    if (videoLength <= 45) return { speakingSec: 42, wordsEn: [85, 98], wordsAr: [78, 90] };
    return { speakingSec: 57, wordsEn: [115, 130], wordsAr: [105, 120] };
  }
  // Standard flow: voice is sped up 10%, so we can fit ~10% more words
  if (videoLength <= 10) return { speakingSec: 9, wordsEn: [25, 30], wordsAr: [25, 30] };
  if (videoLength <= 15) return { speakingSec: 14, wordsEn: [38, 46], wordsAr: [38, 46] };
  if (videoLength <= 20) return { speakingSec: 19, wordsEn: [50, 60], wordsAr: [48, 56] };
  if (videoLength <= 30) return { speakingSec: 28, wordsEn: [75, 85], wordsAr: [70, 80] };
  if (videoLength <= 45) return { speakingSec: 42, wordsEn: [115, 130], wordsAr: [105, 120] };
  return { speakingSec: 57, wordsEn: [145, 165], wordsAr: [135, 155] };
}

function getDurationGuidance(videoLength: number, arabic: boolean, isHgFlow = false): string {
  const t = getVoiceoverTarget(videoLength, isHgFlow);
  const [lo, hi] = arabic ? t.wordsAr : t.wordsEn;
  if (isHgFlow) {
    return `STRICT TIMING: The video is ${videoLength} seconds long. The voice uses NATURAL speech pacing (no speedup). Write EXACTLY ${lo}-${hi} words — no more, no less. Count your words carefully. The narration must be concise and punchy. Going over the word limit will make the video LONGER than ${videoLength}s which is UNACCEPTABLE. End with a clear CTA.`;
  }
  return `STRICT TIMING: The video is ${videoLength} seconds long. The voiceover will be sped up by 10%, so write MORE words to fill the time. The voiceover MUST fill 90-95% of the video — almost NO silence. Write EXACTLY ${lo}-${hi} words — no more, no less. Count your words carefully. The narration must flow CONTINUOUSLY with minimal pauses. A voiceover that leaves dead silence is UNACCEPTABLE. End with a clear CTA.`;
}

function splitNarrationIntoSegments(narration: string, videoLength: number): string[] {
  const normalized = narration.replace(/\s*\|\|\s*/g, " || ").trim();
  const expectedSegments = videoLength >= 20 ? 3 : 1;

  const explicitSegments = normalized
    .split("||")
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (explicitSegments.length === expectedSegments) {
    return explicitSegments;
  }

  const sentences = normalized
    .replace(/\|\|/g, ". ")
    .split(/(?<=[.!?。])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  if (sentences.length === 0) return [narration.trim()].filter(Boolean);
  if (expectedSegments === 1) return [sentences.join(" ")];

  const [ratio1, ratio2] = videoLength >= 30 ? [0.34, 0.33] : [0.5, 0.25];
  const firstEnd = Math.max(1, Math.round(sentences.length * ratio1));
  const secondEnd = Math.max(firstEnd + 1, Math.round(sentences.length * (ratio1 + ratio2)));

  const first = sentences.slice(0, firstEnd).join(" ").trim();
  const second = sentences.slice(firstEnd, secondEnd).join(" ").trim();
  const third = sentences.slice(secondEnd).join(" ").trim();

  return [first, second, third].filter(Boolean);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const {
      productName, productDescription, targetCountry, language, dialect,
      videoType, videoLength, presenterGender, ageRange, isHgFlow,
    } = await req.json();

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
    if (!KIE_API_KEY) throw new Error("KIE_API_KEY not configured");

    const KIE_TEXT_BASE = "https://api.kie.ai";
    const KIE_MODELS = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-1.5-pro"];

    const resolved = resolveDialect(targetCountry, dialect, language);
    const effectiveLanguage = resolved.language;
    const effectiveDialect = resolved.dialect;
    const dialectNote = effectiveDialect ? ` (speak in ${effectiveDialect} dialect)` : "";
    const arabic = isArabicLanguage(effectiveLanguage, effectiveDialect);
    const durationGuidance = getDurationGuidance(videoLength, arabic, !!isHgFlow);

    const dialectExamples: Record<string, string> = {
      "Moroccan Darija": `Use REAL Moroccan Darija vocabulary and phrasing. Examples:
- "جرب دابا وماغاديش تندم"
- "هاد المنتوج بزاف مزيان"
TTS-FRIENDLY RULES FOR DARIJA (CRITICAL):
- Write words EXACTLY as they are spoken in casual Darija, NOT literary Arabic
- Do NOT add diacritics/تشكيل — write plain text as people type in messages
- Use "ال" prefix for definite articles — the TTS engine reads "ال" more naturally
- Keep negation words JOINED as one word: "ماغاديش", "ماكاينش"
- Write SHORT sentences: maximum 6 words per sentence. End each with a period.
- Brand names must be transliterated to Arabic script phonetically`,
      "Egyptian Arabic": `Use REAL Egyptian Arabic. Examples:
- "جربها دلوقتي ومش هتندم" 
- "المنتج ده فعلا رهيب"
- Use short clear sentences (max 8-10 words each) separated by periods`,
      "Saudi Arabic": `Use REAL Saudi Arabic. Examples:
- "جربه الحين وما راح تندم"
- Use short clear sentences separated by periods`,
      "Gulf Arabic": `Use REAL Gulf/Khaliji Arabic. Examples:
- "جربه الحين ما بتندم"
- Use short clear sentences separated by periods`,
      "Levantine Arabic": `Use REAL Levantine Arabic. Examples:
- "جربو هلق وما رح تندم"
- Use short clear sentences separated by periods`,
      "Algerian Arabic": `Use REAL Algerian Arabic dialect. Examples:
- "جرب دابا وما تندمش"
- Use short clear sentences separated by periods`,
      "Tunisian Arabic": `Use REAL Tunisian Arabic dialect. Examples:
- "جرب توا وما تندمش"
- Use short clear sentences separated by periods`,
    };

    const dialectExample = effectiveDialect && dialectExamples[effectiveDialect] ? dialectExamples[effectiveDialect] : "";

    const scriptEnforcement = arabic
      ? `\n\nCRITICAL LANGUAGE RULES:
- ALL narration MUST be written 100% in Arabic script. ZERO Latin characters — even the brand name "${productName}" must be transliterated into Arabic script.
- Write in the EXACT spoken dialect, NOT in Modern Standard Arabic. The text must sound like a REAL person talking in ${effectiveDialect || effectiveLanguage}.
- ${dialectExample}
- Write in Arabic script WITHOUT diacritics/تشكيل — write plain, natural text exactly as people type in casual messaging (e.g., كلشي not كُولْشِي, بزاف not بْزَّافْ). NO diacritical marks at all — they confuse the AI voice engine.
- Do NOT mix languages. Every single word must be in ${effectiveDialect || effectiveLanguage}.
- Return plain voice-over text: no emojis, no bullet points, no hashtags, no stage directions, no Latin letters.
- The script must sound like a real person casually talking to their friend.`
      : `\n\nCRITICAL LANGUAGE & ACCENT RULES:
- Write the ENTIRE script in ${effectiveLanguage} ONLY. Do not mix languages.
- The script MUST sound like a NATIVE ${effectiveDialect || effectiveLanguage} speaker from ${targetCountry}.${effectiveDialect ? `\n- Use ${effectiveDialect} accent, vocabulary, expressions, and slang that are natural to ${targetCountry}.` : ""}
- Use casual, conversational tone — like talking to a friend on camera.
- Return plain spoken narration only: no emojis, no bullet points, no hashtags, no brackets with directions.
- The viewer must immediately recognize the speaker as someone from ${targetCountry}.`;

    const prompt = `You are a professional UGC video scriptwriter who is a NATIVE ${effectiveDialect || effectiveLanguage} speaker from ${targetCountry}. Generate exactly 3 different marketing strategy options for a ${videoLength}-second UGC video ad.

PRODUCT: "${productName}"
DESCRIPTION: "${productDescription}"
TARGET MARKET: ${targetCountry}
LANGUAGE: ${effectiveLanguage}${dialectNote}
VIDEO TYPE: UGC (user-generated content style — casual, authentic, like talking to a friend)
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO LENGTH: ${videoLength} seconds

Each strategy should be a different marketing approach:
- Strategy 1: Emotional/storytelling — connect with the viewer's feelings and daily struggles
- Strategy 2: Direct/benefit-focused — straight to the point about what the product does
- Strategy 3: Problem/solution — start with a relatable problem, present the product as THE solution

VIDEO STRUCTURE:
The entire ${videoLength}-second video is generated as a SINGLE continuous clip. The presenter talks to the camera, demonstrates the product, and delivers a call-to-action — all in one seamless take. Write a single continuous narration script that flows naturally.
${videoLength >= 20 ? `
CRITICAL — ${videoLength}s VIDEO STRUCTURE:
This video uses an A-roll → B-roll → A-roll structure via video extension.
- For 20s videos: segment 1 is 10s A-roll hook, then ONE 10s extend that contains 5s B-roll product demo followed by 5s A-roll CTA.
- For 30s videos: segment 1 is 10s A-roll hook, segment 2 is 10s B-roll demo, segment 3 is 10s A-roll CTA.
- For 45s videos: segment 1 is 10s A-roll hook, segment 2 is 15s B-roll demo/features, segment 3 is 10s A-roll deeper benefits, segment 4 is 10s A-roll CTA.

Write the narration as a CONTINUOUS flow that covers all segments. The narration should be structured so:
- For 20s: first 10s covers the hook/introduction (A-roll), next 5s covers the product demo (B-roll voiceover), final 5s covers the CTA (A-roll).
- For 30s: first 10s covers the hook/introduction (A-roll), middle 10s covers the product demo (B-roll voiceover), final 10s covers the CTA (A-roll).
- For 45s: first 10s covers hook (A-roll), next 15s covers product demo/features (B-roll), next 10s covers deeper benefits/testimonial (A-roll), final 10s covers CTA (A-roll).
The narration must flow naturally across all segments with no abrupt breaks.
IMPORTANT: also return a segmentNarration array split exactly at these performance boundaries so no word is cut mid-segment.
` : ""}
PRODUCT INTERACTION ANALYSIS:
Before writing any script, analyze the product to determine HOW the presenter should physically interact with it:
- Skincare/beauty → applies on face/hands
- Drink/food → tastes it, shows packaging
- Tech gadget → holds it, shows screen
- Clothing/shoes → wears it, poses
- Supplement/pills → shows bottle, takes with water
- The product interaction must look natural and realistic

Requirements:
- Each script MUST be written entirely in ${effectiveDialect || effectiveLanguage}
- ${durationGuidance}
- The narration must form a COMPLETE thought ending with a proper CTA
- Structure: Hook → Product Demo → Conclusion/CTA (all in one continuous narration)
- UGC style: casual, authentic, like talking to a friend on camera
- Include a "productInteraction" field describing exactly how the presenter should hold/use/display the product
- Include a "brollVisual" field describing what product close-up shots could show${scriptEnforcement}`;

    const createRequestBody = (model: string) => ({
      model,
      max_tokens: 4096,
      temperature: 0.7,
      messages: [
        {
          role: "system",
          content: arabic
            ? `You are a professional UGC video scriptwriter who is a NATIVE ${effectiveDialect || effectiveLanguage} speaker. You MUST write ALL narration scripts in ${effectiveDialect || effectiveLanguage} using Arabic script (الحروف العربية). NEVER write in English or Latin characters. This is absolutely non-negotiable. Always respond using the requested tool.`
            : "You are a professional UGC video scriptwriter. Always respond using the requested tool.",
        },
        { role: "user", content: prompt },
      ],
      tools: [{
        type: "function",
        function: {
          name: "return_scripts",
          description: "Return 3 UGC video marketing strategy options with continuous narration and segment-safe narration parts",
          parameters: {
            type: "object",
            properties: {
              scripts: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string", description: arabic ? "Marketing strategy title in Arabic script" : "Marketing strategy title" },
                    tone: { type: "string", description: "Brief tone description" },
                    narration: { type: "string", description: arabic ? `Full continuous narration in ${effectiveDialect || effectiveLanguage} using Arabic script. ZERO Latin characters.` : `Full continuous narration text. Single paragraph, ready for voiceover.` },
                    segmentNarration: {
                      type: "array",
                      items: { type: "string" },
                      description: videoLength >= 30
                        ? "Exactly 3 narration segments: [10s A-roll hook, 10s B-roll demo voiceover, 10s A-roll CTA]."
                        : videoLength >= 20
                          ? "Exactly 3 narration segments: [10s A-roll hook, 5s B-roll demo voiceover, 5s A-roll CTA inside the same 10s extend]."
                          : "Exactly 1 narration segment containing the full 10s A-roll narration.",
                    },
                    sellingPoints: { type: "array", items: { type: "string" }, description: "3-4 key selling points" },
                    productInteraction: { type: "string", description: "How the presenter physically interacts with the product" },
                    brollVisual: { type: "string", description: "What product close-up shots should show" },
                  },
                  required: ["title", "tone", "narration", "segmentNarration", "sellingPoints", "productInteraction", "brollVisual"],
                  additionalProperties: false,
                },
              },
            },
            required: ["scripts"],
            additionalProperties: false,
          },
        },
      }],
      tool_choice: { type: "function", function: { name: "return_scripts" } },
    });

    function extractTextContent(content: unknown): string {
      if (typeof content === "string") return content;
      if (Array.isArray(content)) {
        return content
          .map((part) => {
            if (typeof part === "string") return part;
            if (part && typeof part === "object" && "text" in part) return String((part as { text?: unknown }).text ?? "");
            return "";
          })
          .join("\n")
          .trim();
      }
      return "";
    }

    function parseAIResponse(data: any): any | null {
      const message = data?.choices?.[0]?.message;
      const toolCall = message?.tool_calls?.[0];
      if (toolCall?.function?.arguments) {
        try {
          return JSON.parse(toolCall.function.arguments);
        } catch (error) {
          console.warn("[FALLBACK] Failed to parse tool call arguments", error);
        }
      }

      const textContent = extractTextContent(message?.content);
      if (!textContent.trim()) {
        console.warn("[FALLBACK] Empty model response", JSON.stringify(data?.choices?.[0] ?? {}));
        return null;
      }

      console.warn("[FALLBACK] No tool call in response, attempting to parse text content as JSON");
      const jsonMatch = textContent.match(/```(?:json)?\s*([\s\S]*?)```/) || textContent.match(/(\{[\s\S]*\})/);
      if (jsonMatch?.[1]) {
        try {
          const extracted = JSON.parse(jsonMatch[1].trim());
          return extracted.scripts ? extracted : { scripts: extracted };
        } catch (error) {
          console.warn("[FALLBACK] Failed to parse JSON text content", error);
        }
      }

      console.warn("[FALLBACK] Unparseable text response", textContent.slice(0, 500));
      return null;
    }

    let parsed: any = null;
    let lastError = "AI did not return scripts in expected format";

    const PER_CALL_TIMEOUT_MS = 40_000; // 40s max per KIE API call

    outer:
    for (const model of KIE_MODELS) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), PER_CALL_TIMEOUT_MS);

        try {
          const resp = await fetch(`${KIE_TEXT_BASE}/${model}/v1/chat/completions`, {
            method: "POST",
            headers: { Authorization: `Bearer ${KIE_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify(createRequestBody(model)),
            signal: controller.signal,
          });

          clearTimeout(timer);

          if (!resp.ok) {
            const errText = await resp.text();
            console.error(`[${model}][Attempt ${attempt}] AI gateway error:`, resp.status, errText);
            lastError = `AI gateway returned ${resp.status} on ${model}`;
            if (resp.status === 429 || resp.status === 402) {
              return new Response(JSON.stringify({ error: resp.status === 429 ? "Rate limited, please try again shortly." : "AI credits exhausted." }), {
                status: resp.status,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
              });
            }
          } else {
            const data = await resp.json();
            parsed = parseAIResponse(data);
            if (parsed?.scripts?.length > 0) {
              console.log(`[${model}][Attempt ${attempt}] Successfully parsed ${parsed.scripts.length} scripts`);
              break outer;
            }
            const finishReason = data?.choices?.[0]?.finish_reason ?? data?.choices?.[0]?.finishReason ?? "unknown";
            lastError = `Model ${model} returned empty or malformed output (${finishReason})`;

            // Content filter = skip this model entirely, retrying won't help
            if (finishReason === "content_filter") {
              console.warn(`[${model}][Attempt ${attempt}] Content filtered — skipping to next model`);
              break; // break inner loop, go to next model
            }
          }
        } catch (fetchErr: any) {
          clearTimeout(timer);
          if (fetchErr.name === "AbortError") {
            console.warn(`[${model}][Attempt ${attempt}] Timed out after ${PER_CALL_TIMEOUT_MS}ms`);
            lastError = `${model} timed out`;
          } else {
            console.error(`[${model}][Attempt ${attempt}] Fetch error:`, fetchErr);
            lastError = `${model} fetch error: ${fetchErr.message}`;
          }
        }

        if (attempt < 2) {
          console.warn(`[${model}][Attempt ${attempt}] Empty or malformed response, retrying...`);
          await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
        }
      }

      console.warn(`[${model}] exhausted, trying next fallback model...`);
    }

    if (!parsed?.scripts?.length) {
      throw new Error(`${lastError}. Please try again.`);
    }

    for (const script of parsed.scripts) {
      const providedSegments = Array.isArray(script?.segmentNarration)
        ? script.segmentNarration
            .map((segment: unknown) => typeof segment === "string" ? segment.trim() : "")
            .filter(Boolean)
        : [];

      script.segmentNarration = providedSegments.length > 0
        ? providedSegments
        : splitNarrationIntoSegments(String(script?.narration || ""), videoLength);
    }

    // Validate: if Arabic was requested but narration came back in Latin/English, retry once
    if (arabic && parsed.scripts?.length > 0) {
      const firstNarration = parsed.scripts[0].narration || "";
      if (!isArabicText(firstNarration)) {
        console.warn(`[RETRY] Scripts came back in wrong language (Latin text detected). Retrying with stronger enforcement...`);

        const retryPrompt = `CRITICAL ERROR: You wrote the scripts in English/Latin. This is WRONG. 
The scripts MUST be written ENTIRELY in ${effectiveDialect || effectiveLanguage} using Arabic script (الحروف العربية).
ZERO English words. ZERO Latin characters. Every single word must be in Arabic script.

${prompt}

REMINDER: Write EVERYTHING in ${effectiveDialect || effectiveLanguage}. If you write in English again, the task FAILS.`;

        const retryModels = [KIE_MODELS[0]]; // Only try primary model for Arabic retry to save time
        for (const retryModel of retryModels) {
          const retryController = new AbortController();
          const retryTimer = setTimeout(() => retryController.abort(), PER_CALL_TIMEOUT_MS);
          try {
            const retryResp = await fetch(`${KIE_TEXT_BASE}/${retryModel}/v1/chat/completions`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${KIE_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                ...createRequestBody(retryModel),
                messages: [
                  { role: "system", content: `You MUST write ALL output in ${effectiveDialect || effectiveLanguage} using Arabic script. NEVER use English or Latin characters. Always respond using the requested tool.` },
                  { role: "user", content: retryPrompt },
                ],
              }),
              signal: retryController.signal,
            });
            clearTimeout(retryTimer);

            if (!retryResp.ok) continue;

            const retryData = await retryResp.json();
            const retryParsed = parseAIResponse(retryData);
            const retryNarration = retryParsed?.scripts?.[0]?.narration || "";
            if (retryParsed?.scripts?.length > 0 && isArabicText(retryNarration)) {
              parsed = retryParsed;
              console.log(`[RETRY] Successfully got Arabic scripts on retry using ${retryModel}`);
              break;
            }
          } catch (retryErr: any) {
            clearTimeout(retryTimer);
            console.warn(`[RETRY][${retryModel}] ${retryErr.name === "AbortError" ? "Timed out" : retryErr.message}`);
          }
        }
      }
    }

    // Post-process: strip any diacritics the AI may have added despite instructions
    if (arabic && parsed.scripts) {
      for (const script of parsed.scripts) {
        if (script.narration) script.narration = stripDiacritics(script.narration);
        if (script.title) script.title = stripDiacritics(script.title);
        if (Array.isArray(script.segmentNarration)) {
          script.segmentNarration = script.segmentNarration.map((segment: string) => stripDiacritics(segment));
        }
      }
    }

    console.log(`Generated ${parsed.scripts.length} scripts for ${productName} (${effectiveDialect || effectiveLanguage}, ${targetCountry})`);

    return new Response(JSON.stringify({ scripts: parsed.scripts }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-scripts error:", err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
