

## Plan: Multi-Color Palette Picker (1–3 Colors + AI Auto Mode)

### Current State
- `ColorHarmonyPicker` accepts a single `value: string` (one hex color)
- `IntakeFormData.brandColor` is `string | undefined`
- Edge function reads `styleSeed.hex` as a single color string

### Changes

**1. `src/types/project.ts`**
- Change `IntakeFormData.brandColor` from `string` to `string[]` (array of 0-3 hex values)
- Empty array = "Let AI choose"

**2. `src/components/ColorHarmonyPicker.tsx`** — Full rewrite
- Accept `value: string[]` and `onChange: (colors: string[]) => void`
- Toggle at the top: "Let AI choose" switch — when on, clears the array and disables manual picking
- When manual mode is active:
  - Clicking a preset/custom color adds it to the palette (up to 3)
  - Selected colors shown as ordered chips with "Main" badge on first, X to remove each
  - Visual indication: first = primary/main, second/third = accent
  - Helper text: "First color is the main color. Pick up to 3."
- Keep preset grid + custom color input

**3. `src/components/IntakeForm.tsx`**
- Update initial state: `brandColor: ['#7C3AED']` (default single color)
- Pass array to `ColorHarmonyPicker`

**4. `supabase/functions/generate-landing-images/index.ts`**
- Read `styleSeed.hex` — support both string (legacy) and array
- If array is empty → omit color constraints, let AI choose freely
- If array has 1 color → current behavior (single hex in prompts)
- If array has 2-3 colors → inject all colors into prompts: "Primary brand color: X, accent colors: Y, Z"
- Update the `vStitch` base prompt and per-block prompts to reference the palette

