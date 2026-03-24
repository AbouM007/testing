

# OVI Pipeline — Continuous Voiceover Across All Scenes

## The Issue You Raised

The previous plan used `<AUDCAP>` (ambient sound) for B-roll, which would make the voiceover **stop** during the product demo scene. You want the narrator's voice to continue seamlessly across all 3 scenes.

## Solution

Use `<S>narration text<E>` speech tags for **ALL scenes** — including B-roll. OVI will generate a speaking voice on every clip. The difference is:

- **A-roll**: Presenter's lips move in sync with the speech (image-to-video with face)
- **B-roll**: Voice narrates as a voiceover while product footage plays (text-to-video, no face, voice still speaks)

This gives a continuous narration flow across the full 15 seconds.

```text
Scene 0 (A-roll)       Scene 1 (B-roll)       Scene 2 (A-roll)
┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐
│ Presenter talks │   │ Product close-up │   │ Presenter talks │
│ with lip-sync   │   │ + voice narrates │   │ with lip-sync   │
│ <S>hook text<E> │   │ <S>demo text<E>  │   │ <S>CTA text<E>  │
└─────────────────┘   └─────────────────┘   └─────────────────┘
     Voice ──────────────────────────────────────────▶
```

## Risk: Voice Consistency

Since OVI generates speech independently per clip, the **voice may sound different** across 3 clips. There is no `voice_id` parameter. This is OVI's main limitation — we should test and evaluate quality.

## Changes

### 1. `generate-video-ad/index.ts`
- **Remove voiceover generation** (ElevenLabs/Darijat) for non-Arabic languages — OVI handles speech natively
- **Pass narration text** for each segment to `generate-veo-video` (new `narrationText` field)
- **Arabic fallback**: Keep current Wan 2.5 + lip-sync pipeline for Arabic dialects
- Remove `splitAudioByTextRatios` and audio upload logic for OVI path
- Add `pipelineModel: "ovi"` or `"wan"` to pipeline config

### 2. `generate-veo-video/index.ts`
- Add OVI models: `fal-ai/ovi/image-to-video` (A-roll) and `fal-ai/ovi` (B-roll)
- **All scenes**: Embed `<S>narration text<E>` in prompt for continuous speech
- A-roll: Use image-to-video with presenter start frame + speech
- B-roll: Use text-to-video with product prompt + speech (voice narrates over product footage)
- Remove `duration` param (OVI = fixed ~5s clips)
- Set resolution based on aspect ratio (e.g. `512x992` for 9:16)
- Add `pipelineModel` param to decide OVI vs Wan
- Arabic projects → use Wan 2.5 as before

### 3. `fal-webhook/index.ts`
- When `pipelineModel === "ovi"`: skip lip-sync for ALL scenes (OVI bakes audio in)
- Store video directly after Wan stage, fire next scene
- Add `pipelineModel` to webhook URL params

### No changes needed
- `merge-video-scenes` — still concatenates scene videos
- `generate-video-scripts` — already returns 3 segments
- `VideoAdPlayer.tsx` — sequential playback works as-is

## Cost Comparison (15s, 3 scenes)

| Item | Current (Wan) | OVI |
|------|-------------|-----|
| Video generation (x3) | ~$0.75 | $0.60 |
| Lip-sync (x2 A-roll) | ~$0.20 | $0 |
| Voiceover (ElevenLabs) | ~$0.05 | $0 |
| Start frames (x3) | ~$0.10 | ~$0.10 |
| **Total** | **~$1.10** | **~$0.70** |

## Technical Details

**OVI API payload (A-roll)**:
```json
{
  "prompt": "9:16 vertical UGC video. <S>Your skin deserves the best care...<E> Real woman talking to camera...",
  "image_url": "https://...",
  "resolution": "512x992"
}
```

**OVI API payload (B-roll)**:
```json
{
  "prompt": "9:16 vertical product demo. <S>This serum penetrates deep into your skin...<E> Close-up of hands applying serum...",
  "resolution": "512x992"
}
```

