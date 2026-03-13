

## Plan: Optimize All LP Types — Fewer, Taller Blocks (9:25 Ratio)

### New Block Structure

| Type | Current | New | Ratio | Cost Savings |
|---|---|---|---|---|
| **Simple** | 4 blocks | **3 blocks** | 9:25 | ~25% ($0.13 → $0.09) |
| **Detailed** | 8 blocks | **4 blocks** | 9:25 | ~50% ($0.25 → $0.13) |
| **Advanced** | 10 blocks | **5 blocks** | 9:25 | ~50% ($0.32 → $0.16) |

### Simple (3 blocks) — merged sections per block:
1. **Hero + Benefits + Feature Zoom** — product showcase flowing into key features
2. **Before/After + Social Proof + How to Use** — problem→solution→proof→usage guide
3. **Shipping + Trust + Offer + CTA** — delivery, guarantees, price breakdown, final CTA

### Detailed (4 blocks) — richer content per block:
1. **Hero + Technical Specs** — editorial hero flowing into detailed specifications
2. **Before/After + Social Proof + Comparison** — problem/solution, testimonials, vs competitors
3. **How to Use + Shipping + Trust** — usage guide, delivery, guarantees
4. **Offer Stack + Final CTA** — price breakdown, bonuses, urgent CTA

### Advanced (5 blocks) — maximum detail per block:
1. **Hero + Feature Zoom** — cinematic hero with macro detail showcase
2. **Features Grid + Before/After** — specs and problem/solution story
3. **Social Proof + Comparison Chart** — testimonials and competitor comparison
4. **How to Use + Shipping + Trust** — step-by-step guide, delivery, guarantees
5. **Offer Stack + Final CTA** — the ultimate showstopper finale

### Changes

**1. `src/types/project.ts`**
- Simple: `blocks: 4` → `blocks: 3`
- Detailed: `blocks: 8` → `blocks: 4`, update description
- Advanced: `blocks: 10` → `blocks: 5`, update description

**2. `supabase/functions/generate-landing-images/index.ts`**
- Rewrite `simplePrompts` from 4 entries to 3, each with 9:25 ratio instruction
- Rewrite `detailedPrompts` from 8 entries to 4, each with 9:25 ratio and rich detail
- Rewrite `advancedPrompts` from 10 entries to 5, each with 9:25 ratio and maximum quality prompts
- All prompts emphasize seamless continuity (no visible section dividers)
- Update section mappings for all 3 types to match new block counts

**3. No frontend changes needed** — preview already renders dynamically based on `generatedImages.length`

