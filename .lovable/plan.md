

## Plan: Fix English Leakage in Arabic/Darija LPs + Remove Word Limits — IMPLEMENTED

### Changes made in `supabase/functions/generate-landing-images/index.ts`:

1. **Removed all Arabic word-count limits** — text gen prompt, QA prompt, and programmatic sanitization no longer truncate Arabic text
2. **Added `stripTypographyLabels`** — strips English labels from `- Label: "Arabic text"` → `- "Arabic text"` 
3. **Rewrote `stripRtlEnglishScaffold`** — now removes English instruction sentences, lines with 4+ English words, and lines starting with capitals that have no Arabic
4. **Updated RTL typoHeader** — explicitly tells model that only quoted strings are text to render, everything else is invisible instruction
5. **Removed `wordLimits` map and `truncateToWordLimit`** — no more artificial Arabic text truncation
