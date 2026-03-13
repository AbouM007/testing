

## Plan: Update All LP Types to 9:30 Ratio with Seamless Continuity

### Changes

**1. `supabase/functions/generate-landing-images/index.ts`**

- **Line 451-452**: Update `TALL_RATIO` constant from `9:25` to `9:30`
- **All prompts (simple, detailed, advanced)**: Remove language that implies separated sections — phrases like "Flowing naturally downward", "the composition transitions into", "Continuing further down", "The top opens with... Flowing downward..." should be replaced with unified, continuous descriptions. Each block should read as one cohesive scene description rather than "top section does X, bottom section does Y".

The prompts will describe each block as a single rich visual narrative — e.g., instead of "The top opens with hero... Flowing downward, features appear..." it becomes "A cinematic vertical composition showcasing [product] — dramatic hero presence with [lighting], surrounded by benefit callouts, transitioning organically into material close-ups and quality details. The entire image is one continuous editorial scene."

**2. No other file changes needed** — block counts and frontend already match.

### Prompt Rewrite Approach

Each prompt will be restructured from the current pattern:
```
"The top opens with X... Flowing downward, Y appears... Continuing further, Z..."
```
To a unified continuous description:
```
"A single cohesive vertical composition featuring X, Y, and Z as one organic scene..."
```

This removes the mental model of stacked sections and encourages the AI to generate truly continuous imagery.

