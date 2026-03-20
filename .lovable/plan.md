

## Add Missing Tracking Events (Updated)

### Event Map

```text
Trigger                              FB Event          TikTok Event
─────────────────────────────────────────────────────────────────────
Landing CTA clicks (Create LP, Start) ViewContent       ViewContent
Navbar Sign In buttons (desktop+mobile) ViewContent     ViewContent
WhatsApp buttons (pricing cards)      InitiateCheckout  InitiateCheckout
Subscribe/Stripe/Paddle/Whop btns    InitiateCheckout  InitiateCheckout
Whop checkout page mount              InitiateCheckout  InitiateCheckout
Successful subscription redirect      Purchase          CompletePayment
Paddle checkout.completed             Purchase          CompletePayment
Whop onComplete callback              Purchase          CompletePayment
```

### Changes

#### 1. `src/pages/Landing.tsx` — Change CTAs from `InitiateCheckout` to `ViewContent`
- Hero "Create First LP" button (line 123): change to `fbq('track','ViewContent')` + `ttq.track('ViewContent')`
- Bottom CTA button (line 221): same change

#### 2. `src/components/Navbar.tsx` — Add `ViewContent` on Sign In buttons
- Desktop Sign In link (line 79-84): add `onClick` firing `ViewContent` on both pixels
- Mobile Sign In link (line 193-199): add `onClick` firing `ViewContent` (keep existing `setMobileOpen(false)` call)

#### 3. `src/components/pricing/PricingCard.tsx` — Add `InitiateCheckout` on WhatsApp + Subscribe buttons
- Primary WhatsApp CTA (full-width): fire `InitiateCheckout` on click
- Secondary WhatsApp link (bottom): fire `InitiateCheckout` on click
- Stripe/Paddle/Whop subscribe buttons: fire `InitiateCheckout` on click before proceeding

#### 4. `src/pages/WhopCheckout.tsx` — Add `InitiateCheckout` on mount + `Purchase` on complete
- Fire `InitiateCheckout` when checkout page loads with plan data
- Fire `Purchase` / `CompletePayment` in the `onComplete` callback

#### 5. `src/hooks/usePaddleCheckout.ts` — Add `Purchase` on Paddle success
- In `eventCallback`, on `checkout.completed`: fire `Purchase` + `CompletePayment`

#### 6. `src/pages/Dashboard.tsx` — Add `Purchase` on checkout success redirect
- Detect `?checkout=success` URL param (from Stripe redirect)
- Fire `Purchase` / `CompletePayment`, then strip the param

#### 7. `supabase/functions/create-checkout/index.ts` — Update Stripe success URL
- Append `?checkout=success` to the `success_url` so the Dashboard can detect it

