

# ElevenLabs Voice-Over for Arabic Dialects + HeyGen Lip Sync

## Summary
For Arabic-language countries, generate the voice-over externally via **ElevenLabs TTS** (which has authentic Arabic dialect voices), then pass that audio to HeyGen so it lip-syncs the avatar to our pre-generated audio. Non-Arabic languages continue using HeyGen Video Agent as-is.

## Why This Works
- HeyGen Video Agent picks voices autonomously — we cannot control dialect quality
- ElevenLabs `eleven_multilingual_v2` model supports Arabic with natural delivery
- HeyGen's **Video Translate / Lip Sync API** (`POST /v2/video_translate/target_language_lip_sync`) can take an uploaded audio file and lip-sync an existing video to it
- Alternative: HeyGen's **Studio API** (`POST /v2/video/generate`) accepts `voice.type: "audio"` with an `audio_url` to drive avatar lip-sync directly

## Architecture Change

The pipeline becomes **4 steps for Arabic, 3 steps for non-Arabic**:

```text
Arabic flow:
  timeline → first_frame → elevenlabs_voice → heygen (with audio)

Non-Arabic flow (unchanged):
  timeline → first_frame → heygen (Video Agent, autonomous voice)
```

## Changes

### File: `supabase/functions/generate-hg-video-ad/index.ts`

**1. Add `isArabicDialect()` helper**
- Check if the resolved dialect/language contains "Arabic" or "Darija"
- Returns boolean — used to branch the pipeline

**2. Add `generateElevenLabsVoice()` function**
- Calls ElevenLabs TTS API: `POST /v1/text-to-speech/{voice_id}?output_format=mp3_44100_128`
- Uses `eleven_multilingual_v2` model for multilingual support
- Voice settings: `stability: 0.4, similarity_boost: 0.75, style: 0.5, speed: 1.0` (conversational)
- Picks a voice_id based on gender (ElevenLabs has Arabic-capable voices: Sarah for female, George for male — or we can use their Arabic-specific voices)
- Returns the audio as an ArrayBuffer

**3. Add `uploadAudioToSupabase()` function**
- Uploads the MP3 audio to Supabase storage bucket (`video-assets`)
- Returns a public URL for the audio file
- This URL is then passed to HeyGen

**4. Add new pipeline step: `elevenlabs_voice` (between first_frame and heygen)**
- Only runs when `isArabicDialect()` is true
- Generates voice audio from the narration script via ElevenLabs
- Uploads to Supabase storage
- Stores `voiceAudioUrl` in `hg_pipeline`
- Chains to `heygen` step

**5. Modify step chaining in `first_frame` step**
- Currently: always fires `heygen` next
- New: if Arabic → fire `elevenlabs_voice`; else → fire `heygen`

**6. Modify `heygen` step to use custom audio when available**
- Check if `hg_pipeline.voiceAudioUrl` exists
- If yes: upload the audio to HeyGen as an asset, and add explicit instruction in the prompt: "Use the uploaded audio file as the voice-over. The avatar MUST lip-sync to this audio exactly. Do NOT generate a separate voice — use the provided audio track."
- The audio file is included in the `files` array as an additional asset
- Add to prompt: "AUDIO OVERRIDE: An audio file has been uploaded. The presenter MUST lip-sync to this audio. Do NOT use any other voice."

**7. Add ElevenLabs voice-id mapping for Arabic dialects**
```typescript
const ARABIC_VOICE_MAP: Record<string, { female: string; male: string }> = {
  "Moroccan Darija": { female: "EXAVITQu4vr4xnSDxMaL", male: "JBFqnCBsd6RMkjVDRZzb" },
  "Egyptian Arabic": { female: "EXAVITQu4vr4xnSDxMaL", male: "JBFqnCBsd6RMkjVDRZzb" },
  // ... same pattern for other Arabic dialects
};
```
(We'll use ElevenLabs' multilingual voices — Sarah/George — which handle Arabic well. The dialect quality comes from the text itself and the model.)

**8. Create storage bucket migration**
- Create `video-assets` bucket if it doesn't exist (public, for audio files)

### File: `supabase/functions/generate-hg-video-ad/index.ts` — Step state updates
- Add `elevenlabs_voice` to `claimStep` type union
- Add `completeStepState` for the new step
- Add cost tracking for ElevenLabs (~$0.003-0.01 per generation)

### Memory update
- Update `mem://features/ugc-video-flow-v2` with the new 4-step Arabic pipeline

## Risk & Fallback
- If ElevenLabs fails, fall back to HeyGen Video Agent (autonomous voice) — still works, just lower quality
- If HeyGen Video Agent ignores the uploaded audio, we may need to switch to HeyGen Studio API (`/v2/video/generate`) which has explicit `voice.type: "audio"` support — this would be a follow-up iteration
- ElevenLabs cost is minimal (~$0.003-0.01 per 15s clip)

## Files Modified
1. `supabase/functions/generate-hg-video-ad/index.ts` — New ElevenLabs step, conditional pipeline branching
2. Database migration — Create `video-assets` storage bucket
3. `mem://features/ugc-video-flow-v2` — Updated pipeline docs

