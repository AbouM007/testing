import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function isArabicLanguage(language?: string, dialect?: string): boolean {
  const d = (dialect || "").toLowerCase();
  const l = (language || "").toLowerCase();
  return l.includes("arabic") || l.includes("darija") || d.includes("arabic") || d.includes("darija");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const {
      script, videoType, videoSize, videoLength, presenterGender, ageRange,
      productName, language, dialect, productDescription,
    } = await req.json();

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
    if (!KIE_API_KEY) throw new Error("KIE_API_KEY not configured");

    const MODEL_CHAIN = ["gemini-2.5-flash", "chatgpt-4o-latest", "claude-sonnet-4-20250514"];

    const dialectNote = dialect ? ` (${dialect} dialect)` : "";
    const arabic = isArabicLanguage(language, dialect);

    const dialectInstructions: Record<string, string> = {
      "Moroccan Darija": "Write ALL narration in authentic Moroccan Darija with تشكيل. Use words like: دابا، بزاف، مزيان، واش، كنعاني. NOT فصحى.",
      "Egyptian Arabic": "Write ALL narration in Egyptian Arabic. Use words like: دلوقتي، كتير، حلو، عايز. NOT فصحى.",
      "Saudi Arabic": "Write ALL narration in Saudi Arabic. Use words like: الحين، وايد، حلو. NOT فصحى.",
      "Gulf Arabic": "Write ALL narration in Gulf Arabic. Use words like: الحين، وايد، زين. NOT فصحى.",
      "Levantine Arabic": "Write ALL narration in Levantine Arabic. Use words like: هلق، كتير، منيح. NOT فصحى.",
    };
    const dialectInstr = dialect && dialectInstructions[dialect] ? dialectInstructions[dialect] : "";

    const scriptEnforcement = arabic
      ? `\n\nCRITICAL:
- ALL narration MUST be in Arabic script (الحروف العربية). ZERO Latin characters except brand name "${productName}".
- ${dialectInstr}
- Write in the EXACT spoken dialect, like a real person talking. NOT formal Arabic.
- Do NOT mix languages. Every word must be in ${dialect || language}. No English words.
- ONLY brand name "${productName}" may stay in original script.
- Write Arabic script WITHOUT diacritics/تشكيل — plain natural text as people type casually (e.g., كلشي not كُولْشِي). NO diacritical marks — they confuse the AI voice.
- Keep text overlays short and readable in Arabic.`
      : "\n\nCRITICAL: Keep narration and overlays clean, short, and natural. Write entirely in " + language + ". Do not mix languages.";

    const productInteraction = script.productInteraction || "";

    const prompt = `Create a detailed second-by-second timeline for a ${videoLength}-second ${videoType} video ad.

SCRIPT: "${script.narration}"
PRODUCT: "${productName}"
PRODUCT DESCRIPTION: "${productDescription || ""}"
PRODUCT INTERACTION: ${productInteraction || "Determine the most natural way to interact with this product based on its type"}
LANGUAGE: ${language}${dialectNote}
VIDEO SIZE: ${videoSize}
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO STYLE: ${videoType}
VIDEO LENGTH LIMIT: ${videoLength} seconds maximum

CRITICAL PRODUCT HANDLING:
- Analyze the product type and description to determine the MOST NATURAL physical interaction
- ${productInteraction ? `The presenter should: ${productInteraction}` : "Determine automatically: skincare → apply on face, drink → pour/taste, phone → hold and show screen, clothing → wear it, large item → gesture toward it on table"}
- The product must NEVER look awkwardly held or floating — it must be interacted with exactly as a real person would in real life
- If the product is something you don't hold (like furniture), show it in its natural position and have the presenter gesture toward it
- The approved product from the user's image must stay visually consistent in every timeline entry; never switch to a generic or different-looking product
- Whenever the presenter is speaking, the mouth must stay fully visible; hands, product, hair, or framing must never cover the lips
- For UGC shots, avoid extreme close-ups that hide either the mouth or the product

Create a timeline with entries every 2-5 seconds. Each entry must include:
- Exact timestamp (e.g. "0:00", "0:03", "0:07")
- Visual description (what the viewer sees — camera angle, scene, product placement, HOW the presenter handles the product)
- Text overlay if any (in ${dialect || language} ONLY)
- Narration for that segment (in ${dialect || language} ONLY — spoken dialect, not formal)
- Transition type between scenes
- Explicit note of where the product is visible and how the face stays unobstructed while talking

CRITICAL TIMING RULES:
- The ENTIRE narration from the script must be distributed across all timeline segments
- The narration must form a COMPLETE message — the LAST segment MUST contain the call-to-action / conclusion
- Do NOT let the narration get cut off mid-sentence — plan the pacing so everything fits
- The final timestamp must be at most ${videoLength - 3} seconds to leave room for the CTA to finish
- The first 3 seconds must have a strong visual hook
- End with a clear CTA scene where the presenter finishes their message naturally
- ALL text must be in ${dialect || language} — absolutely NO English or other language leaking
- Make the timeline cinematic, engaging, and optimized for ${videoType} style${scriptEnforcement}`;

    let timeline: any[] | null = null;
    let usedModel = "";

    for (const kieModel of MODEL_CHAIN) {
      console.log(`[Timeline] Trying model: ${kieModel}`);
      try {
        const response = await fetch(`https://api.kie.ai/${kieModel}/v1/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${KIE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: kieModel,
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
          console.error(`[Timeline] ${kieModel} failed [${response.status}]: ${errText.substring(0, 200)}`);
          if (response.status === 429) {
            return new Response(JSON.stringify({ error: "Rate limited, please try again shortly." }), {
              status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          continue;
        }

        const data = await response.json();
        const finishReason = data.choices?.[0]?.finish_reason;
        if (finishReason === "content_filter") {
          console.warn(`[Timeline] ${kieModel} blocked by content_filter — trying next model`);
          continue;
        }

        const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
        if (!toolCall) {
          console.warn(`[Timeline] ${kieModel} returned no tool call — trying next model`);
          continue;
        }

        const parsed = JSON.parse(toolCall.function.arguments);
        if (parsed.timeline?.length) {
          timeline = parsed.timeline;
          usedModel = kieModel;
          console.log(`[Timeline] ✅ Generated ${timeline!.length} entries using ${kieModel}`);
          break;
        }
        console.warn(`[Timeline] ${kieModel} returned empty timeline — trying next model`);
      } catch (modelErr) {
        console.error(`[Timeline] ${kieModel} error:`, modelErr);
      }
    }

    if (!timeline || timeline.length === 0) {
      throw new Error("Timeline generation failed across all models");
    }

    return new Response(JSON.stringify({ timeline }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-timeline error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});