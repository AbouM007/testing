// @ts-nocheck — Deno & EdgeRuntime globals are resolved at runtime by the Deno compiler
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

/* ═══════════════════════════════════════════════════════════
   CONSTANTS
═══════════════════════════════════════════════════════════ */

const KIE_BASE = "https://api.kie.ai";

/* ═══════════════════════════════════════════════════════════
   HELPERS — Dialect / Language
═══════════════════════════════════════════════════════════ */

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
  libya: { language: "Arabic", dialect: "Libyan Arabic" },
  sudan: { language: "Arabic", dialect: "Sudanese Arabic" },
  "united states": { language: "English", dialect: "American English" },
  "united kingdom": { language: "English", dialect: "British English" },
  canada: { language: "English", dialect: "Canadian English" },
  australia: { language: "English", dialect: "Australian English" },
  india: { language: "English", dialect: "Indian English" },
  nigeria: { language: "English", dialect: "Nigerian English" },
  france: { language: "French", dialect: "Metropolitan French" },
  belgium: { language: "French", dialect: "Belgian French" },
  spain: { language: "Spanish", dialect: "Castilian Spanish" },
  mexico: { language: "Spanish", dialect: "Mexican Spanish" },
  colombia: { language: "Spanish", dialect: "Colombian Spanish" },
  argentina: { language: "Spanish", dialect: "Argentine Spanish" },
  brazil: { language: "Portuguese", dialect: "Brazilian Portuguese" },
  portugal: { language: "Portuguese", dialect: "European Portuguese" },
  germany: { language: "German", dialect: "Standard German" },
  austria: { language: "German", dialect: "Austrian German" },
  turkey: { language: "Turkish", dialect: "Turkish" },
  italy: { language: "Italian", dialect: "Italian" },
  netherlands: { language: "Dutch", dialect: "Dutch" },
  russia: { language: "Russian", dialect: "Russian" },
  japan: { language: "Japanese", dialect: "Japanese" },
  "south korea": { language: "Korean", dialect: "Korean" },
  indonesia: { language: "Indonesian", dialect: "Indonesian" },
  poland: { language: "Polish", dialect: "Polish" },
  greece: { language: "Greek", dialect: "Greek" },
};

function resolveDialect(targetCountry?: string, dialect?: string, language?: string) {
  if (dialect) return { language: language || dialect.split(" ")[0], dialect };
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && COUNTRY_DIALECT_MAP[country]) return COUNTRY_DIALECT_MAP[country];
  if (language) return { language, dialect: undefined };
  return { language: "English", dialect: "American English" };
}

/* ═══════════════════════════════════════════════════════════
   LANGUAGE HELPERS (shared with V2)
═══════════════════════════════════════════════════════════ */

function isArabicLanguage(language?: string, dialect?: string) {
  const d = (dialect || "").toLowerCase();
  const l = (language || "").toLowerCase();
  return l.includes("arabic") || l.includes("darija") || d.includes("arabic") || d.includes("darija");
}

function stripDiacritics(text: string) {
  return text.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, "");
}

function isArabicText(text: string) {
  const arabicChars = (text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
  const latinChars = (text.match(/[a-zA-Z]/g) || []).length;
  return arabicChars > latinChars * 2;
}

const DIALECT_SCRIPT_EXAMPLES: Record<string, string> = {
  "Moroccan Darija": `Use REAL Moroccan Darija. Examples: "جرب دابا وماغاديش تندم", "هاد المنتوج بزاف مزيان". TTS RULES: No diacritics/تشكيل. Write exactly as people type in casual chat. Short sentences max 6 words. Brand names in Arabic phonetic script.`,
  "Egyptian Arabic": `Use REAL Egyptian Arabic. Examples: "جربها دلوقتي ومش هتندم", "المنتج ده فعلا رهيب". Short clear sentences, max 8 words each.`,
  "Saudi Arabic": `Use REAL Saudi Arabic. Examples: "جربه الحين وما راح تندم". Short clear sentences separated by periods.`,
  "Gulf Arabic": `Use REAL Gulf/Khaliji Arabic. Examples: "جربه الحين ما بتندم". Short clear sentences separated by periods.`,
  "Levantine Arabic": `Use REAL Levantine Arabic. Examples: "جربو هلق وما رح تندم". Short clear sentences separated by periods.`,
  "Algerian Arabic": `Use REAL Algerian Arabic. Examples: "جرب دابا وما تندمش". Short clear sentences separated by periods.`,
  "Tunisian Arabic": `Use REAL Tunisian Arabic. Examples: "جرب توا وما تندمش". Short clear sentences separated by periods.`,
};

/* ═══════════════════════════════════════════════════════════
   HUMANIZATION BLOCK — shared across ALL Veo 3 prompts
   These micro-imperfections are the #1 signal Veo3 needs
   to produce footage that reads as a real phone recording.
═══════════════════════════════════════════════════════════ */

function buildHumanismBlock(clipIdx: number = 0): string {
  // Rotate subtle variations so consecutive clips don't repeat identical instructions
  const gestureVariants = [
    "natural palm-up open-hand gestures, occasional slight wrist rotation while making a point",
    "spontaneous one-hand gesture toward the product, quick return to relaxed position",
    "brief touch of the product with fingertips while speaking, then hold up for camera",
    "casual shrug-and-smile on a key word, natural elbow-close arm movement",
  ];
  const gazeVariants = [
    "gaze locked on lens with occasional natural micro-glance down-left as if recalling a memory",
    "direct eye contact with lens, brief natural look slightly off-frame as if talking to a friend beside camera",
    "engaged eye contact, natural blink every 3-4 seconds, occasional slight eyebrow raise on a key word",
    "confident direct gaze, micro-squint of recognition when mentioning the benefit",
  ];
  const lightingVariants = [
    "soft warm window light from camera-left, subtle cooler fill from the right, slight under-chin shadow",
    "warm indoor ambient light slightly behind and above, soft diffused fill from front — NOT ring-light flat",
    "natural afternoon window light, warm color temperature, soft specular highlights on cheekbones",
    "mixed warm-neutral indoor lighting, slight rim light from a lamp behind — gives depth, not studio flatness",
  ];
  const g = gestureVariants[clipIdx % gestureVariants.length];
  const z = gazeVariants[clipIdx % gazeVariants.length];
  const l = lightingVariants[clipIdx % lightingVariants.length];
  return [
    "HUMAN REALISM — MAKE THIS INDISTINGUISHABLE FROM A REAL SMARTPHONE RECORDING:",
    // Camera physics
    `Camera: handheld smartphone, portrait orientation — natural micro-jitter and very subtle breathing-induced sway. NO gimbal smoothness, no tripod stillness. Occasional barely-perceptible autofocus breath on the product. This is a real person filming themselves.`,
    // Presenter body
    `Presenter body: natural posture with slight weight shift, visible breathing (chest/shoulder rise between sentences). Skin shows real texture — visible pores, natural lip moisture, slight under-eye warmth. Hair has minor flyaways, moves lightly with head turns. NO airbrushed or over-smooth skin.`,
    // Face
    `Face: ${z}. Micro-expressions between lines — brief genuine half-smile, slight nostril flare of excitement, natural mouth movement including slight lip-press before speaking. Blinks every 3-5 seconds.`,
    // Hands
    `Hands/gestures: ${g}. Movements are organic and slightly imperfect — not choreographed, not stiff. HAND REALISM: use reference-quality human hand anatomy — correct number of fingers, natural knuckle definition, realistic skin folds and nail detail. Prioritize hand realism over stylization. No melted, fused, or deformed fingers.`,
    // Lighting
    `Lighting: ${l}. Avoid perfectly flat even lighting. Real rooms have light direction.`,
    // Background
    `Background: authentic lived-in home or room — slightly out-of-focus via natural bokeh, with ordinary objects (shelf, plant, wall art, doorframe) visible but not distracting. NOT a clean white studio wall.`,
    // Lip sync
    `Lip sync: hyper-accurate phoneme-level sync. Lips form every consonant and vowel exactly. Mouth opens naturally — not exaggerated, not closed.`,
    // Anti-AI cues
    `CRITICAL: Avoid AI tells — no uncanny skin smoothness, no frozen background, no robotic head movement, no perfectly centered framing, no identical lighting on both sides of face. Composition is slightly off-center as a real person would hold their phone.`,
  ].join(" ");
}

/* ═══════════════════════════════════════════════════════════
   VIDEO TYPE CONTEXT — style, behavior, Veo3 tone per type
═══════════════════════════════════════════════════════════ */

const VIDEO_TYPE_CONTEXT: Record<string, {
  description: string;
  presenterBehavior: string;
  scriptStyle: string;
  aRollStyle: string;
  bRollStyle: string;
  imageContext: string;
}> = {
  ugc: {
    description: "User-Generated Content style — authentic, casual, like a real person sharing their experience",
    presenterBehavior: "Speaks directly to camera, relaxed and natural, like talking to a friend. Uses hand gestures naturally.",
    scriptStyle: "Conversational and authentic. Hook → personal story/experience → product reveal → benefits → CTA.",
    aRollStyle: "Authentic confessional selfie — presenter talks to camera like sharing with a friend. Natural pauses, genuine micro-expressions, casual body language.",
    bRollStyle: "Casual lifestyle shots — product in natural everyday environments, hand holding product, using it naturally.",
    imageContext: "casual authentic selfie moment, holding the product naturally, warm genuine expression",
  },
  unboxing: {
    description: "Unboxing video — the presenter opens and reveals the product for the first time on camera",
    presenterBehavior: "Holds the package, opens it excitedly, pulls out the product slowly, examines it closely, reacts genuinely.",
    scriptStyle: "Builds anticipation during unboxing, genuine reactions to what's inside, highlight packaging and first impressions.",
    aRollStyle: "Presenter holds the package toward camera, opens it excitedly, pulls product out slowly with genuine reaction — excited, curious expression.",
    bRollStyle: "Extreme close-ups of packaging being opened, product being lifted out, packaging details, product examined from all angles.",
    imageContext: "unboxing moment — holding the package with excited expression, product partially revealed",
  },
  dialog: {
    description: "Dialog/monologue style — internal thoughts, self-talk, or a conversation-style narration",
    presenterBehavior: "Expressive facial reactions, pauses for effect, speaks as if debating with themselves or sharing a secret with the viewer.",
    scriptStyle: "Internal monologue or two-sided conversation format. Use contrasting thoughts (problem vs solution, before vs after).",
    aRollStyle: "Presenter speaks in internal monologue or dialogue — uses dramatic pauses, wide-eyed expressions, leans into camera to share a secret, speaks with varying tempo.",
    bRollStyle: "Atmospheric product shots that mirror the emotional contrast — before/after style, dramatic close-ups.",
    imageContext: "intimate close-up selfie, leaning slightly toward camera with a knowing expression, sharing a secret",
  },
  asmr: {
    description: "ASMR style — soft, close-up, whispering or near-whispering narration with sensory focus",
    presenterBehavior: "Very close to camera, slow deliberate movements, whispers or speaks very softly, focuses on textures and sounds of the product.",
    scriptStyle: "Soft and immersive. Describe textures, scents, sensations. Slow pacing. Very short sentences. Sensory-first language.",
    aRollStyle: "Presenter very close to camera, whispering softly, slow deliberate movements, dreamy soft gaze, almost trance-like calm.",
    bRollStyle: "Extreme macro close-ups of product textures, surfaces, liquid drops, applying product with fingertips — all very slow, quiet, sensory.",
    imageContext: "very close softly lit selfie, calm serene expression, soft whisper energy, product gently held near face",
  },
  how_to: {
    description: "How-to / tutorial style — step-by-step demonstration of how to use the product",
    presenterBehavior: "Demonstrates product step by step, looks at product and camera alternately, clear and instructional.",
    scriptStyle: "Numbered steps or clear sequence. Start with the end result as a hook, then walk through the process, end with CTA.",
    aRollStyle: "Presenter demonstrates each step confidently, alternates eye contact between camera and product, clear instructional tone with occasional pointer gestures.",
    bRollStyle: "Step-by-step product usage close-ups — hands using the product, clear action shots of each step.",
    imageContext: "tutorial-style selfie — presenter holding product and demonstrating, clear instructional energy, confident expression",
  },
  reaction: {
    description: "First-time reaction style — genuine, unscripted-feeling reaction to discovering or using the product",
    presenterBehavior: "Shows genuine surprise/delight, exaggerated but believable expressions, picks up product and reacts in real time.",
    scriptStyle: "Starts with surprise/discovery, emotional highs, shares genuine enthusiasm, builds to a strong recommendation.",
    aRollStyle: "Presenter picks up the product and reacts visibly — wide eyes, open mouth smile, genuine wow expression, holds product toward camera with excitement.",
    bRollStyle: "Dynamic product reveal shots — product in hand being examined, reaction close-ups, product from multiple angles showing what excited the presenter.",
    imageContext: "genuine reaction moment — wide-eyed surprised expression, holding product up excitedly, authentic wow face",
  },
};

/* ═══════════════════════════════════════════════════════════
   UGC CLIP STRUCTURE — per-duration A-roll / B-roll templates
   Based on proven UGC ad frameworks (10s → 60s)
═══════════════════════════════════════════════════════════ */

interface ClipStructure {
  type: "a-roll" | "b-roll";
  narrativeRole: string;   // what this clip should accomplish narratively
}

/**
 * Returns the ordered sequence of clip types for a given total clip count.
 * Each entry maps to one 8-second clip. Follows the UGC ad frameworks:
 *
 * 10s (2 clips): A-roll hook/benefit → B-roll product
 * 20s (3 clips): A-roll hook+problem+solution → B-roll product×2
 * 30s (4 clips): A-roll hook+problem / A-roll solution+CTA → B-roll×2
 * 40s (5 clips): A-roll hook+problem / A-roll solution+experience → B-roll×3
 * 50s (7 clips): A-roll×3 → B-roll×4... actually 6 clips by ceiling math
 * 60s (8 clips): A-roll×4 → B-roll×4
 */
function getUgcClipStructure(totalClips: number): ClipStructure[] {
  const structures: Record<number, ClipStructure[]> = {
    1: [
      { type: "a-roll", narrativeRole: "Hook + quick benefit" },
    ],
    2: [ // ~10s
      { type: "a-roll", narrativeRole: "Hook, Quick benefit" },
      { type: "b-roll", narrativeRole: "Product close-up, Usage shot" },
    ],
    3: [ // ~20s
      { type: "a-roll", narrativeRole: "Hook, Problem, Solution intro" },
      { type: "b-roll", narrativeRole: "Product in use" },
      { type: "b-roll", narrativeRole: "Result / satisfaction" },
    ],
    4: [ // ~30s
      { type: "a-roll", narrativeRole: "Hook, Problem" },
      { type: "a-roll", narrativeRole: "Solution, CTA" },
      { type: "b-roll", narrativeRole: "Unboxing / product detail, Usage demo" },
      { type: "b-roll", narrativeRole: "Before/after or lifestyle" },
    ],
    5: [ // ~40s
      { type: "a-roll", narrativeRole: "Hook, Problem (deeper)" },
      { type: "a-roll", narrativeRole: "Solution, Personal experience" },
      { type: "b-roll", narrativeRole: "Product usage (angles)" },
      { type: "b-roll", narrativeRole: "Close-ups / features" },
      { type: "b-roll", narrativeRole: "Result + reaction" },
    ],
    6: [ // ~48s
      { type: "a-roll", narrativeRole: "Hook, Problem" },
      { type: "a-roll", narrativeRole: "Solution" },
      { type: "a-roll", narrativeRole: "Benefits (2–3 points)" },
      { type: "b-roll", narrativeRole: "Demo" },
      { type: "b-roll", narrativeRole: "Feature highlights" },
      { type: "b-roll", narrativeRole: "Lifestyle + result" },
    ],
    7: [ // ~50s (7 clips via ceil math)
      { type: "a-roll", narrativeRole: "Hook, Problem" },
      { type: "a-roll", narrativeRole: "Solution" },
      { type: "a-roll", narrativeRole: "Benefits (2–3 points)" },
      { type: "b-roll", narrativeRole: "Demo" },
      { type: "b-roll", narrativeRole: "Feature highlights" },
      { type: "b-roll", narrativeRole: "Lifestyle + result" },
      { type: "b-roll", narrativeRole: "Final benefit / social proof" },
    ],
    8: [ // ~60s
      { type: "a-roll", narrativeRole: "Hook, Problem" },
      { type: "a-roll", narrativeRole: "Solution explanation" },
      { type: "a-roll", narrativeRole: "Testimonial / story" },
      { type: "a-roll", narrativeRole: "CTA" },
      { type: "b-roll", narrativeRole: "Unboxing" },
      { type: "b-roll", narrativeRole: "Product in use" },
      { type: "b-roll", narrativeRole: "Close-ups / details" },
      { type: "b-roll", narrativeRole: "Final CTA visual" },
    ],
  };

  // Clamp to defined range, extending with alternating pattern if outside
  if (structures[totalClips]) return structures[totalClips];
  const max = Math.max(...Object.keys(structures).map(Number));
  const base = structures[max];
  // Extend with b-roll clips if beyond max
  const extra: ClipStructure[] = Array.from({ length: totalClips - max }, (_, i) => ({
    type: "b-roll" as const,
    narrativeRole: `Extended product / lifestyle shot ${i + 1}`,
  }));
  return [...base, ...extra];
}

/* ═══════════════════════════════════════════════════════════
   SCRIPT GENERATION — Split into 8-second clips
═══════════════════════════════════════════════════════════ */

interface ClipScript {
  clipIndex: number;
  startTime: number;
  endTime: number;
  clipType: "a-roll" | "b-roll";  // each 8s clip is EITHER a-roll OR b-roll — no mixing
  narrativeRole: string;           // what this clip accomplishes in the story arc
  scriptPart: string;              // exact words to speak (a-roll) or "" (b-roll)
  bRollAction: string;             // what the camera shows (b-roll) or product glimpse (a-roll)
  mood: string;
}

async function generateUgcV3ClipScripts(args: {
  productName: string;
  description: string;
  targetCountry: string;
  language: string;
  dialect?: string;
  videoLength: number;
  totalClips: number;
  presenterGender: string;
  ageRange: string;
  videoType: string;
  existingScript?: string;   // if user already has a script text, split it instead of inventing
  kieApiKey: string;
}): Promise<ClipScript[]> {
  const {
    productName, description, targetCountry, language, dialect,
    videoLength, totalClips, presenterGender, ageRange, videoType, kieApiKey,
  } = args;

  const arabic = isArabicLanguage(language, dialect);
  const dialectNote = dialect ? ` (${dialect} dialect)` : "";
  const dialectExample = dialect && DIALECT_SCRIPT_EXAMPLES[dialect] ? DIALECT_SCRIPT_EXAMPLES[dialect] : "";

  // ~2.1 spoken words per second, not all 8s is A-Roll speaking (~5-6s of actual speech per clip)
  // Determine A-roll / B-roll structure from UGC templates
  const clipStructure = getUgcClipStructure(totalClips);
  // A-roll clips carry speaking dialogue; B-roll clips are ~2–3s of silent product shots per 8s
  const aRollCount = clipStructure.filter(c => c.type === "a-roll").length;
  const wordsPerArollClip = aRollCount > 0 ? Math.round(2.1 * Math.min(7, videoLength / aRollCount)) : 16;
  const totalWords = wordsPerArollClip * aRollCount;

  const languageRules = arabic
    ? `CRITICAL LANGUAGE RULES:
- ALL narration MUST be 100% Arabic script. ZERO Latin characters — even "${productName}" must be phonetically transliterated into Arabic letters.
- Write in EXACT spoken dialect: ${dialect || language}. NOT Modern Standard Arabic — use the REAL colloquial everyday spoken form.
- ${dialectExample}
- No diacritics/تشكيل. No emojis. No stage directions. No Latin letters whatsoever.
- Speech should sound like a real person talking to a friend, not reading from a script.`
    : `CRITICAL LANGUAGE RULES:
- Write 100% in ${language}${dialect ? ` using ${dialect} vocabulary, expressions, and natural slang` : ""}.
- Sound like a REAL person from ${targetCountry} — casual, slightly imperfect, first-person, talking to a close friend on camera.
- Include natural speech flow: occasional filler ("honestly", "literally", "like"), sentence fragments, and conversational rhythm.
- No emojis, no bullet points, no stage directions, no hashtags, no brand-speak.`;

  const hookExamples = arabic
    ? `"مكنتش غادي نشري هاد الشي — ولكن..."، "خاصك تعرف حاجة..."، "وقفت اشريت هاد الشي وغيرلي حياتي"`
    : `"I wasn't going to post this but...", "Okay so I've been using this for [X] days and—", "Stop scrolling for 10 seconds.", "Has anyone else had this problem...?", "I genuinely can't believe this worked"`;

  const clipMapText = clipStructure.map((cs, i) => {
    const start = i * 8;
    const end = start + 8;
    if (cs.type === "a-roll") {
      return `  Clip ${i + 1} [${start}s–${end}s] A-ROLL (presenter on camera): ${cs.narrativeRole} (~${wordsPerArollClip} spoken words)`;
    } else {
      return `  Clip ${i + 1} [${start}s–${end}s] B-ROLL (product shots, no presenter): ${cs.narrativeRole} — NO spoken narration for this clip`;
    }
  }).join("\n");

  const vtCtx = VIDEO_TYPE_CONTEXT[videoType] || VIDEO_TYPE_CONTEXT.ugc;

  const userScriptNote = args.existingScript
    ? `\nEXISTING SCRIPT TEXT — split verbatim into A-ROLL clips only, do NOT rewrite a single word:\n"${args.existingScript}"\n`
    : "";

  const prompt = `You are the world's best ${videoType.toUpperCase()} scriptwriter for short-form video. You are a NATIVE ${dialect || language} speaker from ${targetCountry} who has studied thousands of viral TikTok and Instagram Reels ads. You know exactly how real people talk — imperfectly, conversationally, with genuine emotion.

VIDEO TYPE: ${videoType.toUpperCase()} — ${vtCtx.description}
PRESENTER BEHAVIOR: ${vtCtx.presenterBehavior}
SCRIPT STYLE: ${vtCtx.scriptStyle}

YOUR GOAL: Write a script that feels 100% like a real person sharing an honest ${videoType} experience — NOT an ad. The viewer should not realize they are watching a paid promotion until they're already hooked.

TASK: Write ONE continuous ${videoLength}s ${videoType.toUpperCase()} ad script for "${productName}" (${description.substring(0, 160)}), structured across exactly ${totalClips} clips of 8 seconds each.
${userScriptNote}
PRESENTER: ${presenterGender}, age ${ageRange}, from ${targetCountry}
WORD BUDGET: ~${totalWords} total across A-ROLL clips only (~${wordsPerArollClip} words per A-ROLL clip)

CLIP STRUCTURE (STRICT — each clip is EITHER A-ROLL or B-ROLL, never mixed):
${clipMapText}

IMPORTANT RULES FOR CLIP TYPES:
- A-ROLL clips: ${vtCtx.aRollStyle}. Fill the entire 8 seconds. scriptPart contains the dialogue.
- B-ROLL clips: ${vtCtx.bRollStyle}. NO presenter speaking. scriptPart must be empty string "". bRollAction describes the exact shot.

HOOK EXAMPLES for ${videoType.toUpperCase()} (pick style that fits, do not copy literally):
${hookExamples}

NARRATIVE ARC RULES for ${videoType.toUpperCase()} (every rule is non-negotiable):
1. Start mid-thought or mid-experience — drop the viewer into a real moment matching the ${videoType} format.
2. ${videoType === "unboxing" ? 'Build unboxing anticipation — describe the package, the excitement of opening it.' : videoType === "asmr" ? 'Open with a sensory moment — texture, scent, sound, or feeling.' : videoType === "how_to" ? 'Open with the end result — show what they\'ll achieve, then walk through steps.' : videoType === "reaction" ? 'Open with a genuine surprise moment — the discovery or first reaction.' : videoType === "dialog" ? 'Open with an internal conflict or question — draw the viewer into your thought process.' : 'Build a REAL problem: specific, relatable, slightly vulnerable.'}
3. Introduce "${productName}" ONCE, casually, as if you just remembered to mention it.
4. Benefits must be SENSORY and SPECIFIC: "after day 4, the redness was actually gone" not "it works great."
5. B-ROLL clips punctuate the story visually — place them at moments where the product or result is shown.

AUTHENTICITY RULES:
- No "Hey guys", "Welcome back", "I found this product", or any influencer clichés.
- Never rename the product after first mention — use "it", "this", "the [category]".
- A-ROLL speech flows as ONE continuous thought across clips. No emotional reset between clips.

${languageRules}

BROLL QUALITY RULES — ${videoType.toUpperCase()} STYLE (${vtCtx.bRollStyle}):
- bRollAction must describe a cinematic shot: angle + movement + what's visible.
- Examples: "extreme close-up tilting slowly from base to cap while hand rotates bottle", "presenter's hand applying product to inner wrist, camera drifts in from 30cm away", "product on bathroom shelf, camera slowly pulls back revealing context".`;

  const toolSchema = {
    type: "function",
    function: {
      name: "return_ugc_v3_clip_scripts",
      description: "Return one UGC script split into 8-second clip segments, each clip being EITHER A-ROLL or B-ROLL",
      parameters: {
        type: "object",
        properties: {
          globalScript: {
            type: "string",
            description: arabic
              ? `Full continuous narration (A-ROLL portions only) in ${dialect || language} Arabic script. ZERO Latin chars. ~${totalWords} words.`
              : `Full continuous A-ROLL narration in ${language}. ~${totalWords} words. No labels, no timecodes. Does not include B-ROLL clip content.`,
          },
          clips: {
            type: "array",
            description: `Exactly ${totalClips} clip definitions — each is A-ROLL (presenter speaking) or B-ROLL (product shot, no presenter)`,
            items: {
              type: "object",
              properties: {
                clipIndex: { type: "number", description: "0-based index" },
                startTime: { type: "number", description: "Start in seconds (0, 8, 16...)" },
                endTime: { type: "number", description: "End in seconds (8, 16, 24...)" },
                clipType: {
                  type: "string",
                  enum: ["a-roll", "b-roll"],
                  description: "a-roll = presenter on camera talking; b-roll = product/lifestyle shots, no presenter",
                },
                narrativeRole: {
                  type: "string",
                  description: "What this clip accomplishes in the story arc (e.g. 'Hook, Problem', 'Product in use', 'Result + reaction')",
                },
                scriptPart: {
                  type: "string",
                  description: arabic
                    ? `For A-ROLL: verbatim dialogue in ${dialect || language} Arabic (~${wordsPerArollClip} words). For B-ROLL: empty string "".`
                    : `For A-ROLL: verbatim dialogue in ${language} (~${wordsPerArollClip} words). For B-ROLL: empty string "".`,
                },
                bRollAction: {
                  type: "string",
                  description: "Cinematic description of what the camera shows: angle + movement + product detail. For A-ROLL, describe a brief product glimpse if any.",
                },
                mood: { type: "string", description: "Emotional tone for this clip (e.g. excited, empathetic, confident, revealing, persuasive)" },
              },
              required: ["clipIndex", "startTime", "endTime", "clipType", "narrativeRole", "scriptPart", "bRollAction", "mood"],
              additionalProperties: false,
            },
          },
        },
        required: ["globalScript", "clips"],
        additionalProperties: false,
      },
    },
  };

  const requestBody = {
    model: "gemini-2.5-flash",
    max_tokens: 3000,
    temperature: 0.7,
    messages: [
      {
        role: "system",
        content: arabic
          ? `You are the world's best UGC scriptwriter for ${dialect || language}-speaking markets. You are a NATIVE ${dialect || language} speaker from ${targetCountry}. You write scripts that go viral because they sound exactly like real people sharing genuine experiences — NOT ads. Write ALL narration in Arabic script. NEVER use Latin characters for any word, including brand names (transliterate them). Always respond using the requested tool.`
          : `You are the world's best ${videoType.toUpperCase()} scriptwriter for short-form video. You specialize in ${videoType} format — ${vtCtx.description} — for ${targetCountry} audiences. Your scripts go viral because they sound exactly like real people — imperfect, genuine, emotionally resonant. The presenter's style is: ${vtCtx.presenterBehavior}. You know the difference between "sounds like an ad" and "sounds like a friend's recommendation." Write scripts that feel like the latter. Always respond using the requested tool.`,
      },
      { role: "user", content: prompt },
    ],
    tools: [toolSchema],
    tool_choice: { type: "function", function: { name: "return_ugc_v3_clip_scripts" } },
  };

  const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-1.5-pro"];
  const TIMEOUT_MS = 60_000;

  function parseClipResponse(data: any): any | null {
    const toolCall = data?.choices?.[0]?.message?.tool_calls?.[0];
    if (toolCall?.function?.arguments) {
      try { return JSON.parse(toolCall.function.arguments); } catch (_) { /* fall through */ }
    }
    const content = data?.choices?.[0]?.message?.content;
    const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p: any) => p?.text ?? "").join("\n") : "";
    if (!text.trim()) return null;
    const m = text.match(/```(?:json)?\s*([\s\S]*?)```/) || text.match(/(\{[\s\S]*\})/);
    if (m?.[1]) {
      try {
        const parsed = JSON.parse(m[1].trim());
        return parsed.clips ? parsed : null;
      } catch (_) { /* fall through */ }
    }
    return null;
  }

  let parsed: any = null;

  for (const model of FALLBACK_MODELS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const resp = await fetch(`${KIE_BASE}/${model}/v1/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${kieApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...requestBody, model }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) {
        const errText = await resp.text();
        console.error(`[UGC-V3-Script][${model}] KIE error:`, resp.status, errText.substring(0, 200));
        continue;
      }
      const data = await resp.json();
      parsed = parseClipResponse(data);
      if (parsed?.clips?.length > 0) break;
    } catch (err: any) {
      clearTimeout(timer);
      console.warn(`[UGC-V3-Script][${model}] Error:`, err?.message);
    }
  }

  // Fallback: if LLM failed, build language-aware placeholder clips using clip structure
  if (!parsed?.clips?.length) {
    console.warn("[UGC-V3-Script] LLM failed — using language-aware fallback clips");
    const arabicFallbacks = arabic ? [
      `هاد المنتوج بزاف مزيان — ${productName}`,
      `جرب دابا وماغاديش تندم`,
      `الجودة واضحة والنتيجة رائعة`,
    ] : null;
    let aRollIdx = 0;
    parsed = {
      globalScript: args.existingScript || productName,
      clips: clipStructure.map((cs, i) => {
        const isARoll = cs.type === "a-roll";
        let scriptPart = "";
        if (isARoll) {
          scriptPart = arabicFallbacks
            ? (arabicFallbacks[aRollIdx] || arabicFallbacks[arabicFallbacks.length - 1])
            : (args.existingScript
              ? args.existingScript.substring(
                Math.floor(aRollIdx * args.existingScript.length / aRollCount),
                Math.floor((aRollIdx + 1) * args.existingScript.length / aRollCount)
              ).trim() || productName
              : productName);
          aRollIdx++;
        }
        return {
          clipIndex: i,
          startTime: i * 8,
          endTime: (i + 1) * 8,
          clipType: cs.type,
          narrativeRole: cs.narrativeRole,
          scriptPart,
          bRollAction: isARoll ? "brief close-up of product" : "close-up of product — " + cs.narrativeRole,
          mood: i === 0 ? "excited" : i === totalClips - 1 ? "persuasive" : "confident",
        };
      }),
    };
  }

  // Post-process Arabic: strip diacritics, validate script
  if (arabic) {
    if (parsed.globalScript) parsed.globalScript = stripDiacritics(parsed.globalScript);
    for (const clip of parsed.clips) {
      if (clip.scriptPart) clip.scriptPart = stripDiacritics(clip.scriptPart);
    }
    const firstARoll = parsed.clips.find((c: any) => c.clipType === "a-roll");
    if (firstARoll && !isArabicText(firstARoll.scriptPart || "")) {
      console.warn("[UGC-V3-Script] Arabic requested but response was not primarily Arabic script.");
    }
  }

  // Ensure exactly totalClips entries, fill missing using clip structure
  const result: ClipScript[] = Array.from({ length: totalClips }, (_, i) => {
    const found = parsed.clips.find((c: any) => c.clipIndex === i) || parsed.clips[i];
    const cs = clipStructure[i] || { type: "b-roll" as const, narrativeRole: "Product shot" };
    return {
      clipIndex: i,
      startTime: i * 8,
      endTime: (i + 1) * 8,
      clipType: found?.clipType || cs.type,
      narrativeRole: found?.narrativeRole || cs.narrativeRole,
      scriptPart: found?.scriptPart ?? (cs.type === "a-roll" ? productName : ""),
      bRollAction: found?.bRollAction || "close-up of product",
      mood: found?.mood || "confident",
    };
  });

  console.log(`[UGC-V3-Script] Generated ${result.length} clip scripts in ${language}${dialectNote}`);
  return result;
}

/* ═══════════════════════════════════════════════════════════
   PRODUCT IMAGE — Nano Banana 2
═══════════════════════════════════════════════════════════ */

const COUNTRY_ETHNICITY: Record<string, { ethnicity: string; clothing: string }> = {
  "Moroccan Darija": { ethnicity: "Moroccan, light-to-medium brown skin, dark hair and eyes", clothing: "modern casual clothing" },
  "Algerian Arabic": { ethnicity: "Algerian, olive to brown skin, dark hair", clothing: "modern casual clothing" },
  "Tunisian Arabic": { ethnicity: "Tunisian, Mediterranean olive skin, dark features", clothing: "modern casual clothing" },
  "Egyptian Arabic": { ethnicity: "Egyptian, olive to brown skin, dark hair and eyes", clothing: "modern casual clothing" },
  "Saudi Arabic": { ethnicity: "Saudi, olive/brown skin, dark hair", clothing: "modern casual clothing" },
  "Gulf Arabic": { ethnicity: "Gulf Arab, olive skin, dark hair and eyes", clothing: "modern casual clothing" },
  "Levantine Arabic": { ethnicity: "Levantine Arab, olive skin, dark hair", clothing: "modern casual clothing" },
  "American English": { ethnicity: "American, diverse appearance", clothing: "modern casual clothing" },
  "British English": { ethnicity: "British, fair skin, light features", clothing: "modern casual clothing" },
  "Metropolitan French": { ethnicity: "French European, fair/light skin", clothing: "modern casual Parisian style" },
  "Castilian Spanish": { ethnicity: "Spanish European, fair/olive skin, dark hair", clothing: "modern casual clothing" },
  "Mexican Spanish": { ethnicity: "Mexican, brown/tan skin, dark hair, Latin American features", clothing: "modern casual clothing" },
  "Brazilian Portuguese": { ethnicity: "Brazilian, diverse tan appearance", clothing: "modern casual clothing" },
  "Standard German": { ethnicity: "German, fair skin, light features", clothing: "modern casual clothing" },
  "Turkish": { ethnicity: "Turkish, olive skin, dark hair, dark eyes", clothing: "modern casual clothing" },
};

function detectProductSize(productName: string, description: string): "small" | "large" {
  const large = /\b(sofa|couch|chair|table|desk|bed|refrigerator|fridge|washing machine|dishwasher|oven|stove|grill|treadmill|bike|bicycle|scooter|stroller|crib|cabinet|wardrobe|bookshelf|shelf|tv stand)\b/i;
  return large.test(`${productName} ${description}`) ? "large" : "small";
}

function detectProductCategory(productName: string, description: string): string {
  const text = `${productName} ${description}`.toLowerCase();
  if (/skincare|cream|serum|moisturizer|lotion|sunscreen|toner|cleanser|face wash|mask|eye cream/.test(text)) return "skincare";
  if (/makeup|lipstick|foundation|concealer|mascara|eyeliner|blush|highlighter|powder|eyeshadow/.test(text)) return "makeup";
  if (/perfume|fragrance|cologne|deodorant/.test(text)) return "fragrance";
  if (/supplement|vitamin|protein|collagen|capsule|pill|powder|health/.test(text)) return "supplement";
  if (/phone|smartphone|tablet|earphone|headphone|earbud|smartwatch|charger|cable|power bank/.test(text)) return "tech_small";
  if (/laptop|computer|monitor|tv|television/.test(text)) return "tech_large";
  if (/clothing|shirt|dress|pants|jeans|jacket|coat|hoodie|sweater|shoes|sneakers|boots|bag|handbag|watch/.test(text)) return "fashion";
  if (/food|snack|drink|beverage|coffee|tea|juice|chocolate|candy|cookie/.test(text)) return "food";
  if (/kitchen|cookware|pan|pot|knife|blender|toaster/.test(text)) return "kitchen";
  if (/fitness|gym|workout|yoga|sports/.test(text)) return "fitness";
  if (/furniture|sofa|chair|desk|table|bed/.test(text)) return "furniture";
  if (/baby|kids|children|toy/.test(text)) return "baby";
  if (/pet|dog|cat|animal/.test(text)) return "pet";
  return "general";
}

function getProductEnvironment(productName: string, description: string): string {
  const cat = detectProductCategory(productName, description);
  const env: Record<string, string> = {
    skincare: "a clean, well-lit bathroom vanity with soft natural light",
    makeup: "a modern vanity table with warm ring-light style lighting",
    fragrance: "a clean minimalist white surface with soft bokeh background",
    supplement: "a clean kitchen counter or gym bag on a wooden table",
    tech_small: "a modern minimalist desk with soft ambient lighting",
    tech_large: "a sleek modern living room or home office setting",
    fashion: "a well-lit neutral modern room or lifestyle setting",
    food: "a clean kitchen counter or café-style table",
    kitchen: "a modern clean kitchen counter",
    fitness: "a modern home gym or outdoor fitness setting",
    furniture: "a stylish modern living room or home office",
    baby: "a soft, warm, safe-feeling home environment",
    pet: "a bright cozy home living area",
    general: "a clean, modern, well-lit interior room",
  };
  return env[cat] || env.general;
}

async function generateProductImage(args: {
  projectId: string;
  productName: string;
  description: string;
  presenterGender: string;
  ageRange: string;
  dialect?: string;
  targetCountry: string;
  aspectRatio: string;
  productImageUrl: string | null;
  videoType?: string;
  sb: any;
  kieApiKey: string;
}): Promise<string | null> {
  const MAX_RETRIES = 3;
  const POLLS = 24;
  const POLL_MS = 5_000;

  const productSize = detectProductSize(args.productName, args.description);
  const environment = getProductEnvironment(args.productName, args.description);
  const genderLabel = (args.presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
  const orient = args.aspectRatio === "16:9" ? "landscape 16:9" : "portrait 9:16";
  const kieAspect = args.aspectRatio === "16:9" ? "16:9" : "9:16";
  const appearance = COUNTRY_ETHNICITY[args.dialect || ""] || {
    ethnicity: `native person from ${args.targetCountry}`,
    clothing: "modern casual clothing",
  };

  const vtCtx = VIDEO_TYPE_CONTEXT[args.videoType || "ugc"] || VIDEO_TYPE_CONTEXT.ugc;
  const imageContext = vtCtx.imageContext;

  const prompt = productSize === "small"
    ? [
      // Subject
      `Photorealistic ${orient} photo that looks exactly like a selfie taken on a modern smartphone by a real person.`,
      `Subject: a ${genderLabel} from ${args.targetCountry}, ${appearance.ethnicity}, age ${args.ageRange}, wearing ${appearance.clothing} — real skin texture with visible pores, natural lip moisture, slight under-eye warmth, not airbrushed.`,
      // Product + video type context
      `The ${genderLabel} is captured in a ${imageContext}. The product "${args.productName}" (${args.description.substring(0, 120)}) is CLEARLY VISIBLE and takes up ~35% of the frame — exact shape, color, packaging, labels, and any logos are perfectly preserved. Do NOT alter or redesign the product.`,
      // Framing & camera
      `Shot: waist-up selfie angle, camera slightly below eye level (phone held at arm's length). Composition is slightly off-center — person positioned ~60% left, product toward center-right. Natural slight perspective distortion typical of smartphone wide lens.`,
      // Lighting
      `Lighting: soft warm natural window light from the left, gentle ambient fill from the right — slight shadow under chin and nose, not perfectly flat. Real-world mixed color temperature. NOT a ring-light look.`,
      // Background
      `Setting: ${environment} — authentic lived-in space, slightly out-of-focus bokeh background with ordinary home objects partially visible. NOT a clean white studio wall.`,
      // Quality
      `Style: looks exactly like a real TikTok/Instagram ${args.videoType || "ugc"} photo, NOT a professional product or studio shot. High resolution, natural film grain texture is fine.`,
      `No text overlays, no watermarks, no borders, no graphic elements.`,
    ].join(" ")
    : [
      // Context
      `Photorealistic ${orient} lifestyle photo that looks like it was taken by a real person on a modern smartphone.`,
      // Product hero
      `"${args.productName}" (${args.description.substring(0, 120)}) is placed prominently in ${environment} — occupies at least 40% of the frame. Exact product design, proportions, colors, packaging, labels, and branding are perfectly preserved. Do NOT alter or redesign the product in any way.`,
      // Person with video type context
      `A ${genderLabel} from ${args.targetCountry} (${appearance.ethnicity}, age ${args.ageRange}, ${appearance.clothing}) is shown in a ${imageContext}. Real skin texture, natural posture, not a model pose.`,
      // Camera & framing
      `Shot: slight low angle, handheld-feel composition, product as clear focal point with shallow depth of field separating it from the background. Slight optical perspective of a smartphone camera.`,
      // Lighting
      `Lighting: warm natural ambient light with directionality — not flat, not studio-even. Real shadows that give depth and dimensionality to the product.`,
      // Background
      `Background: authentic ${environment} context, naturally blurred by depth of field. Feels like a real place, not a rented photo studio.`,
      `No text overlays, no watermarks, no borders.`,
    ].join(" ");

  const createBody: any = {
    model: "nano-banana-2",
    input: { prompt, aspect_ratio: kieAspect, resolution: "1K", output_format: "png" },
  };
  if (args.productImageUrl) createBody.input.image_input = [args.productImageUrl];

  let currentTaskId: string | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    console.log(`[UGC-V3-ProductImg] Attempt ${attempt}/${MAX_RETRIES}`);
    try {
      if (!currentTaskId) {
        const r = await fetch(`${KIE_BASE}/api/v1/jobs/createTask`, {
          method: "POST",
          headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify(createBody),
        });
        if (!r.ok) throw new Error(`Nano Banana createTask [${r.status}]: ${(await r.text()).substring(0, 200)}`);
        const d = await r.json();
        currentTaskId = d?.data?.taskId;
        if (!currentTaskId) throw new Error("No taskId from Nano Banana");
        console.log(`[UGC-V3-ProductImg] Task: ${currentTaskId}`);
      }

      for (let i = 0; i < POLLS; i++) {
        await new Promise(r => setTimeout(r, POLL_MS));
        try {
          const pr = await fetch(`${KIE_BASE}/api/v1/jobs/recordInfo?taskId=${currentTaskId}`, {
            headers: { Authorization: `Bearer ${args.kieApiKey}` },
          });
          if (!pr.ok) continue;
          const pd = await pr.json();
          const state = pd?.data?.state || pd?.data?.status;

          if (["waiting", "processing", "running", "queued"].includes(state)) continue;
          if (["fail", "failed", "error"].includes(state)) { currentTaskId = null; break; }
          if (state === "success" || state === "completed") {
            let imageUrl: string | null = null;
            const rjStr = pd?.data?.resultJson;
            if (rjStr) {
              try {
                const rj = typeof rjStr === "string" ? JSON.parse(rjStr) : rjStr;
                imageUrl = rj?.resultUrls?.[0] || rj?.url || null;
              } catch (_) { /* ignore */ }
            }
            if (!imageUrl) imageUrl = pd?.data?.resultUrl || pd?.data?.imageUrl || pd?.data?.url || null;
            if (imageUrl) {
              const imgResp = await fetch(imageUrl);
              if (imgResp.ok) {
                const bytes = new Uint8Array(await imgResp.arrayBuffer());
                const storagePath = `video-ads/${args.projectId}/ugc-v3-product.png`;
                await args.sb.storage.from("landing-images").upload(storagePath, bytes, { contentType: "image/png", upsert: true });
                const { data: urlData } = args.sb.storage.from("landing-images").getPublicUrl(storagePath);
                await args.sb.from("generation_costs").insert({
                  project_id: args.projectId, model: "nano-banana-2",
                  call_type: "kie_nano_banana_product_image", block_index: 0, cost_usd: 0.04,
                });
                console.log(`[UGC-V3-ProductImg] Stored ✅`);
                return urlData.publicUrl as string;
              }
            }
            currentTaskId = null; break;
          }
        } catch (pollErr) {
          console.warn(`[UGC-V3-ProductImg] Poll error:`, pollErr);
        }
      }
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3_000));
    } catch (err) {
      console.warn(`[UGC-V3-ProductImg] Error attempt ${attempt}:`, err);
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3_000));
    }
  }

  console.warn("[UGC-V3-ProductImg] All attempts failed — falling back to original image");
  return null;
}

/* ═══════════════════════════════════════════════════════════
   COUNTRY → HEYGEN ACCENT MAP
═══════════════════════════════════════════════════════════ */

const COUNTRY_ACCENT: Record<string, string> = {
  morocco: "Arabic (Morocco)",
  algeria: "Arabic (Algeria)",
  tunisia: "Arabic (Tunisia)",
  egypt: "Arabic (Egypt)",
  "saudi arabia": "Arabic (Saudi Arabia)",
  uae: "Arabic (UAE)",
  "united arab emirates": "Arabic (UAE)",
  qatar: "Arabic (Qatar)",
  kuwait: "Arabic (Kuwait)",
  bahrain: "Arabic (Bahrain)",
  oman: "Arabic (Oman)",
  jordan: "Arabic (Jordan)",
  lebanon: "Arabic (Lebanon)",
  syria: "Arabic (Syria)",
  palestine: "Arabic (Palestine)",
  iraq: "Arabic (Iraq)",
  libya: "Arabic (Libya)",
  sudan: "Arabic (Sudan)",
  "united states": "English (US)",
  "united kingdom": "English (UK)",
  canada: "English (US)",
  australia: "English (Australia)",
  india: "English (India)",
  nigeria: "English (Nigeria)",
  france: "French (France)",
  belgium: "French (France)",
  spain: "Spanish (Spain)",
  mexico: "Spanish (Mexico)",
  colombia: "Spanish (Colombia)",
  argentina: "Spanish (Argentina)",
  brazil: "Portuguese (Brazil)",
  portugal: "Portuguese (Portugal)",
  germany: "German (Germany)",
  austria: "German (Germany)",
  turkey: "Turkish (Turkey)",
  italy: "Italian (Italy)",
  netherlands: "Dutch (Netherlands)",
  russia: "Russian (Russia)",
  japan: "Japanese (Japan)",
  "south korea": "Korean (Korea)",
  indonesia: "Indonesian (Indonesia)",
  poland: "Polish (Poland)",
  greece: "Greek (Greece)",
};

function resolveAccent(targetCountry?: string): string {
  const c = (targetCountry || "").trim().toLowerCase();
  return COUNTRY_ACCENT[c] || "Auto";
}

/* ═══════════════════════════════════════════════════════════
   HEYGEN ASSET UPLOAD
═══════════════════════════════════════════════════════════ */

async function uploadHeyGenAsset(url: string, apiKey: string, label: string): Promise<string> {
  const sourceResp = await fetch(url, { headers: { Accept: "image/png,image/jpeg,image/webp,image/*,*/*;q=0.8" } });
  if (!sourceResp.ok) throw new Error(`Could not fetch ${label} source [${sourceResp.status}]`);

  const rawBytes = new Uint8Array(await sourceResp.arrayBuffer());

  // Sniff mime type from magic bytes
  let contentType = "image/png";
  if (rawBytes[0] === 0xff && rawBytes[1] === 0xd8) contentType = "image/jpeg";
  else if (rawBytes.length >= 4 && rawBytes[0] === 0x89 && rawBytes[1] === 0x50 && rawBytes[2] === 0x4e && rawBytes[3] === 0x47) contentType = "image/png";

  const uploadResp = await fetch("https://upload.heygen.com/v1/asset", {
    method: "POST",
    headers: { "X-API-KEY": apiKey, "Content-Type": contentType, Accept: "application/json" },
    body: rawBytes,
  });

  const uploadText = await uploadResp.text();
  console.log(`[UGC-V3-HeyGen] Asset upload ${label} [${uploadResp.status}]: ${uploadText.substring(0, 300)}`);

  let uploadData: any;
  try { uploadData = JSON.parse(uploadText); } catch { throw new Error(`HeyGen asset upload returned non-JSON for ${label}`); }

  const assetId = uploadData?.data?.id;
  if (!uploadResp.ok || !assetId) {
    throw new Error(`HeyGen asset upload failed for ${label}: ${uploadData?.message || "unknown"}`);
  }
  return assetId as string;
}

/* ═══════════════════════════════════════════════════════════
   BUILD HEYGEN UGC V3 PROMPT
   Uses the structured /format /style /avatar /voice /scene
   format that HeyGen Video Agent understands best.
═══════════════════════════════════════════════════════════ */

/** Derive a cinematic shot description for an A-roll scene */
function buildARollShot(
  clip: ClipScript,
  sceneIdx: number,          // 0-based index among ALL scenes
  totalScenes: number,
  productName: string,
  genderLabel: string,
): string {
  const pronoun = genderLabel === "woman" ? "she" : "he";
  const possessive = genderLabel === "woman" ? "her" : "his";

  if (sceneIdx === 0) {
    // Opening hook — tight close-up, product introduced
    return `A tight close-up shot. The presenter looks directly into the camera lens with a confident, knowing expression. With a smooth, deliberate motion, ${pronoun} brings the ${productName} product up into frame, presenting it clearly to the viewer as if sharing a valuable secret.`;
  }

  if (sceneIdx === totalScenes - 1) {
    // Closing CTA — lean-in, persuasive gesture
    return `The presenter places the ${productName} product in the foreground slightly out of focus. ${pronoun.charAt(0).toUpperCase() + pronoun.slice(1)} leans urgently toward the camera, breaking the plane slightly, and makes a clear, decisive hand gesture pointing toward the link/CTA. ${possessive.charAt(0).toUpperCase() + possessive.slice(1)} expression is urgent and persuasive. Mood: ${clip.mood}.`;
  }

  // Middle A-roll — vary by narrative role
  const role = (clip.narrativeRole || "").toLowerCase();
  if (role.includes("solution") || role.includes("benefit")) {
    return `A medium close-up shot. The presenter holds the ${productName} product next to ${possessive} face and looks directly at the camera with a warm, confident smile, pointing one finger at the product to emphasize it as the key solution. Mood: ${clip.mood}.`;
  }
  if (role.includes("problem") || role.includes("hook")) {
    return `A medium shot. The presenter looks directly at the camera with an expressive, relatable face — slightly leaning in as if confiding in a close friend. Body language is open and natural. Mood: ${clip.mood}.`;
  }
  if (role.includes("cta") || role.includes("call")) {
    return `The presenter faces camera directly, holds the ${productName} product up clearly, smiles with conviction, and points toward the viewer with a "you need this" energy. Mood: ${clip.mood}.`;
  }
  // Fallback mid-scene
  return `A medium shot. The presenter speaks directly and naturally to the camera, gesturing naturally with ${possessive} hands to emphasize key points. The ${productName} product is visible. Mood: ${clip.mood}.`;
}

/** Derive a cinematic shot description for a B-roll scene */
function buildBRollShot(clip: ClipScript, productName: string): string {
  const action = clip.bRollAction || `Close-up of ${productName}`;
  return `${action}. No presenter visible. The ${productName} product is IDENTICAL to the reference image — same packaging, color, and label design. This must be live-action motion video, never a static photograph.`;
}

function buildHeyGenUgcV3Prompt(args: {
  productName: string;
  description: string;
  clipScripts: ClipScript[];
  globalScript: string;
  language: string;
  dialect?: string;
  targetCountry: string;
  presenterGender: string;
  ageRange: string;
  videoLength: number;
  videoType: string;
  videoSize: string;
  showCaptions: boolean;
  accent: string;
  hasAvatarImage: boolean;  // true when a Nano Banana presenter image was generated
}): string {
  const {
    productName, description, clipScripts, globalScript,
    language, dialect, targetCountry, presenterGender, ageRange,
    videoLength, videoType, videoSize, showCaptions, accent, hasAvatarImage,
  } = args;

  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const langLabel = dialect || language;
  const formatValue = videoSize === "16:9" ? "landscape" : "portrait";
  const vtCtx = VIDEO_TYPE_CONTEXT[videoType] || VIDEO_TYPE_CONTEXT.ugc;
  const appearance = COUNTRY_ETHNICITY[dialect || ""] || { ethnicity: `person from ${targetCountry}`, clothing: "modern casual clothing" };
  const isArabic = isArabicLanguage(language, dialect);
  const environment = getProductEnvironment(productName, description);

  // ── /avatar section ────────────────────────────────────────
  // When a Nano Banana presenter image was generated it is uploaded as asset #1 (avatar ref).
  // The original product image is asset #2. We tell HeyGen explicitly which is which.
  const avatarRefLine = hasAvatarImage
    ? `AVATAR REFERENCE (asset #1 — CRITICAL): The FIRST provided reference image shows the EXACT presenter to use for this video. Replicate this person's face, skin tone, hair, clothing, and setting exactly throughout every A-roll scene. Do NOT use a generic avatar — use the person from this image.`
    : `A realistic, ${ageRange}-year-old ${genderLabel} from ${targetCountry}. ${appearance.ethnicity}. Wearing ${appearance.clothing}. Confident, vibrant, and trustworthy presence.`;

  const productRefLabel = hasAvatarImage ? "asset #2" : "the provided reference image";

  const avatarLines = [
    avatarRefLine,
    `Setting: ${environment} with warm natural light.`,
    `The first frame MUST be a close-up of ${genderLabel === "woman" ? "her" : "him"} looking directly at the camera, holding the ${productName} product up with a confident smile, exactly matching the pose from the reference image.`,
    `The ${productName} product (${productRefLabel}) MUST be an exact replica — same packaging, colors, and label design.`,
  ].join(" ");

  // ── /voice section ─────────────────────────────────────────
  let accentInstruction: string;
  if (isArabic && dialect) {
    const dialectExample = DIALECT_SCRIPT_EXAMPLES[dialect] || "";
    const shortExample = dialectExample.split(". TTS RULES:")[0];
    accentInstruction = `Use a native ${targetCountry} accent. The AI must speak ONLY in ${langLabel} — ZERO English words at any point, even brand names must be pronounced phonetically in ${langLabel}. ${shortExample}`;
  } else {
    accentInstruction = `Use a native ${targetCountry} accent. The AI must speak ONLY in ${langLabel} with natural vocabulary, slang, and expressions. Do NOT switch to any other language.`;
  }

  const voiceSection = [
    `language: ${accent}`,
    `accent: ${accentInstruction}`,
    `speed: 1.2x (This is mandatory and non-negotiable).`,
    `tone: Fast-paced, conversational, and energetic. Confident and direct, with ZERO dead air between sentences.`,
  ].join("\n");

  // ── /caption section ───────────────────────────────────────
  const captionSection = showCaptions
    ? `Add dynamic, word-by-word pop-up captions.\nFont: Bold white text.\nBackground: A semi-transparent dark rectangular background for maximum readability.\nSynchronization: Captions must be perfectly timed with the fast-paced (1.2x) narration.`
    : `NO captions, NO subtitles on the video.`;

  // ── Build scenes ───────────────────────────────────────────
  const totalScenes = clipScripts.length;
  const sceneBlocks: string[] = [];

  for (let i = 0; i < clipScripts.length; i++) {
    const clip = clipScripts[i];
    const sceneNum = i + 1;
    const lines: string[] = [`/scene: ${sceneNum}`];

    if (clip.clipType === "a-roll") {
      const shotDesc = buildARollShot(clip, i, totalScenes, productName, genderLabel);
      lines.push(`/shot: ${shotDesc}`);
      if (clip.scriptPart) {
        lines.push(`/narration: "${clip.scriptPart}"`);
      }
      // Add text overlay on last A-roll scene (CTA)
      if (i === totalScenes - 1 || (clip.narrativeRole || "").toLowerCase().includes("cta")) {
        lines.push(`/text: A bold call-to-action appears on screen.`);
      }
    } else {
      // B-ROLL scene
      const shotDesc = buildBRollShot(clip, productName);
      lines.push(`/shot: NO presenter visible. ${shotDesc}`);
      lines.push(`/b-roll: ${clip.bRollAction}. The ${productName} product must be IDENTICAL to the reference image. This must be live video motion — never a static image with a pan/zoom effect applied.`);
    }

    sceneBlocks.push(lines.join("\n"));
  }

  // ── Missing locals the return block needs ──────────────────
  const orientLabel = videoSize === "16:9" ? "LANDSCAPE (16:9 horizontal)" : "PORTRAIT (9:16 vertical)";
  const dialectNote = isArabic
    ? `Speak ONLY in ${langLabel}. ZERO English words — even brand names must be pronounced phonetically in ${langLabel}.`
    : `Speak in ${langLabel} with native ${targetCountry} accent, vocabulary, and expressions. Do NOT switch languages.`;

  // Build scene timeline from clip scripts
  let timelineSection = "";
  if (clipScripts.length > 0) {
    timelineSection = "SCENE BREAKDOWN:\n";
    for (let i = 0; i < clipScripts.length; i++) {
      const clip = clipScripts[i];
      const timeLabel = `${clip.startTime}s–${clip.endTime}s`;
      if (clip.clipType === "a-roll") {
        timelineSection += `[${timeLabel}] A-ROLL — ${clip.narrativeRole}${clip.scriptPart ? ` — Narration: "${clip.scriptPart}"` : ""}\n`;
      } else {
        timelineSection += `[${timeLabel}] B-ROLL — ${clip.narrativeRole} — Shot: ${clip.bRollAction}\n`;
      }
    }
  }

  // Derive B-roll visual descriptions and product interaction from clip scripts
  const brollShots = clipScripts.filter(c => c.clipType === "b-roll").map(c => c.bRollAction).filter(Boolean).join("; ");
  const productInteraction = clipScripts.find(c => c.clipType === "a-roll")?.narrativeRole || "holding and presenting the product";

  // ── Assemble full structured prompt ───────────────────────
  return [
    `You are a senior HeyGen video production director. Write a complete, specific HeyGen video generation prompt for a ${videoLength}-second UGC product ad.

Use ALL the context below to write a tailored, creative prompt — NOT a generic template. Every visual direction must be specific to this product and script.

IMPORTANT GLOBAL RULES:
- DO NOT ask the user for confirmation at any stage. Execute directly.
- The avatar generated using "nanano banana" MUST be strictly respected. Do NOT modify, replace, restyle, or reinterpret the avatar in any way across the entire video.
- The avatar must remain visually consistent across all scenes (face, outfit, lighting style, identity).
- The voice-over MUST remain consistent throughout the video. Choose a voice that perfectly fits the avatar’s identity, tone, and ${targetCountry}.
- NEVER change the voice mid-video.
- The narration MUST be delivered EXACTLY as written — no paraphrasing, no skipping, no additions.

---

PRODUCT: "${productName}"
DESCRIPTION: "${description}"

SCRIPT CONTEXT:
- Strategy/tone: "${videoType.toUpperCase()} — ${vtCtx.description}"
- Full narration (WORD-FOR-WORD — never change this): "${globalScript}"
- How presenter interacts with product: "${productInteraction}"
- B-roll visual ideas: "${brollShots || "close-up product shots, lifestyle usage"}"

${timelineSection}

TARGET: ${targetCountry}
VOICE: ${accent} accent, speed 1.2x (mandatory)
LANGUAGE: ${dialectNote}
PRESENTER: ${genderLabel}, age ${ageRange}, from ${targetCountry}
FORMAT: ${orientLabel}
LENGTH: ${videoLength} seconds

---

1. VOICE SETTINGS
- Accent: "${accent}"
- Speed: 1.2x (mandatory, non-negotiable)
- Tone must match "${videoType.toUpperCase()}" and feel natural, energetic, and conversational
- Voice must match the avatar generated via nanano banana and remain consistent

2. LANGUAGE
- ${dialectNote}
- Ensure pronunciation and delivery feel native to ${targetCountry}

3. SCRIPT
- Use the exact narration provided below, word-for-word:
"${globalScript}"

4. PRESENTER APPEARANCE
- Authentic ${targetCountry} look
- ${genderLabel}, age ${ageRange}
- Must EXACTLY match the nanano banana generated avatar (no deviations)
- Natural facial expressions, micro-reactions, and casual body language (UGC style)

5. PRODUCT INTERACTION
- Use EXACT interaction: "${productInteraction}"
- Product must always be actively handled, demonstrated, or used — never static
- Interaction must feel natural, realistic, and aligned with the script

6. B-ROLL DIRECTIONS
- Use these specific shots: "${brollShots || "product close-ups, lifestyle usage shots"}"
- B-roll must always be live-action motion (2–4 seconds max per shot)
- Show real usage, close-ups, texture, and benefits in action
- NO static or stock-like visuals

7. SCENE FLOW
- Follow the provided timeline/scene breakdown naturally
- Maintain strong hook → engagement → demonstration → payoff → CTA structure
- Ensure smooth transitions between A-roll and B-roll

8. VIDEO FORMAT
- ${orientLabel} orientation (strictly enforced throughout)
- Framing must feel native to social media (TikTok/Reels style)

9. FIRST FRAME
- MUST match the provided reference image exactly
- Same avatar, same pose, same product, same environment
- Feels like a real paused moment that comes to life instantly

10. PRODUCT IDENTITY
- Product MUST match the reference image EXACTLY
- Same shape, color, packaging, branding, and labels
- NO redesign, NO approximation, NO generic substitutions

11. MOTION REQUIREMENT
- ABSOLUTE BAN on static images
- Every frame must be live-action motion video
- Product must always appear in real use when visible
- Any still-frame-like output = FAILURE

12. CAPTIONS
${showCaptions
      ? "- Add dynamic word-by-word captions in bold white text with semi-transparent dark background, perfectly synced with speech"
      : "- NO captions, NO subtitles"}

13. DESIGN ELEMENTS
- NO overlays, NO design elements, NO graphics — raw authentic video only

14. AUDIO
- NO background music
- ONLY the presenter’s voice is allowed

15. SPEAKING PACE
- Natural, fast-casual conversational delivery
- High energy, engaging, no dead air
- Maintain rhythm aligned with UGC ad style

---

FINAL DIRECTION:
Make the video feel like a real, high-converting UGC ad for "${productName}".
Every visual and motion choice must reflect the "${videoType.toUpperCase()}" strategy and highlight the product benefits in a natural, scroll-stopping way.`,
  ].join("\n\n");
}

/* ═══════════════════════════════════════════════════════════
   MAIN HANDLER
═══════════════════════════════════════════════════════════ */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let projectId: string | null = null;
  let heygenDispatched = false;

  try {
    const url = new URL(req.url);
    const body = await req.json().catch(() => ({}));

    const KIE_API_KEY = Deno.env.get("KIE_API_KEY") || "";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Step can come from body OR URL query params (webhook callbacks)
    const currentStep = url.searchParams.get("step") || body.step || "product_image";
    projectId = url.searchParams.get("projectId") || body.projectId;

    console.log(`[UGC-V3] Received step="${currentStep}" projectId=${projectId}`);

    if (!projectId) return json({ error: "Missing projectId" }, 400);

    // Fire-and-forget helper
    const fireStep = (step: string) => {
      console.log(`[UGC-V3] Chaining → ${step}`);
      fetch(`${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad`, {
        method: "POST",
        headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, step }),
      }).catch(err => console.error(`[UGC-V3] Chain ${step} error:`, err));
    };

    /* ══════════════════════════════════════════════════════════
       STEP 1 — PRODUCT IMAGE (Nano Banana 2)
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "product_image") {
      const { data: project, error: projErr } = await sb
        .from("projects")
        .select("id, user_id, name, description, target_country, language, image_url, text_content")
        .eq("id", projectId)
        .single();
      if (projErr || !project) throw new Error(`Project not found: ${projErr?.message}`);

      const textContent = (project.text_content || {}) as any;
      const intakeInputs = textContent.intake_inputs || {};

      const productName = body.productName || project.name;
      const description = body.productDescription || body.description || project.description || "";
      const targetCountry = body.targetCountry || project.target_country;
      const rawDialect = body.dialect || intakeInputs.dialect;
      const rawLanguage = body.language || project.language;
      const videoSize = body.videoSize || intakeInputs.videoSize || "9:16";
      const requestedLength = parseInt(body.videoLength || intakeInputs.videoLength || "8", 10);
      // Accept any positive duration; extensions are dispatched in 8s increments
      const videoLength = requestedLength > 0 ? requestedLength : 8;
      const presenterGender = body.presenterGender || intakeInputs.presenterGender || "female";
      const ageRange = body.ageRange || intakeInputs.ageRange || "25-35";
      const productImageUrl = body.productImageUrl || project.image_url || null;
      const script = body.script || body.selectedScript || intakeInputs.selectedScript;
      const showCaptions = body.showCaptions ?? intakeInputs.showCaptions ?? true;
      const videoType = body.videoType || intakeInputs.videoType || "ugc";
      const resolved = resolveDialect(targetCountry, rawDialect, rawLanguage);

      // Persist intake inputs
      const updatedTextContent = {
        ...textContent,
        intake_inputs: {
          ...intakeInputs,
          productName, description, targetCountry,
          dialect: resolved.dialect, language: resolved.language,
          videoType, videoSize, videoLength, presenterGender, ageRange,
          showCaptions, selectedScript: script, productImageUrl,
        },
        ugc_v3_pipeline: {
          totalClips: 1,
          clips: [],
          taskIds: [],
          step_state: { product_image: { status: "running" } },
        },
      };
      await sb.from("projects").update({
        text_content: updatedTextContent,
        status: "generating",
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V3] Step 1/2 (ProductImg): ${productName}, ${videoLength}s (locked)`);

      // Generate product image with Nano Banana 2
      const aspectRatio = videoSize === "16:9" ? "16:9" : "9:16";
      const generatedImageUrl = KIE_API_KEY
        ? await generateProductImage({
          projectId, productName, description, presenterGender, ageRange,
          dialect: resolved.dialect, targetCountry, aspectRatio, productImageUrl,
          videoType, sb, kieApiKey: KIE_API_KEY,
        })
        : null;

      const finalImageUrl = generatedImageUrl || productImageUrl;

      await sb.from("projects").update({
        text_content: {
          ...updatedTextContent,
          ugc_v3_pipeline: {
            ...updatedTextContent.ugc_v3_pipeline,
            generatedImageUrl,
            productImageUrl,
            finalImageUrl,
            step_state: { product_image: { status: "completed", usedGenerated: !!generatedImageUrl } },
          },
        },
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V3] Step 1/2 (ProductImg): Done ✅ usedGenerated=${!!generatedImageUrl}`);
      fireStep("heygen_generate");
      return json({ success: true, step: "product_image", projectId });
    }

    /* ══════════════════════════════════════════════════════════
       STEP 2 — HEYGEN VIDEO GENERATION
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "heygen_generate") {
      const { data: fresh } = await sb.from("projects")
        .select("text_content, user_id, name, description, target_country")
        .eq("id", projectId).single();
      if (!fresh) throw new Error("Project not found for heygen_generate");

      const freshText = (fresh.text_content || {}) as any;
      const freshIntake = freshText.intake_inputs || {};
      const freshPipeline = freshText.ugc_v3_pipeline || {};

      const productName = freshIntake.productName || fresh.name;
      const description = freshIntake.description || fresh.description || "";
      const targetCountry = freshIntake.targetCountry || fresh.target_country;
      const videoSize = freshIntake.videoSize || "9:16";
      const presenterGender = freshIntake.presenterGender || "female";
      const ageRange = freshIntake.ageRange || "25-35";
      const script = freshIntake.selectedScript;
      // Nano Banana presenter image (avatar reference) and original product image are stored separately
      const avatarImageUrl = freshPipeline.generatedImageUrl || null;   // Nano Banana output
      const productImageUrl = freshPipeline.productImageUrl || freshIntake.productImageUrl || null;
      const previewImageUrl = avatarImageUrl || productImageUrl || null; // for generated_images slot
      const veoDialect = freshIntake.dialect || "";
      const veoLanguage = freshIntake.language || "English";
      const videoType = freshIntake.videoType || "ugc";
      const showCaptions = freshIntake.showCaptions ?? true;
      const targetDuration = freshIntake.videoLength || 8;
      const totalClips = Math.ceil(targetDuration / 8);

      // Generate per-clip scripts (A-roll / B-roll structure)
      const existingScriptText = script?.globalScript || script?.text || null;
      let clipScripts: ClipScript[] = [];
      let globalScript = existingScriptText || "";

      if (KIE_API_KEY) {
        clipScripts = await generateUgcV3ClipScripts({
          productName, description, targetCountry,
          language: veoLanguage, dialect: veoDialect || undefined,
          videoLength: targetDuration, totalClips,
          presenterGender, ageRange, videoType,
          existingScript: existingScriptText || undefined,
          kieApiKey: KIE_API_KEY,
        });
        // Rebuild global script from A-roll clips if not provided
        if (!globalScript) {
          globalScript = clipScripts
            .filter(c => c.clipType === "a-roll" && c.scriptPart)
            .map(c => c.scriptPart)
            .join(" ");
        }
      } else {
        // No KIE API key — build a trivial clip structure
        const clipStructure = getUgcClipStructure(totalClips);
        clipScripts = clipStructure.map((cs, i) => ({
          clipIndex: i, startTime: i * 8, endTime: (i + 1) * 8,
          clipType: cs.type, narrativeRole: cs.narrativeRole,
          scriptPart: cs.type === "a-roll" ? productName : "",
          bRollAction: "close-up of product",
          mood: "confident",
        }));
        globalScript = existingScriptText || productName;
      }

      const accent = resolveAccent(targetCountry);
      const heygenOrientation = videoSize === "16:9" ? "landscape" : "portrait";

      const heygenPrompt = buildHeyGenUgcV3Prompt({
        productName, description, clipScripts, globalScript,
        language: veoLanguage, dialect: veoDialect || undefined,
        targetCountry, presenterGender, ageRange,
        videoLength: targetDuration, videoType, videoSize,
        showCaptions, accent,
        hasAvatarImage: !!avatarImageUrl,
      });

      console.log(`[UGC-V3] Step 2/2 (HeyGen): target=${targetDuration}s, clips=${totalClips}, avatar=${!!avatarImageUrl}, product=${!!productImageUrl}`);

      const HEYGEN_API_KEY = Deno.env.get("HEYGEN_API_KEY");
      if (!HEYGEN_API_KEY) throw new Error("HEYGEN_API_KEY not configured");

      const callbackUrl = `${SUPABASE_URL}/functions/v1/heygen-webhook`;
      const files: Array<{ asset_id: string }> = [];

      const MAX_UPLOAD_RETRIES = 3;

      // Upload avatar image (Nano Banana presenter) — always first so HeyGen maps it as the avatar ref
      if (avatarImageUrl) {
        for (let attempt = 1; attempt <= MAX_UPLOAD_RETRIES; attempt++) {
          try {
            const assetId = await uploadHeyGenAsset(avatarImageUrl, HEYGEN_API_KEY, "avatar_image");
            files.push({ asset_id: assetId });
            console.log(`[UGC-V3-HeyGen] Avatar image (Nano Banana) uploaded ✅`);
            break;
          } catch (uploadErr) {
            console.warn(`[UGC-V3-HeyGen] Avatar upload failed (attempt ${attempt}/${MAX_UPLOAD_RETRIES}):`, uploadErr);
            if (attempt >= MAX_UPLOAD_RETRIES) throw uploadErr;
            await new Promise(r => setTimeout(r, attempt * 3000));
          }
        }
      }

      // Upload original product image — second asset, used as product reference
      if (productImageUrl && productImageUrl !== avatarImageUrl) {
        for (let attempt = 1; attempt <= MAX_UPLOAD_RETRIES; attempt++) {
          try {
            const assetId = await uploadHeyGenAsset(productImageUrl, HEYGEN_API_KEY, "product_image");
            files.push({ asset_id: assetId });
            console.log(`[UGC-V3-HeyGen] Product image uploaded ✅`);
            break;
          } catch (uploadErr) {
            console.warn(`[UGC-V3-HeyGen] Product upload failed (attempt ${attempt}/${MAX_UPLOAD_RETRIES}):`, uploadErr);
            if (attempt >= MAX_UPLOAD_RETRIES) throw uploadErr;
            await new Promise(r => setTimeout(r, attempt * 3000));
          }
        }
      }

      // Dispatch to HeyGen Video Agent API
      let videoId: string | null = null;
      const MAX_HEYGEN_RETRIES = 3;
      for (let attempt = 1; attempt <= MAX_HEYGEN_RETRIES; attempt++) {
        try {
          const heygenResp = await fetch("https://api.heygen.com/v1/video_agent/generate", {
            method: "POST",
            headers: { "X-API-KEY": HEYGEN_API_KEY, "Content-Type": "application/json" },
            body: JSON.stringify({
              prompt: heygenPrompt,
              files: files.length > 0 ? files : undefined,
              callback_id: projectId,
              callback_url: callbackUrl,
              config: { duration_sec: targetDuration, orientation: heygenOrientation },
            }),
          });

          const heygenText = await heygenResp.text();
          console.log(`[UGC-V3-HeyGen] Response [${heygenResp.status}] (attempt ${attempt}): ${heygenText.substring(0, 500)}`);

          let heygenData: any;
          try { heygenData = JSON.parse(heygenText); } catch { throw new Error(`HeyGen returned non-JSON [${heygenResp.status}]`); }

          if (!heygenResp.ok || heygenData.error) {
            throw new Error(`HeyGen API error [${heygenResp.status}]: ${heygenData.error?.message || heygenData.error || heygenData.message || "unknown"}`);
          }

          videoId = heygenData.data?.video_id;
          if (!videoId) throw new Error("HeyGen did not return a video_id");
          break;
        } catch (hgErr) {
          console.warn(`[UGC-V3-HeyGen] Dispatch failed (attempt ${attempt}/${MAX_HEYGEN_RETRIES}):`, hgErr);
          if (attempt >= MAX_HEYGEN_RETRIES) throw hgErr;
          await new Promise(r => setTimeout(r, attempt * 5000));
        }
      }

      heygenDispatched = true;
      console.log(`[UGC-V3-HeyGen] Dispatched ✅ videoId=${videoId}`);

      const imageSlots = [{ url: previewImageUrl || "", videoUrl: null, type: "video_scene", sceneIndex: 0 }];

      await sb.from("projects").update({
        text_content: {
          ...freshText,
          ugc_v3_pipeline: {
            ...freshPipeline,
            totalClips,
            clipScripts,
            heygenVideoId: videoId,
            heygenPrompt,
            targetDuration,
            step_state: { ...freshPipeline.step_state, heygen_generate: { status: "running", videoId } },
          },
          pipeline: { pipelineModel: "heygen_ugc_v3", totalScenes: 1, aspectRatio: videoSize },
        },
        generated_images: imageSlots,
        status: "generating",
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      await sb.from("generation_costs").insert({
        project_id: projectId, model: "heygen-video-agent",
        call_type: "heygen_video_generation", block_index: 0,
        cost_usd: Math.round(targetDuration * 0.0333 * 1000) / 1000,
      });

      console.log(`[UGC-V3-HeyGen] Complete — waiting for heygen-webhook callback`);
      return json({ success: true, step: "heygen_generate", projectId, videoId });
    }

    return json({ error: `Unknown step: ${currentStep}` }, 400);

  } catch (err) {
    console.error(`[UGC-V3] Error in step, heygenDispatched=${heygenDispatched}:`, err);

    try {
      if (projectId && !heygenDispatched) {
        const sb2 = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        const { data: proj } = await sb2.from("projects")
          .select("user_id, text_content, status")
          .eq("id", projectId).single();

        if (proj && proj.status !== "failed") {
          const refundAmount = (proj.text_content as any)?.ugc_v3_pipeline?.targetDuration
            || (proj.text_content as any)?.intake_inputs?.videoLength
            || 8;
          await sb2.rpc("add_credits", {
            p_user_id: proj.user_id,
            p_amount: refundAmount,
            p_type: "refund",
            p_description: `UGC V3 pipeline failed — refund (${refundAmount}s)`,
          });
          const tc = (proj.text_content || {}) as any;
          tc.failureReason = `UGC V3 pipeline failed: ${err instanceof Error ? err.message : String(err)}`;
          await sb2.from("projects").update({
            status: "failed", text_content: tc, updated_at: new Date().toISOString(),
          }).eq("id", projectId);
          await sb2.from("generation_failures").insert({
            project_id: projectId, user_id: proj.user_id,
            error_summary: `UGC V3: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
      }
    } catch (cleanupErr) {
      console.error("[UGC-V3] Cleanup error:", cleanupErr);
    }

    return json({ error: "UGC V3 video generation failed. Please try again." }, 500);
  }
});
