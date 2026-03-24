
# Kie.ai Sora2 Pipeline — Single Video Generation

## Status: IMPLEMENTED ✅

## Architecture

```text
generate-video-ad → generate-veo-video (Kie.ai Sora2) → kie-webhook → done
```

One single 15s video with built-in voiceover from prompt text. No TTS, no lip-sync, no scene splitting, no merging.

## Cost

~$0.175 per 15s video (vs ~$0.75-$1.55 before)

## Files Changed

| File | Change |
|------|--------|
| `generate-veo-video/index.ts` | Replaced fal.ai Wan/OVI with Kie.ai Sora2 API |
| `kie-webhook/index.ts` | New webhook to handle Kie.ai callbacks |
| `generate-video-ad/index.ts` | Removed TTS, scene splitting, start frames; single prompt |
| `generate-video-scripts/index.ts` | Removed A-B-A segments; single continuous narration |
| `VideoAdPlayer.tsx` | Single video playback, removed multi-scene/merge logic |
| `supabase/config.toml` | Added kie-webhook with verify_jwt=false |
