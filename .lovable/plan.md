

# OVI Pipeline — Continuous Voiceover Across All Scenes

## Status: IMPLEMENTED ✅

## Architecture

- **Non-Arabic languages**: Use OVI (`fal-ai/ovi`) — native speech via `<S>...<E>` tags, no external voiceover or lip-sync
- **Arabic languages**: Fallback to Wan 2.5 + Darijat/ElevenLabs voiceover + lip-sync (unchanged)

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
| `generate-veo-video/index.ts` | Added OVI models, `<S>...<E>` speech tags, `pipelineModel` routing |
| `fal-webhook/index.ts` | Skip lip-sync for OVI pipeline, pass `pipelineModel` through chain |
| `generate-video-ad/index.ts` | Skip voiceover gen for non-Arabic, pass `narrationText` + `pipelineModel` |

## Cost (15s, 3 scenes)

| Pipeline | Cost |
|----------|------|
| OVI (non-Arabic) | ~$0.70 |
| Wan (Arabic) | ~$1.10 |
