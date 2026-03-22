

## Plan: Eliminate English Leakage + Fix Arabic Text Quality

### Root Cause Analysis

The `stripLeakySceneLabels` function (line 1480) catches only ~15 specific phrases. But the block prompts contain **dozens** of English structural phrases that survive the strip and leak into images:

**Still present after stripping:**
- Section headers: `THE HEADLINE`, `THE HERO PRODUCT`, `STATS STRIP`, `PRICE & VALUE`, `TAGLINE & TRUST`, `QUICK USAGE GUIDE`, `THE PRICE SHOWDOWN`, `THE MEGA CTA`, `MEGA CTA`, `BEFORE/AFTER`
- Design instructions: `FLOATING BADGES`, `MACRO DETAIL INSETS`, `3D EMOJI-STYLE ICONS`, `MINI INFO STRIP`, `LIFESTYLE MICRO-SHOTS`, `BADGE CLUSTERS`, `PROGRESS BARS`, `COMPARISON MICRO-GRAPHICS`
- Inspirational phrases: `"Think: Apple product launch × Nike campaign × luxury perfume ad"`
- The `▸` line replacement (line 1483) strips full header lines, but many English phrases appear inside bullet text, not as headers

For Arabic text: the Combined QA pass uses `gemini-2.5-flash` which sometimes fails to catch all errors. The text prompt produces decent copy but the QA doesn't always fix remaining issues.

### Changes — Single File: `supabase/functions/generate-landing-images/index.ts`

**Fix 1: Nuclear-level English stripping**

Completely rewrite `stripLeakySceneLabels` to:
- Strip ALL CAPS English phrases (2+ words) anywhere in prompts — these are always structural, never user copy
- Strip known design vocabulary: `GLASSMORPHISM`, `BOKEH`, `GOD-RAYS`, `MACRO DETAIL`, `FLOATING BADGES`, etc.
- Strip inspirational references: `"Think:..."` lines, brand name comparisons (`Apple`, `Nike`, `Wieden+Kennedy`)
- Strip ALL remaining `▸` markers and any text after them on the same line
- For Arabic LPs specifically: add a final pass that removes ANY line containing 3+ consecutive English words (excluding the Typography section which contains the actual text to render)

**Fix 2: Strengthen Arabic QA**

- Upgrade the Combined QA model from `gemini-2.5-flash` to `gemini-2.5-pro` **only for Arabic/RTL** languages (keep flash for non-RTL to maintain speed)
- Add explicit QA instruction: "Read every Arabic string aloud — if it sounds unnatural, forced, or contains grammar errors, rewrite it completely in natural ${language}"
- Add a final Arabic integrity check: iterate over all `tc` values and if any value contains Latin characters (except numbers/currency), replace it with empty string

**Fix 3: Programmatic Arabic sanitization**

After the QA pass, add a code-level sanitizer for RTL languages:
```typescript
if (isRTL) {
  // Walk all tc string values and remove any containing English words
  const hasEnglish = (s: string) => /[a-zA-Z]{3,}/.test(s.replace(/[A-Z]{1,3}\b/g, '')); // allow currency codes
  // For each value, if it has English words mixed in, strip them or clear the field
}
```

### Implementation Summary
- Lines ~1480-1490: Rewrite `stripLeakySceneLabels` with comprehensive English phrase removal
- Lines ~650-656: Upgrade QA model to `gemini-2.5-pro` for Arabic, add stronger Arabic validation instructions
- Lines ~686-690: Add post-QA programmatic sanitizer that removes Latin characters from Arabic text fields
- Lines ~815-826: Expand the ANTI-LABEL LEAKAGE banned list in vStitch to cover all discovered phrases

