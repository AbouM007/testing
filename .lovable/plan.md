

## Plan: Fix English Leakage in Arabic/Darija LPs + Remove Word Limits

### Root Cause Analysis

The English text leaking into Arabic LP images comes from **two sources that survive all current filters**:

1. **Typography labels**: Lines like `- Headline: "Arabic text"`, `- Feature 1 detail: "Arabic text"` — the `stripLeakySceneLabels` regex on line 1718 tries to strip the English label before the colon but doesn't catch all patterns (multi-word labels like "Feature 1 detail", "Original price (strikethrough)", "Usage guide title", etc.)

2. **Structural English in the prompt body**: Phrases like `"BLOCK 1 of 3"`, `"SCENE COMPOSITION"`, section headers (`▸ HERO`, `▸ FEATURES`), and composition instructions that contain English words the model sometimes renders. The `stripLeakySceneLabels` removes `▸` lines but many English instruction sentences remain (e.g., "THREE STEPS vertically arranged", "Connected by gradient flow line").

3. **`stripRtlEnglishScaffold`** (line 1724) only removes lines that are ALL-CAPS headers — it keeps any line with mixed case or quoted content, so English instruction sentences pass through.

The word-limit constraints (lines 438-448 in text prompt, lines 850-876 in sanitization) artificially truncate Arabic text.

### Changes (all in `supabase/functions/generate-landing-images/index.ts`)

#### 1. Remove all Arabic word-count limits
- **Text generation prompt** (lines 438-448): Remove the "2-4 words maximum", "2-5 words max", "billboard: ultra-short" rules. Let the AI write natural, well-formed Arabic of any reasonable length.
- **QA prompt** (lines 688-691): Remove "No field should exceed 4 words" and "Prefer 2-word phrases over 4-word" instructions. Keep the instruction to simplify/use common words but remove hard word caps.
- **Programmatic sanitization** (lines 850-876): Remove the `wordLimits` map and `truncateToWordLimit` function entirely. Keep the English-stripping logic.

#### 2. Rewrite Typography sections to be label-free for RTL
For RTL prompts, transform the Typography section format from:
```
- Headline: "Arabic text"
- Feature 1: "Arabic text"  
- Feature 1 detail: "Arabic text"
```
To a pure quoted-strings-only format with no English labels:
```
"Arabic text"
"Arabic text"
"Arabic text"
```

This is done by adding a new `stripTypographyLabels` function applied after all other filters for RTL. It will:
- Match any line with pattern `- SomeEnglishLabel: "value"` or `- SomeEnglishLabel (parenthetical): "value"`
- Replace with just `- "value"`
- This is more aggressive than the current regex on line 1718 which misses many patterns

#### 3. Aggressively strip English instruction sentences for RTL
Enhance `stripRtlEnglishScaffold` to remove not just ALL-CAPS headers but any line that:
- Contains 5+ consecutive English words (unless the line also contains a quoted string with Arabic)
- Is a pure instruction sentence (starts with a capital letter, no Arabic characters, no quoted string)
- Contains known English instruction patterns like "arranged", "floating", "connected", "rendered", "showing"

This removes English composition instructions from the RTL prompt while preserving the Arabic content strings.

#### 4. Keep the typoHeader for RTL even more explicit
Update the RTL `typoHeader` to say:
"The following quoted strings are the ONLY text to render. Everything outside quotes is an invisible instruction. If you see English words outside quotes, they are NOT text — ignore them completely."

### Files to update
- `supabase/functions/generate-landing-images/index.ts`

### Expected result
- Arabic/Darija LPs have natural-length Arabic text without artificial truncation
- No English labels (Headline, Feature, Before label, etc.) leak into rendered images
- English instruction sentences stripped from RTL prompts so the model only sees Arabic quoted strings + minimal structural context
- No cost or speed impact (only prompt filtering changes)

