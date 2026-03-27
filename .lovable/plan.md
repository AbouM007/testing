

## Plan: Per-Block Retry Without Aborting Other Blocks

### Problem
Currently, when any single block fails in an LP generation, the `generationFailed` flag is set to `true`, which immediately cancels all other blocks running in parallel. The entire project is then marked as failed and refunded — even though the other blocks might have succeeded or could succeed with a retry.

### Solution
Change the retry logic so each block is independently resilient. A single block's failure does not poison the entire generation. Only after ALL blocks complete (each with up to 3 attempts) do we check if any block is still missing — and only then fail the project and refund.

### Changes

**File: `supabase/functions/generate-landing-images/index.ts`**

1. **Increase `MAX_IMAGE_RETRIES` from 2 to 2** — Already 3 total attempts (attempt 1 + 2 retries). This matches the user's request of "3 tries."

2. **Remove the `generationFailed` flag from individual block generators** — Instead of setting a shared `generationFailed = true` when a block fails, each `generateOne` / `generateOneKie` function should simply return `''` (empty string) after exhausting retries. Remove all `generationFailed = true` lines from within the block generators, except for truly fatal errors (402 credits exhausted).

3. **Remove early-exit checks `if (generationFailed) return ''`** inside block generators and the parallel dispatcher — so other blocks keep running even if one fails.

4. **Keep `generationFailed` only for fatal errors** — 402 (provider credits exhausted) should still abort everything since retrying won't help.

5. **Update `runPostGeneration`** — Instead of checking the `generationFailed` flag, check `generatedImages.every(img => !!img)`. If any image is empty after all blocks finish, mark the project as failed and refund. If all images are present, mark as ready (no refund).

6. **Update parallel dispatchers (both Kie.ai background and Gemini sync paths)** — Remove `if (generationFailed) return` from the `.map()` calls so all blocks run to completion independently.

### What stays the same
- Video ad generation (`kie-webhook`, `generate-veo-video`) — already has the single-refund guard; retry logic is provider-side (Kie.ai handles retries internally for video).
- Ad image generation — separate flow, not affected.
- Credit deduction — still happens before generation starts.
- Refund — still only happens once if the project ends up in `failed` status.
- Cooldown/block logic — unchanged, runs in `runPostGeneration` only on failure.

### Technical Details
- ~50 lines changed across the `generateOne`, `generateOneKie`, and parallel dispatch sections.
- The `generationFailed` variable becomes a "fatal abort" flag only (renamed conceptually), used exclusively for 402 errors.
- Each block function returns `''` on failure (after 3 attempts) without setting the shared flag.
- Post-generation determines success/failure by checking if all `generatedImages` entries are non-empty.

