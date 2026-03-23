import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function isArabicLanguage(language?: string, dialect?: string): boolean {
  return Boolean(dialect) || language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija") || false;
}

function getDurationGuidance(videoLength: number, arabic: boolean): string {
  // Reduced limits to prevent voice cutoffs at 1.2x playback speed
  if (videoLength <= 15) {
    return arabic
      ? "TARGET: 25-28 Arabic words to fill ~10 seconds of speaking time. The video plays at 1.2x speed so you have about 12.5 seconds of real speaking time. The narration MUST fill most of the video — a short 5-second script for a 15-second video is UNACCEPTABLE. End naturally with a CTA."
      : "TARGET: 28-32 words to fill ~10 seconds of speaking time. The video plays at 1.2x speed so you have about 12.5 seconds of real speaking time. The narration MUST fill most of the video — a short 5-second script for a 15-second video is UNACCEPTABLE. End naturally with a CTA.";
  }
  if (videoLength <= 30) {
    return arabic
      ? "TARGET: 45-50 Arabic words to fill ~20 seconds of speaking time. The video plays at 1.2x speed so you have about 25 seconds of real speaking time. The narration MUST fill most of the video. End naturally with a CTA."
      : "TARGET: 50-58 words to fill ~20 seconds of speaking time. The video plays at 1.2x speed so you have about 25 seconds of real speaking time. The narration MUST fill most of the video. End naturally with a CTA.";
  }
  return arabic
    ? "TARGET: 85-95 Arabic words to fill ~40 seconds of speaking time. The video plays at 1.2x speed so you have about 50 seconds of real speaking time. The narration MUST fill most of the video. End naturally with a CTA."
    : "TARGET: 95-110 words to fill ~40 seconds of speaking time. The video plays at 1.2x speed so you have about 50 seconds of real speaking time. The narration MUST fill most of the video. End naturally with a CTA.";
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

    const dialectNote = dialect ? ` (speak in ${dialect} dialect)` : "";
    const arabic = isArabicLanguage(language, dialect);
    const durationGuidance = getDurationGuidance(videoLength, arabic);

    const dialectExamples: Record<string, string> = {
      "Moroccan Darija": `Use REAL Moroccan Darija vocabulary and phrasing. Examples:
- "جرب دابا وماغاتندمش"
- "هاد المنتج بزاف مزيان"
- "واش بغيتي تشوفي الفرق؟"
- "كنت كنعاني من..."
- Write in clean plain Arabic script with no diacritics and no decorative formatting.`,
      "Egyptian Arabic": `Use REAL Egyptian Arabic. Examples:
- "جربها دلوقتي ومش هتندم" 
- "المنتج ده فعلاً رهيب"
- "عايز تشوف الفرق؟"`,
      "Saudi Arabic": `Use REAL Saudi Arabic. Examples:
- "جربه الحين وما راح تندم"
- "هالمنتج وايد حلو"`,
      "Gulf Arabic": `Use REAL Gulf/Khaliji Arabic. Examples:
- "يربه الحين ما بتندم"
- "هالشي وايد زين"`,
      "Levantine Arabic": `Use REAL Levantine Arabic. Examples:
- "جربو هلق وما رح تندم"
- "هالمنتج كتير منيح"`,
    };

    const dialectExample = dialect && dialectExamples[dialect] ? dialectExamples[dialect] : "";

    const scriptEnforcement = arabic
      ? `\n\nCRITICAL LANGUAGE RULES:
- ALL narration MUST be written 100% in Arabic script (الحروف العربية). ZERO Latin characters except brand name "${productName}".
- Write in the EXACT spoken dialect, NOT in Modern Standard Arabic (فصحى). The text must sound like a REAL person talking in ${dialect || language}, not a news anchor.
- ${dialectExample}
- Write in clean plain Arabic script only. No diacritics/تشكيل, no stretched letters, no decorative spelling.
- Do NOT mix languages. Every single word must be in ${dialect || language}. No English words like "amazing", "perfect", "order now" — translate EVERYTHING.
- ONLY the brand/product name "${productName}" may stay in its original script.
- Return plain voice-over text: no emojis, no bullet points, no hashtags, no stage directions, no Latin letters.
- The script must sound like a real person casually talking to their friend, NOT like formal advertising copy.`
      : `\n\nFORMATTING RULES:
- Return plain spoken narration only.
- No emojis, no bullet points, no hashtags, no brackets with directions.
- Write the ENTIRE script in ${language} only. Do not mix languages.`;

    const prompt = `You are a professional video ad scriptwriter who is a NATIVE ${dialect || language} speaker. Generate exactly 3 different script options for a ${videoLength}-second ${videoType} video ad.

PRODUCT: "${productName}"
DESCRIPTION: "${productDescription}"
PRICE: ${price} ${currency}
TARGET MARKET: ${targetCountry}
LANGUAGE: ${language}${dialectNote}
VIDEO TYPE: ${videoType}
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO LENGTH: ${videoLength} seconds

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

Requirements:
- Each script must be written entirely in ${dialect || language} — the SPOKEN dialect, not formal/written Arabic
- Script 1: Emotional/storytelling approach
- Script 2: Direct/benefit-focused approach
- Script 3: Problem/solution approach
- CRITICAL TIMING: Each script MUST fit within EXACTLY ${videoLength} seconds when spoken at 1.2x playback speed. This means the actual speaking time is only ${Math.round(videoLength / 1.2)} seconds.
- ${durationGuidance}
- COUNT YOUR WORDS before finalizing each script. If it exceeds the word limit, REMOVE content from the MIDDLE, NEVER from the ending CTA.
- The narration must form a COMPLETE thought — it MUST END with a proper conclusion or CTA. A script that gets cut off mid-sentence is USELESS.
- Structure: Hook (first 2-3 seconds) → Body → Conclusion/CTA (last 3-4 seconds)
- The LAST sentence must be a clear call-to-action that wraps up the message COMPLETELY
- PRIORITY ORDER: 1) Complete ending with CTA, 2) Strong hook, 3) Body content. If you must sacrifice something, sacrifice body details — NEVER the ending.
- Match the ${videoType} style (${videoType === "ugc" ? "casual, authentic, like talking to a friend on camera" : videoType === "review" ? "honest review, conversational tone" : videoType === "unboxing" ? "excitement, genuine reactions" : "polished but still natural"})
- The narration must sound like a REAL ${dialect || language} speaker talking naturally, NOT like a robot or a formal news broadcast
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
          { role: "system", content: "You are a professional video ad scriptwriter. Always respond using the requested tool." },
          { role: "user", content: prompt },
        ],
        tools: [{
          type: "function",
          function: {
            name: "return_scripts",
            description: "Return 3 video ad script options",
            parameters: {
              type: "object",
              properties: {
                scripts: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: { type: "string", description: "Short script title" },
                      tone: { type: "string", description: "Brief tone description (e.g. 'Emotional & relatable')" },
                      narration: { type: "string", description: "Single-paragraph narration text, ready for TTS. MUST be a complete thought ending with a CTA. MUST fit within the video length." },
                      sellingPoints: { type: "array", items: { type: "string" }, description: "3-4 key selling points highlighted" },
                      productInteraction: { type: "string", description: "How the presenter physically interacts with the product (e.g. 'applies cream on face', 'holds phone and shows screen', 'product sits on table while presenter gestures')" },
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
    console.log(`Generated ${parsed.scripts.length} scripts for ${productName}`);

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