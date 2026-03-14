

# Full Arabic Translation + Language Switcher

## Summary
Add complete Arabic translations for all remaining hardcoded English strings across the app, and re-enable the language switcher in the Navbar and Admin layout so users can toggle between English and Arabic.

## Scope of Changes

### 1. Expand translations in `LanguageContext.tsx`
Add new translation keys for all hardcoded strings found in:
- **IntakeForm.tsx**: "Product Link", "Start", "Fetching…", "Or enter manually", "Product name", "Product description", "Product Image", "Image added", paste/drag instructions, "Skip to market settings", "Target Country", "Selling Price", "Currency", "Page Language", "Landing Page Style", "credits", "Advanced Options", "Offer", "Delivery & Shipping", "Variants", "Compare to Price", "Special Request", all placeholder texts, "Generate Landing Page", "Generating…", "← Back to product", "Market & Price"
- **NewProject.tsx**: Generation step labels ("Analyzing your product…", "Crafting persuasive copy…", etc.), fun facts, and all overlay text
- **ProjectPreview.tsx**: "Edit", "Done", "Download", "Publish", "Published", "Cancel", "Apply Edit", "Edit X Block", dialog descriptions, "Click on any image block to edit it with AI", "Live at", "Copy", "Link copied!", block labels, error/success toasts, "Project not found"
- **ProjectCard.tsx**: All remaining hardcoded strings (status labels, toast messages, dialog text for pixels/orders/delete)

### 2. Update components to use `t()` 
Replace all hardcoded English strings in these files with `t('key')` calls:
- `src/components/IntakeForm.tsx`
- `src/pages/NewProject.tsx`
- `src/pages/ProjectPreview.tsx`
- `src/components/ProjectCard.tsx`

### 3. Re-enable Language Switcher
- **Navbar.tsx**: Uncomment/add `<LanguageSwitcher />` back into the nav bar
- **AdminLayout.tsx**: Add `<LanguageSwitcher />` in the admin header

### 4. RTL handling
The existing `LanguageProvider` already sets `document.documentElement.dir = 'rtl'` when Arabic is selected. Tailwind logical properties (`ps-`, `pe-`, `start-`, `end-`) are already used in most places. Audit remaining `left-`/`right-` usages and convert to logical properties where needed.

## Technical Notes
- All translations stored in the single `LanguageContext.tsx` file (existing pattern)
- Approximately 80-100 new translation keys needed across both `en` and `ar` objects
- No database changes required
- No new dependencies needed

