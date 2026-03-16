

# Plan: Switchable Onboarding Flows

## Overview

Add an admin-configurable setting to switch between two onboarding flows:

1. **"FREE 5 CREDITS with WATERMARK Flow"** — Users generate immediately (even with 0 credits on first LP), see watermarked previews, upgrade to remove watermarks/download/publish.
2. **"GENERATE AFTER SUBSCRIBE Flow"** (current) — Users must subscribe and have credits before generation starts. No watermarks for paid users.

The switch will be stored in `app_settings` as `onboarding_flow` with values `"watermark"` or `"subscribe"` (default: current behavior = `"subscribe"`).

---

## Changes

### 1. Database: Add setting row
Insert a new row into `app_settings`: `key = 'onboarding_flow'`, `value = 'subscribe'`.

### 2. Admin UI: Flow toggle in AdminPaymentMethods (or AdminOverview)
- Add a toggle/select in the admin panel to switch between `"watermark"` and `"subscribe"`.
- Upserts to `app_settings` with key `onboarding_flow`.

### 3. NewProject.tsx: Branch logic based on flow setting
- Fetch `onboarding_flow` from `app_settings` on mount.
- **If `"watermark"` flow:**
  - Skip credit/plan checks entirely.
  - First LP: give free 5 credits via `activate-free-lp` logic inline (or just generate directly with status `generating`).
  - Subsequent LPs with 0 credits: still allow generation but mark project, show watermark.
  - Never redirect to `/choose-plan` before generation.
- **If `"subscribe"` flow (current):**
  - Keep existing behavior unchanged (credit checks, `pending_payment`, redirect to `/choose-plan`).

### 4. ProjectPreview.tsx: Watermark logic
- **Watermark flow:** `showWatermark = isFree` (already done — free users always see watermarks).
- **Subscribe flow:** `showWatermark = false` for all paid users (already done).
- No changes needed here; the `isFree` check already handles both cases correctly.

### 5. Dashboard.tsx: Conditional UI
- **Watermark flow:** Hide "Choose Plan" CTA on pending projects; instead show upgrade banner on preview page.
- **Subscribe flow:** Keep current `pending_payment` badge + "Choose Plan" CTA.

### 6. serve-image Edge Function
- No changes needed — it already checks `profile.plan` to decide watermark vs clean.

### 7. activate-free-lp Edge Function
- May need minor adjustment: in watermark flow, allow generation even without a plan (remove the plan check gate), but still apply watermark via serve-image.

---

## Technical Details

### Settings key
```
key: 'onboarding_flow'
value: 'watermark' | 'subscribe'
```

### Flow decision points (all in frontend):
- `NewProject.handleSubmit()` — credit gate vs direct generate
- `NewProject.doGenerate()` — deduct credits vs free pass
- `Dashboard` — pending_payment UI
- `ChoosePlan` — whether to show "free LP" messaging

### Admin toggle location
Add to `AdminPaymentMethods.tsx` (already manages app_settings) as a Switch component with label "Onboarding Flow: Watermark / Subscribe".

