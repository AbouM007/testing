

# Plan: Backup Current Credit System + Implement Projects Quota

## Step 1 — Create Full Backup of Credit System

Before touching any code, we'll snapshot every file involved in the current credits system to `/mnt/documents/credit-system-backup/`. This gives you a complete, downloadable copy you can restore from at any time.

**Files to back up:**

Database functions (exported as SQL):
- `deduct_credit`, `deduct_ad_credit`, `deduct_edit_credit`, `add_credits`
- `protect_profile_fields`, `handle_new_user`, `check_publish_plan`

Frontend files:
- `src/types/project.ts` — credit cost constants
- `src/lib/plan-utils.ts` — plan tier logic
- `src/pages/NewProject.tsx` — generation + credit checks
- `src/pages/Pricing.tsx` — pricing page
- `src/components/pricing/BuyCredits.tsx` — buy credits flow
- `src/components/pricing/PricingCard.tsx` — plan cards
- `src/components/pricing/CompareFeatures.tsx` — feature comparison
- `src/components/pricing/types.ts` — plan types
- `src/components/pricing/plan-labels.ts` — plan name labels
- `src/pages/Dashboard.tsx` — credit display
- `src/components/AppSidebar.tsx` — sidebar credit badge
- `src/components/Navbar.tsx` — navbar credit display

Edge functions:
- `supabase/functions/whop-webhook/index.ts`
- `supabase/functions/stripe-webhook/index.ts`
- `supabase/functions/paddle-webhook/index.ts`
- `supabase/functions/activate-free-lp/index.ts`
- `supabase/functions/generate-ad-image/index.ts`
- `supabase/functions/generate-video-ad/index.ts`
- `supabase/functions/generate-hg-video-ad/index.ts`
- `supabase/functions/generate-ugc-v2-ad/index.ts`
- `supabase/functions/edit-landing-image/index.ts`
- `supabase/functions/refresh-yearly-credits/index.ts`
- `supabase/functions/grant-welcome-credits/index.ts`
- `supabase/functions/create-credit-checkout/index.ts`

We'll also export the current `pricing_plans` table data and `profiles` schema as SQL.

All backed up to `/mnt/documents/credit-system-backup/` as individual files you can download.

**Reverting**: If you want to go back to credits, we revert the code files from this backup and run a single migration to drop the new `quota_projects` / `pricing_model` columns. The old `credits` column and all old RPC functions remain untouched throughout the migration — nothing gets deleted.

---

## Step 2 — Implement Dual System (as previously agreed)

Same plan as before:
1. **Database migration** — Add `pricing_model` (default `'projects'`) and `quota_projects` columns to `profiles` and `pricing_plans`. Set users who have `credit_transactions` OR `plan != 'free'` to `pricing_model = 'credits'`. Create `deduct_project_quota` RPC.
2. **Keep all existing credit RPCs** — `deduct_credit`, `add_credits`, etc. remain unchanged and functional.
3. **Dual-path edge functions** — Check `pricing_model` before deducting/granting.
4. **Dual-path UI** — Show credits or projects based on user's model.
5. **Fair Usage Table** on pricing page.

### Why Reverting Is Easy

- The `credits` column, all credit RPCs, and `credit_transactions` table are **never modified or removed**
- Legacy users continue using credits as-is throughout
- To revert: restore backed-up frontend files, drop the 2 new columns, remove the new RPC — done

