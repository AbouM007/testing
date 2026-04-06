

# Plan: TEST FastSpring — Hidden Plan for Admin-Only Testing

## Summary

Create a hidden "TEST FastSpring" pricing plan visible only to you (admin), with a FastSpring checkout button. This lets you test the full payment flow end-to-end before rolling it out to all plans.

## What We Build

### 1. Database: Insert a hidden test plan

Insert a new row into `pricing_plans` with:
- `name`: `test_fastspring`
- `is_active`: `true` (but filtered out for non-admins in frontend)
- `price_mad`: 0.99 (or minimal test price)
- `quota_projects`: 1
- `sort_order`: 99 (appears last)

Add two new columns to `pricing_plans`:
- `fastspring_product_path` (text, nullable)
- `fastspring_product_path_yearly` (text, nullable)
- `admin_only` (boolean, default false) — marks plans visible only to admins

Insert `fastspring_enabled` = `'true'` and `fastspring_storefront_path` into `app_settings`.

### 2. Frontend: Filter admin-only plans

In `Pricing.tsx`, after fetching plans, filter out any plan where `admin_only = true` unless the current user is an admin (`profile?.is_admin`). This keeps the test plan invisible to regular users.

### 3. Edge Function: `fastspring-webhook`

New function at `supabase/functions/fastspring-webhook/index.ts`:
- Validates incoming webhook via HMAC-SHA256 (`X-FS-Signature` header) using `FASTSPRING_WEBHOOK_SECRET`
- Handles `order.completed` and `subscription.activated` events
- Extracts `user_id` from order tags
- Maps `product_path` → plan in `pricing_plans`
- Grants `quota_projects` via `add_project_quota` RPC
- Updates user plan name and billing period

### 4. Frontend: FastSpring checkout on PricingCard

- Add `hasFastSpring` prop to `PricingCardProps`
- When `hasFastSpring` is true, render a "Pay with FastSpring" button that opens `https://{storefront}.onfastspring.com/popup-{product_path}` with `tags[user_id]` set to the Supabase user ID
- Create `src/hooks/useFastSpringCheckout.ts` — loads the FastSpring Store Builder Library script and exposes an `openCheckout(productPath, userId, email)` method
- Update `Pricing.tsx` to fetch `fastspring_enabled` / `fastspring_storefront_path` from `app_settings` and pass `hasFastSpring` to cards

### 5. Types update

Add `fastspring_product_path`, `fastspring_product_path_yearly`, and `admin_only` to `PricingPlan` in `src/components/pricing/types.ts`.

### 6. Config + Secret

- Add `[functions.fastspring-webhook]` with `verify_jwt = false` to `supabase/config.toml`
- Store `FASTSPRING_WEBHOOK_SECRET` as a secret (will prompt you to enter the value)

## Files Changed

| File | Action |
|------|--------|
| DB migration | Add `fastspring_product_path`, `fastspring_product_path_yearly`, `admin_only` columns; insert test plan row; insert app_settings |
| `supabase/functions/fastspring-webhook/index.ts` | **New** — webhook handler |
| `supabase/config.toml` | Add fastspring-webhook config |
| `src/components/pricing/types.ts` | Add new fields |
| `src/hooks/useFastSpringCheckout.ts` | **New** — SBL loader hook |
| `src/components/pricing/PricingCard.tsx` | Add FastSpring button |
| `src/pages/Pricing.tsx` | Fetch settings, filter admin-only plans, pass `hasFastSpring` |
| `src/components/pricing/plan-labels.ts` | Add label for `test_fastspring` |

## Prerequisites From You

1. **FastSpring account** with at least one test product created
2. **Product path** (the short ID from FastSpring, e.g. `test-plan-monthly`)
3. **Storefront path** (your store identifier, e.g. `yourstore.onfastspring.com`)
4. **HMAC webhook secret** from FastSpring Developer Tools → Webhooks
5. Set the webhook URL in FastSpring to: `https://yhcyzmdyevqcjmgvnvxz.supabase.co/functions/v1/fastspring-webhook`

Once testing confirms payments work, we simply remove the `admin_only` flag from the test plan and add `fastspring_product_path` to the existing Starter/Seller/Growth/Agency plans.

