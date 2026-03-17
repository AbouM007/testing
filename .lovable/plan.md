

## Plan: Revise Image Generation Prompts for Better Quality

### Problems Identified
1. **Arabic/Darija text errors** — garbled letters, disconnected glyphs, mixed English tokens still leak through despite QA
2. **Non-Arabic fonts not specified** — only Arabic gets font guidance; French, Spanish, German, etc. get generic "Helvetica Neue" with no enforcement
3. **Too much text crammed into images** — the model struggles to render many text elements cleanly, especially in non-Latin scripts
4. **Images lack variety and feel templated** — every block uses the same "glass-morphism + dark gradient + particles" formula
5. **OCR QA only runs for RTL** — Latin-script languages get no text validation at all

### Changes (all in `supabase/functions/generate-landing-images/index.ts`)

#### 1. Universal Premium Font System
Replace the current typography rules (line ~598-608) with a language-aware font map covering all supported languages:
- **Arabic/Darija**: Noto Sans Arabic, Tajawal, Cairo (keep existing)
- **French/English/Spanish/German/Italian/Dutch/Turkish**: Montserrat, DM Sans, Plus Jakarta Sans
- **Japanese**: Noto Sans JP, Zen Maru Gothic
- **Korean**: Noto Sans KR, Pretendard
- **Portuguese**: Same as French/English group
- **Hindi**: Noto Sans Devanagari, Poppins

Each language gets explicit font instructions in the prompt, not just Arabic.

#### 2. Reduce Text Density — "Less Text, Bigger, Cleaner"
- Add a global rule to the `vStitch` design system: **"Render fewer text elements but make each one LARGE, BOLD, and PERFECTLY LEGIBLE. Quality over quantity."**
- For ALL languages (not just Arabic): if the model can't render text cleanly, omit it rather than rendering it badly
- Cap visible text elements per block: hero block max 5-6 text items, other blocks max 8-10
- Make CTA button text and price the only MANDATORY text; everything else is "render if clean"

#### 3. Diversify Visual Styles Per Block
- **Hero block**: Keep cinematic product photography (the strongest current style)
- **Features/Before-After block**: Switch to a cleaner, more editorial/magazine layout style — less dark moody, more Apple product page with white space and contrast
- **Social Proof block**: Warmer, lifestyle-oriented photography with natural lighting — less dark/neon
- **Shipping/Trust block**: Clean infographic style with clear iconography
- **CTA block**: Keep explosive/dramatic but add color variety beyond just dark+hex glow

Add a `visualStyle` directive per block type instead of using the same `vStitch` for everything.

#### 4. Stronger Text Error Prevention
- Add to `vStitch`: **"NEVER render placeholder text, lorem ipsum, or prompt instruction fragments. If you see 'Typography', 'ZONE', 'AREA' in your output, you have FAILED."**
- Add: **"Every rendered word must be a real word in ${language}. Run a mental spell-check before finalizing."**
- For non-Arabic scripts: add a simpler text validation rule requiring proper character rendering

#### 5. Extend OCR QA to All Languages
- Currently `validateArabicImageText` only runs for RTL. Extend it to run for ALL languages with a simplified check:
  - Verify no English leaks in non-English LPs
  - Verify no garbled/placeholder text
  - Keep the retry mechanism (1 retry on QA fail)

#### 6. Improve Copywriting Prompt
- Hero headline: enforce "emotional benefit, not product description" more strongly
- Add more product-specific creativity: the copy prompt should generate unique selling angles, not generic marketing phrases
- For Darija specifically: add example phrases to guide the model toward authentic colloquial tone

#### 7. Edit Function Font Enforcement
In `edit-landing-image/index.ts`, add the same language-aware font instructions so edits maintain typography quality.

### Files Modified
- `supabase/functions/generate-landing-images/index.ts` — all prompt changes, QA extension, font system
- `supabase/functions/edit-landing-image/index.ts` — add font enforcement to edit prompts

### Risk Assessment
- Changes only affect NEW generations (existing LPs untouched)
- Auto-deployed edge functions — will take effect immediately for new projects
- No database changes needed
- Cost impact: minimal (QA for non-RTL adds ~1 extra flash call per block on failure only)

