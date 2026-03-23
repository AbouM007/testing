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
      script, videoType, videoSize, videoLength, presenterGender, ageRange,
      productName, language, dialect,
    } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const dialectNote = dialect ? ` (${dialect} dialect)` : "";

    // For Arabic dialects, enforce Arabic script in timeline narration/overlays
    const isArabicDialect = dialect || language?.toLowerCase().includes("arabic") || language?.toLowerCase().includes("darija");
    const scriptEnforcement = isArabicDialect
      ? `\n\nCRITICAL: ALL narration and text overlays MUST be in Arabic script (الحروف العربية). NEVER use Latin transliteration. Only brand name "${productName}" may stay in original script.`
      : "";

    const prompt = `Create a detailed second-by-second timeline for a ${videoLength}-second ${videoType} video ad.

SCRIPT: "${script.narration}"
PRODUCT: "${productName}"
LANGUAGE: ${language}${dialectNote}
VIDEO SIZE: ${videoSize}
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO STYLE: ${videoType}

Create a timeline with entries every 2-5 seconds. Each entry must include:
- Exact timestamp (e.g. "0:00", "0:03", "0:07")
- Visual description (what the viewer sees — camera angle, scene, product placement)
- Text overlay if any (in ${language}, using Arabic script if Arabic/Darija)
- Narration for that segment (in ${language}, using Arabic script if Arabic/Darija)
- Transition type between scenes

Make the timeline cinematic, engaging, and optimized for ${videoType} style.
The first 3 seconds must have a strong visual hook.
End with a clear CTA scene.${scriptEnforcement}`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are a professional video ad director creating detailed production timelines. Always respond using the requested tool." },
          { role: "user", content: prompt },
        ],
        tools: [{
          type: "function",
          function: {
            name: "return_timeline",
            description: "Return the video timeline",
            parameters: {
              type: "object",
              properties: {
                timeline: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      timestamp: { type: "string", description: "Timestamp like 0:00, 0:03, 0:15" },
                      visual: { type: "string", description: "What the viewer sees" },
                      textOverlay: { type: "string", description: "On-screen text if any" },
                      narration: { type: "string", description: "Voiceover narration for this segment" },
                      transition: { type: "string", description: "Transition to next scene (cut, fade, zoom, swipe)" },
                    },
                    required: ["timestamp", "visual"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["timeline"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "return_timeline" } },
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
      throw new Error("AI generation failed");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call in response");

    const parsed = JSON.parse(toolCall.function.arguments);
    console.log(`Generated timeline with ${parsed.timeline.length} entries`);

    return new Response(JSON.stringify({ timeline: parsed.timeline }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-timeline error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
