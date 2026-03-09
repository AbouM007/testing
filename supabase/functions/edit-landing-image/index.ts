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

    if (!imageUrl || !editInstruction) {
      throw new Error('imageUrl and editInstruction are required');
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

    // Deduct 0.2 credits before processing

    const storageClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);


    const aiHeaders = {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    };
    // Build text preservation instructions from section content
    let textPreservation = '';
    if (sectionContent && typeof sectionContent === 'object') {
      const textEntries = Object.entries(sectionContent)
        .filter(([_, v]) => typeof v === 'string' && (v as string).trim())
        .map(([k, v]) => `  ${k}: "${v}"`)
        .join('\n');
      if (textEntries) {
        textPreservation = `\n\nCRITICAL — EXACT TEXT TO PRESERVE (copy character-by-character, do NOT transliterate or invent new text):\n${textEntries}`;
      }
    }

    const langNote = language ? `\nThe text language is: ${language}. All text in the image MUST remain in this exact language with correct spelling.` : '';

    const hasProductImage = productImageUrl && typeof productImageUrl === 'string' && productImageUrl.startsWith('http');

    const prompt = `You MUST edit the attached landing-page image. Your #1 priority is to execute the user's edit instruction below. Do NOT return the same image. Do NOT ignore the instruction.

=== USER'S EDIT INSTRUCTION (MUST BE APPLIED) ===
${editInstruction}
=== END INSTRUCTION ===
${langNote}${textPreservation}
${hasProductImage ? `\nIMPORTANT — PRODUCT REFERENCE IMAGE:
A second image is attached showing the REAL product photo provided by the user.
You MUST use this exact product appearance (shape, color, details) in the edited image.
Do NOT invent or hallucinate a different product. The product in the output must look like the reference photo.` : ''}

Rules:
1. APPLY THE EDIT INSTRUCTION ABOVE — this is the most important thing. The output image MUST visibly reflect the requested change.
2. Keep same 9:16 aspect ratio and same overall brand style/colors.
3. ${hasProductImage ? 'The product shown MUST match the reference product photo attached (second image). Copy its exact appearance.' : 'Keep the product appearance consistent with the original.'}
4. For any text in the image: if exact text is provided above in "EXACT TEXT TO PRESERVE", copy it character-by-character. For Arabic text, reproduce every letter exactly — do NOT invent or transliterate.
5. If the instruction asks to change text, use the NEW text from the instruction, not the preserved text.
6. Keep seamless dark edges (#0a0a0a) at top and bottom.
7. Return one high-quality edited image.

IMPORTANT: The user will see the result immediately. If you return an unchanged image, the user will report a bug. MAKE THE CHANGE VISIBLE.`;

    const messageContent: any[] = [
      { type: 'text', text: prompt },
      { type: 'image_url', image_url: { url: imageUrl } },
    ];
    if (hasProductImage) {
      messageContent.push({ type: 'image_url', image_url: { url: productImageUrl } });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);

    const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: aiHeaders,
      signal: controller.signal,
      body: JSON.stringify({
        model: 'google/gemini-3-pro-image-preview',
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
      console.error('AI edit error:', res.status, errText.slice(0, 300));
      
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

    if (newImageUrl === imageUrl) {
      return new Response(JSON.stringify({ error: 'Edit did not produce a visible change. Try a more specific instruction.' }), {
        status: 422,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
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

    const { data: creditOk, error: creditErr } = await storageClient.rpc('deduct_edit_credit', { p_user_id: userId });
    if (creditErr) {
      console.error('Credit deduction error:', creditErr);
      return new Response(JSON.stringify({ error: 'Unable to verify credits. Please try again.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!creditOk) {
      return new Response(JSON.stringify({ error: 'Not enough credits. Each edit costs 0.2 credits.' }), {
        status: 402,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ imageUrl: newImageUrl }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Edit image error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
