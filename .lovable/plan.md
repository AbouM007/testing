

## Plan: Split Simple LP into 2 Blocks (9:30 each)

### Current State
Simple LP generates **1 mega-block** at 9:60 ratio — which the model can't actually produce properly. It contains 9 zones crammed into one impossible image.

### Change
Split into **2 blocks**, each at **9:30 ratio** (already proven to work well). Content is divided to give each block a clear purpose while maintaining visual continuity.

**Block 1 — Hero + Benefits + Feature + Before/After (top half of LP):**
- Zone 1: Hero with product, headline, price
- Zone 2: Benefit constellation (4 features)
- Zone 3: Feature zoom close-up
- Zone 4: Before/After transformation
- Zone 5: Social proof testimonials

**Block 2 — Trust + Offer + CTA (bottom half of LP):**
- Zone 1: How to use (3 steps)
- Zone 2: Trust badges + shipping/delivery
- Zone 3: Offer stack with pricing
- Zone 4: Final CTA with urgency

Block 2's prompt includes a continuity instruction: "This is the CONTINUATION of a landing page — maintain the same dark atmospheric background, color palette, lighting style, and design language. Begin where the previous image ended."

### File Changes

**`supabase/functions/generate-landing-images/index.ts`** (lines 915-1017):
- Replace `SIMPLE_RATIO` constant from 9:60 to 9:30
- Replace `simplePrompts` array: from 1 prompt → 2 prompts
- Each prompt uses the existing `vStitch` + `TALL_RATIO` (9:30) design system
- Typography split: Block 1 gets hero/features/beforeAfter/socialProof text; Block 2 gets howToUse/shipping/guarantee/offerStack/cta text

**`supabase/functions/generate-landing-images/index.ts`** (lines 1332-1335):
- Update `sections` mapping for `simple` type from 1 section to 2 sections

No frontend changes needed — `LandingPagePreview` and `ProjectPreview` already handle any number of images via `flex flex-col` stacking with gradient overlaps.

