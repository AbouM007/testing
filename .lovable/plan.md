

# Switch Video Generation from Veo 3.1 to Kling 3.0 via fal.ai

## Overview

Replace the Veo 3.1 (Vertex AI) video generation backend with Kling 3.0 Pro via fal.ai's queue API. This cuts costs by ~50%, removes the 50/day quota limit, and uses a simpler REST-based queue pattern.

## Prerequisites

- **FAL_KEY secret**: You will need to create a fal.ai account, get an API key, and add it as a secret. The fal.ai API is pay-per-use with no hard daily caps.

## Changes

### 1. Add FAL_KEY secret
- Use the secrets tool to request a `FAL_KEY` from you (obtained from https://fal.ai/dashboard/keys)

### 2. Rewrite `generate-veo-video/index.ts` → Kling 3.0 via fal.ai

Replace all Veo-specific logic with fal.ai queue-based calls:

- **Model**: `fal-ai/kling-video/v3/pro/image-to-video` (with image) or `fal-ai/kling-video/v3/pro/text-to-video` (text-only)
- **API pattern**: Submit to `https://queue.fal.run/{model}`, poll `status_url` until completed, fetch result from `response_url`
- **Duration**: Kling supports 5s and 10s clips (map current 4/6/8s → 5s or 10s)
- **Aspect ratio**: Kling supports `16:9`, `9:16`, `1:1` — same as current usage
- **Image input**: Pass `image_url` directly (Kling accepts URLs, no base64 conversion needed)
- **Audio**: Kling 3.0 supports native audio generation like Veo 3.1

Key function replacements:
- `startVideoGeneration()` → POST to `queue.fal.run` with prompt, image_url, duration, aspect_ratio
- `pollOperation()` → Poll the `status_url` until status is `COMPLETED`
- `downloadAndStoreVideo()` → Download from result `video.url`, upload to storage (same as now)
- Remove `imageUrlToBase64()` — Kling takes URLs directly
- Remove `VeoError` class → simpler error handling
- Keep all pipeline chaining logic (finalizeProject, scene sequencing) unchanged

### 3. Update `generate-video-ad/index.ts` orchestrator

- Update `veoFunctionUrl` variable name → `klingFunctionUrl` (still points to same edge function path)
- Update `durationSeconds: 8` → `durationSeconds: 10` (Kling's max clip length)
- Update aspect ratio map if needed (Kling supports same ratios)
- Update cost logging model name from `google/veo-3.1` → `kling/v3-pro`

### 4. No frontend changes needed
The frontend only interacts with `generate-video-ad` (the orchestrator). The Kling swap is entirely backend.

## Technical Details

**fal.ai REST queue pattern** (no SDK needed in Deno):
```
POST https://queue.fal.run/fal-ai/kling-video/v3/pro/image-to-video
Headers: Authorization: Key ${FAL_KEY}, Content-Type: application/json
Body: { prompt, image_url, duration, aspect_ratio }
Response: { request_id, status_url, response_url }

GET ${status_url}
Response: { status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED" }

GET ${response_url}  (when COMPLETED)
Response: { video: { url: "https://..." } }
```

**Duration mapping**: `4s → 5s`, `6s → 5s`, `8s → 10s`

**Safety filters**: Kling has its own content moderation; retry logic with safe prompts is preserved.

