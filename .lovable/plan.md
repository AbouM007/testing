

## Plan: Add Whop Embedded Checkout Integration

### How It Works
Whop provides a React component `WhopCheckoutEmbed` from `@whop/checkout` that renders an iframe checkout directly on your page. Users pay without leaving your site. After payment, Whop sends webhook events to your backend to grant credits.

### Database Changes
1. **Add `whop_plan_id` column to `pricing_plans`** — stores the Whop plan ID (e.g., `plan_XXXXXXXXX`) per pricing plan
2. **Add `whop_membership_id` column to `profiles`** — tracks the user's Whop membership

### Admin Settings (`AdminPaymentMethods.tsx`)
Add a **Whop card** (same pattern as Stripe/Paddle) with:
- Enable/disable toggle → `whop_enabled` app_setting
- Company API Key input → `whop_api_key` app_setting (public, used client-side to identify your company)
- Webhook URL display → points to `whop-webhook` edge function

### Admin Plans (`AdminPlans.tsx`)
Add a **Whop Plan ID** input field in the plan edit dialog (like `paddle_price_id`), storing the `plan_XXXXXXXXX` value from Whop dashboard.

### Frontend Checkout (`ChoosePlan.tsx`)
- Fetch `whop_enabled` setting
- When user clicks "Pay with Whop", show a dialog/modal containing the `WhopCheckoutEmbed` React component with the plan's `whop_plan_id`
- The embed renders Whop's payment form inline — card entry happens on your page
- On completion, redirect to `/dashboard?payment=success`
- Install `@whop/checkout` npm package

### Webhook Edge Function (`whop-webhook/index.ts`)
- Receives POST events from Whop: `membership.went_valid`, `membership.went_invalid`
- Extracts `user_id` from custom metadata passed during checkout
- On `membership.went_valid`: look up plan by `whop_plan_id`, update profile, add credits via `add_credits` RPC
- On `membership.went_invalid`: set plan to `free`
- Requires `WHOP_API_KEY` secret for verification (already have a pattern for this)

### Secrets Needed
- **WHOP_API_KEY** — Company API key from Whop dashboard (runtime secret for webhook verification)

### Config
- Add `[functions.whop-webhook]` with `verify_jwt = false` to `supabase/config.toml`

### Files Changed/Created
| File | Action |
|------|--------|
| Migration SQL | Add `whop_plan_id` to `pricing_plans`, `whop_membership_id` to `profiles` |
| `supabase/functions/whop-webhook/index.ts` | New — webhook handler |
| `src/pages/admin/AdminPaymentMethods.tsx` | Add Whop settings card |
| `src/pages/admin/AdminPlans.tsx` | Add `whop_plan_id` field in edit dialog |
| `src/pages/ChoosePlan.tsx` | Add Whop checkout button + embedded checkout modal |
| `src/hooks/useWhopCheckout.ts` | New — manages WhopCheckoutEmbed in a dialog |
| `package.json` | Add `@whop/checkout` dependency |

