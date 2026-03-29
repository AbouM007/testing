

## Speed Up HeyGen Video by 1.1x

### Two Approaches

**Option A — Playback Speed (instant, no processing)**
Set `video.playbackRate = 1.1` in `VideoAdPlayer.tsx`. The video plays 10% faster with no re-encoding. Zero wait time. However, the downloaded file remains at original speed.

**Option B — Server-side Re-encode (30–60s extra processing)**
After downloading the HeyGen video in the webhook, use ffmpeg to re-encode at 1.1x speed before storing. The stored and downloaded file is permanently sped up. This adds ~30–60 seconds of processing in the webhook (for a 15–30s video). Edge function memory could be tight for large files.

### Recommended: Hybrid (A + B)

1. **Immediate playback fix** — Set `playbackRate = 1.1` in `VideoAdPlayer.tsx` so users see sped-up video instantly.
2. **Background re-encode** — In `heygen-webhook/index.ts`, after downloading the video, call a new edge function `speedup-video` that:
   - Downloads the original video
   - Uses ffmpeg (via a lightweight Deno ffmpeg wrapper or an external API) to apply `-filter:v "setpts=0.909*PTS" -filter:a "atempo=1.1"` 
   - Uploads the sped-up version back to storage
   - Updates the project's `generated_images[0].videoUrl`

Actually, running ffmpeg in a Deno edge function is unreliable due to binary constraints. The cleanest approach is **Option A only** — playback speed — which is instant and covers both preview and fullscreen. For downloads, we can also use the client-side ffmpeg.wasm (already in the project) to re-encode before downloading.

### Final Plan

1. **`src/components/VideoAdPlayer.tsx`** — After the video element loads, set `videoRef.current.playbackRate = 1.1`. Apply this in the `onLoadedMetadata` or `onCanPlay` handler.

2. **Download with speed** — When downloading, use the existing client-side `ffmpeg.wasm` to apply 1.1x speedup before saving the blob. This adds ~10–20 seconds to the download process but gives the user a permanently sped-up file.

### Files to Edit
- `src/components/VideoAdPlayer.tsx` — add `playbackRate = 1.1` on video load + speedup on download

