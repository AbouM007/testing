

## Paddle Integration Plan (Sandbox Mode)

### Overview
Add Paddle as an independent payment method alongside Stripe and WhatsApp. Each has its own enable/disable toggle. Stripe remains completely untouched. Paddle starts in sandbox mode.

### Database Changes

**Migration 1 — Add Paddle columns:**
- `pricing_plans`: add `paddle_price_id TEXT` column
- `profiles`: add `paddle_customer_id TEXT` and `paddle_subscription_id TEXT` columns

### New Secrets Needed
- **PADDLE_API_KEY** — from Paddle Sandbox dashboard → Developer Tools → API Keys
- **PADDLE_WEBHOOK_SECRET** — from Paddle Sandbox dashboard → Notifications → Webhook destination secret

### New Files

**1. `supabase/functions/paddle-webhook/index.ts`**
- Receives Paddle webhook events
- Verifies signature using PADDLE_WEBHOOK_SECRET (HMAC-SHA256 of raw body against `Paddle-Signature` header)
- Handles events: `subscription.activated` (set plan + add credits), `subscription.canceled` (downgrade to free), `transaction.completed` (renewal credits)
- Updates `paddle_customer_id` and `paddle_subscription_id` on profiles

**2. `src/hooks/usePaddleCheckout.ts`**
- Dynamically loads `https://cdn.paddle.com/paddle/v2/paddle.js`
- Initializes with client token from `app_settings` + sandbox environment flag
- Exposes `openCheckout(paddlePriceId, userEmail, userId)` that opens Paddle's overlay checkout
- Success callback shows toast + refreshes page

### Modified Files

**3. `supabase/config.toml`** — Add `[functions.paddle-webhook]` with `verify_jwt = false`

**4. `src/pages/admin/AdminPaymentMethods.tsx`** — Add a new Paddle card with:
- Enable/disable toggle (`paddle_enabled` setting)
- Environment toggle: Sandbox / Production (`paddle_environment` setting)
- Client token input field (`paddle_client_token` setting)
- Webhook URL display (pointing to `paddle-webhook` edge function)
- All independent from the Stripe card — no changes to Stripe section

**5. `src/pages/Pricing.tsx`** — Add Paddle checkout logic:
- Fetch `paddle_enabled`, `paddle_client_token`, `paddle_environment` from `app_settings`
- If Paddle enabled and plan has `paddle_price_id`: show Paddle pay button
- If both Stripe and Paddle enabled: show both buttons side by side
- If neither enabled: show WhatsApp as primary (existing behavior)
- No changes to existing Stripe logic

**6. `src/pages/ChoosePlan.tsx`** — Same Paddle button logic as Pricing.tsx

### Payment Button Logic
- Each method is independent with its own toggle
- Stripe button shown when `stripe_enabled=true` AND plan has `stripe_price_id`
- Paddle button shown when `paddle_enabled=true` AND plan has `paddle_price_id`
- WhatsApp button always shown (as icon when other methods active, or full button when nothing else is active)
- When both Stripe and Paddle are active, both appear as full buttons with WhatsApp as icon

### Implementation Order
1. Database migration (add columns)
2. Request PADDLE_API_KEY and PADDLE_WEBHOOK_SECRET secrets
3. Create `paddle-webhook` edge function + config.toml entry
4. Create `usePaddleCheckout` hook
5. Update Admin Settings page with Paddle card
6. Update Pricing.tsx and ChoosePlan.tsx with Paddle button

