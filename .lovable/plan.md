
Goal: fix the remaining English leakage in Arabic LPs, stop unreadable Arabic glyph-like text, and bring RTL generation cost back down without breaking the 9:30 block layout.

What I found
- The cost increase is real: `generate-landing-images/index.ts` now uses `google/gemini-2.5-pro` twice for RTL:
  - initial text generation
  - combined QA pass
  This explains the jump from about `$0.09` to about `$0.22`.
- English can still leak because some prompt sections still inject English scaffold text that is not being stripped, especially:
  - `SPECIAL OFFER`
  - `DELIVERY INFO`
  - `PRODUCT VARIANTS`
  - several quoted English examples inside the visual-density instructions
- The unreadable Arabic is partly a rendering problem, not just a language problem:
  - RTL still passes too many small text fields into Typography
  - the image model is being asked to render many tiny Arabic labels/details/cards at once
- Reviews now allow quote chips, but the RTL typography filter does not explicitly preserve `quote1/quote2/quote3`, so review text can still disappear before image generation.

Implementation plan
1. Tighten English anti-leakage without touching layout structure
- Keep all `▸` markers and percentage-based layout directions.
- Expand `stripLeakySceneLabels` to remove only leaked scaffold phrases that are still visible candidates, including offer/delivery/variants labels.
- Remove English example phrases from prompt text where possible, or rewrite them as non-renderable instructions.

2. Make RTL rendering stricter and safer
- Reduce RTL Typography to only high-confidence visible fields:
  - headline
  - price / original price / final price
  - CTA button text
  - a few short feature titles
  - review chips
  - stats numbers + very short labels
- Drop small RTL detail lines from image rendering and replace their visual role with icons, badges, counters, and product insets.

3. Fix review text visibility
- Explicitly keep `quote1`, `quote2`, `quote3` in the RTL keep-list.
- Keep review chips at 2–4 words max.
- Preserve names + stars + one short chip per card.

4. Improve Arabic quality with one strong pass instead of two expensive ones
- Change RTL initial text generation back to a cheaper draft model.
- Keep one stronger Arabic cleanup/rewrite pass as the final authority.
- Add a post-QA validator that clears or rewrites suspicious RTL fields if they contain Latin leakage or low-confidence broken text.

5. Reduce cost while preserving quality
- Main cost fix: stop using Pro for both draft and QA in RTL.
- Keep the image model and 9:30 composition unchanged.
- Optionally update the admin cost dialog label so `combined_qa` is shown more clearly, making the cost increase easier to understand.

Files to update
- `supabase/functions/generate-landing-images/index.ts`
- optionally `src/components/admin/CostBreakdownDialog.tsx` for clearer cost labeling

Expected result
- Arabic LPs keep the same 9:30 visual structure
- fewer or no leaked English scaffold words
- Arabic text is shorter, cleaner, and more readable
- review cards show short review text again
- RTL simple LP cost drops because Pro is no longer used twice per generation
