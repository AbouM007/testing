import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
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
    // HeyGen uses natural speech pacing (~2.3 words/sec), NO speedup — +20% for richer scripts
    if (videoLength <= 10) return { speakingSec: 9, wordsEn: [22, 26], wordsAr: [22, 26] };
    if (videoLength <= 15) return { speakingSec: 14, wordsEn: [34, 41], wordsAr: [31, 38] };
    if (videoLength <= 20) return { speakingSec: 19, wordsEn: [46, 53], wordsAr: [42, 50] };
    if (videoLength <= 30) return { speakingSec: 28, wordsEn: [66, 78], wordsAr: [60, 72] };
    if (videoLength <= 45) return { speakingSec: 42, wordsEn: [102, 118], wordsAr: [94, 108] };
    return { speakingSec: 57, wordsEn: [138, 156], wordsAr: [126, 144] };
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
  const expectedSegments = videoLength >= 45 ? 4 : videoLength >= 20 ? 3 : 1;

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

  if (expectedSegments === 4) {
    // 45s: hook(10s ~22%) | b-roll(15s ~33%) | benefits(10s ~22%) | cta(10s ~22%)
    const end1 = Math.max(1, Math.round(sentences.length * 0.22));
    const end2 = Math.max(end1 + 1, Math.round(sentences.length * 0.55));
    const end3 = Math.max(end2 + 1, Math.round(sentences.length * 0.78));
    return [
      sentences.slice(0, end1).join(" ").trim(),
      sentences.slice(end1, end2).join(" ").trim(),
      sentences.slice(end2, end3).join(" ").trim(),
      sentences.slice(end3).join(" ").trim(),
    ].filter(Boolean);
  }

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
    const body = await req.json().catch(() => ({}));

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
    if (!KIE_API_KEY) throw new Error("KIE_API_KEY not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.replace("Bearer ", "") : "";
    const { data: authData } = token ? await sb.auth.getUser(token) : { data: { user: null } };
    const currentUser = authData.user;

    if (body?.jobId) {
      if (!currentUser) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: job, error: jobError } = await sb
        .from("script_generation_jobs")
        .select("id, status, scripts, error_message")
        .eq("id", body.jobId)
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (jobError || !job) {
        return new Response(JSON.stringify({ error: "Script job not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({
        status: job.status,
        jobId: job.id,
        scripts: job.status === "completed" ? job.scripts : undefined,
        error: job.status === "failed" ? job.error_message : undefined,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const {
      productName, productDescription, targetCountry, language, dialect,
      videoType, videoLength, presenterGender, ageRange, isHgFlow,
    } = body;

    const KIE_TEXT_BASE = "https://api.kie.ai";
    const KIE_MODELS = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-1.5-pro"];

    const generateScriptsForInput = async () => {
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
VIDEO TYPE: UGC (user-generated content style — casual, authentic, like a real person talking to a friend on camera)
PRESENTER: ${presenterGender}, age ${ageRange}
VIDEO LENGTH: ${videoLength} seconds

═══════════════════════════════════════════════════════
HOOK FORMULA (CRITICAL — first 3 seconds determine everything)
═══════════════════════════════════════════════════════
Every script MUST open with a PATTERN INTERRUPT that stops the scroll instantly:
- Strategy 1 hook formula: Personal confession or vulnerable relatable moment ("I never thought I'd say this but...", "Okay so I need to tell someone about this...")
- Strategy 2 hook formula: Bold result statement that sounds almost unbelievable ("I [result] in just [timeframe] and here's proof...", "This is the only [product type] that actually...")
- Strategy 3 hook formula: Laser-targeted problem question ("Are you still struggling with [pain point]?", "Why does everyone in [targetCountry] have this problem?")

UGC AUTHENTICITY RULES (make it feel REAL, not scripted):
- Use natural filler phrases at the start ("Okay so...", "Wait, I need to show you...", "No seriously...")
- Write in first person — personal experience language ("I was using this for 2 weeks and...", "My sister actually recommended...")
- Vary sentence length — short punchy lines mixed with a longer flowing sentence
- The viewer must feel like they accidentally stumbled on a genuine recommendation, NOT an ad

═══════════════════════════════════════════════════════
3 STRATEGY OPTIONS
═══════════════════════════════════════════════════════
- Strategy 1: Emotional/storytelling — Open with a personal confession or vulnerable relatable moment. Connect deeply with feelings, daily struggles, and the desire for transformation. Build genuine emotional connection before mentioning the product.
- Strategy 2: Direct/benefit-focused — Open with the BIGGEST result/benefit as a bold, confident statement. No fluff — punch them with what this product does differently. High energy, punchy short sentences, show the product immediately.
- Strategy 3: Problem/solution — Open with a laser-targeted question that calls out the viewer's EXACT frustration. Make them feel seen and understood, then introduce the product as the answer they've been desperately searching for.

═══════════════════════════════════════════════════════
VIDEO STRUCTURE
═══════════════════════════════════════════════════════
The entire ${videoLength}-second video is generated as a SINGLE continuous clip. The presenter talks to the camera, demonstrates the product, and delivers a call-to-action — all in one seamless take. Write a single continuous narration script that flows naturally.
${videoLength >= 20 ? `
CRITICAL — ${videoLength}s VIDEO STRUCTURE (A-roll → B-roll → A-roll):
${videoLength >= 45
  ? `- Segment 1 (10s A-roll): Hook — presenter talks directly to camera, creates connection
- Segment 2 (15s B-roll): Product demo/features — close-up shots, presenter voice continues
- Segment 3 (10s A-roll): Deeper benefits/testimonial — presenter shares personal experience
- Segment 4 (10s A-roll): CTA — strong call-to-action, create urgency`
  : videoLength >= 30
  ? `- Segment 1 (10s A-roll): Hook — presenter talks directly to camera, stops the scroll
- Segment 2 (10s B-roll): Product demo — close-up shots showing the product in action, presenter voice continues
- Segment 3 (10s A-roll): CTA — bring it home with a compelling reason to buy NOW`
  : `- Segment 1 (10s A-roll): Hook + intro — presenter talks directly to camera
- Segment 2 (10s extend = 5s B-roll + 5s A-roll): Product demo voiceover, then CTA on camera`}

Write the narration as a CONTINUOUS flow. The text must split cleanly at segment boundaries — no word cut mid-sentence.
IMPORTANT: return a segmentNarration array split EXACTLY at these boundaries.
` : ""}
═══════════════════════════════════════════════════════
CTA GUIDELINES
═══════════════════════════════════════════════════════
- Use one specific action verb: "Click", "Tap", "Grab", "Order", "Try", "Get"
- Add urgency or scarcity: "before they sell out", "this week only", "while stock lasts"
- Lower the barrier: "risk-free", "free shipping", "try it for 30 days"
- Make it feel like a favor to the viewer: "trust me, you need this", "don't sleep on this"

═══════════════════════════════════════════════════════
PRODUCT INTERACTION
═══════════════════════════════════════════════════════
Analyze the product and describe HOW the presenter physically interacts with it:
- Skincare/beauty → applies on face/hands, reacts to texture/scent
- Drink/food → tastes it, shows expression of delight
- Tech gadget → holds it up close to camera, shows screen or features
- Clothing/shoes → wears it, poses naturally, shows fit
- Supplement/pills → shows bottle label clearly, takes with water

Requirements:
- Each script MUST be written entirely in ${effectiveDialect || effectiveLanguage}
- ${durationGuidance}
- The narration must form a COMPLETE thought ending with a strong, specific CTA
- Structure: Hook → Build → Product Interaction → CTA (all in one continuous narration)
- UGC style: casual, authentic, first-person — like a real person talking to camera
- Include a "productInteraction" field describing exactly how the presenter holds/uses/displays the product
- Include a "brollVisual" field describing specific product close-up shots (textures, labels, results, before/after)${scriptEnforcement}`;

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
                      narration: { type: "string", description: arabic ? `Full continuous narration in ${effectiveDialect || effectiveLanguage} using Arabic script. ZERO Latin characters.` : "Full continuous narration text. Single paragraph, ready for voiceover." },
                      segmentNarration: {
                        type: "array",
                        items: { type: "string" },
                        description: videoLength >= 45
                          ? "Exactly 4 narration segments: [10s A-roll hook, 15s B-roll demo/features voiceover, 10s A-roll deeper benefits/testimonial, 10s A-roll CTA]. Each segment must be a complete sentence — no word cut mid-sentence."
                          : videoLength >= 30
                          ? "Exactly 3 narration segments: [10s A-roll hook, 10s B-roll demo voiceover, 10s A-roll CTA]. Each segment must be a complete sentence — no word cut mid-sentence."
                          : videoLength >= 20
                            ? "Exactly 3 narration segments: [10s A-roll hook, 5s B-roll demo voiceover, 5s A-roll CTA inside the same 10s extend]. Each segment must be a complete sentence."
                            : "Exactly 1 narration segment containing the full narration.",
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
      const PER_CALL_TIMEOUT_MS = 70_000;

      for (const model of KIE_MODELS) {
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
            console.error(`[${model}] AI gateway error:`, resp.status, errText);
            lastError = `AI gateway returned ${resp.status} on ${model}`;
            if (resp.status === 429 || resp.status === 402) throw new Error(resp.status === 429 ? "Rate limited, please try again shortly." : "AI credits exhausted.");
          } else {
            const data = await resp.json();
            parsed = parseAIResponse(data);
            if (parsed?.scripts?.length > 0) {
              console.log(`[${model}] Successfully parsed ${parsed.scripts.length} scripts`);
              break;
            }

            const finishReason = data?.choices?.[0]?.finish_reason ?? data?.choices?.[0]?.finishReason ?? "unknown";
            lastError = `Model ${model} returned empty or malformed output (${finishReason})`;
            if (finishReason === "content_filter") {
              console.warn(`[${model}] Content filtered — trying next model`);
              continue;
            }
          }
        } catch (fetchErr: any) {
          clearTimeout(timer);
          if (fetchErr.name === "AbortError") {
            throw new Error(`Script generation timed out on ${model}`);
          }
          throw fetchErr instanceof Error ? fetchErr : new Error(String(fetchErr));
        }
      }

      if (!parsed?.scripts?.length) throw new Error(`${lastError}. Please try again.`);

      for (const script of parsed.scripts) {
        const providedSegments = Array.isArray(script?.segmentNarration)
          ? script.segmentNarration.map((segment: unknown) => typeof segment === "string" ? segment.trim() : "").filter(Boolean)
          : [];
        script.segmentNarration = providedSegments.length > 0
          ? providedSegments
          : splitNarrationIntoSegments(String(script?.narration || ""), videoLength);
      }

      if (arabic && parsed.scripts?.length > 0) {
        const firstNarration = parsed.scripts[0].narration || "";
        if (!isArabicText(firstNarration)) {
          console.warn("[LANGUAGE WARNING] Arabic was requested but the returned scripts were not primarily Arabic script. Returning the successful result without auto-retrying.");
        }
      }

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
      return parsed.scripts;
    };

    if (!currentUser) {
      const scripts = await generateScriptsForInput();
      return new Response(JSON.stringify({ status: "completed", scripts }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payloadForHash = {
      productName, productDescription, targetCountry, language, dialect,
      videoType, videoLength, presenterGender, ageRange, isHgFlow,
    };
    const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(payloadForHash)));
    const requestHash = Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, "0")).join("");

    const { data: existingJob } = await sb
      .from("script_generation_jobs")
      .select("id, status, scripts, error_message")
      .eq("user_id", currentUser.id)
      .eq("request_hash", requestHash)
      .maybeSingle();

    if (existingJob?.status === "completed" && existingJob.scripts) {
      return new Response(JSON.stringify({ status: "completed", jobId: existingJob.id, scripts: existingJob.scripts }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (existingJob?.status === "processing") {
      return new Response(JSON.stringify({ status: "processing", jobId: existingJob.id }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let jobId = existingJob?.id;
    if (jobId) {
      await sb.from("script_generation_jobs").update({
        status: "processing",
        scripts: null,
        error_message: null,
        request_payload: payloadForHash,
        started_at: new Date().toISOString(),
        completed_at: null,
      }).eq("id", jobId);
    } else {
      const { data: insertedJob, error: insertError } = await sb
        .from("script_generation_jobs")
        .insert({
          user_id: currentUser.id,
          request_hash: requestHash,
          status: "processing",
          request_payload: payloadForHash,
        })
        .select("id")
        .single();

      if (insertError || !insertedJob) throw new Error(insertError?.message || "Failed to create script generation job");
      jobId = insertedJob.id;
    }

    // @ts-ignore — EdgeRuntime is available in Supabase Edge Functions
    (globalThis as any).EdgeRuntime.waitUntil((async () => {
      try {
        const scripts = await generateScriptsForInput();
        await sb.from("script_generation_jobs").update({
          status: "completed",
          scripts,
          error_message: null,
          completed_at: new Date().toISOString(),
        }).eq("id", jobId);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error("generate-video-scripts background error:", message);
        await sb.from("script_generation_jobs").update({
          status: "failed",
          error_message: message,
          completed_at: new Date().toISOString(),
        }).eq("id", jobId);
      }
    })());

    return new Response(JSON.stringify({ status: "processing", jobId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("generate-video-scripts error:", err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
