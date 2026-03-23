

# Fix Veo Video Generation Reliability

## Root Cause Analysis

From the edge function logs, three distinct issues are causing failures:

1. **Dead models**: `veo-3.0-fast-generate-preview` and `veo-3.0-generate-preview` both return 404. Only `veo-3.1-generate-preview` exists. The fallback loop wastes time on models that don't exist.

2. **End frame not supported**: Veo 3.1 via the Gemini API rejects requests with both `image` (start frame) AND `lastFrame` (end frame) — returning "Your use case is currently not supported." Sending just a start frame works.

3. **Safety filter rejections**: Even when the API accepts the request, prompts describing theft/pickpocketing trigger Google's RAI safety filter, returning `raiMediaFilteredCount: 1` with no video clip (the 422 "empty_result" error).

## Plan

### 1. Simplify model list and remove end frames (`generate-veo-video/index.ts`)

- Remove dead models. Keep only `veo-3.1-generate-preview`.
- Remove `lastFrame`/`endFrame` support entirely — Veo 3.1 does not support it via this API.
- Remove the `attemptVariants` loop (start+end → start-only → text-only). Just use start frame if available, otherwise text-only.
- Remove `personGeneration: "allow_adult"` — logs show it's always rejected with "not supported." Only use default (no parameter).
- This reduces the loop from ~18 API calls to 1-2 per scene.

### 2. Sanitize prompts to avoid safety filter (`ProjectPreview.tsx`)

- Strip the scene's visual description of violent/theft language before sending to Veo.
- Use a simpler, product-focused animation prompt: describe the camera motion and product showcase rather than narrating theft scenarios.
- Format: `"Animate this product scene: [clean visual]. Smooth cinematic motion, {videoType} style, {aspectRatio} vertical video."` — short, safe, focused on the image content.
- Remove the narration text from the Veo prompt (narration is handled by voiceover, not by the video model).

### 3. Remove `nextImageUrl` from the client call (`ProjectPreview.tsx`)

- Stop sending `nextImageUrl` since the backend no longer uses end frames.

### 4. Add retry on safety filter (`generate-veo-video/index.ts`)

- If the poll result returns `raiMediaFilteredCount > 0`, retry once with a further simplified prompt (just "Animate this image with smooth camera motion").

## Files Modified
- `supabase/functions/generate-veo-video/index.ts` — simplified model list, removed end frame, removed personGeneration, added safety retry
- `src/pages/ProjectPreview.tsx` — cleaner prompt, no nextImageUrl

