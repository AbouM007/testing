

## Plan: Make All Features Credits-Based (Remove Plan-Tier Restrictions)

### What Changes

The core idea: any paid user (including Starter) can use any LP type and download any format, as long as they have enough credits. Plan-based restrictions on LP types and download formats are removed entirely.

### 1. Update `src/lib/plan-utils.ts`

- **`canSelectLPType`**: Remove `isBasic(p)` check. Any paid user can select any LP type. Only gate is credits.
- **`canDownloadFormat`**: Remove `isBasic(p)` WebP-only restriction. Any paid user gets all formats.
- **`availableFormats`**: Remove `isBasic(p)` WebP-only restriction. Return all formats for any paid user.
- Update free-user tiers similarly: if they have credits, they can use any LP type/format (just need enough credits).

### 2. Update `src/components/IntakeForm.tsx` (lines 493-510)

- Remove `isLockedByPlan` logic entirely. Only keep `isLockedByCredits` check.
- Change the toast message from "requires Seller plan or above" to "You need {X} credits for this type. You have {Y}." (credits-based messaging).

### 3. Update `src/pages/ProjectPreview.tsx` (lines 27-29, 296-310)

- Remove `planIsBasic` variable and its usage. All paid users see the format dropdown with PNG/JPEG/WebP options.
- Keep `planIsFree` check for users with zero credits.

### 4. Update `src/components/ProjectCard.tsx`

- The `availableFormats` function change will automatically fix this — no additional code changes needed.

### 5. Update `src/components/pricing/CompareFeatures.tsx`

- Change "Export Formats" row: Starter gets "All formats" instead of "WebP".
- Change "AI Image Editing" row: Starter gets `true` instead of `false`.
- These reflect that all plans now have the same feature access (differentiated only by credit quantity).

### 6. Update `src/contexts/LanguageContext.tsx`

- Update toast messages that reference "Seller plan and above" to instead say credits-based messaging like "Not enough credits. Buy more credits to unlock this feature."

### Summary

All restrictions shift from plan-name checks to credit-balance checks. Starter users get full access to all LP types and download formats as long as they have sufficient credits.

