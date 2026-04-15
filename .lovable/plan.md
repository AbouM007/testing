

# UGC Video Flow Refactor Plan

## Summary
Surgical refactor of `generate-hg-video-ad` to: remove the B-roll step (HeyGen handles it), add resilient retry + model fallback, improve first-frame avatar diversity and product interaction logic, fix timeline to use scene-based flow (not second-by-second), and enforce dialect-accurate voice in HeyGen dispatch.

## Changes

### 1. Remove B-Roll Step (broll_video)
**File:** `supabase/functions/generate-hg-video-ad/index.ts`

- Delete the entire `generateBrollVideo` function (~lines 839-975)
- Delete Step 3 block (`if (currentStep === "broll_video")` ~lines 1336-1384)
- Change `fireNextStep("broll_video")` → `fireNextStep("heygen")` after first_frame completes (line 1329)
- Remove `broll_video` from `claimStep` type union
- Remove B-roll asset upload logic in HeyGen step (lines 1501-1510)
- Remove B-roll instruction append to prompt (lines 1473-1484)
- Update step numbering in logs: Timeline = Step 1/3, First Frame = Step 2/3, HeyGen = Step 3/3
- Pipeline now: `timeline → first_frame → heygen` (3 steps)

### 2. Resilient Retry + Model Fallback

Add a generic `withRetryAndFallback` utility at the top of the function:

```typescript
async function withRetryAndFallback<T>(
  fn: (model: string) => Promise<T>,
  models: string[],
  retriesPerModel: number = 3,
  label: string = "call"
): Promise<T> {
  for (const model of models) {
    for (let attempt = 1; attempt <= retriesPerModel; attempt++) {
      try {
        return await fn(model);
      } catch (err) {
        console.warn(`[${label}] ${model} attempt ${attempt}/${retriesPerModel} failed:`, err);
        if (attempt < retriesPerModel) await new Promise(r => setTimeout(r, attempt * 3000));
      }
    }
  }
  throw new Error(`${label} failed across all models: ${models.join(" → ")}`);
}
```

- Apply to `generateTimeline`: already has model chain + retries — ensure 3 retries per model (currently 2), extend model chain to include Lovable AI gateway as final fallback
- Apply to `generateFirstFrame`: already has 3 retries — no change needed
- Apply to `generateHeyGenPrompt`: currently no retries per model — wrap with 2 retries per model
- Checkpointing: already implemented via `completeStepState` after each step — verified working

### 3. First Frame — Avatar Diversity & Product Interaction Logic

Refactor `generateFirstFrame` prompt construction (~lines 408-417):

**Diversity Injector:**
- Generate a random "character seed" from a pool of varied descriptors per gender/region (e.g., "curly-haired woman with round face", "slim man with short beard and angular jaw")
- Use `crypto.randomUUID()` to seed random selection from a curated array of 15-20 appearance variations per region
- Replace generic "a woman from Morocco" with specific varied descriptors

**Physical Logic Engine — Product Interaction Categories:**
```typescript
function resolveProductInteraction(productName: string, description: string, interaction?: string) {
  if (interaction) return interaction; // user-provided takes priority
  const text = `${productName} ${description}`.toLowerCase();
  
  // Large/furniture → place beside, gesture
  if (/furniture|sofa|chair|table|desk|bed|fridge|washer/.test(text))
    return { pose: "standing next to", hold: false, scale: "large" };
  // Apparel → wearing
  if (/shirt|dress|jacket|hoodie|shoes|sneakers|clothing|wear/.test(text))
    return { pose: "wearing", hold: false, scale: "worn" };
  // Skincare/beauty → applying
  if (/cream|serum|lotion|moisturizer|lipstick|foundation|makeup/.test(text))
    return { pose: "applying on face/skin", hold: true, scale: "small" };
  // Drinks → holding and tasting
  if (/drink|juice|coffee|tea|water|bottle|supplement/.test(text))
    return { pose: "holding near mouth, about to taste", hold: true, scale: "small" };
  // Electronics/phones → showing screen
  if (/phone|tablet|headphone|earbuds|watch|gadget/.test(text))
    return { pose: "holding and showing to camera", hold: true, scale: "small" };
  // Default small product
  return { pose: "holding near chest, showing to camera", hold: true, scale: "medium" };
}
```

- Prompt explicitly states product scale relative to avatar
- For `scale: "large"`: product placed on surface, avatar gestures toward it
- For `scale: "worn"`: avatar is wearing the product
- For `scale: "small"`: selfie-style hold near face/chest

### 4. Timeline — Scene-Based, No Forced Timing

The `generateTimeline` function (lines 471-686) already uses scene-based approach ("3-5 SCENES, NOT second-by-second") and explicitly says "Do NOT specify exact timestamps or durations". This is correct.

Additional refinements:
- Add to prompt: "Do NOT assign per-second narration timing. The presenter will speak at their natural pace — scenes are logical groupings, not time-locked segments."
- Add: "If the script is short, the presenter should speak at natural speed and let HeyGen handle pacing — do NOT pad with artificial pauses."
- Remove any remaining timestamp references in the tool schema (change `timestamp` description from "Scene label" to just scene label)

### 5. HeyGen Dispatch — Enforce Dialect Voice

In the HeyGen prompt construction (`buildHeyGenPromptWithTimeline` and `generateHeyGenPrompt`):

- Already includes accent mapping and dialect directives — strengthen enforcement:
- Add explicit voice configuration instruction: "VOICE CONFIGURATION: You MUST select a voice that speaks ${dialect} natively. The accent MUST be ${accent}. Do NOT use a generic Arabic voice for a Moroccan script. The voice must sound authentically from ${targetCountry}."
- In the static template prompt, move voice settings to the very top (already there) and add: "If no voice matches ${accent} exactly, pick the closest regional match — NEVER use a different language's voice."
- Add to scene flow section: "The presenter speaks the ENTIRE script continuously at natural pace. Scenes flow organically — there must be ZERO silent gaps between scenes."

### 6. Memory Update
Update `mem://project/flow-management-config` to reflect the 3-step pipeline (timeline → first_frame → heygen).

## Files Modified
1. `supabase/functions/generate-hg-video-ad/index.ts` — All changes above
2. `mem://project/flow-management-config` — Updated pipeline description

## Deployment
Deploy `generate-hg-video-ad` edge function after changes.

