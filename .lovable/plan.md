
## Plan: Fix English Leakage + Arabic Quality + Restore Review Texts

### What I found
The issue is mostly in `supabase/functions/generate-landing-images/index.ts`.

1. **Review texts are missing by design right now**
   - The Arabic QA pass explicitly says: `quote1/quote2/quote3: return empty strings`
   - The image prompt also says Arabic reviews should show **only stars + names + avatars** and **no quote text**
   - The current project data confirms this: `quote1`, `quote2`, `quote3` are empty

2. **English leakage is still possible**
   - The prompt still contains many English structural words inside scene instructions
   - The current cleanup is now minimal to preserve the 9:30 layout, which was correct to keep image structure
   - So leakage must be fixed by **better anti-render rules + smarter prompt cleanup**, not by stripping layout structure again

3. **Arabic text quality is still inconsistent**
   - Initial copy generation still uses `gemini-2.5-flash`
   - Arabic QA improves it later, but some awkward Darija still survives
   - The sanitizer only removes English contamination; it does **not** rewrite weak Arabic into better Arabic

### Implementation approach

#### 1) Keep the 9:30 layout logic intact
Do **not** go back to aggressive prompt stripping.
- Keep all `▸` structure lines
- Keep percentage-based layout directions
- Keep the current 9:30 visual composition system

#### 2) Restore Arabic review texts
Update the Arabic flow so reviews are visible again, but in a safe format:
- Stop forcing `quote1/quote2/quote3` to empty strings
- Generate **very short Arabic review chips** only
- Keep them to 2–4 words max so they render cleanly
- Update the review block prompt so Arabic review cards show:
  - stars
  - avatar
  - name
  - one short review line

This fixes the “reviews are not showing review texts” issue without making the cards text-heavy.

#### 3) Strengthen Arabic copy quality at the source
Improve Arabic before image generation:
- Use the stronger model for Arabic/Darija in the **initial text generation step**, not only QA
- Tighten Darija instructions to reject awkward MSA-like wording
- Add a stricter rewrite rule: if a phrase sounds unnatural, rewrite it completely in simpler Moroccan Darija
- Preserve compact wording so OCR/rendering stays reliable

#### 4) Add a smarter Arabic post-QA validator
Keep the current English sanitizer, but add one more pass for Arabic quality:
- Validate every visible Arabic field
- If a field is mixed-script or awkward, rewrite/replace it with a shorter safer Arabic phrase
- Prefer short high-confidence Arabic over ambitious longer copy

#### 5) Reduce English leakage without breaking layout
Adjust only the leakage controls, not the composition structure:
- Expand banned visible English scaffold phrases in the anti-leak section
- Add explicit rule that words like `SHIPPING`, `TRUST`, `PRICE SHOWDOWN`, `FEATURES GRID`, etc. are **invisible structure only**
- Add a targeted cleanup for obvious leaked scaffold labels when they appear as standalone renderable phrases
- Do **not** remove structural lines that define spacing and density

### Files to update
- `supabase/functions/generate-landing-images/index.ts`

### Expected result
- Arabic LPs keep the correct **9:30** block layout
- English scaffold words stop leaking into the rendered images
- Arabic text becomes shorter, cleaner, and more natural
- Review cards show actual short Arabic review text again instead of only names/stars
