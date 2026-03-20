

## Remove Duplicate InitiateCheckout from Whop Checkout Page

### Problem
`InitiateCheckout` fires both when clicking a plan button on `/pricing` or `/choose-plan` AND again when the Whop checkout page mounts — doubling the event count.

### Fix
Remove the `InitiateCheckout` firing from `src/pages/WhopCheckout.tsx` on page mount. Keep it only on the PricingCard button clicks (Stripe/Paddle/Whop subscribe buttons + WhatsApp buttons).

### Changes

**File: `src/pages/WhopCheckout.tsx`**
- Remove the `fbq('track', 'InitiateCheckout', ...)` and `ttq.track('InitiateCheckout', ...)` calls from the `useEffect` that fires when the plan loads

No other files need changes — `PricingCard.tsx` already fires `InitiateCheckout` on all subscribe/WhatsApp button clicks.

