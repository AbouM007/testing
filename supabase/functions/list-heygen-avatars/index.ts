import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

serve(async (req) => {
  const HEYGEN_API_KEY = Deno.env.get("HEYGEN_API_KEY");
  if (!HEYGEN_API_KEY) {
    return new Response(JSON.stringify({ error: "HEYGEN_API_KEY not set" }), { status: 500 });
  }

  const resp = await fetch("https://api.heygen.com/v2/avatars", {
    headers: { "accept": "application/json", "x-api-key": HEYGEN_API_KEY },
  });

  if (!resp.ok) {
    const t = await resp.text();
    return new Response(JSON.stringify({ error: `HeyGen API error ${resp.status}`, details: t }), { status: resp.status });
  }

  const data = await resp.json();
  const avatars = (data?.data?.avatars || []).map((a: any) => ({
    avatar_id: a.avatar_id,
    avatar_name: a.avatar_name,
    type: a.type,
    default_voice_id: a.default_voice_id,
    gender: a.gender,
    preview_image_url: a.preview_image_url,
  }));

  return new Response(JSON.stringify({ count: avatars.length, avatars }), {
    headers: { "Content-Type": "application/json" },
  });
});
