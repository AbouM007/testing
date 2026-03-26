import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { productName, productDescription, productImageUrl } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const messages: any[] = [
      {
        role: "system",
        content: `You are a brand color expert. Given a product's name, description, and optionally an image, suggest 1-3 brand colors (hex codes) that match the product's nature, category, and visual identity.

Rules:
- Return ONLY a JSON array of hex color strings, e.g. ["#2D5A27", "#F4A261", "#264653"]
- The first color is the PRIMARY brand color — it should be the most dominant and representative
- Colors should feel professional and suitable for marketing/advertising
- Consider the product category: tech=blues/purples, organic/food=greens/browns, luxury=golds/blacks, beauty=pinks/corals, sports=reds/oranges, etc.
- If an image is provided, try to match or complement the product's actual colors
- Never default to purple (#7C3AED) — always pick colors specific to THIS product
- Return ONLY the JSON array, no other text`
      },
      {
        role: "user",
        content: buildUserPrompt(productName, productDescription, productImageUrl),
      },
    ];

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`AI color suggestion failed [${resp.status}]:`, errText);
      // Fallback: return a neutral palette instead of purple
      return new Response(JSON.stringify({ colors: ["#1A1A2E"] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await resp.json();
    const content = data.choices?.[0]?.message?.content || "";

    // Parse the JSON array from the response
    const match = content.match(/\[([^\]]+)\]/);
    if (match) {
      try {
        const colors = JSON.parse(`[${match[1]}]`);
        const validColors = colors.filter((c: string) => /^#[0-9A-Fa-f]{6}$/.test(c)).slice(0, 3);
        if (validColors.length > 0) {
          console.log(`[suggest-brand-colors] Product: "${productName}" → Colors: ${validColors.join(", ")}`);
          return new Response(JSON.stringify({ colors: validColors }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      } catch {}
    }

    // Fallback
    console.warn("[suggest-brand-colors] Could not parse AI response, using fallback");
    return new Response(JSON.stringify({ colors: ["#1A1A2E"] }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("suggest-brand-colors error:", err);
    return new Response(JSON.stringify({ colors: ["#1A1A2E"] }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function buildUserPrompt(name: string, description: string, imageUrl?: string): string {
  let prompt = `Product: ${name || "Unknown product"}`;
  if (description) prompt += `\nDescription: ${description.substring(0, 500)}`;
  if (imageUrl) prompt += `\nProduct image: ${imageUrl}`;
  prompt += "\n\nSuggest 1-3 brand colors as a JSON array of hex codes.";
  return prompt;
}
