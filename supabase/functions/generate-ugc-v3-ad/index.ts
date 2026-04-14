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
const VEO_MODEL = "veo3_fast";
/** Initial clip is always 8 s; longer durations use extend */
const VEO_INITIAL_CLIP_S = 8;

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
   VEO 3 — Generate initial 8-second clip
═══════════════════════════════════════════════════════════ */

async function dispatchVeo3Generate(args: {
  prompt: string;
  aspectRatio: string;
  productImageUrl: string | null;
  callBackUrl: string;
  kieApiKey: string;
}): Promise<string> {
  const kieAspect = args.aspectRatio === "16:9" ? "16:9" : "9:16";

  const payload: any = {
    model: "veo3_lite",
    prompt: args.prompt,
    aspect_ratio: kieAspect,
    generationType: "FIRST_AND_LAST_FRAMES_2_VIDEO",
    callBackUrl: args.callBackUrl,
  };

  if (args.productImageUrl) {
    // Use the product image as both first and last frame
    payload.imageUrls = [args.productImageUrl, args.productImageUrl];
  }

  console.log(`[UGC-V3-Veo] Generating ${VEO_INITIAL_CLIP_S}s initial clip`);

  const r = await fetch(`${KIE_BASE}/api/v1/veo/generate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });


  if (!r.ok) {
    const errText = await r.text();
    throw new Error(`Veo3 generate failed [${r.status}]: ${errText.substring(0, 300)}`);
  }

  const data = await r.json();
  const taskId = data?.data?.taskId;
  if (!taskId) throw new Error(`Veo3 generate: no taskId in response: ${JSON.stringify(data).substring(0, 200)}`);

  console.log(`[UGC-V3-Veo] Clip task: ${taskId}`);
  return taskId;
}

/* ═══════════════════════════════════════════════════════════
   VEO 3 — Extend clip (+8 seconds)
═══════════════════════════════════════════════════════════ */

async function dispatchVeo3Extend(args: {
  taskId: string;
  prompt: string;
  callBackUrl: string;
  kieApiKey: string;
}): Promise<string> {
  const payload = {
    taskId: args.taskId,
    prompt: args.prompt,
    model: "fast",
    callBackUrl: args.callBackUrl,
  };

  console.log(`[UGC-V3-Extend] Extending taskId=${args.taskId}`);

  const r = await fetch(`${KIE_BASE}/api/v1/veo/extend`, {
    method: "POST",
    headers: { Authorization: `Bearer ${args.kieApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!r.ok) {
    const errText = await r.text();
    throw new Error(`Veo3 extend failed [${r.status}]: ${errText.substring(0, 300)}`);
  }

  const data = await r.json();
  const extendTaskId = data?.data?.taskId;
  if (!extendTaskId) throw new Error(`Veo3 extend: no taskId in response: ${JSON.stringify(data).substring(0, 200)}`);

  console.log(`[UGC-V3-Extend] Extension task: ${extendTaskId}`);
  return extendTaskId;
}

/* ═══════════════════════════════════════════════════════════
   HELPER — Extract video URL from KIE callback payload
═══════════════════════════════════════════════════════════ */

function extractVideoUrl(payload: any): string | null {
  const info = payload?.data?.info;
  if (info) {
    // fullResultUrls contains the full stitched video (e.g. 30s); resultUrls is just the last clip segment
    const url = info?.fullResultUrls?.[0] || info?.resultUrls?.[0] || info?.result_urls?.[0];
    if (url) return url;
  }
  const rjStr = payload?.data?.resultJson || payload?.resultJson;
  if (rjStr) {
    try {
      const rj = typeof rjStr === "string" ? JSON.parse(rjStr) : rjStr;
      const url = rj?.fullResultUrls?.[0] || rj?.resultUrls?.[0] || rj?.url || rj?.video_url || null;
      if (url) return url;
    } catch (_) { /* ignore */ }
  }
  return payload?.data?.fullResultUrl || payload?.data?.resultUrl || payload?.data?.videoUrl || payload?.data?.url || null;
}

/* ═══════════════════════════════════════════════════════════
   MAIN HANDLER
═══════════════════════════════════════════════════════════ */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let projectId: string | null = null;
  let veoDispatched = false;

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
      fireStep("veo_generate");
      return json({ success: true, step: "product_image", projectId });
    }

    /* ══════════════════════════════════════════════════════════
       STEP 2 — VEO 3 GENERATION (8 seconds, locked)
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "veo_generate") {
      const { data: fresh } = await sb.from("projects")
        .select("text_content, user_id, name, description, target_country")
        .eq("id", projectId).single();
      if (!fresh) throw new Error("Project not found for veo_generate");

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
      const finalImageUrl = freshPipeline.finalImageUrl || freshPipeline.generatedImageUrl || freshPipeline.productImageUrl || null;

      const genderLabel = presenterGender === "male" ? "man" : "woman";
      const veoDialect = freshIntake.dialect || "";
      const veoLanguage = freshIntake.language || "English";
      const videoType = freshIntake.videoType || "ugc";

      const targetDuration = freshIntake.videoLength || 8;
      const extensionsNeeded = Math.max(0, Math.ceil((targetDuration - 8) / 8));
      const totalClips = 1 + extensionsNeeded;

      // ── Generate per-clip scripts (language-aware, split by 8s segment) ──
      // Use the existing selected script text as source if available, otherwise LLM generates fresh
      const existingScriptText = script?.globalScript || script?.text || null;
      let clipScripts: ClipScript[] = [];

      if (KIE_API_KEY) {
        clipScripts = await generateUgcV3ClipScripts({
          productName, description, targetCountry,
          language: veoLanguage, dialect: veoDialect || undefined,
          videoLength: targetDuration, totalClips,
          presenterGender, ageRange, videoType,
          existingScript: existingScriptText || undefined,
          kieApiKey: KIE_API_KEY,
        });
      } else {
        // No API key — trivial fallback
        clipScripts = Array.from({ length: totalClips }, (_, i) => ({
          clipIndex: i, startTime: i * 8, endTime: (i + 1) * 8,
          scriptPart: productName, bRollAction: "close-up of product", mood: "confident",
        }));
      }

      const clip0 = clipScripts[0];
      const appearance = COUNTRY_ETHNICITY[veoDialect] || COUNTRY_ETHNICITY["American English"] || { ethnicity: `person from ${targetCountry}`, clothing: "modern casual clothing" };
      const isArabic = isArabicLanguage(veoLanguage, veoDialect);
      const langLine = veoDialect
        ? `${veoLanguage} — ${veoDialect} dialect`
        : veoLanguage;
      const veoVtCtx = VIDEO_TYPE_CONTEXT[videoType] || VIDEO_TYPE_CONTEXT.ugc;

      // ── Build per-clip Veo3 prompts for ALL clips ──
      // KEY RULE: For non-English languages, the actual dialogue text in the target script
      // must appear at the VERY START of the prompt — before any English description.
      // Veo3 locks onto the first tokens it reads. If the first tokens are English, it speaks English.
      // If the first tokens are Arabic (or other non-Latin script), it anchors to that language.
      const buildClipPrompt = (clip: typeof clipScripts[0], clipIdx: number): string => {
        const isARoll = (clip.clipType || "a-roll") === "a-roll";
        const humanismBlock = buildHumanismBlock(clipIdx);

        if (isARoll) {
          if (isArabic) {
            // ── Arabic A-ROLL: dialogue text FIRST so Veo3 locks onto Arabic phonemes immediately ──
            return [
              // Arabic text comes before ANY English — this is the critical ordering
              `${clip.scriptPart}`,
              ``,
              // Now the English framing, after the model has already latched onto Arabic
              `Language: ${langLine}. The presenter speaks the Arabic words above — lip-sync exactly, do NOT translate, do NOT switch to English at any time.`,
              clipIdx === 0
                ? `Authentic ${videoSize === "16:9" ? "horizontal 16:9" : "vertical 9:16"} ${videoType.toUpperCase()} video clip 1 of ${totalClips} (A-ROLL). Smartphone selfie, real person.`
                : `Seamless continuation clip ${clipIdx + 1} of ${totalClips} (A-ROLL) — SAME presenter, room, lighting, clothing. One uncut take, continues mid-sentence.`,
              `Presenter: ${genderLabel}, age ${ageRange}, ${appearance.ethnicity}, ${appearance.clothing}. Mood: ${clip.mood}.`,
              `${veoVtCtx.aRollStyle}. Chest-up selfie angle, slightly off-center. Speaks the ENTIRE 8 seconds. Role: ${clip.narrativeRole}.`,
              `PRODUCT: "${productName}" IDENTICAL to reference image.`,
              humanismBlock,
              // Repeat Arabic dialogue at the END as a final anchor
              `The presenter says ONLY: ${clip.scriptPart} — in ${veoDialect || "Arabic"} throughout. Zero English.`,
            ].filter(Boolean).join(" ");
          } else {
            // ── Non-Arabic A-ROLL ──
            return [
              `SPOKEN LANGUAGE: ${langLine}. DIALOGUE: "${clip.scriptPart}". Presenter speaks ONLY ${langLine} — no language switching.`,
              clipIdx === 0
                ? `Authentic ${videoSize === "16:9" ? "horizontal 16:9" : "vertical 9:16"} ${videoType.toUpperCase()} video clip 1 of ${totalClips} (A-ROLL). Smartphone selfie, real person.`
                : `Seamless continuation clip ${clipIdx + 1} of ${totalClips} (A-ROLL) — SAME presenter, room, lighting, clothing.`,
              `Presenter: ${genderLabel}, age ${ageRange}, ${appearance.ethnicity}, ${appearance.clothing}. Mood: ${clip.mood}.`,
              `${veoVtCtx.aRollStyle}. Chest-up selfie angle. Speaks ENTIRE 8s. Role: ${clip.narrativeRole}.`,
              `PRODUCT: "${productName}" IDENTICAL to reference image.`,
              humanismBlock,
              `LANGUAGE: ${langLine} only — do NOT switch languages.`,
            ].filter(Boolean).join(" ");
          }
        } else {
          return [
            `Cinematic product shot — clip ${clipIdx + 1} of ${totalClips} (B-ROLL, ${videoType.toUpperCase()} style). NO presenter visible.`,
            `[B-ROLL 0s–8s] ${clip.bRollAction}. ${veoVtCtx.bRollStyle}. Product: "${productName}" — IDENTICAL to reference image. HAND REALISM: reference-quality human hand anatomy, correct number of fingers, no deformed or fused fingers.`,
            `Camera: slow natural handheld drift, subtle micro-jitter. Lighting: ${humanismBlock.match(/Lighting: ([^.]+\.)/)?.[1] || "soft natural indoor light"}.`,
            `PRODUCT FIDELITY: no redesign, no substitution, no color shift.`,
          ].filter(Boolean).join(" ");
        }
      };

      const clip0IsARoll = (clip0.clipType || "a-roll") === "a-roll";
      const allClipPrompts = clipScripts.map((c, i) => buildClipPrompt(c, i));

      // If user selected a script that came with its own Veo3 prompt, wrap it with Arabic anchoring
      const veo3Prompt = (script?.veo3Prompt && !isArabic)
        ? `SPOKEN LANGUAGE: ${langLine}. DIALOGUE: "${clip0.scriptPart}". ${script.veo3Prompt} LANGUAGE: ${langLine} only.`
        : (script?.veo3Prompt && isArabic)
        ? `${clip0.scriptPart}\n\nLanguage: ${langLine}. ${script.veo3Prompt} The presenter speaks ONLY ${langLine} — zero English.`
        : allClipPrompts[0];

      console.log(`[UGC-V3] Step 2/2 (VeoGenerate): target=${targetDuration}s, extensions=${extensionsNeeded}, clips=${totalClips}, hasImg=${!!finalImageUrl}`);

      const callBackUrl = `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_clip_done`;

      const taskId = await dispatchVeo3Generate({
        prompt: veo3Prompt,
        aspectRatio: videoSize,
        productImageUrl: finalImageUrl,
        callBackUrl,
        kieApiKey: KIE_API_KEY,
      });

      veoDispatched = true;

      const imageSlots = [{
        url: finalImageUrl || "",
        videoUrl: null,
        type: "video_scene",
        sceneIndex: 0,
      }];

      await sb.from("projects").update({
        text_content: {
          ...freshText,
          ugc_v3_pipeline: {
            ...freshPipeline,
            totalClips,
            taskIds: [taskId],
            originalTaskId: taskId,
            targetDuration,
            extensionsNeeded,
            extensionsDone: 0,
            extendTaskIds: [],
            clipScripts,            // stored so each extension can look up its script part
            allClipPrompts,         // pre-built per-clip Veo3 prompts — each extension uses allClipPrompts[i]
            clips: [{ status: "pending" }],
            step_state: { ...freshPipeline.step_state, veo_generate: { status: "running", taskId } },
            // Store for retry logic
            veo3Prompt,
            veoAspectRatio: videoSize,
            veoProductImageUrl: finalImageUrl,
            veoRetryCount: 0,
          },
          pipeline: {
            pipelineModel: "veo3_ugc_v3",
            totalScenes: 1,
            aspectRatio: videoSize,
          },
        },
        generated_images: imageSlots,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      await sb.from("generation_costs").insert({
        project_id: projectId, model: VEO_MODEL,
        call_type: "kie_veo3_generate", block_index: 0, cost_usd: 0.10,
      });

      console.log(`[UGC-V3] Step 2/2 (VeoGenerate): Dispatched ✅ taskId=${taskId} — waiting for KIE callback`);
      return json({ success: true, step: "veo_generate", projectId, taskId });
    }

    /* ══════════════════════════════════════════════════════════
       WEBHOOK — VEO CLIP DONE (called by KIE when clip completes)
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "veo_clip_done") {
      const kieState = body?.data?.state || body?.state;
      const isSuccess = kieState === "success" || kieState === "completed" ||
        (body?.code === 200 && (body?.data?.info?.resultUrls?.length || body?.data?.info?.result_urls?.length));
      const isFailure = kieState === "fail" || kieState === "failed" || kieState === "error";

      console.log(`[UGC-V3] Clip callback: state=${kieState}`);

      if (!isSuccess && !isFailure) {
        // Still processing — KIE will call again
        return json({ ok: true, state: kieState });
      }

      if (isFailure) {
        const failMsg = body?.data?.failMsg || body?.data?.errorMsg || "unknown error";
        console.error(`[UGC-V3] Clip failed: ${failMsg}`);

        const { data: proj } = await sb.from("projects")
          .select("user_id, text_content")
          .eq("id", projectId).single();

        const pipeline = (proj?.text_content as any)?.ugc_v3_pipeline || {};
        const currentRetryCount: number = pipeline.veoRetryCount ?? 0;
        const MAX_VEO_RETRIES = 3;

        if (currentRetryCount < MAX_VEO_RETRIES) {
          // ── Retry: re-dispatch Veo3 with the same prompt ──
          const retryCount = currentRetryCount + 1;
          console.log(`[UGC-V3] Veo3 clip failed — retry ${retryCount}/${MAX_VEO_RETRIES}`);

          const retryPrompt = pipeline.veo3Prompt || "";
          const retryAspect = pipeline.veoAspectRatio || "9:16";
          const retryImageUrl = pipeline.veoProductImageUrl || null;
          const retryCallBackUrl = `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_clip_done`;

          const retryTaskId = await dispatchVeo3Generate({
            prompt: retryPrompt,
            aspectRatio: retryAspect,
            productImageUrl: retryImageUrl,
            callBackUrl: retryCallBackUrl,
            kieApiKey: KIE_API_KEY,
          });

          const retryText = (proj?.text_content || {}) as any;
          await sb.from("projects").update({
            text_content: {
              ...retryText,
              ugc_v3_pipeline: {
                ...pipeline,
                veoRetryCount: retryCount,
                taskIds: [retryTaskId],
                originalTaskId: retryTaskId,
                step_state: { ...pipeline.step_state, veo_generate: { status: "running", taskId: retryTaskId } },
              },
            },
            updated_at: new Date().toISOString(),
          }).eq("id", projectId);

          await sb.from("generation_costs").insert({
            project_id: projectId, model: VEO_MODEL,
            call_type: "kie_veo3_generate", block_index: retryCount, cost_usd: 0.10,
          });

          console.log(`[UGC-V3] Veo3 retry ${retryCount} dispatched: taskId=${retryTaskId}`);
          return json({ ok: true, status: "retrying", retryCount, taskId: retryTaskId });
        }

        // ── All 3 retries exhausted — fall back to HeyGen ──
        console.warn(`[UGC-V3] Veo3 failed after ${MAX_VEO_RETRIES} retries — falling back to HeyGen`);

        const fallbackText = (proj?.text_content || {}) as any;
        await sb.from("projects").update({
          text_content: {
            ...fallbackText,
            ugc_v3_pipeline: { ...pipeline, fallbackToHeygen: true, veoFailReason: failMsg },
          },
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        // Fire HeyGen pipeline — it reads intake_inputs which were already saved
        fetch(`${SUPABASE_URL}/functions/v1/generate-hg-video-ad`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ projectId, step: "timeline" }),
        }).catch((err) => console.error(`[UGC-V3] HeyGen fallback fire error:`, err));

        console.log(`[UGC-V3] HeyGen fallback triggered for project ${projectId}`);
        return json({ ok: true, status: "fallback_heygen" });
      }

      // SUCCESS — check if we need to extend or can finalize
      const { data: clipProj } = await sb.from("projects")
        .select("text_content")
        .eq("id", projectId).single();
      const clipPipeline = (clipProj?.text_content as any)?.ugc_v3_pipeline || {};
      const clipIntake = (clipProj?.text_content as any)?.intake_inputs || {};
      // Fallback: recompute from videoLength if not stored in pipeline (e.g. race on first callback)
      const extensionsNeeded = clipPipeline.extensionsNeeded
        ?? Math.max(0, Math.ceil(((clipIntake.videoLength || 8) - 8) / 8));
      const extensionsDone = clipPipeline.extensionsDone ?? 0;
      const originalTaskId = clipPipeline.originalTaskId || clipPipeline.taskIds?.[0];
      const clipProductName = clipIntake.productName || "";
      const clipDialect = clipIntake.dialect || "";
      const clipLanguage = clipIntake.language || "English";
      const clipDialectLabel = clipDialect ? ` using ${clipDialect} dialect, accent, and expressions` : "";
      const clipTotalClips = clipPipeline.totalClips || (1 + extensionsNeeded);
      // Extension 1 = clipScripts[1]
      const clipScripts: ClipScript[] = clipPipeline.clipScripts || [];
      const allClipPrompts: string[] = clipPipeline.allClipPrompts || [];

      // Use the pre-built per-clip prompt for clip index 1 (first extension).
      // Fallback: rebuild it on the fly with strong language lock.
      const clipIsArabic = isArabicLanguage(clipLanguage, clipDialect);
      const clipLangLine = clipDialect ? `${clipLanguage} — ${clipDialect} dialect` : clipLanguage;
      const clipVideoType = clipIntake.videoType || "ugc";
      const clipVtCtx = VIDEO_TYPE_CONTEXT[clipVideoType] || VIDEO_TYPE_CONTEXT.ugc;

      const clip1 = clipScripts[1] || { clipType: "b-roll" as const, scriptPart: "", bRollAction: "close-up of product, new angle", mood: "confident", narrativeRole: "continuation" };
      const clip1IsARoll = (clip1.clipType || "a-roll") === "a-roll";

      // Build fallback prompt using the same Arabic-first ordering as buildClipPrompt above
      const buildFallbackClipPrompt = (clip: typeof clip1, clipIdx: number): string => {
        const isARoll = (clip.clipType || "a-roll") === "a-roll";
        const hBlock = buildHumanismBlock(clipIdx);
        if (isARoll) {
          if (clipIsArabic) {
            return [
              clip.scriptPart,
              ``,
              `Language: ${clipLangLine}. The presenter speaks the Arabic words above — lip-sync exactly, do NOT switch to English at any time.`,
              `Seamless continuation clip ${clipIdx + 1} of ${clipTotalClips} (A-ROLL, ${clipVideoType.toUpperCase()}) — SAME presenter, room, lighting, clothing. Continues mid-sentence, no pause.`,
              `Presenter: mood ${clip.mood}. ${clipVtCtx.aRollStyle}. Chest-up selfie angle. Speaks ENTIRE 8s. Role: ${clip.narrativeRole || "continuation"}.`,
              `PRODUCT FIDELITY: "${clipProductName}" IDENTICAL to reference image.`,
              hBlock,
              `The presenter says ONLY: ${clip.scriptPart} — in ${clipDialect || "Arabic"}. Zero English.`,
            ].filter(Boolean).join(" ");
          }
          return [
            `SPOKEN LANGUAGE: ${clipLangLine}. DIALOGUE: "${clip.scriptPart}". Presenter speaks ONLY ${clipLangLine}.`,
            `Seamless continuation clip ${clipIdx + 1} of ${clipTotalClips} (A-ROLL, ${clipVideoType.toUpperCase()}) — SAME presenter, room, lighting, clothing.`,
            `Mood: ${clip.mood}. ${clipVtCtx.aRollStyle}. Chest-up selfie. Speaks ENTIRE 8s.`,
            `PRODUCT FIDELITY: "${clipProductName}" IDENTICAL to reference image.`,
            hBlock,
            `LANGUAGE: ${clipLangLine} only — no switching.`,
          ].filter(Boolean).join(" ");
        }
        return [
          `Cinematic product shot — clip ${clipIdx + 1} of ${clipTotalClips} (B-ROLL, ${clipVideoType.toUpperCase()}). NO presenter.`,
          `[B-ROLL] ${clip.bRollAction}. ${clipVtCtx.bRollStyle}. HAND REALISM: reference-quality human hand anatomy, correct fingers. "${clipProductName}" IDENTICAL to reference image.`,
          `Narrative context: ${clip.narrativeRole || "product in use"}.`,
        ].filter(Boolean).join(" ");
      };

      let veo3Prompt: string;
      if (allClipPrompts[1]) {
        // Use the exact pre-built prompt (Arabic-first ordering already baked in)
        veo3Prompt = allClipPrompts[1];
      } else {
        veo3Prompt = buildFallbackClipPrompt(clip1, 1);
      }

      console.log(`[UGC-V3] veo_clip_done: extensionsNeeded=${extensionsNeeded} videoLength=${clipIntake.videoLength}`);

      if (extensionsNeeded > 0) {
        const extTaskId = await dispatchVeo3Extend({
          taskId: originalTaskId,
          prompt: veo3Prompt,
          callBackUrl: `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_extend_done&extensionIndex=1`,
          kieApiKey: KIE_API_KEY,
        });

        const freshText2 = clipProj?.text_content as any || {};
        await sb.from("projects").update({
          text_content: {
            ...freshText2,
            ugc_v3_pipeline: {
              ...clipPipeline,
              // Always persist these so veo_extend_done can rely on them
              targetDuration: clipPipeline.targetDuration || clipIntake.videoLength || 8,
              extensionsNeeded,
              extensionsDone: 0,
              originalTaskId: clipPipeline.originalTaskId || clipPipeline.taskIds?.[0],
              extendTaskIds: [extTaskId],
              step_state: { ...clipPipeline.step_state, veo_extend_1: { status: "running", taskId: extTaskId } },
            },
          },
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        await sb.from("generation_costs").insert({
          project_id: projectId, model: VEO_MODEL,
          call_type: "kie_veo3_extend", block_index: 1, cost_usd: 0.10,
        });

        console.log(`[UGC-V3] Extension 1 dispatched ✅ extTaskId=${extTaskId}`);
        return json({ ok: true, status: "extending", extensionIndex: 1, extTaskId });
      }

      // No extensions needed — finalize 8s video
      const videoUrl = extractVideoUrl(body);
      if (!videoUrl) {
        console.error(`[UGC-V3] Clip success but no video URL in payload`);
        return json({ ok: false, error: "no video URL" });
      }

      console.log(`[UGC-V3] Clip done (8s final): ${videoUrl.substring(0, 80)}...`);

      const storagePath = `video-ads/${projectId}/ugc-v3-final.mp4`;
      const videoResp = await fetch(videoUrl);
      if (!videoResp.ok) throw new Error(`Failed to download clip: HTTP ${videoResp.status}`);
      const videoBytes = new Uint8Array(await videoResp.arrayBuffer());
      await sb.storage.from("landing-images").upload(storagePath, videoBytes, { contentType: "video/mp4", upsert: true });
      const { data: storedUrlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
      const publicClipUrl = storedUrlData.publicUrl;

      console.log(`[UGC-V3] Clip stored ✅`);

      const { data: p } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
      const imgs = ((p?.generated_images as any[]) || []);
      if (imgs.length > 0) imgs[0].videoUrl = publicClipUrl;
      else imgs.push({ url: "", videoUrl: publicClipUrl, type: "video_scene", sceneIndex: 0 });

      await sb.from("projects").update({
        status: "ready",
        generated_images: imgs,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V3] Project READY ✅`);

      // Send project-ready email
      try {
        const { data: projOwner } = await sb.from("projects").select("name, user_id").eq("id", projectId).single();
        if (projOwner?.user_id) {
          const { data: ownerProfile } = await sb.from("profiles").select("email").eq("id", projOwner.user_id).single();
          if (ownerProfile?.email) {
            const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
            const er = await fetch(`${SUPABASE_URL}/functions/v1/send-transactional-email`, {
              method: "POST",
              headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, apikey: AK, "Content-Type": "application/json" },
              body: JSON.stringify({ templateName: "project-ready", recipientEmail: ownerProfile.email, idempotencyKey: `project-ready-${projectId}`, templateData: { projectName: projOwner.name || "Your project", projectId } }),
            });
            if (!er.ok) { const t = await er.text().catch(() => ""); console.error("[UGC-V3] Project ready email error:", er.status, t); }
          }
        }
      } catch (emailErr) { console.error("[UGC-V3] Failed to send project-ready email:", emailErr); }

      return json({ ok: true, publicClipUrl });
    }

    /* ══════════════════════════════════════════════════════════
       WEBHOOK — VEO EXTEND DONE (called by KIE after each extension)
    ══════════════════════════════════════════════════════════ */
    if (currentStep === "veo_extend_done") {
      const extensionIndex = parseInt(url.searchParams.get("extensionIndex") || "1", 10);
      const kieState = body?.data?.state || body?.state;
      const isSuccess = kieState === "success" || kieState === "completed" ||
        (body?.code === 200 && (body?.data?.info?.resultUrls?.length || body?.data?.info?.result_urls?.length));
      const isFailure = kieState === "fail" || kieState === "failed" || kieState === "error";

      console.log(`[UGC-V3] veo_extend_done: extensionIndex=${extensionIndex} state=${kieState} isSuccess=${isSuccess} isFailure=${isFailure}`);
      console.log(`[UGC-V3] veo_extend_done raw body: ${JSON.stringify(body).substring(0, 500)}`);

      if (!isSuccess && !isFailure) {
        return json({ ok: true, state: kieState });
      }

      if (isFailure) {
        const failMsg = body?.data?.failMsg || body?.data?.errorMsg || "unknown error";
        console.error(`[UGC-V3] Extension ${extensionIndex} failed: ${failMsg}`);

        const { data: proj } = await sb.from("projects")
          .select("user_id, text_content")
          .eq("id", projectId).single();
        if (proj) {
          const tc = (proj.text_content || {}) as any;
          const targetDuration = tc.ugc_v3_pipeline?.targetDuration || 8;
          await sb.rpc("add_credits", {
            p_user_id: proj.user_id,
            p_amount: targetDuration,
            p_type: "refund",
            p_description: `UGC V3 extension ${extensionIndex} failed — refund`,
          });
          tc.failureReason = `Veo3 extension ${extensionIndex} failed: ${failMsg}`;
          await sb.from("projects").update({
            status: "failed", text_content: tc, updated_at: new Date().toISOString(),
          }).eq("id", projectId);
        }
        return json({ ok: true, status: "failed" });
      }

      // SUCCESS — check if another extension is needed
      const { data: extProj } = await sb.from("projects")
        .select("text_content, generated_images")
        .eq("id", projectId).single();
      const extPipeline = (extProj?.text_content as any)?.ugc_v3_pipeline || {};
      const extIntake = (extProj?.text_content as any)?.intake_inputs || {};
      const extensionsNeeded = extPipeline.extensionsNeeded ?? 0;
      const extendTaskIds: string[] = extPipeline.extendTaskIds || [];
      const extProductName = extIntake.productName || "";
      const extDialect = extIntake.dialect || "";
      const extLanguage = extIntake.language || "English";
      const extDialectLabel = extDialect ? ` using ${extDialect} dialect, accent, and expressions` : "";
      const extTotalClips = extPipeline.totalClips || (1 + extensionsNeeded);
      // clipScripts index = extensionIndex (extension 1 → clip index 1, extension 2 → clip index 2, etc.)
      const extClipScripts: ClipScript[] = extPipeline.clipScripts || [];

      const extIsArabic = isArabicLanguage(extLanguage, extDialect);
      const extLangLine = extDialect ? `${extLanguage} — ${extDialect} dialect` : extLanguage;

      // Helper to build a prompt for a given clip index
      // Each clip is EITHER full A-ROLL (presenter speaking) or full B-ROLL (product shots)
      const extVideoType = extIntake.videoType || "ugc";
      const extVtCtx = VIDEO_TYPE_CONTEXT[extVideoType] || VIDEO_TYPE_CONTEXT.ugc;

      const extAllClipPrompts: string[] = extPipeline.allClipPrompts || [];

      function buildExtPrompt(clipIdx: number): string {
        // Always prefer the pre-built prompt — it has the correct language lock baked in
        if (extAllClipPrompts[clipIdx]) return extAllClipPrompts[clipIdx];

        // Fallback: rebuild with strong language lock
        const extClip = extClipScripts[clipIdx] || {
          clipType: "b-roll" as const, narrativeRole: "Product shot", scriptPart: "",
          bRollAction: "product close-up shot from new angle, slow tilt", mood: "confident",
        };
        const isLast = clipIdx === extTotalClips - 1;
        const isARoll = (extClip.clipType || "a-roll") === "a-roll";

        if (isARoll) {
          if (extIsArabic) {
            // Arabic text FIRST — Veo3 must see Arabic tokens before any English
            return [
              extClip.scriptPart,
              ``,
              `Language: ${extLangLine}. The presenter speaks the Arabic words above — lip-sync exactly, zero English at any point.`,
              `Seamless continuation clip ${clipIdx + 1} of ${extTotalClips} (A-ROLL, ${extVideoType.toUpperCase()}) — SAME presenter, room, lighting, clothing. Continues mid-sentence, no pause.`,
              `Presenter: IDENTICAL appearance. ${extVtCtx.aRollStyle}. Mood: ${extClip.mood}. Role: ${extClip.narrativeRole || "continuation"}.`,
              `${isLast ? "Warm confident close." : ""} Speaks ENTIRE 8s.`,
              `PRODUCT FIDELITY: "${extProductName}" IDENTICAL to reference image.`,
              buildHumanismBlock(clipIdx),
              `The presenter says ONLY: ${extClip.scriptPart} — in ${extDialect || "Arabic"}. Zero English.`,
            ].filter(Boolean).join(" ");
          }
          return [
            `SPOKEN LANGUAGE: ${extLangLine}. DIALOGUE: "${extClip.scriptPart}". Presenter speaks ONLY ${extLangLine}.`,
            `Seamless continuation clip ${clipIdx + 1} of ${extTotalClips} (A-ROLL, ${extVideoType.toUpperCase()}) — SAME presenter, room, lighting, clothing.`,
            `${extVtCtx.aRollStyle}. Mood: ${extClip.mood}. Role: ${extClip.narrativeRole || "continuation"}. ${isLast ? "Warm confident close." : ""} Speaks ENTIRE 8s.`,
            `PRODUCT FIDELITY: "${extProductName}" IDENTICAL to reference image.`,
            buildHumanismBlock(clipIdx),
            `LANGUAGE: ${extLangLine} only — no switching.`,
          ].filter(Boolean).join(" ");
        } else {
          return [
            `Cinematic product shot — clip ${clipIdx + 1} of ${extTotalClips} (B-ROLL, ${extVideoType.toUpperCase()} style). NO presenter.`,
            `[B-ROLL 0s–8s] ${extClip.bRollAction}. ${extVtCtx.bRollStyle}. HAND REALISM: reference-quality human hand anatomy — correct fingers, natural knuckle definition. "${extProductName}" IDENTICAL to reference image. Camera: slow handheld drift, micro-jitter. ${isLast ? "Final shot: warm, aspirational." : ""}`,
            `Narrative context: ${extClip.narrativeRole || "product in use"}. PRODUCT FIDELITY: no redesign, no substitution.`,
          ].filter(Boolean).join(" ");
        }
      }

      if (extensionIndex < extensionsNeeded) {
        // Dispatch next extension using the task ID from this extension
        const prevExtTaskId = extendTaskIds[extensionIndex - 1];
        const nextIndex = extensionIndex + 1;
        const extCallBackUrl = `${SUPABASE_URL}/functions/v1/generate-ugc-v3-ad?projectId=${projectId}&step=veo_extend_done&extensionIndex=${nextIndex}`;
        // Next clip gets its own script segment
        const nextPrompt = buildExtPrompt(nextIndex);
        const nextExtTaskId = await dispatchVeo3Extend({
          taskId: prevExtTaskId,
          prompt: nextPrompt,
          callBackUrl: extCallBackUrl,
          kieApiKey: KIE_API_KEY,
        });

        const freshText3 = extProj?.text_content as any || {};
        extendTaskIds.push(nextExtTaskId);
        await sb.from("projects").update({
          text_content: {
            ...freshText3,
            ugc_v3_pipeline: {
              ...extPipeline,
              extendTaskIds,
              extensionsDone: extensionIndex,
              step_state: { ...extPipeline.step_state, [`veo_extend_${nextIndex}`]: { status: "running", taskId: nextExtTaskId } },
            },
          },
          updated_at: new Date().toISOString(),
        }).eq("id", projectId);

        await sb.from("generation_costs").insert({
          project_id: projectId, model: VEO_MODEL,
          call_type: "kie_veo3_extend", block_index: nextIndex, cost_usd: 0.10,
        });

        console.log(`[UGC-V3] Extension ${nextIndex} dispatched ✅ extTaskId=${nextExtTaskId}`);
        return json({ ok: true, status: "extending", extensionIndex: nextIndex, extTaskId: nextExtTaskId });
      }

      // All extensions done — download and store the final video
      const finalExtTaskId = extendTaskIds[extensionIndex - 1];
      console.log(`[UGC-V3] Final extension done. taskId=${finalExtTaskId} body.data.state=${body?.data?.state}`);
      console.log(`[UGC-V3] Extension callback body sample: ${JSON.stringify(body).substring(0, 400)}`);

      let videoUrl = extractVideoUrl(body);
      console.log(`[UGC-V3] extractVideoUrl from callback: ${videoUrl?.substring(0, 80) ?? "null"}`);

      // Fallback: poll the Veo-specific record endpoint (recordInfo returns source video for extend tasks)
      if (!videoUrl && finalExtTaskId) {
        console.warn(`[UGC-V3] No URL in callback — polling /veo/record for taskId=${finalExtTaskId}`);
        for (let i = 0; i < 24 && !videoUrl; i++) {
          await new Promise(r => setTimeout(r, 5_000));
          try {
            // Try Veo-specific record endpoint first
            const pr = await fetch(`${KIE_BASE}/api/v1/veo/record?taskId=${finalExtTaskId}`, {
              headers: { Authorization: `Bearer ${KIE_API_KEY}` },
            });
            if (pr.ok) {
              const pd = await pr.json();
              console.log(`[UGC-V3] /veo/record poll ${i + 1}: state=${pd?.data?.state} sample=${JSON.stringify(pd).substring(0, 200)}`);
              const state = pd?.data?.state || pd?.data?.status;
              if (["fail", "failed", "error"].includes(state)) break;
              if (state === "success" || state === "completed") {
                videoUrl = extractVideoUrl(pd) || extractVideoUrl({ data: pd?.data });
              }
            }
          } catch (_) { /* continue polling */ }
        }
      }

      if (!videoUrl) {
        console.error(`[UGC-V3] Extension ${extensionIndex}: could not obtain video URL after polling`);
        return json({ ok: false, error: "no video URL" });
      }

      const targetDuration = extPipeline.targetDuration || 8;
      console.log(`[UGC-V3] Extension ${extensionIndex}/${extensionsNeeded} done → ${targetDuration}s final: ${videoUrl.substring(0, 80)}...`);

      const storagePath = `video-ads/${projectId}/ugc-v3-final.mp4`;
      const videoResp = await fetch(videoUrl);
      if (!videoResp.ok) throw new Error(`Failed to download extended clip: HTTP ${videoResp.status}`);
      const videoBytes = new Uint8Array(await videoResp.arrayBuffer());
      await sb.storage.from("landing-images").upload(storagePath, videoBytes, { contentType: "video/mp4", upsert: true });
      const { data: storedUrlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
      const publicClipUrl = storedUrlData.publicUrl;

      console.log(`[UGC-V3] Extended clip stored ✅`);

      const imgs = ((extProj?.generated_images as any[]) || []);
      if (imgs.length > 0) imgs[0].videoUrl = publicClipUrl;
      else imgs.push({ url: "", videoUrl: publicClipUrl, type: "video_scene", sceneIndex: 0 });

      const freshText4 = extProj?.text_content as any || {};
      await sb.from("projects").update({
        status: "ready",
        generated_images: imgs,
        text_content: {
          ...freshText4,
          ugc_v3_pipeline: {
            ...extPipeline,
            extensionsDone: extensionIndex,
            step_state: { ...extPipeline.step_state, [`veo_extend_${extensionIndex}`]: { status: "completed" } },
          },
        },
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V3] Project READY ✅ (${targetDuration}s)`);

      // Send project-ready email
      try {
        const { data: projOwner2 } = await sb.from("projects").select("name, user_id").eq("id", projectId).single();
        if (projOwner2?.user_id) {
          const { data: ownerProfile2 } = await sb.from("profiles").select("email").eq("id", projOwner2.user_id).single();
          if (ownerProfile2?.email) {
            const AK2 = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
            const er2 = await fetch(`${SUPABASE_URL}/functions/v1/send-transactional-email`, {
              method: "POST",
              headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, apikey: AK2, "Content-Type": "application/json" },
              body: JSON.stringify({ templateName: "project-ready", recipientEmail: ownerProfile2.email, idempotencyKey: `project-ready-${projectId}`, templateData: { projectName: projOwner2.name || "Your project", projectId } }),
            });
            if (!er2.ok) { const t = await er2.text().catch(() => ""); console.error("[UGC-V3] Project ready email error:", er2.status, t); }
          }
        }
      } catch (emailErr) { console.error("[UGC-V3] Failed to send project-ready email:", emailErr); }

      return json({ ok: true, publicClipUrl });
    }

    return json({ error: `Unknown step: ${currentStep}` }, 400);

  } catch (err) {
    console.error(`[UGC-V3] Error in step, veoDispatched=${veoDispatched}:`, err);

    try {
      if (projectId && !veoDispatched) {
        const sb2 = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        const { data: proj } = await sb2.from("projects")
          .select("user_id, text_content, status")
          .eq("id", projectId).single();

        if (proj && proj.status !== "failed") {
          const refundAmount = (proj.text_content as any)?.ugc_v3_pipeline?.targetDuration
            || (proj.text_content as any)?.intake_inputs?.videoLength
            || VEO_INITIAL_CLIP_S;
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
