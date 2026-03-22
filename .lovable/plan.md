

## Plan: Fix Design Continuity Between Blocks + Enforce User Colors

### Two Issues

**Issue 1 — Design discontinuity**: Each block is generated independently (concurrency 2) with the same `vStitch` base prompt. The background recipe says "deep cinematic gradient from #0a0a0c to very dark ${hex}" but this is too vague — the model interprets it differently each time, producing different color temperatures, smoke densities, and overall aesthetics per block. The result looks like 3-5 separate designs rather than one continuous LP.

**Issue 2 — Colors not respected**: The `colorPalettePrompt` exists but is positioned at the end of a very long prompt (line 1073). By that point the model has already absorbed detailed scene composition instructions that may override the color intent. The instructions are also not repeated or reinforced.

### Changes (all in `supabase/functions/generate-landing-images/index.ts`)

#### 1. Generate Block 1 first, then use it as visual reference for remaining blocks
Currently all blocks generate in parallel. Change to:
- Generate Block 1 first (sequential)
- Once Block 1 image is ready, pass it as an additional reference image to all subsequent blocks with the instruction: "Match this EXACT background style, color temperature, smoke density, lighting direction, and overall aesthetic. This is Block 1 of the same landing page — your block must look like it belongs in the same design."
- Remaining blocks still generate in parallel with concurrency 2

This is the most reliable way to ensure continuity — the model can SEE what the first block looks like rather than just reading text instructions.

#### 2. Make the background recipe hyper-specific with exact color values
Instead of "deep cinematic gradient from #0a0a0c to very dark ${hex}", compute and specify exact hex values:
- Compute a dark tinted version of the user's hex (e.g., mix hex at 12% with #0a0a0c)
- Compute smoke tint color, particle glow color, accent splash color — all derived from the user's hex
- Replace vague descriptions with: "Gradient from #0a0a0c to #[computed_dark_hex]. Smoke tinted #[computed_smoke_hex]. Particles glow #[computed_particle_hex]."

#### 3. Move and strengthen color palette enforcement
- Move `colorPalettePrompt` from the end of the prompt (line 1073) to immediately after OUTPUT REQUIREMENTS (line 998) — early position = stronger adherence
- Add a final line to every block prompt: "COLOR CHECK: Every accent, glow, rim light, button, and badge MUST use ${hex}. If you used any other accent color, you have FAILED."
- Add the user's chosen colors to the vStitch base prompt itself, not just as an appendix

#### 4. Remove the "2-4 words" remnant in Arabic rendering section
Line 1042 still says "Each element is ultra-short (2-4 words)" — this contradicts the earlier fix to remove word limits. Remove this constraint.

### Files to update
- `supabase/functions/generate-landing-images/index.ts`

### Expected result
- All blocks share the same visual identity because blocks 2+ reference Block 1's actual output
- User-chosen colors are enforced early and repeatedly in the prompt
- The LP looks like ONE cohesive design, not separate sections
- Slight increase in generation time (~10-15s) because Block 1 generates first before the rest

