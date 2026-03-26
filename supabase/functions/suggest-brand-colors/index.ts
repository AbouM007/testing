import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const KIE_TEXT_BASE = "https://api.kie.ai";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { productName, productDescription, productImageUrl } = await req.json();

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
    if (!KIE_API_KEY) throw new Error("KIE_API_KEY is not configured");

    const model = "gemini-2.5-flash";

    const userPrompt = buildPrompt(productName, productDescription, productImageUrl);

    const resp = await fetch(`${KIE_TEXT_BASE}/${model}/v1/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KIE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: `You are a brand color expert. Given a product's name and description, suggest 1-3 brand colors (hex codes) that match the product's nature, category, and visual identity.

Rules:
- Return ONLY a JSON array of hex color strings, e.g. ["#2D5A27", "#F4A261", "#264653"]
- The first color is the PRIMARY brand color — most dominant and representative
- Colors should feel professional and suitable for marketing/advertising
- Consider the product category: tech=blues/purples, organic/food=greens/browns, luxury=golds/blacks, beauty=pinks/corals, sports=reds/oranges, health=greens/teals, fashion=sophisticated neutrals, electronics=sleek blues/grays, kids=bright primaries, etc.
- Never default to generic purple — always pick colors specific to THIS product
- Return ONLY the JSON array, no markdown, no explanation, no extra text`,
          },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error(`[suggest-brand-colors] KIE API error [${resp.status}]:`, errText);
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
        const validColors = colors
          .filter((c: string) => typeof c === "string" && /^#[0-9A-Fa-f]{6}$/.test(c))
          .slice(0, 3);
        if (validColors.length > 0) {
          console.log(`[suggest-brand-colors] Product: "${productName}" → Colors: ${validColors.join(", ")}`);
          return new Response(JSON.stringify({ colors: validColors }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      } catch {}
    }

    console.warn("[suggest-brand-colors] Could not parse AI response:", content.substring(0, 200));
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

function buildPrompt(name: string, description: string, imageUrl?: string): string {
  let prompt = `Product: ${name || "Unknown product"}`;
  if (description) prompt += `\nDescription: ${description.substring(0, 500)}`;
  if (imageUrl) prompt += `\nProduct image URL: ${imageUrl}`;
  prompt += "\n\nSuggest 1-3 brand colors as a JSON array of hex codes.";
  return prompt;
}
