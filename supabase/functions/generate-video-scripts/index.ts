import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/* ── Country → Dialect auto-mapping ──────────────────────────── */

const COUNTRY_DIALECT_MAP: Record<string, { language: string; dialect: string }> = {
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

function resolveDialect(targetCountry?: string, dialect?: string, language?: string): { language: string; dialect?: string } {
  // If dialect is explicitly provided, use it
  if (dialect) return { language: language || "Arabic", dialect };
  // Auto-detect from country
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && COUNTRY_DIALECT_MAP[country]) return COUNTRY_DIALECT_MAP[country];
  return { language: language || "English", dialect: undefined };
}

function isArabicLanguage(language?: string, dialect?: string): boolean {
  return Boolean(dialect) || language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija") || false;
}

function getVoiceoverTarget(videoLength: number): { speakingSec: number; wordsEn: [number, number]; wordsAr: [number, number] } {
  if (videoLength <= 15) return { speakingSec: 12, wordsEn: [28, 33], wordsAr: [24, 28] };
  if (videoLength <= 30) return { speakingSec: 25, wordsEn: [58, 65], wordsAr: [48, 55] };
  return { speakingSec: 50, wordsEn: [115, 130], wordsAr: [95, 110] };
}

function getDurationGuidance(videoLength: number, arabic: boolean): string {
  const t = getVoiceoverTarget(videoLength);
  const [lo, hi] = arabic ? t.wordsAr : t.wordsEn;
  return `STRICT TIMING: The video is ${videoLength} seconds long. The voiceover MUST last approximately ${t.speakingSec} seconds (80-85% of video). Write EXACTLY ${lo}-${hi} words — no more, no less. Count your words carefully. A voiceover that is too short (leaving silence) or too long (getting cut off) is UNACCEPTABLE. End with a clear CTA.`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const {
      productName, productDescription, targetCountry, language, dialect,
      videoType, videoLength, presenterGender, ageRange, price, currency,
    } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    // Resolve the correct dialect from country if not explicitly passed
    const resolved = resolveDialect(targetCountry, dialect, language);
    const effectiveLanguage = resolved.language;
    const effectiveDialect = resolved.dialect;
    const dialectNote = effectiveDialect ? ` (speak in ${effectiveDialect} dialect)` : "";
    const arabic = isArabicLanguage(effectiveLanguage, effectiveDialect);
    const durationGuidance = getDurationGuidance(videoLength, arabic);

    const dialectExamples: Record<string, string> = {
      "Moroccan Darija": `Use REAL Moroccan Darija vocabulary and phrasing. Examples:
- "جرب دابا وما غادي تندم"
- "هاد المنتوج بزاف مزيان"
- "واش بغيتي تشوفي الفرق"
- "كنت كنعاني من هاد المشكل"
TTS-FRIENDLY PHONETIC RULES FOR DARIJA (CRITICAL — follow these EXACTLY):
- Write words EXACTLY as they are spoken in casual Darija, NOT literary Arabic
- Use "ال" prefix for definite articles (المنتوج، الحاجة) NOT the colloquial "ل" prefix — ElevenLabs reads "ال" correctly but stumbles on bare "ل"
- ALWAYS separate negation particles: write "ما غادي ش" NOT "ماغاديش", write "ما كاين ش" NOT "ماكاينش"
- Separate compound words with spaces for clearer pronunciation
- Avoid rare/ambiguous words — use the most common everyday Darija vocabulary
- Write VERY SHORT sentences: maximum 6 words per sentence. End each with a period.
- Each sentence must be a COMPLETE thought — never leave a sentence unfinished
- AVOID these TTS-unfriendly patterns: words longer than 8 characters, "و" connecting two long phrases, nested clauses
- Brand names must be transliterated to Arabic script phonetically`,
      "Egyptian Arabic": `Use REAL Egyptian Arabic. Examples:
- "جربها دلوقتي ومش هتندم" 
- "المنتج ده فعلا رهيب"
- "عايز تشوف الفرق"
TTS PRONUNCIATION RULES:
- Write words as Egyptians actually say them
- Use short clear sentences (max 8-10 words each) separated by periods
- Each sentence must be a COMPLETE thought`,
      "Saudi Arabic": `Use REAL Saudi Arabic. Examples:
- "جربه الحين وما راح تندم"
- "هالمنتج وايد حلو"
TTS PRONUNCIATION RULES:
- Write words as Saudis actually say them
- Use short clear sentences separated by periods`,
      "Gulf Arabic": `Use REAL Gulf/Khaliji Arabic. Examples:
- "جربه الحين ما بتندم"
- "هالشي وايد زين"
TTS PRONUNCIATION RULES:
- Write words as Gulf speakers actually say them
- Use short clear sentences separated by periods`,
      "Levantine Arabic": `Use REAL Levantine Arabic. Examples:
- "جربو هلق وما رح تندم"
- "هالمنتج كتير منيح"
TTS PRONUNCIATION RULES:
- Write words as Levantine speakers actually say them
- Use short clear sentences separated by periods`,
      "Algerian Arabic": `Use REAL Algerian Arabic dialect. Examples:
- "جرب دابا وما تندمش"
- "هاذ المنتوج بزاف مليح"
TTS PRONUNCIATION RULES:
- Write words as Algerians actually say them
- Use short clear sentences separated by periods`,
      "Tunisian Arabic": `Use REAL Tunisian Arabic dialect. Examples:
- "جرب توا وما تندمش"
- "هالمنتوج بالحق باهي"
TTS PRONUNCIATION RULES:
- Write words as Tunisians actually say them
- Use short clear sentences separated by periods`,
    };

    const dialectExample = effectiveDialect && dialectExamples[effectiveDialect] ? dialectExamples[effectiveDialect] : "";

    const scriptEnforcement = arabic
      ? `\n\nCRITICAL LANGUAGE & TTS RULES:
- ALL narration MUST be written 100% in Arabic script (الحروف العربية). ZERO Latin characters — even the brand name "${productName}" must be transliterated into Arabic script.
- Write in the EXACT spoken dialect, NOT in Modern Standard Arabic (فصحى). The text must sound like a REAL person talking in ${effectiveDialect || effectiveLanguage}, not a news anchor.
- ${dialectExample}
- Write in clean plain Arabic script only. No diacritics/تشكيل, no stretched letters, no decorative spelling.
- Do NOT mix languages. Every single word must be in ${effectiveDialect || effectiveLanguage}. No English words like "amazing", "perfect", "order now" — translate EVERYTHING.
- CRITICAL FOR TEXT-TO-SPEECH QUALITY:
  * Write SHORT sentences (6-10 words max per sentence). End each sentence with a period.
  * Each sentence MUST express a COMPLETE idea — never leave a thought unfinished mid-sentence.
  * The script will be SPLIT at sentence boundaries for multi-scene videos. So every sentence must stand on its own AND flow naturally into the next.
  * Avoid long compound sentences connected with "و" or "لي" — break them into separate short sentences instead.
  * Use the MOST COMMON everyday words in the dialect. Avoid rare or literary vocabulary.
  * Write words PHONETICALLY as they are spoken, not as they would appear in formal writing.
- Return plain voice-over text: no emojis, no bullet points, no hashtags, no stage directions, no Latin letters.
- The script must sound like a real person casually talking to their friend, NOT like formal advertising copy.`
      : `\n\nFORMATTING RULES:
- Return plain spoken narration only.
- No emojis, no bullet points, no hashtags, no brackets with directions.
- Write the ENTIRE script in ${effectiveLanguage} only. Do not mix languages.`;

    const prompt = `You are a professional UGC video scriptwriter who is a NATIVE ${effectiveDialect || effectiveLanguage} speaker from ${targetCountry}. Generate exactly 3 different marketing strategy options for a ${videoLength}-second UGC video ad.

PRODUCT: "${productName}"
DESCRIPTION: "${productDescription}"
PRICE: ${price} ${currency}
TARGET MARKET: ${targetCountry}
LANGUAGE: ${effectiveLanguage}${dialectNote}
VIDEO TYPE: UGC (user-generated content style — casual, authentic, like talking to a friend)
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO LENGTH: ${videoLength} seconds

Each strategy should be a different marketing approach:
- Strategy 1: Emotional/storytelling — connect with the viewer's feelings and daily struggles
- Strategy 2: Direct/benefit-focused — straight to the point about what the product does
- Strategy 3: Problem/solution — start with a relatable problem, present the product as THE solution

PRODUCT INTERACTION ANALYSIS:
Before writing any script, analyze the product description to determine HOW the presenter should physically interact with it:
- If it's a skincare/beauty product → the presenter applies it on their face/hands, shows texture
- If it's a drink/food → the presenter tastes it, shows the packaging, pours it
- If it's a phone/tech gadget → the presenter holds it naturally, shows the screen, taps on it
- If it's clothing/shoes → the presenter wears it, shows it on their body, walks/poses
- If it's a book/small object → the presenter holds it naturally in one hand, flips pages
- If it's furniture/large item → the product is on a table or in the background, presenter gestures toward it
- If it's a supplement/pills → presenter shows the bottle, pours into hand, takes with water
- NEVER show the presenter awkwardly holding a product that would not be held in real life
- The product interaction must look 100% natural and realistic
- If the presenter is speaking while holding the product, it must stay below chin level or beside the face so the mouth remains fully visible

Requirements:
- Each script MUST be written entirely in ${effectiveDialect || effectiveLanguage} — the SPOKEN dialect of ${targetCountry}, not formal/written language
- CRITICAL TIMING: Each script MUST produce a voiceover that lasts approximately ${getVoiceoverTarget(videoLength).speakingSec} seconds when spoken at normal speed. This is 80-85% of the ${videoLength}-second video.
- ${durationGuidance}
- COUNT YOUR WORDS before finalizing each script. If it exceeds the word limit, REMOVE content from the MIDDLE, NEVER from the ending CTA.
- The narration must form a COMPLETE thought — it MUST END with a proper conclusion or CTA. A script that gets cut off mid-sentence is USELESS.
- Structure: Hook (first 2-3 seconds) → Body → Conclusion/CTA (last 3-4 seconds)
- The LAST sentence must be a clear call-to-action that wraps up the message COMPLETELY
- PRIORITY ORDER: 1) Complete ending with CTA, 2) Strong hook, 3) Body content. If you must sacrifice something, sacrifice body details — NEVER the ending.
- UGC style: casual, authentic, like talking to a friend on camera. NOT corporate advertising.
- The narration must sound like a REAL ${effectiveDialect || effectiveLanguage} speaker talking naturally
- The narration field must be a single clean voice-over paragraph, ready for TTS
- Include a "productInteraction" field describing exactly how the presenter should hold/use/display the product physically${scriptEnforcement}`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are a professional UGC video scriptwriter. Always respond using the requested tool." },
          { role: "user", content: prompt },
        ],
        tools: [{
          type: "function",
          function: {
            name: "return_scripts",
            description: "Return 3 UGC video marketing strategy options",
            parameters: {
              type: "object",
              properties: {
                scripts: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: { type: "string", description: "Marketing strategy title (e.g. 'Emotional Storytelling', 'Direct Benefits', 'Problem → Solution')" },
                      tone: { type: "string", description: "Brief tone description (e.g. 'Warm & relatable')" },
                      narration: { type: "string", description: "Single-paragraph narration text, ready for TTS. MUST be a complete thought ending with a CTA. MUST fit within the video length." },
                      sellingPoints: { type: "array", items: { type: "string" }, description: "3-4 key selling points highlighted" },
                      productInteraction: { type: "string", description: "How the presenter physically interacts with the product" },
                    },
                    required: ["title", "tone", "narration", "sellingPoints", "productInteraction"],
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
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("AI gateway error:", response.status, errText);
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited, please try again shortly." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error("AI generation failed");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call in response");

    const parsed = JSON.parse(toolCall.function.arguments);
    console.log(`Generated ${parsed.scripts.length} scripts for ${productName} (${effectiveDialect || effectiveLanguage}, ${targetCountry})`);

    return new Response(JSON.stringify({ scripts: parsed.scripts }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-scripts error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
