import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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

    // For Arabic dialects (Darija, Egyptian, etc.), enforce Arabic script
    const isArabicDialect = dialect || language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija");
    const scriptEnforcement = isArabicDialect
      ? `\n\nCRITICAL LANGUAGE RULES:
- ALL narration text MUST be written in Arabic script (الحروف العربية). NEVER use Latin/English transliteration.
- Moroccan Darija, Egyptian Arabic, etc. must ALL be written in Arabic letters, not English letters.
- Example: Write "واش كتعرف هاد المنتج؟" NOT "wach kat3ref had lmontoj?"
- ONLY exception: Brand names and product names ("${productName}") can stay in their original language/script.
- The script will be read by a TTS engine — Arabic script produces far better pronunciation than transliteration.`
      : "";

    const prompt = `You are a professional video ad scriptwriter. Generate exactly 3 different script options for a ${videoLength}-second ${videoType} video ad.

PRODUCT: "${productName}"
DESCRIPTION: "${productDescription}"
PRICE: ${price} ${currency}
TARGET MARKET: ${targetCountry}
LANGUAGE: ${language}${dialectNote}
VIDEO TYPE: ${videoType}
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO LENGTH: ${videoLength} seconds

Requirements:
- Each script must be written entirely in ${language}${dialectNote}
- Script 1: Emotional/storytelling approach
- Script 2: Direct/benefit-focused approach  
- Script 3: Problem/solution approach
- Each script must fit within ${videoLength} seconds when spoken naturally
- Include a strong hook in the first 3 seconds
- End with a clear call-to-action
- Match the ${videoType} style (${videoType === 'ugc' ? 'casual, authentic, phone-recorded feel' : videoType === 'review' ? 'honest review format with pros highlighted' : videoType === 'unboxing' ? 'excitement, reveal moments, first impressions' : 'polished, brand-forward, professional'})${scriptEnforcement}`;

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
                      narration: { type: "string", description: "Full script narration text" },
                      sellingPoints: { type: "array", items: { type: "string" }, description: "3-4 key selling points highlighted" },
                    },
                    required: ["title", "tone", "narration", "sellingPoints"],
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
