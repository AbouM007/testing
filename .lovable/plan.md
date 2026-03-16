

# Plan: Switchable Onboarding Flow Mode

## Overview

Add an `app_settings` toggle (`onboarding_flow`) that controls which user flow is active. Both flows remain fully implemented in code; the active one is determined by a single database setting that admins can switch at any time.

## The Two Flows

**Flow A — "FREE 5 CREDITS with WATERMARK"**
- Guest fills intake → logs in → gets 5 free credits automatically → generation starts immediately → LP served with watermarks → upgrade CTA to remove watermarks and unlock HD/download

**Flow B — "GENERATE AFTER SUBSCRIBE" (current)**
- Guest fills intake → logs in → project saved as `pending_payment` → redirected to `/choose-plan` → after subscribing, clicks "Generate free LP now" on dashboard → generation starts

## Technical Changes

### 1. Add `onboarding_flow` setting
- Insert a new row in `app_settings`: `key = 'onboarding_flow'`, `value = 'subscribe_first'` (current default)
- Allowed values: `'free_watermark'` or `'subscribe_first'`

### 2. Admin Panel — Flow Switcher
- In `AdminPaymentMethods.tsx` (or a new admin settings section), add a toggle/select for "Onboarding Flow" that reads/writes the `onboarding_flow` app setting
- Labels: "Free 5 Credits + Watermark" vs "Generate After Subscribe"

### 3. `NewProject.tsx` — Branch on Flow Mode
- Fetch `onboarding_flow` from `app_settings` on mount
- **If `free_watermark`**: When user has 0 credits and no prior projects, auto-grant 5 credits (via a new edge function or reuse `activate-free-lp` logic) and start generation immediately with status `'generating'` — no redirect to `/choose-plan`
- **If `subscribe_first`** (current): Keep existing logic — save as `pending_payment`, redirect to `/choose-plan`

### 4. New Edge Function: `activate-free-watermark-lp`
- Similar to `activate-free-lp` but simpler:
  - Checks user hasn't already received the free bonus
  - Grants 5 credits (`admin_gift`, "Free first landing page bonus")
  - Deducts credits and sets project status to `generating`
  - Triggers `generate-landing-images`
- Called directly from `NewProject.tsx` in flow A instead of redirecting to choose-plan

### 5. Dashboard Adjustments
- **Flow A**: No `pending_payment` projects exist (they go straight to `generating`), so the "Choose Plan" CTA and "Generate free LP now" button are irrelevant but remain harmless
- **Flow B**: Works exactly as today
- Both paths converge at the same dashboard with the same project cards

### 6. Watermark Logic (already exists)
- The existing `serve-image` proxy and watermark system already handles free-tier watermarks — no changes needed
- The upgrade banner on `ProjectPreview` already shows for free-plan users

## Files to Create/Edit

| File | Change |
|------|--------|
| `app_settings` (DB) | Insert `onboarding_flow = 'subscribe_first'` |
| `src/pages/NewProject.tsx` | Fetch flow mode; branch generation logic |
| `src/pages/admin/AdminPaymentMethods.tsx` | Add flow toggle UI |
| `supabase/functions/activate-free-watermark-lp/index.ts` | New edge function for flow A |
| `src/pages/Dashboard.tsx` | Minor: hide subscribe CTAs when flow mode is `free_watermark` |
| `src/contexts/LanguageContext.tsx` | Add translation keys for admin toggle labels |

