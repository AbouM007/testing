

# OVI Pipeline — Continuous Voiceover Across All Scenes

## Status: IMPLEMENTED ✅

## Architecture

- **Non-Arabic languages**: Use OVI (`fal-ai/ovi`) — native speech via `<S>...<E>` tags, no external voiceover or lip-sync
- **Arabic languages**: Fallback to Wan v2.1 + Darijat/ElevenLabs voiceover + lip-sync (unchanged)

```text
Scene 0 (A-roll)       Scene 1 (B-roll)       Scene 2 (A-roll)
┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐
│ Presenter talks │   │ Product close-up │   │ Presenter talks │
│ with lip-sync   │   │ + voice narrates │   │ with lip-sync   │
│ <S>hook text<E> │   │ <S>demo text<E>  │   │ <S>CTA text<E>  │
└─────────────────┘   └─────────────────┘   └─────────────────┘
     Voice ──────────────────────────────────────────▶
```

## Files Changed

| File | Change |
|------|--------|
| `generate-veo-video/index.ts` | Wan models switched from preview to stable v2.1 (cheaper), OVI models + `<S>...<E>` speech tags |
| `fal-webhook/index.ts` | B-roll audio overlay via lip-sync model, 2s delay for storage propagation, `pipelineModel` routing |
| `generate-video-ad/index.ts` | Camera framing: medium shot waist-up, MP3 frame-aligned audio splitting, pass audioUrl for all scenes |

## Cost (15s, 3 scenes)

| Pipeline | Cost |
|----------|------|
| OVI (non-Arabic) | ~$0.70 |
| Wan v2.1 (Arabic) | ~$0.95 |
