

# Overhaul Video Ad Generation: Direct Veo Video Generation

## Current Flow (Problem)
1. `generate-video-ad` edge function generates **still images** (via Gemini image model) + voiceover (ElevenLabs)
2. User lands on ProjectPreview, sees still images in the player
3. User must click "Animate with AI Video (Veo 3)" button to animate each scene one-by-one
4. Veo often fails (safety filters, quota, unsupported use case), leaving scenes as static images

## New Flow (Solution)
1. `generate-video-ad` generates **voiceover** (ElevenLabs) as before
2. `generate-video-ad` sends each scene **directly to Veo** with a rich text prompt describing the scene (no still image generation step)
3. Each scene prompt includes: product info, presenter details, visual description from timeline, video type style, brand color, aspect ratio
4. Videos are stored in storage, project is marked "ready" with video URLs already populated
5. User lands on ProjectPreview with all scenes already as video clips — no "Animate" step needed

## Changes

### 1. Rewrite `generate-video-ad` edge function
- **Remove**: `generateBible()`, `generateSceneImage()` functions (no more Gemini image generation)
- **Keep**: voiceover generation (ElevenLabs), narration cleaning, voice selection — all unchanged
- **Add**: For each scene, build a detailed Veo prompt from timeline data:
  - Product name, description, price, currency
  - Presenter gender, age range, video type (UGC/review/unboxing/promotional)
  - Scene visual description from the timeline
  - Text overlay info, brand color, language context
  - Aspect ratio from videoSize
- **Call**: `generate-veo-video` edge function (via direct HTTP) for each scene sequentially
- **Store**: Video URL in `generated_images[].videoUrl` so it's ready on load
- **Fallback**: If Veo fails for a scene, log it and continue (no still image fallback — the scene is simply skipped with a warning)
- **Remove**: Gemini image generation cost tracking; add Veo cost tracking instead

### 2. Update `generate-veo-video` edge function
- Accept an optional `textOnly` flag (no `imageUrl` needed when generating from text prompt)
- The prompt will be richer since it's the primary generation method now, not just "animate this image"

### 3. Simplify `ProjectPreview.tsx`
- **Remove**: "Animate with AI Video (Veo 3)" button and `handleAnimateScenes` callback
- **Remove**: `animating`, `animatingScene`, `animatedCount` state variables
- Scenes arrive with `videoUrl` already populated
- Keep the player as-is — it already handles video playback

### 4. Update `VideoAdPlayer.tsx`
- No structural changes needed — it already plays `videoUrl` clips when present
- Remove image-only fallback rendering since all scenes will be video (or missing)

## Files Modified
- `supabase/functions/generate-video-ad/index.ts` — remove image generation, add direct Veo calls per scene
- `supabase/functions/generate-veo-video/index.ts` — minor: accept text-only mode cleanly
- `src/pages/ProjectPreview.tsx` — remove animate button and related state
- `src/components/VideoAdPlayer.tsx` — minor cleanup of image fallback code

