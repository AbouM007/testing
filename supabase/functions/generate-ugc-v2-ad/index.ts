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

class NonRetryablePipelineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonRetryablePipelineError";
  }
}

/* ── Country → Dialect mapping ──────────────────────────── */

const COUNTRY_DIALECT: Record<string, { language: string; dialect: string }> = {
  morocco: { language: "Arabic (Darija)", dialect: "Moroccan Darija" },
  algeria: { language: "Arabic", dialect: "Algerian Arabic" },
  tunisia: { language: "Arabic", dialect: "Tunisian Arabic" },
  egypt: { language: "Arabic", dialect: "Egyptian Arabic" },
  "saudi arabia": { language: "Arabic", dialect: "Saudi Arabic" },
  uae: { language: "Arabic", dialect: "Gulf Arabic" },
  "united arab emirates": { language: "Arabic", dialect: "Gulf Arabic" },
  qatar: { language: "Arabic", dialect: "Gulf Arabic" },
  kuwait: { language: "Arabic", dialect: "Gulf Arabic" },
  jordan: { language: "Arabic", dialect: "Levantine Arabic" },
  lebanon: { language: "Arabic", dialect: "Levantine Arabic" },
  syria: { language: "Arabic", dialect: "Levantine Arabic" },
  palestine: { language: "Arabic", dialect: "Levantine Arabic" },
  iraq: { language: "Arabic", dialect: "Gulf Arabic" },
  "united states": { language: "English", dialect: "American English" },
  "united kingdom": { language: "English", dialect: "British English" },
  france: { language: "French", dialect: "Metropolitan French" },
  spain: { language: "Spanish", dialect: "Castilian Spanish" },
  brazil: { language: "Portuguese", dialect: "Brazilian Portuguese" },
  germany: { language: "German", dialect: "Standard German" },
  turkey: { language: "Turkish", dialect: "Turkish" },
};

/* ── Country → HeyGen Voice Accent mapping ──────────────── */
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
  jordan: "Arabic (Jordan)",
  lebanon: "Arabic (Lebanon)",
  syria: "Arabic (Syria)",
  palestine: "Arabic (Palestine)",
  iraq: "Arabic (Iraq)",
  "united states": "English (US)",
  "united kingdom": "English (UK)",
  france: "French (France)",
  spain: "Spanish (Spain)",
  brazil: "Portuguese (Brazil)",
  germany: "German (Germany)",
  turkey: "Turkish (Turkey)",
};

function resolveAccent(targetCountry?: string): string {
  const country = (targetCountry || "").trim().toLowerCase();
  return COUNTRY_ACCENT[country] || "Auto";
}

const DIALECT_DIRECTIVES: Record<string, string> = {
  "Moroccan Darija": "Speak ONLY in Moroccan Darija (الدارجة المغربية). Use Moroccan words: دابا, بزاف, مزيان, واخا, شنو, غادي. Sound like a native Moroccan from Casablanca.",
  "Egyptian Arabic": "Speak ONLY in Egyptian Arabic (مصري). Use: دلوقتي, كده, خالص, اوي. Sound like a native Egyptian from Cairo.",
  "Saudi Arabic": "Speak ONLY in Saudi Arabic (سعودي). Use Saudi vocabulary and pronunciation. Sound like a native Saudi.",
  "Gulf Arabic": "Speak ONLY in Gulf/Khaliji Arabic. Native Gulf pronunciation and vocabulary.",
  "Levantine Arabic": "Speak ONLY in Levantine Arabic (شامي). Use: هلق, كتير, منيح.",
  "Algerian Arabic": "Speak ONLY in Algerian Arabic (الدارجة الجزائرية). Sound Algerian.",
  "Tunisian Arabic": "Speak ONLY in Tunisian Arabic (تونسي). Use: توا, برشا, باهي.",
};

const COUNTRY_ETHNICITY: Record<string, { ethnicity: string; clothing: string }> = {
  "Moroccan Darija": { ethnicity: "Moroccan North African, olive/tan skin, dark brown eyes, dark hair, Moroccan facial features", clothing: "modern casual clothing typical of young Moroccans" },
  "Egyptian Arabic": { ethnicity: "Egyptian, light brown/olive skin, dark eyes, dark hair, Egyptian facial features", clothing: "modern casual clothing typical of young Egyptians" },
  "Saudi Arabic": { ethnicity: "Saudi Arabian/Khaliji, light brown skin, dark eyes, dark hair, Arabian Gulf facial features, Arab Middle-Eastern look", clothing: "modern casual clothing typical of young Saudis" },
  "Gulf Arabic": { ethnicity: "Gulf Arab/Khaliji, light brown skin, dark eyes, dark hair, Arabian Gulf facial features, Arab Middle-Eastern look", clothing: "modern casual clothing typical of young Gulf Arabs" },
  "Levantine Arabic": { ethnicity: "Levantine Arab, fair to olive skin, dark eyes, dark hair, Levantine facial features", clothing: "modern casual clothing typical of young Levantines" },
  "Algerian Arabic": { ethnicity: "Algerian North African, olive/tan skin, dark eyes, dark hair, North African facial features", clothing: "modern casual clothing typical of young Algerians" },
  "Tunisian Arabic": { ethnicity: "Tunisian North African, olive/tan skin, dark eyes, dark hair, North African facial features", clothing: "modern casual clothing typical of young Tunisians" },
  "American English": { ethnicity: "American, diverse appearance", clothing: "modern casual clothing" },
  "British English": { ethnicity: "British, fair skin", clothing: "modern casual clothing" },
  "Metropolitan French": { ethnicity: "French European, fair skin", clothing: "modern casual clothing" },
  "Castilian Spanish": { ethnicity: "Spanish European, fair/olive skin, dark hair", clothing: "modern casual clothing" },
  "Brazilian Portuguese": { ethnicity: "Brazilian, diverse appearance, tan skin", clothing: "modern casual clothing" },
  "Standard German": { ethnicity: "German, fair skin, light eyes", clothing: "modern casual clothing" },
  "Turkish": { ethnicity: "Turkish, olive skin, dark hair, dark eyes, Turkish facial features", clothing: "modern casual clothing typical of young Turks" },
  "Iraqi Arabic": { ethnicity: "Iraqi Arab, olive/light brown skin, dark eyes, dark hair, Iraqi facial features", clothing: "modern casual clothing typical of young Iraqis" },
};

function resolveDialect(targetCountry?: string, dialect?: string, language?: string) {
  if (dialect) return { language: language || dialect.split(" ")[0], dialect };
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && COUNTRY_DIALECT[country]) return COUNTRY_DIALECT[country];
  if (language) return { language, dialect: undefined };
  return { language: "English", dialect: "American English" };
}

function getPresenterAppearance(dialect?: string) {
  if (dialect && COUNTRY_ETHNICITY[dialect]) return COUNTRY_ETHNICITY[dialect];
  return { ethnicity: "", clothing: "modern casual clothing" };
}

function getProductSetting(productName: string, description: string): string {
  const text = `${productName} ${description}`.toLowerCase();
  if (/kitchen|cook|food|blender|mixer/.test(text)) return "a modern clean kitchen";
  if (/outdoor|garden|camp/.test(text)) return "a bright outdoor setting";
  if (/skincare|cream|serum|beauty|makeup/.test(text)) return "a clean, well-lit vanity";
  if (/phone|tablet|tech|gadget/.test(text)) return "a modern minimalist desk";
  if (/gym|fitness|workout/.test(text)) return "a modern home gym";
  return "a modern, clean, well-lit interior room";
}

function normalizeNarration(narration: string) {
  return narration
    .replace(/[•#*_~`]/g, " ")
    .replace(/\[.*?\]/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, "")
    .trim();
}


/* ── Generate first frame via KIE Nano Banana 2 ──────── */

async function generateFirstFrame(args: {
  projectId: string;
  productImageUrl: string;
  productName: string;
  description: string;
  presenterGender: string;
  ageRange: string;
  dialect?: string;
  targetCountry: string;
  aspectRatio: string;
  sb: any;
}): Promise<string | null> {
  const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
  if (!KIE_API_KEY) {
    console.warn("[UGC-V2-FirstFrame] KIE_API_KEY not configured, skipping");
    return null;
  }

  const MAX_RETRIES = 3;
  const POLLS_PER_WINDOW = 18;
  const POLL_INTERVAL_MS = 5000;

  const createFirstFrameTask = async (framePrompt: string, kieAspectRatio: string) => {
    const createResp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KIE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "nano-banana-2",
        input: {
          prompt: framePrompt,
          image_input: [args.productImageUrl],
          aspect_ratio: kieAspectRatio,
          resolution: "1K",
          output_format: "png",
        },
      }),
    });

    if (!createResp.ok) {
      throw new Error(`createTask failed [${createResp.status}]`);
    }

    const createData = await createResp.json();
    const taskId = createData?.data?.taskId;
    if (!taskId) {
      throw new Error("No taskId returned");
    }

    return taskId as string;
  };

  const pollFirstFrameTask = async (taskId: string) => {
    let imageUrl: string | null = null;

    for (let i = 0; i < POLLS_PER_WINDOW; i++) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

      try {
        const pollResp = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${taskId}`, {
          headers: { Authorization: `Bearer ${KIE_API_KEY}` },
        });
        if (!pollResp.ok) continue;

        const pollData = await pollResp.json();
        const state = pollData?.data?.state || pollData?.data?.status;

        if (state === "waiting" || state === "processing" || state === "running" || state === "queued") {
          if (i % 10 === 0) console.log(`[UGC-V2-FirstFrame] Still ${state} for task ${taskId} (poll ${i + 1}/${POLLS_PER_WINDOW})`);
          continue;
        }

        if (state === "fail" || state === "failed" || state === "error") {
          return {
            status: "failed" as const,
            reason: pollData?.data?.errorMsg || "unknown",
            imageUrl: null,
          };
        }

        if (state === "success" || state === "completed") {
          const resultJsonStr = pollData?.data?.resultJson;
          if (resultJsonStr) {
            try {
              const resultJson = typeof resultJsonStr === "string" ? JSON.parse(resultJsonStr) : resultJsonStr;
              imageUrl = resultJson?.resultUrls?.[0] || resultJson?.url || null;
            } catch {
              // ignore malformed provider payload and try fallback fields below
            }
          }
          if (!imageUrl) {
            imageUrl = pollData?.data?.resultUrl || pollData?.data?.imageUrl || pollData?.data?.url || null;
          }

          if (imageUrl) {
            return { status: "success" as const, imageUrl };
          }

          return {
            status: "failed" as const,
            reason: "Task completed without an image URL",
            imageUrl: null,
          };
        }
      } catch {
        continue;
      }
    }

    return { status: "pending" as const, imageUrl: null };
  };

  const storeFirstFrame = async (imageUrl: string) => {
    const imgResp = await fetch(imageUrl);
    if (!imgResp.ok) {
      throw new Error(`Download failed [${imgResp.status}]`);
    }

    const imageBytes = new Uint8Array(await imgResp.arrayBuffer());
    const storagePath = `video-ads/${args.projectId}/hg-first-frame.png`;

    await args.sb.storage.from("landing-images").upload(storagePath, imageBytes, {
      contentType: "image/png",
      upsert: true,
    });

    const { data: urlData } = args.sb.storage.from("landing-images").getPublicUrl(storagePath);
    console.log(`[UGC-V2-FirstFrame] Generated and stored: ${urlData.publicUrl}`);

    await args.sb.from("generation_costs").insert({
      project_id: args.projectId,
      model: "nano-banana-2",
      call_type: "kie_nano_banana_first_frame",
      block_index: 0,
      cost_usd: 0.04,
    });

    return urlData.publicUrl as string;
  };

  let currentTaskId: string | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    console.log(`[UGC-V2-FirstFrame] Attempt ${attempt}/${MAX_RETRIES}`);
    try {
      const appearance = getPresenterAppearance(args.dialect);
      const setting = getProductSetting(args.productName, args.description);
      const genderLabel = (args.presenterGender || "female").toLowerCase() === "female" ? "woman" : "man";
      const orient = args.aspectRatio === "16:9" ? "landscape 16:9" : args.aspectRatio === "1:1" ? "square 1:1" : "portrait 9:16";

      const countryName = (args.targetCountry || "").trim();
      const framePrompt = `Generate a photorealistic ${orient} image of a ${genderLabel} from ${countryName || "the target region"}. The ${genderLabel} MUST look authentically like a native person from ${countryName}: ${appearance.ethnicity}. Age ${args.ageRange || "25-35"}, wearing ${appearance.clothing}. Setting: ${setting}. The ${genderLabel} is holding and presenting the product near their face with an excited expression, looking directly at the camera. The product must look EXACTLY like the product reference image — same packaging, same colors, same labels. Medium shot, waist-up framing, natural lighting. UGC selfie-style, authentic feel. CRITICAL: The person MUST have the ethnic features, skin tone, and appearance of someone native to ${countryName}. Do NOT use a European/Western-looking person unless the target country is European/Western. No text overlays, no watermarks.`;

      let kieAspectRatio = "9:16";
      if (args.aspectRatio === "16:9") kieAspectRatio = "16:9";
      else if (args.aspectRatio === "1:1") kieAspectRatio = "1:1";

      if (!currentTaskId) {
        currentTaskId = await createFirstFrameTask(framePrompt, kieAspectRatio);
        console.log(`[UGC-V2-FirstFrame] Task created: ${currentTaskId}, polling...`);
      } else {
        console.log(`[UGC-V2-FirstFrame] Reusing pending task ${currentTaskId} instead of creating a new retry task`);
      }

      const pollResult = await pollFirstFrameTask(currentTaskId);

      if (pollResult.status === "success" && pollResult.imageUrl) {
        return await storeFirstFrame(pollResult.imageUrl);
      }

      if (pollResult.status === "failed") {
        console.warn(`[UGC-V2-FirstFrame] Task ${currentTaskId} FAILED: ${pollResult.reason || "unknown"}`);
        currentTaskId = null;
        if (attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, attempt * 3000));
          continue;
        }
        return null;
      }

      console.log(`[UGC-V2-FirstFrame] Task ${currentTaskId} is still pending after polling window; continuing to wait instead of launching a duplicate retry`);

      if (attempt < MAX_RETRIES) {
        continue;
      }

      return null;
    } catch (err) {
      console.warn(`[UGC-V2-FirstFrame] Error on attempt ${attempt}:`, err);
      if (attempt < MAX_RETRIES) await new Promise(r => setTimeout(r, attempt * 3000));
    }
  }

  console.warn("[UGC-V2-FirstFrame] All attempts failed — falling back to product image");
  return null;
}

/* ── Generate detailed timeline via KIE LLM ──────────── */

const TIMELINE_MODEL_CHAIN = [
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-1.5-pro",
];

async function generateTimeline(args: {
  narration: string;
  productName: string;
  description: string;
  language: string;
  dialect?: string;
  videoLength: number;
  presenterGender: string;
  ageRange: string;
  videoType: string;
  videoSize: string;
  productInteraction?: string;
  projectId: string;
  sb: any;
}): Promise<any[] | null> {
  const KIE_API_KEY = Deno.env.get("KIE_API_KEY");
  if (!KIE_API_KEY) {
    console.warn("[UGC-V2-Timeline] KIE_API_KEY not configured, skipping");
    return null;
  }

  const dialectNote = args.dialect ? ` (${args.dialect} dialect)` : "";

  function isArabic(lang?: string, dial?: string): boolean {
    const d = (dial || "").toLowerCase();
    const l = (lang || "").toLowerCase();
    return l.includes("arabic") || l.includes("darija") || d.includes("arabic") || d.includes("darija");
  }

  const arabic = isArabic(args.language, args.dialect);

  const dialectInstructions: Record<string, string> = {
    "Moroccan Darija": "Write ALL narration in authentic Moroccan Darija. Use words like: دابا، بزاف، مزيان، واش. NOT فصحى.",
    "Egyptian Arabic": "Write ALL narration in Egyptian Arabic. Use words like: دلوقتي، كتير، حلو، عايز. NOT فصحى.",
    "Gulf Arabic": "Write ALL narration in Gulf Arabic. Use words like: الحين، وايد، زين. NOT فصحى.",
    "Levantine Arabic": "Write ALL narration in Levantine Arabic. Use words like: هلق، كتير، منيح. NOT فصحى.",
  };
  const dialectInstr = args.dialect && dialectInstructions[args.dialect] ? dialectInstructions[args.dialect] : "";

  const scriptEnforcement = arabic
    ? `\n\nCRITICAL: ALL narration MUST be in Arabic script. ${dialectInstr} Write plain natural text without diacritics.`
    : `\n\nCRITICAL: Keep narration in ${args.language}. Do not mix languages.`;

  const prompt = `Create a scene-based production plan for a ${args.videoLength}-second ${args.videoType} video ad.

SCRIPT: "${args.narration}"
PRODUCT: "${args.productName}"
PRODUCT DESCRIPTION: "${args.description}"
PRODUCT INTERACTION: ${args.productInteraction || "Determine the most natural way to interact with this product"}
LANGUAGE: ${args.language}${dialectNote}
VIDEO SIZE: ${args.videoSize}
PRESENTER: ${args.presenterGender}, age ${args.ageRange}
VIDEO LENGTH LIMIT: ${args.videoLength} seconds maximum

Divide the video into 3-5 SCENES (NOT second-by-second). Each scene is a logical part of the ad. For each scene include:
- Scene label (e.g. "Scene 1: Hook", "Scene 2: Product Demo")
- Visual description (camera angle, setting, presenter actions, product placement)
- The narration text that the presenter says during this scene
- Optional text overlay
- Transition to the next scene

SCENE STRUCTURE RULES:
- Scene 1 should be a strong hook that grabs attention
- Middle scenes should demonstrate and showcase the product
- Last scene should be a clear CTA
- Distribute the ENTIRE narration across all scenes — every word must be assigned to a scene
- Do NOT specify exact timestamps or durations — let the presenter speak naturally and the scenes will flow organically
- Each scene's narration should be a complete thought / sentence(s) — never split mid-sentence

CRITICAL — NO STATIC IMAGES:
- Every visual description MUST describe MOTION VIDEO — a person talking, demonstrating, B-roll of the product being used, camera movements, etc.
- NEVER describe showing a static product photo or still image at any point
- Product showcase moments must be the presenter physically holding, rotating, or demonstrating the product — NOT cutting to a product photograph${scriptEnforcement}`;

  const MAX_RETRIES_PER_MODEL = 2;

  for (const kieModel of TIMELINE_MODEL_CHAIN) {
    console.log(`[UGC-V2-Timeline] Trying model: ${kieModel}`);

    for (let attempt = 1; attempt <= MAX_RETRIES_PER_MODEL; attempt++) {
      console.log(`[UGC-V2-Timeline] Model ${kieModel}, attempt ${attempt}/${MAX_RETRIES_PER_MODEL}`);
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
              { role: "system", content: "You are a professional video ad director creating scene-based production plans. Always respond using the requested tool." },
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
                          timestamp: { type: "string", description: "Scene label e.g. Scene 1: Hook" },
                          visual: { type: "string", description: "Visual/camera description for this scene" },
                          textOverlay: { type: "string" },
                          narration: { type: "string", description: "The narration text spoken during this scene" },
                          transition: { type: "string" },
                        },
                        required: ["timestamp", "visual", "narration"],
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
          console.warn(`[UGC-V2-Timeline] KIE API failed [${response.status}] on model ${kieModel} attempt ${attempt}`);
          if (attempt < MAX_RETRIES_PER_MODEL) { await new Promise(r => setTimeout(r, attempt * 3000)); continue; }
          break; // try next model
        }

        const data = await response.json();
        let parsed: any = null;

        const msg = data.choices?.[0]?.message;
        const finishReason = data.choices?.[0]?.finish_reason;
        console.log(`[UGC-V2-Timeline] Response model=${kieModel} attempt=${attempt}: finish_reason=${finishReason}, has_tool_calls=${!!msg?.tool_calls?.length}, has_content=${!!msg?.content}`);

        if (finishReason === "content_filter") {
          console.warn(`[UGC-V2-Timeline] Model ${kieModel} blocked by content_filter — falling back to next model`);
          break; // exit retry loop, try next model in chain
        }

        // Primary: extract from tool call
        const toolCall = msg?.tool_calls?.[0];
        if (toolCall?.function?.arguments) {
          try {
            parsed = JSON.parse(toolCall.function.arguments);
          } catch (e) {
            console.warn(`[UGC-V2-Timeline] Failed to parse tool call arguments on model ${kieModel} attempt ${attempt}:`, e);
          }
        }

        // Fallback: extract JSON from text content
        if (!parsed) {
          const msgContent = msg?.content;
          const textContent = typeof msgContent === "string" ? msgContent : Array.isArray(msgContent) ? msgContent.map((p: any) => p?.text || "").join("\n") : "";
          if (textContent.trim()) {
            console.log(`[UGC-V2-Timeline] No tool call, attempting fallback parse from text content`);
            const patterns = [
              /```(?:json)?\s*([\s\S]*?)```/,
              /(\{[\s\S]*"timeline"[\s\S]*\})/,
              /(\[[\s\S]*\])/,
            ];
            for (const pattern of patterns) {
              const jsonMatch = textContent.match(pattern);
              if (jsonMatch?.[1]) {
                try {
                  const extracted = JSON.parse(jsonMatch[1].trim());
                  if (Array.isArray(extracted)) parsed = { timeline: extracted };
                  else if (extracted.timeline) parsed = extracted;
                  else parsed = { timeline: [extracted] };
                  if (parsed?.timeline?.length) {
                    console.log(`[UGC-V2-Timeline] Fallback parse succeeded`);
                    break;
                  }
                } catch {
                  continue;
                }
              }
            }
          }
        }

        if (!parsed?.timeline?.length) {
          console.warn(`[UGC-V2-Timeline] Empty timeline on model ${kieModel} attempt ${attempt}`);
          if (attempt < MAX_RETRIES_PER_MODEL) { await new Promise(r => setTimeout(r, attempt * 3000)); continue; }
          break; // try next model
        }

        console.log(`[UGC-V2-Timeline] ✅ Generated timeline with ${parsed.timeline.length} entries using model ${kieModel}`);

        // Log cost
        const usage = data.usage;
        await args.sb.from("generation_costs").insert({
          project_id: args.projectId,
          model: `kie-${kieModel}`,
          call_type: "kie_text_timeline",
          input_tokens: usage?.prompt_tokens || 0,
          output_tokens: usage?.completion_tokens || 0,
          cost_usd: kieModel.includes("pro") ? 0.01 : 0.003,
        });

        return parsed.timeline;
      } catch (err) {
        console.error(`[UGC-V2-Timeline] Error on model ${kieModel} attempt ${attempt}:`, err);
        if (attempt < MAX_RETRIES_PER_MODEL) await new Promise(r => setTimeout(r, attempt * 3000));
      }
    }
  }

  console.warn(`[UGC-V2-Timeline] All models exhausted (${TIMELINE_MODEL_CHAIN.join(" → ")})`);
  return null;
}

/* ── Build Grok Imagine video prompt ─────────────────── */

function buildGrokVideoPrompt(args: {
  productName: string;
  description: string;
  narration: string;
  targetCountry: string;
  presenterGender: string;
  ageRange: string;
  videoLength: number;
  timeline: any[] | null;
  productInteraction?: string;
  dialect?: string;
  showCaptions?: boolean;
  videoSize: string;
  partLabel?: string;
}): string {
  const {
    productName, description, narration, targetCountry, presenterGender, ageRange,
    videoLength, timeline, productInteraction, dialect, showCaptions, videoSize, partLabel,
  } = args;

  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const orientLabel = videoSize === "16:9" ? "landscape (16:9)" : videoSize === "1:1" ? "square (1:1)" : "portrait (9:16)";
  const appearance = getPresenterAppearance(dialect);
  const setting = getProductSetting(productName, description);

  let prompt = `A ${videoLength}-second ${orientLabel} UGC-style product video ad for "${productName}".

PRESENTER: A ${genderLabel}, age ${ageRange}, from ${targetCountry}. Appearance: ${appearance.ethnicity}. Wearing ${appearance.clothing}. Setting: ${setting}.

PRODUCT: "${productName}" — ${description}.${productInteraction ? `\nPRODUCT INTERACTION: ${productInteraction}` : ""}

MOTION: The ${genderLabel} naturally picks up the product, holds it toward the camera, rotates it to show all sides, and demonstrates it with genuine enthusiasm. Speaks directly to camera in a natural, energetic UGC style. Smooth continuous motion throughout — no static frames.

PRODUCT IDENTITY (CRITICAL): The product shown MUST match the reference image exactly — same packaging, colors, shape, and labels. Never substitute or use a generic product.

SCRIPT CONTEXT (motion reference):
"${narration}"`;

  if (timeline && timeline.length > 0) {
    prompt += "\n\nSCENE MOTION GUIDE:";
    for (let i = 0; i < timeline.length; i++) {
      const entry = timeline[i];
      const label = entry.timestamp || `Scene ${i + 1}`;
      prompt += `\n[${label}] ${entry.visual}`;
      if (entry.narration) prompt += ` — "${entry.narration}"`;
    }
  }

  if (partLabel) {
    prompt += `\n\nVIDEO PART: ${partLabel}. Maintain continuity — same presenter, same product, same setting as the other part.`;
  }

  prompt += `\n\nFORMAT: ${orientLabel}. ${videoSize !== "16:9" ? "Portrait orientation — taller than wide. Do NOT change orientation mid-video." : "Landscape orientation. Do NOT change orientation mid-video."}`;
  prompt += `\n${showCaptions ? "Add synchronized word-by-word captions at the bottom." : "No captions or text overlays."}`;
  prompt += "\nNo background music. No watermarks. Authentic handheld selfie feel. High quality, well-lit, smooth motion.";

  return prompt.slice(0, 4990);
}

/* ── Dispatch KIE Grok Imagine image-to-video task ───── */

async function dispatchGrokTask(args: {
  imageUrl: string;
  prompt: string;
  duration: number;
  aspectRatio: string;
  callbackUrl: string;
  kieApiKey: string;
}): Promise<string> {
  const payload = {
    model: "grok-imagine/image-to-video",
    input: {
      image_urls: [args.imageUrl],
      prompt: args.prompt,
      duration: Math.max(6, Math.min(30, Math.round(args.duration))),
      resolution: "720p",
      aspect_ratio: args.aspectRatio,
      callBackUrl: args.callbackUrl,
    },
  };

  const resp = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${args.kieApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const respText = await resp.text();
  console.log(`[Grok-Imagine] createTask [${resp.status}]: ${respText.substring(0, 400)}`);

  let data: any;
  try {
    data = JSON.parse(respText);
  } catch {
    throw new Error(`KIE createTask non-JSON [${resp.status}]`);
  }

  if (!resp.ok) {
    throw new Error(`KIE createTask failed [${resp.status}]: ${data?.message || data?.error || "unknown"}`);
  }

  const taskId = data?.data?.taskId;
  if (!taskId) throw new Error("KIE createTask did not return a taskId");

  return taskId as string;
}

/* ── Main handler ──────────────────────────────────── */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let projectId: string | null = null;
  let grokDispatched = false;
  let currentStep = "unknown";

  try {
    const body = await req.json();
    projectId = body.projectId;
    currentStep = body.step || "timeline"; // First step by default

    if (!projectId) throw new Error("Missing projectId");

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Helper: fire next step as a separate edge function call
    const fireNextStep = (nextStep: string) => {
      console.log(`[UGC-V2-Pipeline] 🔗 Chaining to step: ${nextStep}`);
      fetch(`${SUPABASE_URL}/functions/v1/generate-ugc-v2-ad`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ projectId, step: nextStep }),
      }).catch((err) => console.error(`[UGC-V2-Pipeline] Fire-and-forget ${nextStep} error:`, err));
    };

    // Read project data (needed by all steps)
    const { data: project, error: projErr } = await sb
      .from("projects")
      .select("id, user_id, name, description, target_country, language, image_url, text_content, brand_color, updated_at")
      .eq("id", projectId)
      .single();

    if (projErr || !project) throw new Error("Project not found");

    const existingTextContent = (project.text_content || {}) as any;
    const intakeInputs = existingTextContent?.intake_inputs || {};
    const hgPipeline = existingTextContent?.hg_pipeline || {};
    const invocationId = crypto.randomUUID();

    const claimStep = async (stepName: "timeline" | "first_frame" | "heygen") => {
      const claimedTextContent = {
        ...existingTextContent,
        hg_pipeline: {
          ...hgPipeline,
          step_state: {
            ...(hgPipeline.step_state || {}),
            [stepName]: {
              status: "running",
              invocationId,
              startedAt: new Date().toISOString(),
            },
          },
        },
      };

      const { data, error } = await sb
        .from("projects")
        .update({
          text_content: claimedTextContent,
          updated_at: new Date().toISOString(),
        })
        .eq("id", projectId)
        .eq("updated_at", project.updated_at)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      return !!data;
    };

    const completeStepState = (stepName: "timeline" | "first_frame" | "heygen") => ({
      ...(hgPipeline.step_state || {}),
      [stepName]: {
        status: "completed",
        invocationId,
        completedAt: new Date().toISOString(),
      },
    });

    // ════════════════════════════════════════════════════════════════
    // STEP 1 — TIMELINE GENERATION (3 retries)
    // ════════════════════════════════════════════════════════════════
    if (currentStep === "timeline") {
      const claimed = await claimStep("timeline");
      if (!claimed) {
        console.log(`[UGC-V2-Pipeline] Skipping duplicate timeline invocation for project ${projectId}`);
        return json({ success: true, skipped: true, step: "timeline", reason: "already-running-or-updated" });
      }

      // Extract params from body (initial call) or fall back to project data
      const productName = body.productName || project.name;
      const description = body.productDescription || body.description || project.description;
      const rawLanguage = body.language || project.language;
      const targetCountry = body.targetCountry || project.target_country;
      const rawDialect = body.dialect || intakeInputs.dialect;
      const videoSize = body.videoSize || intakeInputs.videoSize || "9:16";
      const videoLength = body.videoLength || intakeInputs.videoLength || 15;
      const presenterGender = body.presenterGender || intakeInputs.presenterGender || "female";
      const ageRange = body.ageRange || intakeInputs.ageRange || "25-35";
      const script = body.script || intakeInputs.selectedScript;
      const productImageUrl = body.productImageUrl || project.image_url;
      const showCaptions = body.showCaptions ?? intakeInputs.showCaptions;
      const showDesignElements = body.showDesignElements ?? intakeInputs.showDesignElements;

      const resolved = resolveDialect(targetCountry, rawDialect, rawLanguage);
      const narration = normalizeNarration(script?.narration || "");

      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "kie-gemini-2.5-flash",
        call_type: "kie_text_script",
        cost_usd: 0.003,
      });

      console.log(`[UGC-V2-Pipeline] Step 2/4 (Timeline): Generating timeline for project ${projectId}`);

      const timeline = await generateTimeline({
        narration,
        productName,
        description,
        language: resolved.language,
        dialect: resolved.dialect,
        videoLength,
        presenterGender,
        ageRange,
        videoType: "ugc",
        videoSize,
        productInteraction: script?.productInteraction,
        projectId,
        sb,
      });

      if (!timeline || timeline.length === 0) {
        throw new Error("Timeline generation failed after 3 attempts");
      }
      console.log(`[UGC-V2-Pipeline] Step 2/4 (Timeline): ${timeline.length} scenes ✅`);

      const updatedTextContent = {
        ...existingTextContent,
        intake_inputs: {
          ...intakeInputs,
          dialect: resolved.dialect,
          videoType: "ugc",
          videoSize,
          videoLength,
          presenterGender,
          ageRange,
          selectedScript: { ...script, narration },
          showCaptions,
          showDesignElements,
        },
        hg_pipeline: {
          ...hgPipeline,
          timeline,
          resolvedLanguage: resolved.language,
          resolvedDialect: resolved.dialect,
          narration,
          productImageUrl,
          targetCountry,
          productName,
          description,
          step_state: completeStepState("timeline"),
        },
      };

      await sb.from("projects").update({
        text_content: updatedTextContent,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      fireNextStep("first_frame");
      return json({ success: true, step: "timeline", projectId });
    }

    // ════════════════════════════════════════════════════════════════
    // STEP 2 — FIRST FRAME IMAGE GENERATION (3 retries)
    // ════════════════════════════════════════════════════════════════
    if (currentStep === "first_frame") {
      const claimed = await claimStep("first_frame");
      if (!claimed) {
        console.log(`[UGC-V2-Pipeline] Skipping duplicate first_frame invocation for project ${projectId}`);
        return json({ success: true, skipped: true, step: "first_frame", reason: "already-running-or-updated" });
      }

      const productImageUrl = hgPipeline.productImageUrl || project.image_url;
      const productName = hgPipeline.productName || project.name;
      const description = hgPipeline.description || project.description;
      const presenterGender = intakeInputs.presenterGender || "female";
      const ageRange = intakeInputs.ageRange || "25-35";
      const dialect = hgPipeline.resolvedDialect || intakeInputs.dialect;
      const targetCountry = hgPipeline.targetCountry || project.target_country;
      const videoSize = intakeInputs.videoSize || "9:16";

      console.log(`[UGC-V2-Pipeline] Step 3/4 (First Frame): Generating for project ${projectId}`);

      let firstFrameUrl: string | null = null;
      if (productImageUrl) {
        firstFrameUrl = await generateFirstFrame({
          projectId,
          productImageUrl,
          productName,
          description,
          presenterGender,
          ageRange,
          dialect,
          targetCountry,
          aspectRatio: videoSize,
          sb,
        });

        if (!firstFrameUrl) {
          throw new Error("First frame generation failed after 3 attempts");
        }
        console.log(`[UGC-V2-Pipeline] Step 3/4 (First Frame): Generated ✅`);
      }

      const updatedTextContent = {
        ...existingTextContent,
        hg_pipeline: {
          ...hgPipeline,
          firstFrameUrl: firstFrameUrl || productImageUrl,
          step_state: completeStepState("first_frame"),
        },
      };

      await sb.from("projects").update({
        text_content: updatedTextContent,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      fireNextStep("heygen");
      return json({ success: true, step: "first_frame", projectId });
    }

    // ════════════════════════════════════════════════════════════════
    // STEP 3 — HEYGEN VIDEO DISPATCH (3 retries)
    // ════════════════════════════════════════════════════════════════
    if (currentStep === "heygen") {
      const claimed = await claimStep("heygen");
      if (!claimed) {
        console.log(`[UGC-V2-Pipeline] Skipping duplicate heygen invocation for project ${projectId}`);
        return json({ success: true, skipped: true, step: "heygen", reason: "already-running-or-updated" });
      }

      const productImageUrl = hgPipeline.productImageUrl || project.image_url;
      const firstFrameUrl = hgPipeline.firstFrameUrl || productImageUrl;
      const timeline = hgPipeline.timeline;
      const narration = hgPipeline.narration || "";
      const productName = hgPipeline.productName || project.name;
      const description = hgPipeline.description || project.description;
      const targetCountry = hgPipeline.targetCountry || project.target_country;
      const resolvedLanguage = hgPipeline.resolvedLanguage || project.language;
      const resolvedDialect = hgPipeline.resolvedDialect || intakeInputs.dialect;
      const presenterGender = intakeInputs.presenterGender || "female";
      const ageRange = intakeInputs.ageRange || "25-35";
      const videoLength = intakeInputs.videoLength || 15;
      const videoSize = intakeInputs.videoSize || "9:16";
      const showCaptions = intakeInputs.showCaptions === true;
      const script = intakeInputs.selectedScript || {};

      if (!timeline || timeline.length === 0) {
        throw new Error("No timeline found — previous step may have failed");
      }

      console.log(`[UGC-V2-Pipeline] Step 4/4 (Grok Imagine): Dispatching video for project ${projectId}`);

      const KIE_API_KEY_STEP = Deno.env.get("KIE_API_KEY");
      if (!KIE_API_KEY_STEP) throw new Error("KIE_API_KEY is not configured");

      const MAX_GROK_SECONDS = 30;
      const needsSplit = videoLength > MAX_GROK_SECONDS;
      const grokAspectRatio = videoSize === "16:9" ? "16:9" : videoSize === "1:1" ? "1:1" : "9:16";
      const webhookBase = `${SUPABASE_URL}/functions/v1/heygen-webhook`;
      const imageUrl = firstFrameUrl || productImageUrl;
      const MAX_STEP_RETRIES = 3;

      let grokTaskId: string | null = null;
      let grokTaskId1: string | null = null;
      let grokTaskId2: string | null = null;
      let duration1 = videoLength;
      let duration2 = 0;

      if (!needsSplit) {
        // ── Single video (≤30 s) ───────────────────────────
        const prompt = buildGrokVideoPrompt({
          productName, description, narration,
          targetCountry, presenterGender, ageRange,
          videoLength, timeline,
          productInteraction: script?.productInteraction,
          dialect: resolvedDialect,
          showCaptions,
          videoSize,
        });

        const callbackUrl = `${webhookBase}?projectId=${projectId}&part=0`;

        for (let attempt = 1; attempt <= MAX_STEP_RETRIES; attempt++) {
          try {
            grokTaskId = await dispatchGrokTask({
              imageUrl,
              prompt,
              duration: videoLength,
              aspectRatio: grokAspectRatio,
              callbackUrl,
              kieApiKey: KIE_API_KEY_STEP,
            });
            grokDispatched = true;
            console.log(`[UGC-V2-Pipeline] Grok task dispatched: taskId=${grokTaskId} ✅`);
            break;
          } catch (err) {
            console.warn(`[UGC-V2-Pipeline] Grok dispatch failed (attempt ${attempt}/${MAX_STEP_RETRIES}):`, err);
            if (attempt >= MAX_STEP_RETRIES) throw err;
            await new Promise(r => setTimeout(r, attempt * 5000));
          }
        }

      } else {
        // ── Split video (>30 s) — two parallel tasks ───────
        duration1 = MAX_GROK_SECONDS;
        duration2 = Math.max(6, Math.min(MAX_GROK_SECONDS, videoLength - MAX_GROK_SECONDS));

        // Narration split proportional to 30/videoLength
        const words = narration.split(/\s+/).filter(Boolean);
        const splitIdx = Math.round(words.length * (MAX_GROK_SECONDS / videoLength));
        const narration1 = words.slice(0, splitIdx).join(" ");
        const narration2 = words.slice(splitIdx).join(" ");

        // Timeline split proportional
        const splitSceneIdx = Math.max(1, Math.round(timeline.length * (MAX_GROK_SECONDS / videoLength)));
        const timeline1 = timeline.slice(0, splitSceneIdx);
        const timeline2 = timeline.slice(splitSceneIdx);

        const prompt1 = buildGrokVideoPrompt({
          productName, description, narration: narration1,
          targetCountry, presenterGender, ageRange,
          videoLength: duration1, timeline: timeline1,
          productInteraction: script?.productInteraction,
          dialect: resolvedDialect, showCaptions, videoSize,
          partLabel: "Part 1 of 2 — hook and product introduction",
        });

        const prompt2 = buildGrokVideoPrompt({
          productName, description, narration: narration2,
          targetCountry, presenterGender, ageRange,
          videoLength: duration2, timeline: timeline2.length > 0 ? timeline2 : timeline1,
          productInteraction: script?.productInteraction,
          dialect: resolvedDialect, showCaptions, videoSize,
          partLabel: "Part 2 of 2 — continuation and call to action",
        });

        console.log(`[UGC-V2-Pipeline] Splitting ${videoLength}s into ${duration1}s + ${duration2}s`);

        for (let attempt = 1; attempt <= MAX_STEP_RETRIES; attempt++) {
          try {
            [grokTaskId1, grokTaskId2] = await Promise.all([
              dispatchGrokTask({ imageUrl, prompt: prompt1, duration: duration1, aspectRatio: grokAspectRatio, callbackUrl: `${webhookBase}?projectId=${projectId}&part=1`, kieApiKey: KIE_API_KEY_STEP }),
              dispatchGrokTask({ imageUrl, prompt: prompt2, duration: duration2, aspectRatio: grokAspectRatio, callbackUrl: `${webhookBase}?projectId=${projectId}&part=2`, kieApiKey: KIE_API_KEY_STEP }),
            ]);
            grokDispatched = true;
            console.log(`[UGC-V2-Pipeline] Grok split tasks dispatched: taskId1=${grokTaskId1}, taskId2=${grokTaskId2} ✅`);
            break;
          } catch (err) {
            console.warn(`[UGC-V2-Pipeline] Grok split dispatch failed (attempt ${attempt}/${MAX_STEP_RETRIES}):`, err);
            if (attempt >= MAX_STEP_RETRIES) throw err;
            await new Promise(r => setTimeout(r, attempt * 5000));
          }
        }
      }

      // Log cost
      await sb.from("generation_costs").insert({
        project_id: projectId,
        model: "grok-imagine",
        call_type: "grok_video_generation",
        cost_usd: Math.round(duration1 * 0.05 * 1000) / 1000,
      });
      if (needsSplit && duration2 > 0) {
        await sb.from("generation_costs").insert({
          project_id: projectId,
          model: "grok-imagine",
          call_type: "grok_video_generation_part2",
          cost_usd: Math.round(duration2 * 0.05 * 1000) / 1000,
        });
      }

      await sb.from("projects").update({
        text_content: {
          intake_inputs: { ...intakeInputs },
          pipeline: {
            totalScenes: 1,
            pipelineModel: "grok-imagine",
            grokSplit: needsSplit,
            grokTaskId: grokTaskId || null,
            grokTaskId1: grokTaskId1 || null,
            grokTaskId2: grokTaskId2 || null,
            timeline: timeline || [],
          },
          hg_pipeline: {
            ...hgPipeline,
            firstFrameUrl,
            timeline,
            narration,
            resolvedLanguage,
            resolvedDialect,
            targetCountry,
            productName,
            description,
            grok_split: needsSplit,
            grok_task_id: grokTaskId || null,
            grok_task_id_1: grokTaskId1 || null,
            grok_task_id_2: grokTaskId2 || null,
            grok_part1_url: null,
            grok_part2_url: null,
            step_state: completeStepState("heygen"),
          },
        },
        generated_images: [
          {
            url: firstFrameUrl || "",
            videoUrl: null,
            type: "video_scene",
            sceneType: "full",
            sceneIndex: 0,
            timestamp: "0:00",
            visual: description || "",
            textOverlay: "",
            narration,
            transition: "none",
            durationMs: videoLength * 1000,
            videoDurationSeconds: videoLength,
          },
        ],
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[UGC-V2-Pipeline] ✅ Grok dispatched! ${needsSplit ? `Split: ${grokTaskId1} + ${grokTaskId2}` : `Single: ${grokTaskId}`}`);

      return json({ success: true, grokTaskId, grokTaskId1, grokTaskId2, step: "heygen", pipelineModel: "grok-imagine" });
    }

    return json({ error: `Unknown step: ${currentStep}` }, 400);
  } catch (err) {
    console.error(`[UGC-V2-Pipeline] Error in step "${currentStep}":`, err);

    try {
      if (projectId) {
        const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
        const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

        if (grokDispatched) {
          // Grok task was already dispatched — the webhook will handle success/failure.
          console.warn(`[UGC-V2-Pipeline] Error after Grok dispatch (webhook will handle outcome): ${err}`);
        } else {
          // Grok was never called — safe to mark as failed and refund.
          const proj = await sb.from("projects").select("user_id, text_content").eq("id", projectId).single();
          if (proj.data) {
            const vl = (proj.data.text_content as any)?.intake_inputs?.videoLength ?? 15;
            const refundAmount = vl >= 45 ? 40 : vl >= 30 ? 30 : 15;

            await sb.rpc("add_credits", {
              p_user_id: proj.data.user_id,
              p_amount: refundAmount,
              p_type: "refund",
              p_description: `UGC V2 ad failed at step "${currentStep}" — refund (${refundAmount} credits)`,
            });

            const textContent = proj.data.text_content || {};
            (textContent as any).failureReason = `Grok pipeline failed at step "${currentStep}": ${err instanceof Error ? err.message : String(err)}`;

            await sb.from("projects").update({ status: "failed", text_content: textContent }).eq("id", projectId);
            await sb.from("generation_failures").insert({
              project_id: projectId,
              user_id: proj.data.user_id,
              error_summary: `UGC V2 pipeline step "${currentStep}": ${err instanceof Error ? err.message : String(err)}`,
            });
          }
        }
      }
    } catch (cleanupErr) {
      console.error("Cleanup error:", cleanupErr);
    }

    return json({ error: "UGC V2 generation failed. Please try again later." }, 500);
  }
});
