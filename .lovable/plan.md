

## Plan: Simple LP — 6 Blocks → 4 Taller Blocks (Seamless Continuity)

### Key Insight from User
The merged blocks should NOT feel like "two sections stacked" — they should flow as one continuous, cohesive landing page image with more content density. Each block is simply taller and richer.

### New 4-Block Structure (Simple)

| Block | Content (merged seamlessly) | Aspect Ratio |
|---|---|---|
| **1** | Hero + Benefits — product hero shot flowing into benefit icons below, one continuous composition | 9:20 |
| **2** | Before/After + Social Proof — problem/solution flowing into customer testimonials, one scene | 9:20 |
| **3** | Shipping + Trust — delivery info, country flag, guarantee badges, all in one rich layout | 9:20 |
| **4** | Offer + CTA — price breakdown, bonuses, urgency, final call-to-action, one dramatic finale | 9:20 |

### Changes

**1. `supabase/functions/generate-landing-images/index.ts`**
- Rewrite `simplePrompts` array from 6 entries to 4
- Each prompt describes a single cohesive image (not "top half / bottom half") with more content density
- Add aspect ratio instruction to prompts: "Use portrait 9:20 ratio (taller than standard)" 
- Update the `vStitch` base prompt to mention the taller format when `lpType === 'simple'`

**2. Section mappings** (lines 635-643)
- Update from 6 sections to 4 merged sections

**3. `src/types/project.ts`**
- Update `LP_TYPES` Simple entry: `blocks: 6` → `blocks: 4`

**4. `src/components/LandingPagePreview.tsx`**
- No changes needed — already renders dynamically based on `generatedImages.length`

**5. `src/components/IntakeForm.tsx`** (if it references block count in UI text)
- Update any "6 blocks" reference to "4 blocks"

### Cost Impact
- **Before**: 6 images × $0.0315 = ~$0.19 per Simple LP
- **After**: 4 images × $0.0315 = ~$0.13 per Simple LP
- **Savings**: ~33%

