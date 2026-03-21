

# Buy Credits (One-Time Purchase) via Whop

## How It Works with Whop

Whop supports **one-time payments** with dynamic pricing via their API. The flow:

1. User enters a dollar amount on your pricing page
2. Your backend (edge function) calls the Whop API to **create a one-time plan** with that exact price
3. The API returns a `purchase_url` — user is redirected there to pay
4. Whop webhook fires on successful payment → your existing webhook grants credits

Whop's `plans.create` API supports `plan_type: "one_time"` with a custom `initial_price`. This is exactly what we need.

## Prerequisites

- **WHOP_API_KEY**: You don't currently have a Whop API key stored in secrets. You'll need your Whop API Bearer token to create plans server-side.
- **Whop Company ID & Product ID**: Needed to create plans via the API. These can be stored as `app_settings` or as secrets.

## Implementation Plan

### 1. Add "Buy Credits" UI section below pricing cards
- Input field where user types dollar amount (min $1.25 = 5 credits)
- Live calculation display: `$X → Y credits` (rate: 4 credits per $1)
- Warning message if credits < 5: "Not enough to create a landing page (minimum 5 credits)"
- "Buy Credits" CTA button
- Placed between the plans grid and the Trust Signals section on both `/pricing` and `/choose-plan`

### 2. Create `create-credit-checkout` edge function
- Accepts `{ amount: number, userId: string }` from the frontend
- Validates: amount ≥ 1.25 (minimum 5 credits)
- Calls Whop API `POST /plans` to create a one-time plan with:
  - `plan_type: "one_time"`
  - `initial_price: amount`
  - `currency: "usd"`
  - Metadata: `{ user_id, credits, type: "credit_purchase" }`
- Returns the `purchase_url` for redirect

### 3. Update `whop-webhook` to handle credit purchases
- Detect one-time credit purchases via plan metadata (`type: "credit_purchase"`)
- Calculate credits from the payment amount (4 credits per $1)
- Call `add_credits` RPC to grant credits without changing the user's plan
- Log as `credit_purchase` transaction type

### 4. Secret setup
- Will need to add `WHOP_API_KEY` secret
- Will need Whop `company_id` and `product_id` (can be stored in `app_settings` or as secrets)

## Technical Details

**Whop API call (edge function):**
```typescript
const response = await fetch("https://api.whop.com/api/v5/plans", {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${WHOP_API_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    company_id: WHOP_COMPANY_ID,
    product_id: WHOP_PRODUCT_ID,
    plan_type: "one_time",
    initial_price: amount,
    currency: "usd",
    internal_name: `Credit purchase - ${credits} credits`,
    metadata: { user_id: userId, credits, type: "credit_purchase" },
  }),
});
// Response includes purchase_url for redirect
```

**Webhook credit granting (no plan change):**
```typescript
if (metadata?.type === "credit_purchase") {
  await supabase.rpc("add_credits", {
    p_user_id: userId,
    p_amount: metadata.credits,
    p_type: "credit_purchase",
    p_description: `One-time credit purchase - ${metadata.credits} credits`,
  });
  // Don't update plan or billing_period
}
```

## Files to Create/Modify

| File | Action |
|------|--------|
| `src/components/pricing/BuyCredits.tsx` | **Create** — input + calculator + CTA UI |
| `src/pages/Pricing.tsx` | **Modify** — add BuyCredits section |
| `supabase/functions/create-credit-checkout/index.ts` | **Create** — Whop API integration |
| `supabase/functions/whop-webhook/index.ts` | **Modify** — handle credit purchase events |

## Before Implementation

I'll need you to:
1. Add your **Whop API key** (Bearer token from Whop dashboard → Settings → API)
2. Provide your **Whop Company ID** (starts with `biz_...`)
3. Provide your **Whop Product ID** (starts with `prod_...`) — this is the product under which credit purchase plans will be created

