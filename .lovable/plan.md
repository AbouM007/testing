

# Fix Moroccan Darija Voiceover Quality (Current Provider)

## Root Cause Analysis

The core problem is **two-fold**:

1. **Voice selection**: The current voice IDs (`PmGnwGtnBs40iau7JfoF`, `OfGMGmhShO8iL9jCkXy8`) mapped to "Moroccan Darija" may not actually be native Darija speakers. ElevenLabs' `eleven_multilingual_v2` model reads Arabic script but defaults to MSA (Modern Standard Arabic) pronunciation patterns regardless of the text being written in Darija.

2. **Script preprocessing**: Even when the AI writes authentic Darija vocabulary, ElevenLabs pronounces it as formal Arabic because the TTS engine does not understand dialectal spelling conventions.

## Solution: 3-Layer Pronunciation Fix

### Layer 1 — Verified Voice Selection
- Search the ElevenLabs Voice Library API for voices tagged with Arabic/Moroccan labels and test them
- Update `DIALECT_VOICES["Moroccan Darija"]` with verified native-sounding voice IDs
- Add a comment with the voice names for future reference

### Layer 2 — Phonetic Normalization for TTS
Add a `normalizeDarijaForTTS()` function in `generate-video-ad/index.ts` that transforms common Darija patterns into forms ElevenLabs reads more naturally:

- Replace Darija-specific articles: `لمنتوج` → `المنتوج` (ElevenLabs handles standard `ال` better)
- Expand common Darija contractions: `ماغاديش` → `ما غادي ش`
- Insert zero-width spaces or periods between tightly joined words to force natural pauses
- Remove ambiguous ligatures that TTS misreads
- Add soft pronunciation hints via strategic comma placement

### Layer 3 — Script Generation Improvements
Update `generate-video-scripts/index.ts` prompts:

- Instruct the AI to write Darija in a **TTS-friendly phonetic style** — avoiding unusual letter combinations that confuse the model
- Add explicit examples of words ElevenLabs mispronounces and their corrected spellings
- Reduce sentence length further for Darija (max 6 words) to give TTS more breathing room
- Add a post-processing validation step that checks for known mispronunciation triggers

### Layer 4 — Voice Settings Tuning for Darija
Adjust `voice_settings` specifically when dialect is Moroccan Darija:

- **Lower stability** (0.20 → from 0.30): allows more natural, expressive dialectal speech
- **Higher similarity_boost** (0.90 → from 0.80): keeps the voice consistent
- **Lower style** (0.35 → from 0.55): reduces the model's tendency to "perform" and makes it more conversational
- **Speed 1.10** instead of 1.15: Darija is naturally spoken slightly slower than other Arabic dialects

### Layer 5 — Request Stitching for Multi-Scene Videos
Use ElevenLabs' `previous_text` and `next_text` parameters when generating per-scene voiceovers, so prosody flows naturally across scene boundaries instead of each scene starting "cold."

## Files Changed

| File | Change |
|------|--------|
| `supabase/functions/generate-video-ad/index.ts` | Add `normalizeDarijaForTTS()`, update voice IDs, adjust voice_settings per dialect, add request stitching with `previous_text`/`next_text` |
| `supabase/functions/generate-video-scripts/index.ts` | Update Darija prompt examples with TTS-friendly spellings, reduce max sentence length for Darija, add mispronunciation avoidance rules |

## No Frontend Changes
All fixes are backend-only. The user experience stays identical — just better-sounding voiceovers.

