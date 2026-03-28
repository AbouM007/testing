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

/* ── Country → Dialect mapping ── */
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

function resolveDialect(targetCountry?: string, dialect?: string, language?: string) {
  if (dialect) return { language: language || dialect.split(" ")[0], dialect };
  const country = (targetCountry || "").trim().toLowerCase();
  if (country && COUNTRY_DIALECT[country]) return COUNTRY_DIALECT[country];
  if (language) return { language, dialect: undefined };
  return { language: "English", dialect: "American English" };
}

/* ── Build HeyGen Video Agent prompt ── */
function buildHeyGenPrompt(args: {
  productName: string;
  description: string;
  narration: string;
  language: string;
  dialect?: string;
  targetCountry: string;
  presenterGender: string;
  ageRange: string;
  videoLength: number;
  productImageUrl?: string;
}): string {
  const { productName, description, narration, language, dialect, targetCountry, presenterGender, ageRange, videoLength } = args;
  const genderLabel = presenterGender?.toLowerCase() === "female" ? "woman" : "man";
  const langLabel = dialect || language;

  // Dialect-specific directives for authenticity
  const dialectDirectives: Record<string, string> = {
    "Moroccan Darija": "Speak ONLY in Moroccan Darija (الدارجة المغربية). Use Moroccan words: دابا, بزاف, مزيان, واخا, شنو, غادي. Sound like a native Moroccan from Casablanca.",
    "Egyptian Arabic": "Speak ONLY in Egyptian Arabic (مصري). Use: دلوقتي, كده, خالص, اوي. Sound like a native Egyptian from Cairo.",
    "Gulf Arabic": "Speak ONLY in Gulf/Khaliji Arabic. Native Gulf pronunciation and vocabulary.",
    "Levantine Arabic": "Speak ONLY in Levantine Arabic (شامي). Use: هلق, كتير, منيح.",
    "Algerian Arabic": "Speak ONLY in Algerian Arabic (الدارجة الجزائرية). Sound Algerian.",
    "Tunisian Arabic": "Speak ONLY in Tunisian Arabic (تونسي). Use: توا, برشا, باهي.",
  };

  const dialectNote = dialectDirectives[dialect || ""] || `Speak in ${langLabel}. Use native accent, vocabulary, and intonation.`;

  return `Create a ${videoLength}-second UGC-style product advertisement video.

LANGUAGE (CRITICAL): ${dialectNote}

PRODUCT: "${productName}"
PRODUCT DESCRIPTION: ${description}

SCRIPT TO FOLLOW (speak these exact words):
"${narration}"

PRESENTER: A ${genderLabel}, age ${ageRange}, from ${targetCountry}. Natural, authentic, relatable appearance.

VIDEO STYLE:
- UGC / selfie-style, natural feel — like a real person reviewing a product
- The presenter talks directly to camera, holding and showing the product
- Medium shot, waist-up framing
- Clean, well-lit interior setting appropriate for the product
- The presenter should pick up the product, show it, and demonstrate it naturally
- Energetic and enthusiastic delivery — like sharing a genuine discovery with friends
- End with a confident call-to-action and smile

IMPORTANT RULES:
- NO text overlays, NO captions, NO subtitles, NO watermarks on the video
- NO background music — only the presenter's voice
- The product must be visible throughout the video
- The voiceover should fill 95% of the video — minimal silence
- Fast, energetic, conversational speaking pace`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let projectId: string | null = null;
  try {
    const body = await req.json();
    projectId = body.projectId;

    const {
      productName, productDescription, description: descAlias,
      language: rawLanguage, targetCountry, dialect: rawDialect,
      videoSize, videoLength, presenterGender, ageRange,
      script, productImageUrl, brandColor,
    } = body;

    const description = productDescription || descAlias || "";

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const HEYGEN_API_KEY = Deno.env.get("HEYGEN_API_KEY");

    if (!HEYGEN_API_KEY) {
      throw new Error("HEYGEN_API_KEY is not configured");
    }

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const resolved = resolveDialect(targetCountry, rawDialect, rawLanguage);
    const language = resolved.language;
    const dialect = resolved.dialect;

    // Clean narration
    let narration = (script?.narration || "").replace(/[•#*_~`]/g, " ").replace(/\[.*?\]/g, "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
    // Strip Arabic diacritics
    narration = narration.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, "");

    const effectiveVideoLength = videoLength || 15;

    // Build the HeyGen prompt
    const prompt = buildHeyGenPrompt({
      productName, description, narration,
      language, dialect, targetCountry,
      presenterGender: presenterGender || "female",
      ageRange: ageRange || "25-35",
      videoLength: effectiveVideoLength,
      productImageUrl,
    });

    // Build the callback URL for HeyGen to notify us when done
    const callbackUrl = `${SUPABASE_URL}/functions/v1/heygen-webhook`;

    // Prepare files array if we have a product image
    const files: Array<{ url: string; name: string }> = [];
    if (productImageUrl) {
      files.push({ url: productImageUrl, name: "product_image" });
    }

    // Call HeyGen Video Agent API
    console.log(`[HeyGen] Calling Video Agent API for project ${projectId}, ${effectiveVideoLength}s video`);

    const heygenResp = await fetch("https://api.heygen.com/v1/video_agent/generate", {
      method: "POST",
      headers: {
        "X-API-KEY": HEYGEN_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt,
        config: {
          duration_sec: effectiveVideoLength,
        },
        files: files.length > 0 ? files : undefined,
        callback_id: projectId,
        callback_url: callbackUrl,
      }),
    });

    const heygenData = await heygenResp.json();

    if (!heygenResp.ok || heygenData.error) {
      console.error("[HeyGen] API error:", JSON.stringify(heygenData));
      throw new Error(`HeyGen API error: ${heygenData.error?.message || heygenData.error || heygenResp.statusText}`);
    }

    const videoId = heygenData.data?.video_id;
    if (!videoId) {
      throw new Error("HeyGen did not return a video_id");
    }

    console.log(`[HeyGen] Video Agent started: video_id=${videoId} for project ${projectId}`);

    // Log generation cost
    await sb.from("generation_costs").insert({
      project_id: projectId,
      model: "heygen-video-agent",
      call_type: "heygen_video_generation",
      cost_usd: 0,
    });

    // Store the HeyGen video_id in the project for tracking
    await sb.from("projects").update({
      text_content: {
        intake_inputs: {
          dialect, videoType: "ugc", videoSize: videoSize || "9:16", videoLength: effectiveVideoLength,
          presenterGender, ageRange,
          selectedScript: { ...script, narration },
        },
        pipeline: {
          totalScenes: 1,
          pipelineModel: "heygen",
          heygenVideoId: videoId,
        },
      },
      generated_images: [{
        url: productImageUrl || "", videoUrl: null,
        type: "video_scene", sceneType: "full", sceneIndex: 0,
        timestamp: "0:00", visual: description || "", textOverlay: "",
        narration, transition: "none",
        durationMs: effectiveVideoLength * 1000, videoDurationSeconds: effectiveVideoLength,
      }],
      updated_at: new Date().toISOString(),
    }).eq("id", projectId);

    // Start polling for completion in the background (as fallback to webhook)
    EdgeRuntime.waitUntil(pollHeyGenStatus(sb, projectId, videoId, HEYGEN_API_KEY, effectiveVideoLength));

    return json({ success: true, videoId, pipelineModel: "heygen" });
  } catch (err) {
    console.error("generate-hg-video-ad error:", err);

    // Refund credits on failure
    try {
      if (projectId) {
        const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
        const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

        const proj = await sb.from("projects").select("user_id, text_content").eq("id", projectId).single();
        if (proj.data) {
          const vl = (proj.data.text_content as any)?.intake_inputs?.videoLength ?? 10;
          const refundAmount = vl >= 30 ? 20 : vl >= 20 ? 15 : 10;
          await sb.rpc("add_credits", {
            p_user_id: proj.data.user_id,
            p_amount: refundAmount,
            p_type: "refund",
            p_description: `HG Video ad generation failed — refund (${refundAmount} credits)`,
          });

          const textContent = proj.data.text_content || {};
          (textContent as any).failureReason = "HeyGen video generation failed. Credits have been refunded.";
          await sb.from("projects").update({ status: "failed", text_content: textContent }).eq("id", projectId);
          await sb.from("generation_failures").insert({
            project_id: projectId,
            user_id: proj.data.user_id,
            error_summary: `HeyGen error: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
      }
    } catch (cleanupErr) {
      console.error("Cleanup error:", cleanupErr);
    }

    return json({ error: "HG Video generation failed. Please try again later." }, 500);
  }
});

/* ── Poll HeyGen video status as fallback to webhook ── */
async function pollHeyGenStatus(
  sb: any,
  projectId: string,
  videoId: string,
  apiKey: string,
  videoLength: number,
) {
  const MAX_POLL_TIME = 600_000; // 10 minutes
  const POLL_INTERVAL = 15_000; // 15 seconds
  const startTime = Date.now();

  console.log(`[HeyGen-Poll] Starting polling for video_id=${videoId}, project=${projectId}`);

  while (Date.now() - startTime < MAX_POLL_TIME) {
    await new Promise(r => setTimeout(r, POLL_INTERVAL));

    try {
      // Check if project already completed (via webhook)
      const { data: project } = await sb.from("projects").select("status").eq("id", projectId).single();
      if (project?.status === "done" || project?.status === "failed") {
        console.log(`[HeyGen-Poll] Project ${projectId} already ${project.status}, stopping poll`);
        return;
      }

      const resp = await fetch(`https://api.heygen.com/v1/video_status.get?video_id=${videoId}`, {
        headers: { "X-API-KEY": apiKey },
      });

      if (!resp.ok) {
        console.warn(`[HeyGen-Poll] Status check failed [${resp.status}]`);
        continue;
      }

      const data = await resp.json();
      const status = data.data?.status;
      console.log(`[HeyGen-Poll] video_id=${videoId} status=${status}`);

      if (status === "completed") {
        const videoUrl = data.data?.video_url;
        if (videoUrl) {
          console.log(`[HeyGen-Poll] Video completed! URL: ${videoUrl.substring(0, 80)}...`);
          await finalizeHeyGenVideo(sb, projectId, videoUrl, videoLength);
        }
        return;
      }

      if (status === "failed" || status === "error") {
        console.error(`[HeyGen-Poll] Video failed: ${JSON.stringify(data.data?.error || "unknown")}`);
        await handleHeyGenFailure(sb, projectId, "HeyGen video rendering failed", videoLength);
        return;
      }

      // Still processing — continue polling
    } catch (pollErr) {
      console.warn("[HeyGen-Poll] Poll error:", pollErr);
    }
  }

  // Timeout — check one last time
  console.warn(`[HeyGen-Poll] Timeout after ${MAX_POLL_TIME / 1000}s for video_id=${videoId}`);
  const { data: project } = await sb.from("projects").select("status").eq("id", projectId).single();
  if (project?.status !== "done" && project?.status !== "failed") {
    await handleHeyGenFailure(sb, projectId, "HeyGen video generation timed out", videoLength);
  }
}

async function finalizeHeyGenVideo(sb: any, projectId: string, videoUrl: string, videoLength: number) {
  // Download and store the video in our storage
  try {
    const videoResp = await fetch(videoUrl);
    if (videoResp.ok) {
      const videoBlob = await videoResp.blob();
      const storagePath = `video-ads/${projectId}/heygen-final.mp4`;
      await sb.storage.from("landing-images").upload(storagePath, videoBlob, {
        contentType: "video/mp4",
        upsert: true,
      });
      const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
      const storedUrl = urlData.publicUrl;

      // Update project with final video
      const { data: proj } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
      const images = (proj?.generated_images as any[]) || [];
      if (images[0]) {
        images[0].videoUrl = storedUrl;
      }

      await sb.from("projects").update({
        status: "done",
        generated_images: images,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[HeyGen] Project ${projectId} finalized with video: ${storedUrl.substring(0, 80)}`);
      return;
    }
  } catch (dlErr) {
    console.warn("[HeyGen] Failed to download/store video, using direct URL:", dlErr);
  }

  // Fallback: use direct HeyGen URL
  const { data: proj } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
  const images = (proj?.generated_images as any[]) || [];
  if (images[0]) {
    images[0].videoUrl = videoUrl;
  }

  await sb.from("projects").update({
    status: "done",
    generated_images: images,
    updated_at: new Date().toISOString(),
  }).eq("id", projectId);
}

async function handleHeyGenFailure(sb: any, projectId: string, reason: string, videoLength: number) {
  const { data: proj } = await sb.from("projects").select("user_id, text_content, status").eq("id", projectId).single();
  if (!proj || proj.status === "failed" || proj.status === "done") return;

  const refundAmount = videoLength >= 30 ? 20 : videoLength >= 20 ? 15 : 10;
  await sb.rpc("add_credits", {
    p_user_id: proj.user_id,
    p_amount: refundAmount,
    p_type: "refund",
    p_description: `HG Video ad failed — refund (${refundAmount} credits)`,
  });

  const textContent = (proj.text_content || {}) as any;
  textContent.failureReason = reason;
  await sb.from("projects").update({ status: "failed", text_content: textContent }).eq("id", projectId);
  await sb.from("generation_failures").insert({
    project_id: projectId,
    user_id: proj.user_id,
    error_summary: reason,
  });
}
