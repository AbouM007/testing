

## Plan: New User Onboarding Flow — Pay-Before-Generate with Free First LP

### Summary

Replace the current "5 free credits on signup" model with a "choose a plan first, first LP is free" flow. When a new user clicks Generate and logs in, the project is saved as **"pending_payment"** instead of generating immediately. The user is redirected to a plan selection page where they're told their first LP is free. After contacting via WhatsApp and the admin activates their plan, the pending project auto-generates.

### Database Changes

1. **Add `pending_payment` to project status constraint** — new status for projects awaiting plan activation
2. **Change default credits for new users from 5 to 0** — update the `handle_new_user()` trigger function
3. **Update `deduct_credit` to allow free first generation** — or handle it in the flow logic

### New Status Flow

```text
User fills form → clicks Generate → logs in/signs up
  → project saved as "pending_payment" (no credits deducted)
  → redirect to Plan Selection page
  → user contacts via WhatsApp
  → admin activates plan + credits via admin panel
  → project status changes from "pending_payment" to "generating"
  → generation auto-triggers (realtime listener or polling)
```

### Implementation Steps

#### 1. Database Migration
- Add `pending_payment` to the `status` check constraint on `projects` table
- Update `handle_new_user()` to set `credits = 0` instead of `5`
- No changes to `deduct_credit` — credits won't be deducted for the first LP

#### 2. New Page: Plan Selection (`src/pages/ChoosePlan.tsx`)
- Shown after signup when a pending_payment project exists
- Fetches plans from `pricing_plans` table
- Displays a banner: "Your first landing page is FREE! Choose a plan to continue"
- Each plan card has a WhatsApp CTA that sends a pre-filled message including the plan name and the user's email
- Bilingual (English/Arabic) support via existing translation system
- Route: `/choose-plan`

#### 3. Modify `NewProject.tsx` — Post-Auth Flow
- After user logs in/signs up, instead of calling `doGenerate()`:
  - Save the project with `status: 'pending_payment'` (no credit check, no generation)
  - Store intake data in `text_content.intake_inputs`
  - Upload product image to storage if provided
  - Redirect to `/choose-plan`

#### 4. Modify `IntakeForm.tsx`
- Remove credit-based LP type locking for non-logged-in users (all types available since first is free)
- Keep the locked UI for logged-in users who have used their free LP

#### 5. Dashboard Changes (`src/pages/Dashboard.tsx`)
- Show `pending_payment` projects with a distinct card style (e.g., "Waiting for payment" badge)
- Add a "Choose Plan" CTA on pending_payment project cards
- When project status changes to `generating` (admin activated), show generating state

#### 6. Auto-Generation Trigger
- When admin activates a user's plan (sets plan + adds credits), also update any `pending_payment` projects to `generating`
- Add a database trigger or have the admin panel do this: when a user's plan is updated from `free`, find their `pending_payment` projects and trigger generation
- Option A (simpler): Admin panel button "Activate & Generate" that updates plan, adds credits, deducts for the first project, and invokes the edge function
- Option B: Database trigger on `profiles.plan` change that auto-starts pending projects

**Recommended: Option A** — admin clicks one button in the admin panel, which:
  1. Updates user plan
  2. Adds credits
  3. Deducts credits for the pending project (marking first as free by adding +creditCost before deducting)
  4. Sets project status to `generating`
  5. Invokes `generate-landing-images` edge function

#### 7. Admin Panel Enhancement (`src/pages/admin/AdminUsers.tsx`)
- When activating a plan for a user with `pending_payment` projects, show an option to auto-trigger generation
- Or add a dedicated "Activate Plan" workflow button

#### 8. Translations
- Add new keys for plan selection page, pending_payment status labels, and free first LP messaging in both English and Arabic

#### 9. Route Updates (`src/App.tsx`)
- Add `/choose-plan` route (protected)
- Make `/pricing` accessible without auth (remove ProtectedRoute wrapper) or keep plan selection separate

### Files to Create/Modify

| File | Action |
|------|--------|
| `supabase/migrations/` | Add `pending_payment` status, update `handle_new_user` |
| `src/pages/ChoosePlan.tsx` | **New** — plan selection with free-first-LP messaging |
| `src/pages/NewProject.tsx` | Save as pending_payment, redirect to choose-plan |
| `src/components/IntakeForm.tsx` | Unlock LP types for guests |
| `src/pages/Dashboard.tsx` | Show pending_payment projects with distinct UI |
| `src/components/ProjectCard.tsx` | Add pending_payment status style + CTA |
| `src/pages/admin/AdminUsers.tsx` | Add "Activate Plan" workflow |
| `src/App.tsx` | Add `/choose-plan` route |
| `src/lib/translations.ts` | Add new translation keys |
| `src/types/project.ts` | Add `pending_payment` to Project status type |

