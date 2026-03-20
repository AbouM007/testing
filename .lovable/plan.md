

## Watermark Flow Audit — Current Status

### Flow Summary (How It Should Work)
1. New user fills intake form on `/new` (no auth required)
2. User signs up → OTP email verification
3. After verification, redirected to `/new` with pending data
4. `handle_new_user` DB trigger grants 5 welcome credits automatically
5. Generation proceeds: credits deducted, LP created with watermarks on preview
6. For subsequent LPs, user needs credits (buy plan or run out → redirect to pricing)
7. Watermarks shown via `serve-image` proxy for free-plan users
8. Upgrading plan removes watermarks

### Audit Results

**Working correctly:**
- `handle_new_user` trigger: Checks `app_settings.onboarding_flow`, grants 5 credits + logs a `credit_transaction` when value is `'watermark'`
- `useOnboardingFlow` hook: Reads the setting and exposes it to frontend
- Auth flow: OTP verification → redirect to `/new` with `pendingGenerationData`
- Post-auth auto-generation: Detects watermark flow, allows first project for free users
- `grant-welcome-credits` edge function: Backup mechanism for granting 5 credits (called client-side in `doGenerate` for first project)
- Credit deduction: `deduct_credit` RPC with configurable `p_amount` works for all LP types
- Watermark rendering: `serve-image` proxy applies server-side watermarks for free users
- `LandingPagePreview`: `showWatermark` prop correctly passed from both `ProjectPreview` and `PublicLanding`
- Dashboard: `canStartFreeLpWatermark` logic allows activating pending projects in watermark mode
- `activate-free-lp` edge function: Has full watermark flow support (grants welcome credits if needed, skips plan requirement)

**Potential issue found:**
- **Access guard in NewProject (lines 179-184):** When a brand-new user signs up in watermark mode, `handle_new_user` grants 5 credits. However, the `profile` state in the `useEffect` guard may still show `credits: 0` if the realtime subscription hasn't pushed the update yet. The `hasPending` check on line 172-173 should protect against this (it returns early if `pendingGenerationData` exists in sessionStorage), so the first-time flow is safe. But if a user navigates to `/new` manually after their first LP with 0 credits, they'll be redirected to `/choose-plan` — this is correct behavior.

**Double-granting protection:**
- The `handle_new_user` trigger grants credits at signup time
- The `grant-welcome-credits` edge function (called in `doGenerate`) checks for existing `'Welcome credits (watermark flow)'` transactions before granting — so no double-grant risk
- The `activate-free-lp` function also has the same dedup check

### Verdict

The watermark flow is fully intact and should work as expected. All the pieces are connected:

1. Trigger grants 5 credits on signup
2. Client-side has a backup grant call for edge cases  
3. Credits are deducted on generation
4. Watermarks are applied server-side for free users
5. Upgrading removes watermarks (cache-busting in place)
6. No double-granting possible

You can safely activate it from the Admin → Payment Methods page by toggling the switch to "Watermark".

