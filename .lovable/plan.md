

# Add Creation Type Menu + Ad Image Generator

## Overview
Add a left-side menu to the `/new` page letting users choose between "Landing Page" (existing flow) and "Ad Image" (new). The Ad Image flow reuses the same product intake step, then collects market/price/palette settings plus an image size selector, and generates a single ad image costing 3 credits.

## Changes

### 1. Update types (`src/types/project.ts`)
- Add `AdImageSize` type: `'1:1' | '3:4' | '4:5' | '9:16'`
- Add `AdIntakeFormData` interface extending relevant fields from `IntakeFormData` plus `imageSize: AdImageSize`
- Add `AD_IMAGE_CREDIT_COST = 3` constant

### 2. Create Creation Type Sidebar (`src/components/CreationTypeSidebar.tsx`)
- A slim left panel (w-56) visible on the `/new` page
- Two menu items with icons: "Landing Page" (default, selected) and "Ad Image"
- Highlights the active selection
- On mobile: horizontal tabs at the top instead of sidebar

### 3. Create Ad Image Intake Form (`src/components/AdImageIntakeForm.tsx`)
- **Step 0**: Same product URL fetch + manual entry + image upload (reuse logic from IntakeForm)
- **Step 1**: Country, language, price, currency, palette colors (same fields as LP step 1) PLUS an image size picker (grid of aspect ratio options: Square 1:1, Portrait 3:4, Story 4:5, Vertical 9:16)
- Generate button shows "3 credits" cost
- Submits to parent with all data

### 4. Create Ad Image Generation Edge Function (`supabase/functions/generate-ad-image/index.ts`)
- Accepts: product info, market data, palette, image size
- Uses Gemini 3.1 Flash Image model (same as LP generation) to generate a single ad creative
- Prompt: professional product ad image with the product photo, price badge, brand colors, localized text
- Calculates pixel dimensions from aspect ratio (e.g., 1:1 = 1024x1024, 3:4 = 768x1024)
- Uploads result to `landing-images` bucket under `ad-images/{projectId}/`
- Updates project record with the generated ad image

### 5. Add `deduct_ad_credit` DB function (migration)
- Similar to `deduct_credit` but deducts 3 credits
- Transaction type: `'ad_usage'` with description "Ad image generation (3 credits)"
- Add `'ad_usage'` to the credit_transactions type check constraint

### 6. Update NewProject page (`src/pages/NewProject.tsx`)
- Add state for `creationType: 'lp' | 'ad'`
- Render `CreationTypeSidebar` on the left
- Conditionally render `IntakeForm` (LP) or `AdImageIntakeForm` (Ad) based on selection
- For Ad: on submit, deduct 3 credits, create project with a flag (e.g., `generation_flow: 'ad_image'`), invoke `generate-ad-image` edge function
- On completion, navigate to project preview where the ad image is displayed

### 7. Update credit check logic
- When `creationType === 'ad'`, minimum credit cost = 3 instead of 5
- Update the credit insufficiency redirect logic accordingly

## Files Modified/Created
- `src/types/project.ts` — new types and constant
- `src/components/CreationTypeSidebar.tsx` — new component
- `src/components/AdImageIntakeForm.tsx` — new component
- `supabase/functions/generate-ad-image/index.ts` — new edge function
- `src/pages/NewProject.tsx` — integrate sidebar + ad flow
- Migration SQL — `deduct_ad_credit` function + constraint update

