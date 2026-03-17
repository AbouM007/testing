

## Paddle Integration Plan (Sandbox Mode)

### Overview
Integrate Paddle as an alternative payment processor alongside Stripe. Admin can toggle which provider is active. Start with Paddle sandbox environment.

### How Paddle Works (vs Stripe)
- Paddle uses a **client-side overlay** (Paddle.js script) — no server-side checkout session needed
- Webhooks handle fulfillment (credits, plan updates)
- Paddle acts as Merchant of Record (already mentioned in your Refund Policy)

---

### Changes Required

#### 1. Database Migration
- Add `paddle_price_id` column to `pricing_plans` table
- Add `paddle_customer_id` and `paddle_subscription_id` columns to `profiles` table

#### 2. App Settings (via admin panel)
New settings keys: `paddle_enabled`, `paddle_environment` (sandbox/production), `paddle_client_token`

#### 3. Admin Settings Page Update (`AdminPaymentMethods.tsx`)
- Add a **Paddle** card similar to the Stripe card with:
  - Enable/disable toggle
  - Environment toggle (Sandbox / Production)
  - Client-side token input (public token, safe to store in DB)
  - Webhook URL display

#### 4. New Edge Function: `paddle-webhook`
- Receives Paddle webhook events (`subscription.activated`, `subscription.canceled`, `transaction.completed`)
- Verifies webhook signature using `PADDLE_WEBHOOK_SECRET`
- Updates profile plan, credits, and paddle IDs
- Requires two new secrets: `PADDLE_API_KEY` and `PADDLE_WEBHOOK_SECRET`

#### 5. Frontend: Paddle.js Integration
- Load Paddle.js script dynamically when Paddle is enabled
- Create a `usePaddleCheckout` hook that:
  - Initializes Paddle with client token + environment
  - Opens Paddle checkout overlay with price ID, customer email, and metadata
  - Handles success callback
- Update `Pricing.tsx` and `ChoosePlan.tsx` to show Paddle button when `paddle_enabled` and plan has `paddle_price_id`

#### 6. Payment Method Priority Logic
- If **both** Stripe and Paddle enabled → admin chooses default via a `payment_provider` setting (`stripe` or `paddle`)
- If only one enabled → that one is primary
- WhatsApp remains as secondary/fallback

#### 7. Config Updates
- Add `paddle-webhook` to `supabase/config.toml` with `verify_jwt = false`

---

### Secrets Needed
- **PADDLE_API_KEY** — from Paddle dashboard (Sandbox) → Developer Tools → API Keys
- **PADDLE_WEBHOOK_SECRET** — from Paddle dashboard → Notifications → Webhook secret

### Files to Create/Modify
- **Create**: `supabase/functions/paddle-webhook/index.ts`
- **Create**: `src/hooks/usePaddleCheckout.ts`
- **Modify**: `src/pages/Pricing.tsx`, `src/pages/ChoosePlan.tsx` — add Paddle checkout option
- **Modify**: `src/pages/admin/AdminPaymentMethods.tsx` — add Paddle settings card
- **Modify**: `supabase/config.toml` — register paddle-webhook
- **Migration**: Add columns to `pricing_plans` and `profiles`

