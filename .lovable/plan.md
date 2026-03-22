

## Plan: Enforce Exact Small Text Rendering in Generated Images

### Problem
Small texts — review quotes, subtitles, feature descriptions, step details, badge labels — are rendered with errors (misspellings, garbled characters, wrong words) because the image model approximates them rather than copying character-by-character. The current prompts say "copy CHARACTER-BY-CHARACTER" once in the font rules section, but this instruction gets diluted by the long prompt.

### Root Causes
1. **Review quotes still have "2-4 words max" for RTL** (line 488-493) — this was missed in the previous cleanup
2. **No explicit "exact match" enforcement per Typography line** — the prompt lists typography items but doesn't strongly enforce exact rendering for small text
3. **The model treats small text as "fill" rather than "critical content"** — needs explicit instruction that EVERY text element, no matter how small, must be an exact character-by-character copy

### Changes (all in `supabase/functions/generate-landing-images/index.ts`)

#### 1. Remove remaining "2-4 words max" from RTL review quotes (lines 488-493)
Change the socialProof quote fields from:
```
"quote1": "<ultra-short customer endorsement in ${language}, 2-4 words max, NOT a sentence>"
```
To:
```
"quote1": "<short natural customer endorsement in ${language}, clear and error-free>"
```
Same for quote2 and quote3.

#### 2. Add "EXACT TEXT MATCH" enforcement to the TEXT RENDERING section (around line 1039-1043)
Add a stronger instruction block:
```
EXACT TEXT MATCH (CRITICAL — EVERY TEXT ELEMENT):
- Every text string from Typography below must be copied EXACTLY — character by character, letter by letter.
- This includes SMALL texts: review quotes, subtitles, feature descriptions, step details, badge labels.
- Do NOT paraphrase, rearrange, abbreviate, or approximate ANY text. If the Typography says "منتج رائع بزاف", render EXACTLY "منتج رائع بزاف" — not a similar phrase.
- Small text is NOT filler — it is precise copy that must match exactly.
- If you cannot render a small text perfectly, show ONLY stars/icons instead — never show garbled or approximate text.
```

#### 3. Update the RTL review card instruction (line 1051 and 1233)
Change from "ONE ultra-short review chip (2-3 words from Typography)" to:
```
For reviews/testimonials: show ★★★★★ gold stars + customer first name + avatar + the EXACT review quote from Typography rendered cleanly. If the quote cannot render perfectly, show only stars + name + avatar — never garbled text.
```

#### 4. Add per-line exactness markers to Typography sections
For each block's Typography section, add a prefix reminder:
```
(Copy each line below EXACTLY as written — zero rephrasing, zero approximation):
```

### Files to update
- `supabase/functions/generate-landing-images/index.ts`

### Expected result
- Review quotes, subtitles, and small text elements match exactly what the text generation AI wrote
- No garbled/approximate small text — either perfect or replaced with visual elements
- Natural-length Arabic review quotes (no more "2-4 words" constraint)

