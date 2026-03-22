
Goal: bring generation time and cost back close to the old baseline without breaking the current 9:30 layout or Arabic quality fixes.

What I found
- The recent slowdown/cost spike is real in live data:
  - older simple Arabic LPs: about 39–50s total, about $0.098–$0.099
  - recent simple Arabic LPs: about 114–146s total, about $0.186–$0.226
- The main cost increase is not image generation:
  - image cost is still about $0.0324 per block
  - simple LP with 3 blocks already costs about $0.097 just from images
  - detailed LP with 4 blocks is about $0.129
  - advanced LP with 5 blocks is about $0.162
- The extra cost is mostly the RTL `combined_qa` pass:
  - recent Arabic runs show `combined_qa` alone costing about $0.086–$0.127
  - it uses `google/gemini-2.5-pro`
  - it is returning very large outputs (about 8k–12k output tokens), which is the biggest cost driver
- The main time increase is also mostly before images finish:
  - text + combined QA is taking most of the added time
  - image generation also has built-in delay overhead:
    - concurrency is capped at 2
    - there is an unconditional 2-second sleep after each block
    - retries use long backoff windows

Implementation plan

1. Replace “always-Pro RTL QA” with a cheaper gated flow
- Keep the initial text draft on `google/gemini-2.5-flash`
- Change RTL QA to a two-stage strategy:
  - first run a cheap compact cleanup/validation pass on Flash
  - only escalate to Pro if the validator detects real Arabic risk:
    - leaked Latin words
    - mixed-script fragments
    - suspicious broken Arabic fields
    - too-long review chips / unsafe visible strings
- This removes the expensive Pro call from most generations while still preserving a rescue path for bad Arabic cases

2. Shrink the QA payload aggressively
- Stop asking the QA model to rewrite the full pretty-printed object with long verbose output
- Return compact JSON only
- Restrict QA to visible user-facing fields instead of the full copy object where possible
- Keep the same final shape in code by merging the corrected subset back into the original object
- This should cut both latency and output-token cost significantly

3. Move more cleanup from AI into deterministic code
- Keep rule-based cleanup for:
  - English scaffold leakage
  - banned layout words
  - mixed Latin fragments in RTL fields
  - overlong review chips / micro-labels
- Add stricter programmatic shortening for RTL-visible fields so fewer cases need AI rewriting
- Result: cheaper, faster, and more predictable than paying Pro to do cleanup on every run

4. Reduce image-stage waiting time without changing the 9:30 output
- Remove or reduce the unconditional `sleep(2000)` after every generated block
- Keep concurrency at 2 initially, but make the idle delay smaller so successful runs do not pay a fixed slowdown tax
- Keep retries, but tighten them so only actual retry cases wait
- This improves generation time without changing block count, layout, or image style

5. Keep pricing near the old baseline by preserving the stable image cost
- Do not change the image model or the 9:30 block architecture
- Since image cost already explains the old baseline almost exactly, the fix is to make text/QA overhead minimal again
- Target behavior after changes:
  - simple: close to image-only baseline again
  - detailed: close to 4-image baseline
  - advanced: close to 5-image baseline

6. Improve cost visibility in admin
- Update the cost breakdown labels so `combined_qa` is shown clearly as the main extra RTL cost
- This makes it obvious when a generation used the expensive fallback path versus the cheap default path

Files to update
- `supabase/functions/generate-landing-images/index.ts`
- optionally `src/components/admin/CostBreakdownDialog.tsx`

Expected result
- Simple Arabic LPs should move back much closer to the old ~40–60s range instead of ~2+ minutes
- Costs should move back near the old block-based baseline:
  - simple near ~$0.10
  - detailed near ~$0.13
  - advanced near ~$0.16
- Current 9:30 structure stays unchanged
- Arabic quality protection stays in place, but Pro becomes an exception instead of the default

Technical notes
- The strongest root cause is the current RTL `combined_qa` Pro pass producing huge outputs
- The second root cause is fixed image-loop delay, not the image model itself
- The safest implementation is “cheap by default, expensive only on detected failure,” not “expensive on every Arabic generation”
