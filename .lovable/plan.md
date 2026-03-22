

## Plan: Fix Image Layout by Reverting Aggressive Prompt Stripping

### Problem
The `stripLeakySceneLabels` function (line 1535) is **too aggressive** — it removes ALL `▸` header lines (line 1541: `/^\s*▸ .+$/gm`). These lines contain critical layout instructions like:
- `▸ HERO PRODUCT (0%-48%)` — tells the model where to place the hero
- `▸ STATS STRIP (48%-55%)` — defines the stats position
- `▸ BENEFITS (55%-100%)` — defines the features section

Without these, the model loses the 9:30 tall structure and produces different-sized, simpler images.

The 9:30 aspect ratio IS still in the vStitch prompt (line 864), but the scene composition details that fill that ratio are being stripped away.

### Fix — Single File: `supabase/functions/generate-landing-images/index.ts`

**Rewrite `stripLeakySceneLabels` (lines 1535-1576)** to be minimal and surgical:

1. **KEEP all `▸` lines** — these are essential layout instructions the model needs
2. **KEEP all scene composition lines** — percentage-based positioning is critical
3. **Only strip**:
   - `BLOCK X of Y —` header lines (adds no value to image generation)
   - `Think: ...` inspirational comparison lines
   - Brand name comparisons (`Apple keynote`, `Nike campaign`, `Wieden+Kennedy`)
4. **Remove the ALL-CAPS phrase stripping regex** (line 1551-1555) — this is too aggressive and catches composition directions
5. **Remove the RTL 3+ English word filter** (lines 1561-1572) — this strips essential scene descriptions for Arabic LPs
6. **Keep the known leaked phrase list** (line 1546) but make it ONLY match phrases that appear as standalone visible text, not inside composition instructions

The anti-leakage protection will rely on the strong vStitch ANTI-LABEL LEAKAGE rules (lines 868-880) which instruct the model not to render structural labels as text — rather than destroying the prompt structure.

### Technical Details

```text
Current (broken):
  .replace(/^\s*▸ .+$/gm, '')           ← REMOVES ALL layout instructions
  .replace(/\b[A-Z]{2,}(?:\s+...)/g)    ← REMOVES composition directions
  RTL filter strips scene descriptions    ← REMOVES Arabic block structure

Fixed (minimal):
  Only remove: BLOCK headers, Think: lines, brand names
  Keep: ALL ▸ lines, ALL scene composition, ALL percentage positions
```

### Summary
- Lines 1535-1576: Simplify `stripLeakySceneLabels` to only remove block headers, "Think:" lines, and brand names — preserve all layout structure
- The vStitch prompt's ANTI-LABEL LEAKAGE rules (already comprehensive at lines 868-880) handle preventing text rendering

