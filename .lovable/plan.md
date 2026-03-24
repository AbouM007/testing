

# A-Roll / B-Roll Video Generation Pipeline

## Overview

Redesign the video ad generation to use an **A-B-A structure** (A-roll = presenter talking with lip-sync, B-roll = product in use with voiceover in background). The voiceover is generated as a single continuous audio file, then split into 3 segments matching the scene structure. The preview shows only the final merged video.

## Current State

- 15s videos use 2 scenes (10s + 5s), both A-roll with per-scene voiceovers and lip-sync
- Each scene gets its own voiceover audio file, generated independently
- Preview shows individual scenes with a scene-by-scene player or server-merged video
- Duration estimation for Darijat is inaccurate (byteLength/16000 formula)

## New Architecture

```text
┌──────────────────────────────────────────────────┐
│              VOICEOVER (single file)              │
│  Full narration → 1 continuous audio (~13-15s)    │
│  Darijat (Arabic) or ElevenLabs (others)          │
└──────────┬───────────────────────────────────────┘
           │ split at sentence boundaries into 3 parts
     ┌─────┼─────┐
     ▼     ▼     ▼
  Part 1  Part 2  Part 3
     │     │     │
     ▼     ▼     ▼
  A-ROLL  B-ROLL  A-ROLL
  (5-6s)  (4-5s)  (3-4s)
  lip-sync  NO     lip-sync
  presenter product presenter
```

## Changes

### 1. `generate-video-ad/index.ts` — Major rewrite of orchestrator

- **Single voiceover generation**: Generate ONE continuous voiceover for the full narration (not per-scene). This ensures natural prosody flow.
- **3-scene split**: Split narration at sentence boundaries into 3 parts (A1, B, A2). Target ~40%/30%/30% distribution.
- **Scene type tagging**: Each sceneConfig gets a `sceneType: "aroll" | "broll"` field.
- **A-roll prompts**: Same as current — presenter talking to camera, product visible, lip-sync enabled.
- **B-roll prompts**: New prompt style — close-up of product in use, hands using/applying/wearing the product, no presenter face needed. No lip-sync.
- **Audio splitting**: After generating the single voiceover, split the audio buffer into 3 segments using byte-based splitting (proportional to text length ratios). Upload each segment separately.
- **Duration fix**: For Darijat responses, use actual audio duration from response headers or parse MP3 frame headers instead of `byteLength/16000`.

### 2. `generate-veo-video/index.ts` — B-roll support

- Accept a `sceneType` parameter.
- B-roll scenes: use text-to-video (no image-to-video with presenter face) with product-focused prompts.
- B-roll scenes: do NOT pass `audioUrl` to the webhook (no lip-sync needed).

### 3. `fal-webhook/index.ts` — Skip lip-sync for B-roll

- Read `sceneType` from webhook URL params.
- If `sceneType === "broll"`, skip the lip-sync step entirely — store raw video and continue pipeline.
- A-roll scenes continue with lip-sync as before.

### 4. `generate-video-scripts/index.ts` — Updated script structure

- Instruct the AI to write narration in 3 clear segments: hook (A-roll), product demo (B-roll), and CTA (A-roll).
- Add a `segments` array to the tool schema: `[{ type: "aroll"|"broll", text: "..." }]` so the split is AI-guided rather than heuristic.

### 5. B-roll start frame generation

- Add a new function `generateBrollStartFrame()` that generates a product-only image (close-up of hands using the product, no face needed).
- Different prompt from A-roll: focus on product interaction, not presenter face.

### 6. `merge-video-scenes/index.ts` — Audio overlay for B-roll

- B-roll scenes have no audio baked in. The merge step must overlay the voiceover audio onto the B-roll segment.
- Since current merge is simple binary concatenation (which doesn't handle audio overlay), we need to either:
  - **Option A**: Pass audio to Wan for B-roll too (it plays in background, no lip-sync) — simplest approach.
  - **Option B**: Use the existing merge function but rely on Wan's audio passthrough.
- **Chosen approach**: Pass `audioUrl` to Wan for B-roll scenes too but skip lip-sync. Wan ignores audio, but the webhook will apply audio overlay using a simple audio-mix approach or just concatenate audio-bearing A-roll with silent B-roll and overlay the full voiceover at merge time.

**Revised approach**: Generate a single full voiceover, upload it. For A-roll scenes, use per-segment audio for lip-sync. For B-roll, embed the segment audio directly into the video via the Wan pipeline (audio plays in background). This way each scene has its own audio track, and simple concatenation at merge time works.

### 7. Preview — Show only final merged video

**`ProjectPreview.tsx`**:
- For video ads: only show the `VideoAdPlayer` when `serverMergedVideoUrl` is available.
- While generating/merging, show a loading state with progress.
- Remove per-scene playback logic — user only sees the final combined video.

**`VideoAdPlayer.tsx`**:
- Simplify: remove multi-scene sequential playback code.
- Only play from `mergedVideoUrl` or single scene URL.
- Keep download, fullscreen, progress bar, play/pause controls.

### 8. Realtime status updates

- Subscribe to project changes via Supabase Realtime to show generation progress (e.g., "Generating voiceover...", "Rendering scene 1/3...", "Merging...").

## Files Changed

| File | Change |
|------|--------|
| `supabase/functions/generate-video-ad/index.ts` | Single voiceover, 3-scene A-B-A split, B-roll prompts, audio segment splitting |
| `supabase/functions/generate-video-scripts/index.ts` | AI returns 3 segments (A/B/A) in tool schema |
| `supabase/functions/generate-veo-video/index.ts` | Accept `sceneType`, adjust prompts for B-roll |
| `supabase/functions/fal-webhook/index.ts` | Skip lip-sync for B-roll scenes |
| `supabase/functions/merge-video-scenes/index.ts` | No changes needed if each scene has its own audio |
| `src/pages/ProjectPreview.tsx` | Show only merged video, add generation progress UI |
| `src/components/VideoAdPlayer.tsx` | Simplify to single-video player (merged only) |
| `src/hooks/useMergedVideo.ts` | Can be removed (no client-side merging needed) |
| `src/lib/video-merge.ts` | Can be removed (no client-side FFmpeg merging) |

