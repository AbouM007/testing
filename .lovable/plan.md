

## Plan: Fix 4 Critical LP Generation Issues

### Problem Analysis
After reviewing the full `generate-landing-images/index.ts` (1761 lines), I identified the root causes:

1. **English labels leaking into images**: The scene descriptions contain structural headers like `"TOP — OFFER:"`, `"MIDDLE — PRICE:"`, `"BOTTOM — CTA:"`, `"LIMITED STOCK"`, `"YOU SAVE"` as English layout instructions. The AI model sometimes renders these as visible text in the image.

2. **Gibberish Arabic in reviews**: The social proof quotes (`quote1`, `quote2`, `quote3`) are passed as full text to the image model, which garbles them. The RTL stripping logic (line 1321) keeps these fields but the image model can't render longer Arabic text correctly.

3. **No visual continuity between blocks**: Each block prompt describes its own independent scene/atmosphere. The `vStitch` base prompt says "same dark background tone" but each block's SCENE DESCRIPTION overrides this with different compositions, lighting, and moods.

4. **Wrong Arabic dialect**: The text prompt (line 397) mentions Darija but the instruction is buried. The proofreading pass (line 577) tries to fix it but the enforcement is weak — the model defaults to MSA.

### Changes — Single File: `supabase/functions/generate-landing-images/index.ts`

**Fix 1: Eliminate English label leakage**
- Add an explicit rule to `vStitch` base prompt: `"NEVER render ANY English words from scene descriptions. Labels like 'TOP', 'BOTTOM', 'MIDDLE', 'OFFER', 'CTA', 'LIMITED TIME', 'YOU SAVE', 'BEFORE/AFTER', 'HERO', 'SOCIAL PROOF' are INVISIBLE layout instructions — they must NEVER appear as visible text in the image."`
- Replace English terms in scene descriptions with neutral positioning words (e.g., change `"MIDDLE — PRICE:"` to just layout direction without capitalised English labels)
- Remove hardcoded English phrases like `"YOU SAVE"`, `"LIMITED STOCK"`, `"LIMITED TIME"` from scene descriptions — use the translated `tc.*` values instead

**Fix 2: Remove small Arabic text from image prompts**
- In the RTL stripping logic (line 1321), remove `quote 1`, `quote 2`, `quote 3` and all `*desc` fields from the `keepForRTL` set — these are the fields that get garbled
- Add explicit instruction in vStitch for RTL: `"For reviews/testimonials, show ONLY: star ratings (★★★★★), customer name, and avatar. Do NOT render the quote text — use visual design elements instead."`

**Fix 3: Enforce visual continuity**
- Strengthen the `vStitch` base prompt with a `CONTINUITY RULE`: specify ONE exact background recipe that ALL blocks must follow (e.g., `"Background: deep dark gradient from #0d0d0f to dark ${hex} tones. Same gradient direction, same bokeh density, same fog intensity across ALL blocks. Never change the color scheme between blocks."`)
- Add to each block prompt: `"This block continues the EXACT same visual environment as the previous block — same background colors, same atmospheric density, same lighting temperature."`

**Fix 4: Force correct language dialect**
- Strengthen the text generation prompt (line 373) with a top-level `DIALECT LOCK`: `"CRITICAL: The language is ${language}. If this is 'Arabic (Darija)', you MUST write in Moroccan Darija — NOT Modern Standard Arabic (MSA/Fusha), NOT Gulf Arabic, NOT Egyptian Arabic. Use Moroccan vocabulary, expressions, and sentence structures."`
- Add the same enforcement to the proofreading prompt (line 577) as the #1 rule
- Add a dialect-specific examples section for Darija vs MSA to guide the model (e.g., "Use 'بزاف' not 'كثيراً', 'مزيان' not 'جيد', 'شري' not 'اشتري'")

### Implementation Summary
All changes are in a single edge function file. The fix targets 4 specific areas:
- Lines ~826-864 (vStitch base prompt) — add anti-English-label rule + continuity enforcement
- Lines ~876-1312 (all block prompts) — remove English structural labels, reference translated values
- Lines ~1321-1343 (RTL stripping) — remove quote fields and desc fields for Arabic
- Lines ~373-421 and ~577-598 (text/proofread prompts) — add dialect lock with Darija examples

