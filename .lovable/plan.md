

# User Behaviour Analytics - Admin Panel

## Overview
Add a new "User Behaviour" section to the admin panel that shows a funnel of unique users across the customer journey, project statistics, and real-time presence tracking.

## Data Sources

**Already available (no schema changes needed):**
- Users who signed up: `profiles` table (`created_at` for time filtering)
- Users who generated LPs: `projects` table (unique `user_id` where status != 'draft')
- Users who made a purchase: `credit_transactions` table (type = 'plan_purchase', unique `user_id`)
- Number of LPs generated: `projects` table (status = 'ready' or 'published')
- Number of LP failures: `generation_failures` table (count)
- Number of LPs waiting for payment: `projects` table (status = 'pending_payment')

**Needs new infrastructure:**
- Website visitors (unique): New `site_visits` table to log anonymous/authenticated page visits
- Real-time active users: Supabase Realtime Presence channel

## Plan

### Step 1: Create `site_visits` table
New migration to create a lightweight tracking table:
- `id`, `visitor_id` (fingerprint/session hash), `user_id` (nullable), `page_path`, `created_at`
- RLS: anon/authenticated can insert, admins can select

### Step 2: Add client-side visit tracker component
Create `src/components/SiteVisitTracker.tsx` mounted in `App.tsx`:
- On each page navigation, insert a row into `site_visits` with page path
- Generate a session-based visitor ID (stored in sessionStorage) for anonymous dedup
- Include authenticated user_id when available

### Step 3: Add real-time presence tracking
Create `src/components/PresenceTracker.tsx` mounted in `App.tsx`:
- Uses Supabase Realtime Presence to broadcast current page path
- Each tab joins a shared channel with `{ page, visitor_id, user_id }`

### Step 4: Create the admin page (`src/pages/admin/AdminBehaviour.tsx`)
**Funnel Cards Section** (all showing unique users, with time range filter matching Overview):
1. Website Visitors - unique `visitor_id` from `site_visits`
2. Signed Up - unique users from `profiles`
3. Generated LP - unique `user_id` from `projects`
4. Made a Purchase - unique `user_id` from `credit_transactions` (plan_purchase)

**Project Stats Cards:**
5. Total LPs Generated - count from `projects` (ready/published/generating)
6. LP Failures - count from `generation_failures`
7. LPs Pending Payment - count from `projects` (pending_payment)

**Real-time Section:**
- Live count of currently active users
- Table showing: page path, number of users on that page
- Auto-updates via Presence subscription

### Step 5: Wire up routing and sidebar
- Add route `/admin/behaviour` in `App.tsx`
- Add "User Behaviour" nav item with `Activity` icon in `AdminSidebar.tsx`

## Technical Notes
- All funnel metrics use `COUNT(DISTINCT ...)` logic client-side by collecting IDs into Sets
- Time range filter reuses the same pattern from AdminOverview
- Presence channel name: `admin-presence` for tracking, `admin-presence-monitor` for the admin page to listen
- The visitor tracker is lightweight — one insert per page navigation, not per render
- Admin accounts (via `user_roles` and `is_admin`) are excluded from all counts

