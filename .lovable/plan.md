

# Activate Apple Pay for DodoPayments

## What's needed

Apple Pay requires **domain verification** — hosting a specific file at a known URL path on your published domain. The checkout code already includes `apple_pay` in the allowed payment methods, so only the file hosting step is needed from our side.

## Plan

### Step 1: Host the domain association file
- Copy the uploaded file to `public/.well-known/apple-developer-merchantid-domain-association`
- This will make it accessible at `https://pagez.lovable.app/.well-known/apple-developer-merchantid-domain-association`

### Step 2: Publish the update
- After placing the file, you'll need to click **Publish → Update** so the file goes live on `pagez.lovable.app`

### Step 3: Email DodoPayments (you do this)
- Email **support@dodopayments.com** with:
  - Your domain: `https://pagez.lovable.app`
  - Confirmation that the file is hosted
- They'll verify and enable Apple Pay within 1-2 business days

### Already done (no changes needed)
- The `create-dodo-checkout` edge function already includes `apple_pay` in `allowed_payment_method_types`

