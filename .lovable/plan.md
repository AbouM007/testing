

# Fix Voice/Text Cutoffs in Video Ads

## Problem
Narration gets cut off mid-word/mid-sentence at scene boundaries because:
1. **Word budgets are too generous** — scripts often exceed what Veo can speak in the allotted time per scene
2. **Narration splits at arbitrary word positions** — the `distributeNarration` function divides by word count proportionally, cutting mid-sentence between scenes
3. **AI-generated scripts ignore word limits** — despite prompts saying "maximum 22 words", the AI often generates 30+

## Changes

### 1. Reduce word budgets by ~25% (`generate-video-ad/index.ts`)
- `estimateWordBudget`: Lower caps from 22/42/85 (Arabic) and 25/48/95 (other) to **18/32/65** and **20/38/75** respectively
- This ensures scripts are short enough that Veo finishes speaking naturally within each scene

### 2. Split narration at sentence boundaries (`generate-video-ad/index.ts`)
- Rewrite `distributeNarration` to split on sentence-ending punctuation (`.`, `!`, `?`, `،`, `؟`) first, then assign whole sentences to scenes proportionally
- If a sentence is too long for one scene, split at commas/clause breaks — never mid-word
- This prevents voice cutting mid-thought between scenes

### 3. Tighten script generation word limits (`generate-video-scripts/index.ts`)
- Lower `getDurationGuidance` limits to match the new budgets
- Add explicit "COUNT: Your script must have FEWER than N words" instruction
- For 15s videos: cap at 18 words (Arabic) / 20 words (other)

### 4. Add post-generation word count enforcement (`generate-video-ad/index.ts`)
- After trimming narration to budget, also trim each scene's narration segment to end at the last complete sentence that fits
- If the last segment doesn't end with punctuation, append the CTA ending from the original script

## Files Modified
- `supabase/functions/generate-video-ad/index.ts` — lower budgets, sentence-boundary splitting
- `supabase/functions/generate-video-scripts/index.ts` — tighter word limits in prompts

