

## Plan: Unify all LP tiers to 6:19 aspect ratio at 5K with 3/4/5 blocks

### Summary
Change all three LP tiers (Simple, Detailed, Advanced) to generate blocks at **6:19 aspect ratio** and **5K resolution**. Simple = 3 blocks, Detailed = 4 blocks, Advanced = 5 blocks. All existing design rules (V-Stitch, color enforcement, RTL, etc.) remain intact.

### Current State
- The V-Stitch aspect ratio is set to `9:30` (line 1209)
- Standard prompts (`simplePrompts`, `detailedPrompts`, `advancedPrompts`) already have 3/4/5 blocks and are the ones actually used for `test_lp` flow
- Legacy "test LP" prompts (`testLpSimplePrompt`, `testLpDetailedPrompt`, `testLpAdvancedPrompt`) use different aspect ratios (1:8, 9:16) but are only selected when `useKieAi && selectedType === 'simple|detailed|advanced'`
- The `kieBlockConfigs` array defines per-block configs but the actual `generateOne` function doesn't use them (it uses Lovable AI/Gemini now)

### Changes

**File: `supabase/functions/generate-landing-images/index.ts`**

1. **Change `vStitchAspect` from `'9:30'` to `'6:19'`** (line 1209) — this propagates to all `vStitch`-based prompts automatically
2. **Remove the test LP prompt bypass** — update the prompt selection logic (lines 2670-2697) so `test_lp` flow always uses the standard `simplePrompts`/`detailedPrompts`/`advancedPrompts` (which already have 3/4/5 blocks with the V-Stitch system), instead of the legacy `testLpSimplePrompt`/`testLpDetailedPrompt`/`testLpAdvancedPrompt`
3. **Update `kieBlockConfigs`** to use `6:19` and `5K` for all blocks across all tiers (even though not actively used by `generateOne`, keeping them consistent avoids confusion)
4. **Update prompt text references** — any hardcoded mentions of "9:30", "9:16", "1:8", "2K", or "4K" resolution within the standard prompts and test LP advanced prompts should be updated to "6:19" and "5K"

**File: `src/types/project.ts`** — No changes needed (block counts already match: 3/4/5)

### What stays the same
- All V-Stitch design rules (gradient overlaps, color enforcement, background continuity)
- RTL/language handling
- Credit costs (5/8/10)
- Color palette enforcement
- Black-bar trimming
- Style reference passing between blocks
- All prompt content (sections, zones, typography) — only the aspect ratio and resolution labels change

