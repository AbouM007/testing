import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY is not configured');

    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { imageUrl, editInstruction, blockIndex, projectId, sectionContent, language, productImageUrl } = await req.json();

    if (!editInstruction) {
      throw new Error('editInstruction is required');
    }

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Backend secrets are not configured');
    }

    const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await authClient.auth.getClaims(token);
    const userId = claimsData?.claims?.sub;

    if (claimsError || !userId) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const storageClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Deduct 1 AI credit (quota_projects) BEFORE generating — fail fast if insufficient
    const { data: creditOk, error: creditErr } = await storageClient.rpc('deduct_project_quota', { p_user_id: userId, p_amount: 1, p_project_id: projectId || null, p_description: 'Block regeneration (1 AI credit)' });
    if (creditErr) {
      console.error('Credit deduction error:', creditErr);
      return new Response(JSON.stringify({ error: 'Unable to verify credits. Please try again.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!creditOk) {
      return new Response(JSON.stringify({ error: 'Not enough credits. Each regeneration costs 1 credit.' }), {
        status: 402,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch original block prompt from project
    let originalPrompt = '';
    if (projectId && blockIndex != null) {
      const { data: proj } = await storageClient
        .from('projects')
        .select('text_content, brand_color, image_url')
        .eq('id', projectId)
        .single();
      const blockPrompts = proj?.text_content?.block_prompts;
      if (Array.isArray(blockPrompts) && blockPrompts[blockIndex]) {
        originalPrompt = blockPrompts[blockIndex];
      }
    }

    const aiHeaders = {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    };

    // Language-aware font enforcement
    const langLower = (language || '').toLowerCase();
    const isEditRTL = langLower.includes('arabic') || langLower.includes('darija');
    let fontEnforcement = '';
    if (isEditRTL) {
      fontEnforcement = `\nFONT RULES: Use ONLY premium Arabic fonts (Noto Sans Arabic, Tajawal, Cairo). Arabic letters MUST be properly connected. If you cannot render Arabic text cleanly, OMIT it. Prefer 2-4 word phrases rendered large over long messy sentences.`;
    } else if (langLower.includes('japanese')) {
      fontEnforcement = `\nFONT RULES: Use ONLY premium Japanese fonts (Noto Sans JP, Zen Maru Gothic). All kanji/hiragana/katakana must be perfectly rendered.`;
    } else if (langLower.includes('korean')) {
      fontEnforcement = `\nFONT RULES: Use ONLY premium Korean fonts (Noto Sans KR, Pretendard). All Hangul must be perfectly rendered.`;
    } else if (langLower.includes('hindi')) {
      fontEnforcement = `\nFONT RULES: Use ONLY premium Devanagari fonts (Noto Sans Devanagari, Poppins). Conjuncts and matras must be correctly formed.`;
    } else if (language) {
      fontEnforcement = `\nFONT RULES: Use ONLY premium sans-serif fonts (Montserrat, DM Sans, Plus Jakarta Sans, SF Pro Display). Headlines: ultra-bold, tight spacing. Render ALL accented characters perfectly (é, ñ, ü, ç, ö, etc.).`;
    }

    const hasProductImage = productImageUrl && typeof productImageUrl === 'string' && productImageUrl.startsWith('http');
    console.log('Regenerate request:', { blockIndex, hasProductImage, hasOriginalPrompt: !!originalPrompt, editInstruction });

    // Build regeneration prompt: original prompt + user modifications
    let regeneratePrompt: string;

    if (originalPrompt) {
      // Re-run original prompt with user's modifications appended
      regeneratePrompt = `${originalPrompt}

=== USER MODIFICATIONS ===
Apply the following changes to the block described above:
${editInstruction}
=== END MODIFICATIONS ===
${fontEnforcement}

IMPORTANT: Generate a FRESH new image based on the original prompt above, but incorporating the user's modifications. The output must reflect ALL the requested changes while maintaining the same brand style, aspect ratio (9:16), and overall design language.
TEXT QUALITY: Every visible word must be a real word in the target language. No placeholder text, no prompt fragments, no garbled characters. If you cannot render text cleanly, OMIT it.`;
    } else {
      // Fallback: no stored prompt, use edit-style approach with current image
      let textPreservation = '';
      if (sectionContent && typeof sectionContent === 'object') {
        const textEntries = Object.entries(sectionContent)
          .filter(([_, v]) => typeof v === 'string' && (v as string).trim())
          .map(([k, v]) => `  ${k}: "${v}"`)
          .join('\n');
        if (textEntries) {
          textPreservation = `\n\nCRITICAL — EXACT TEXT TO PRESERVE (copy character-by-character):\n${textEntries}`;
        }
      }

      const langNote = language ? `\nThe text language is: ${language}. All text in the image MUST remain in this exact language with correct spelling.` : '';
      const productRef = hasProductImage
        ? `\n\n⚠️ CRITICAL — PRODUCT IDENTITY:
IMAGE #1 below is the REAL product photo. The product in your output MUST be IDENTICAL to IMAGE #1.
IMAGE #2 is the current landing page block to regenerate.`
        : '';

      regeneratePrompt = `You are regenerating a landing-page image block.
${productRef}

=== USER'S MODIFICATIONS ===
${editInstruction}
=== END MODIFICATIONS ===
${langNote}${fontEnforcement}${textPreservation}

Rules:
1. APPLY the modifications above. The output MUST visibly reflect the requested changes.
2. ${hasProductImage ? 'The product MUST be the EXACT same product as shown in IMAGE #1.' : 'Keep the product appearance consistent.'}
3. Keep same 9:16 aspect ratio and overall brand style/colors.
4. TEXT QUALITY: Every visible word must be a real word in the target language. No placeholder text, no prompt fragments, no garbled characters.
5. Return one high-quality regenerated image.`;
    }

    // Build content array
    const messageContent: any[] = [];

    if (originalPrompt) {
      // Fresh generation from prompt — optionally include product image as reference
      if (hasProductImage) {
        messageContent.push({ type: 'text', text: '📸 PRODUCT REFERENCE PHOTO — use this exact product:' });
        messageContent.push({ type: 'image_url', image_url: { url: productImageUrl } });
      }
      messageContent.push({ type: 'text', text: regeneratePrompt });
    } else {
      // Fallback: edit-style with current image
      if (hasProductImage) {
        messageContent.push({ type: 'text', text: '📸 IMAGE #1 — REAL PRODUCT PHOTO (use this exact product):' });
        messageContent.push({ type: 'image_url', image_url: { url: productImageUrl } });
        messageContent.push({ type: 'text', text: '🖼️ IMAGE #2 — CURRENT BLOCK (regenerate this):' });
      }
      messageContent.push({ type: 'image_url', image_url: { url: imageUrl } });
      messageContent.push({ type: 'text', text: regeneratePrompt });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);

    const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: aiHeaders,
      signal: controller.signal,
      body: JSON.stringify({
        model: 'google/gemini-3.1-flash-image-preview',
        messages: [{
          role: 'user',
          content: messageContent,
        }],
        modalities: ['image', 'text'],
      }),
    });

    clearTimeout(timeout);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('AI regenerate error:', res.status, errText.slice(0, 300));
      
      if (res.status === 429) {
        return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again in a moment.' }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (res.status === 402) {
        return new Response(JSON.stringify({ error: 'Credits required. Please add funds.' }), {
          status: 402,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`AI gateway error: ${res.status}`);
    }

    const data = JSON.parse(await res.text());

    // Log regeneration cost
    if (projectId) {
      const usage = data?.usage || {};
      const inputT = usage.prompt_tokens || 0;
      const outputT = usage.completion_tokens || 0;
      const tokenCost = (inputT / 1_000_000) * 1.25 + (outputT / 1_000_000) * 5.00;
      const costUsd = tokenCost + 0.0315;
      const resHeaders: Record<string, string> = {};
      res.headers.forEach((v: string, k: string) => { resHeaders[k] = v; });
      storageClient.from('generation_costs').insert({
        project_id: projectId,
        call_type: 'regenerate',
        model: 'google/gemini-3.1-flash-image-preview',
        block_index: blockIndex ?? null,
        input_tokens: inputT,
        output_tokens: outputT,
        raw_usage: usage,
        cost_usd: costUsd,
        response_headers: resHeaders,
      }).then(({ error }: any) => { if (error) console.error('Regenerate cost log error:', error); });
    }

    // Extract image URL from response
    const msg = data?.choices?.[0]?.message;
    let newImageUrl = '';
    if (msg?.images?.[0]?.image_url?.url) {
      newImageUrl = msg.images[0].image_url.url;
    } else if (Array.isArray(msg?.content)) {
      const imgPart = msg.content.find((p: any) => p?.type === 'image_url' || p?.image_url);
      if (imgPart?.image_url?.url) newImageUrl = imgPart.image_url.url;
    }

    if (!newImageUrl) {
      throw new Error('No image returned from AI');
    }

    // Upload to storage if it's a data URL
    if (newImageUrl.startsWith('data:image/')) {
      const comma = newImageUrl.indexOf(',');
      const header = newImageUrl.slice(0, comma);
      const b64 = newImageUrl.slice(comma + 1);
      const mimeMatch = header.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/);
      const contentType = mimeMatch?.[1] || 'image/png';
      const ext = contentType.includes('jpeg') ? 'jpg' : contentType.split('/')[1] || 'png';
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const path = `edits/${projectId || 'unknown'}/${Date.now()}-block-${blockIndex}.${ext}`;

      const { error: uploadError } = await storageClient.storage.from('landing-images').upload(path, bytes, {
        contentType, upsert: true, cacheControl: '3600',
      });

      if (!uploadError) {
        const { data: urlData } = storageClient.storage.from('landing-images').getPublicUrl(path);
        newImageUrl = urlData.publicUrl;
      }
    }

    return new Response(JSON.stringify({ imageUrl: newImageUrl }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Regenerate image error:', error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
