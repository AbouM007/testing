

# Fix 4 Video Generation Issues (Wan/Arabic Pipeline)

Your test used the **Wan 2.5 pipeline** (Arabic/Darija). All 4 issues stem from this pipeline. Here's the diagnosis and fix for each.

## Issues & Fixes

### 1. Cost Too High (~$2+ instead of ~$0.60)

The $0.60 estimate was for OVI (non-Arabic). Your test used **Wan 2.5 preview** which charges ~$0.25/sec of video. A 15s video (3 scenes × 5s) = $3.75 in video alone, plus lip-sync costs.

**Fix**: Switch from `fal-ai/wan-25-preview` (expensive preview model) to `fal-ai/wan/v2.1/image-to-video` and `fal-ai/wan/v2.1` (stable, cheaper models at ~$0.03-0.05/sec). This should bring Arabic pipeline cost down to ~$0.50-0.80 total.

**File**: `generate-veo-video/index.ts` — update model constants.

### 2. B-roll Has Music Instead of Continuous Voiceover

Wan generates B-roll as text-to-video which produces its own ambient audio/music. The voiceover segment exists but is **never overlaid** onto the B-roll video — B-roll skips lip-sync and the raw Wan audio plays instead.

**Fix**: For B-roll scenes in the Wan pipeline, mute the Wan-generated audio and overlay the voiceover segment. Since edge functions don't have ffmpeg, we'll use the fal.ai lip-sync model (`sync-lipsync/v2`) even for B-roll — it accepts video + audio and outputs the video with the audio track replaced. This effectively becomes an "audio replacement" step rather than lip-sync.

**File**: `fal-webhook/index.ts` — when a Wan B-roll scene arrives with an `audioUrl`, submit it to lip-sync (audio overlay) instead of skipping. Pass the B-roll voiceover segment URL through the webhook params.

**File**: `fal-webhook/index.ts` (`fireNextScene`) — pass `audioUrl` for B-roll scenes too (currently only passed for A-roll in the Wan pipeline).

### 3. UGC Person Too Close to Camera

The A-roll prompt says "medium close-up" which is a tight framing. 

**Fix**: Change prompt from "medium close-up" to "medium shot, waist-up framing" to give more distance. Also add "camera positioned at arm's length distance" to the prompt.

**File**: `generate-video-ad/index.ts` — update `buildArollPrompt()` function (line ~427) and the start frame generation prompts (line ~473).

### 4. Lip-Sync Not Working Properly

The lip-sync model receives the stored video URL + audio URL. Two potential issues:
- The audio segments are split by byte ratio (`splitAudioByTextRatios`), which doesn't respect MP3 frame boundaries — resulting in corrupted audio segments that lip-sync can't process properly.
- The stored video URL may not be immediately accessible when lip-sync is submitted (storage propagation delay).

**Fix**: 
- Add a small delay (2s) before submitting lip-sync job to ensure the stored video is accessible.
- Improve audio splitting to align to MP3 frame boundaries (frames start with 0xFF 0xFB/0xF3/0xF2 sync bytes).

**Files**: `fal-webhook/index.ts` (add delay before lip-sync submit), `generate-video-ad/index.ts` (improve `splitAudioByTextRatios`).

## Summary of File Changes

| File | Changes |
|------|---------|
| `generate-veo-video/index.ts` | Switch Wan models from preview to stable (cheaper) |
| `generate-video-ad/index.ts` | Fix camera distance in A-roll prompts, improve MP3 audio splitting |
| `fal-webhook/index.ts` | Overlay voiceover on B-roll via lip-sync model, add delay for lip-sync reliability, pass audioUrl for B-roll in `fireNextScene` |

## Cost After Fix (Arabic 15s, 3 scenes)

| Item | Before | After |
|------|--------|-------|
| Video gen (3 scenes) | ~$3.75 | ~$0.50 |
| Lip-sync (3 scenes now) | ~$0.20 | ~$0.30 |
| Start frames | ~$0.10 | ~$0.10 |
| Voiceover (Darijat) | ~$0.05 | ~$0.05 |
| **Total** | **~$4.10** | **~$0.95** |

