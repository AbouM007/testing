

## Plan: Cost Control, Fail-Fast Generation, and Auto-Block System

### Problem
- Advanced LPs with 6 blocks + OCR QA retries can produce up to 18 image API calls (~$0.56+)
- No mechanism to stop early when generation fails
- No way to track and auto-block users who hit repeated failures

### Changes Overview

**1. Database: New `generation_blocks` table + `profiles.generation_blocked` flag**

Migration to add:
- `generation_blocked` (boolean, default false) and `generation_block_reason` (text, nullable) columns on `profiles`
- `generation_failures` table to track consecutive failures per user:
  - `id`, `user_id`, `project_id`, `error_summary` (text), `created_at`
- RLS: admins can read/update all; service role can insert failures

**2. Edge Function: Fail-fast generation logic** (`generate-landing-images/index.ts`)

- **Check blocked status** at entry: if `profiles.generation_blocked = true`, return 403 with message "Generation temporarily blocked"
- **Remove OCR QA retry**: change `for (attempt = 1; attempt <= 2)` to just 1 attempt (no retry). This alone cuts worst-case from 12 calls to 6 for advanced LPs
- **Fail-fast on any block failure**: if `generateOne` returns empty/error for any block, immediately abort remaining blocks (set a shared `generationFailed` flag similar to existing `fatalImageError`), mark project as `failed`, refund credits
- **Log failure**: on generation failure, insert into `generation_failures` table with error summary
- **Auto-block after 3 consecutive failures**: after inserting failure, count recent consecutive failures for this user. If >= 3, set `profiles.generation_blocked = true` and `generation_block_reason = 'Auto-blocked: 3 consecutive generation failures'`

**3. Frontend: Show blocked message** (`src/pages/NewProject.tsx`)

- Before submitting generation, check `profile.generation_blocked`
- If blocked, show toast error: "Generation is temporarily unavailable for your account. Please contact support."

**4. Admin Panel: New "Blocked Users" page**

- New file: `src/pages/admin/AdminBlockedUsers.tsx`
  - Fetches profiles where `generation_blocked = true`
  - Shows table: email, name, block reason, blocked date
  - Expandable row showing `generation_failures` history (project name, error, date)
  - "Reactivate" button per user that sets `generation_blocked = false` and clears reason via `admin-manage-user` edge function
- Add route in `App.tsx`: `/admin/blocked`
- Add sidebar item in `AdminSidebar.tsx`: "Blocked Users" with `ShieldBan` icon
- Update `admin-manage-user` edge function to handle `action: 'unblock'`

### Cost Impact
- Removing QA retries: max calls per LP drops from 2N to N (e.g., 6 blocks = 6 calls max, ~$0.19)
- Fail-fast: if block 1 fails, only 1 call is charged instead of continuing with remaining 5
- Target cost range: $0.08-$0.19 per LP

### Files Modified
- `supabase/functions/generate-landing-images/index.ts` — fail-fast, no retries, block check, failure logging
- `supabase/functions/admin-manage-user/index.ts` — add `unblock` action
- `src/pages/NewProject.tsx` — check blocked status before generation
- `src/pages/admin/AdminBlockedUsers.tsx` — new admin page
- `src/components/AdminSidebar.tsx` — add Blocked Users nav item
- `src/App.tsx` — add route
- Database migration: add `generation_blocked` to profiles, create `generation_failures` table

