

## Plan: Switch Entire Video Pipeline to Kie.ai Sora2

### What Changes

Replace the current multi-scene A-B-A pipeline (fal.ai Wan/OVI + TTS + lip-sync + merge) with a single Kie.ai Sora2 text-to-video call that generates a complete 15s video with built-in voiceover from the script prompt. This eliminates TTS generation, lip-sync, scene splitting, audio merging, and client-side ffmpeg.

### Cost Impact

- **Before**: ~$0.75-$1.55 per video (3 scenes + TTS + lip-sync + start frames)
- **After**: ~$0.175 per video (single 15s Sora2 call)

### Architecture (Simplified)

```text
BEFORE: generate-video-ad → TTS → start frames → generate-veo-video (x3) → fal-webhook (x3+) → lip-sync → merge
AFTER:  generate-video-ad → generate-veo-video → kie-webhook → done
```

### Changes Required

#### 1. Add `KIE_API_KEY` secret
Request the Kie.ai API key from the user via the secrets tool.

#### 2. Rewrite `generate-video-ad/index.ts` (major simplification)
- Remove all TTS generation (ElevenLabs, Darijat)
- Remove scene splitting (A-B-A structure)
- Remove start frame generation
- Remove audio splitting logic
- Build a single comprehensive prompt that includes the full narration script, product details, presenter description, and visual direction
- Save a single-scene `generated_images` array and `pipeline` config
- Fire `generate-veo-video` with the single prompt

#### 3. Rewrite `generate-veo-video/index.ts` (switch to Kie.ai)
- Remove all fal.ai Wan/OVI logic
- POST to `https://api.kie.ai/api/v1/jobs/createTask` with:
  - `model`: `sora-2-text-to-video`
  - `input.prompt`: the full video prompt with narration embedded
  - `input.aspect_ratio`: `portrait` (for 9:16) or `landscape` (for 16:9)
  - `input.n_frames`: `"15"` (15 seconds)
  - `input.remove_watermark`: `true`
  - `callBackUrl`: URL to new `kie-webhook` edge function
- Auth: `Bearer ${KIE_API_KEY}`

#### 4. Create `kie-webhook/index.ts` (new edge function)
- Receives Kie.ai callback POST
- Checks `data.state` for `"success"` or `"fail"`
- On success: parses `data.resultJson` (JSON string) to extract `resultUrls[0]`
- Downloads video, stores in Supabase storage
- Updates `generated_images[0].videoUrl` and sets project `status: "ready"`
- On failure: refunds credits, sets `status: "failed"`, logs to `generation_failures`

#### 5. Update `supabase/config.toml`
- Add `[functions.kie-webhook]` with `verify_jwt = false`

#### 6. Simplify `VideoAdPlayer.tsx`
- Since there's only 1 scene now, remove multi-scene sequential playback logic
- Remove `useMergedVideo` hook dependency (no merging needed)
- Single video element with the one video URL
- Download button directly downloads the single video file

#### 7. Remove/simplify `fal-webhook/index.ts`
- Can be kept for backward compatibility with existing projects but no new calls will use it

#### 8. Update `generate-video-scripts/index.ts`
- Remove the segments/A-B-A structure from script generation
- Generate a single continuous narration script instead

### Technical Details

**Kie.ai Sora2 API:**
```text
POST https://api.kie.ai/api/v1/jobs/createTask
Authorization: Bearer <KIE_API_KEY>
{
  "model": "sora-2-text-to-video",
  "callBackUrl": "https://<supabase-url>/functions/v1/kie-webhook?projectId=X",
  "input": {
    "prompt": "<full video prompt with narration>",
    "aspect_ratio": "portrait",
    "n_frames": "15",
    "remove_watermark": true,
    "upload_method": "s3"
  }
}

Callback payload (POST to callBackUrl):
{
  "code": 200,
  "data": {
    "taskId": "...",
    "state": "success",
    "resultJson": "{\"resultUrls\":[\"https://...video.mp4\"]}"
  }
}
```

**Prompt strategy**: The single prompt will combine the presenter description, product details, visual direction, and the full narration script (which Sora2 will use to generate matching voiceover). All dialect/language handling from `generate-video-scripts` remains but feeds into the single prompt.

