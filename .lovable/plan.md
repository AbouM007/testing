

# Fix English Leaks, Remove Card Payment, and Improve LP Section Balance

## Problems Identified

From the screenshot, the Arabic LP has:
- English words leaking: "TURBO", "Water Modes", "PAYMENT & TRUST INFOGRAPHIC", "SHIPPING & TRUST INFOGRAPHIC", "credit", "Guarantee", "Money Back Guarantee"
- Visa/Mastercard/credit card payment icons shown despite COD being the default payment method
- Sections are text-heavy with too many labels crammed together, making it hard to read
- Section ordering feels cluttered rather than professionally structured

## Root Causes

1. **English leaks come from two sources**:
   - The `vStitch` base prompt uses English section description words like "PAYMENT & TRUST INFOGRAPHIC", "SHIPPING & TRUST INFOGRAPHIC" which the AI model renders as visible text
   - The `stripLeakySceneLabels` regex doesn't catch patterns like "PAYMENT & TRUST INFOGRAPHIC" or "SHIPPING & TRUST INFOGRAPHIC"
   - Product-specific English terms ("TURBO", "Water Modes") leak from the product description into the image when the text copy should have been translated

2. **Card payment icons**: The shipping/trust block prompts explicitly mention "payment icons (Visa, Mastercard, COD badge)" — this should be removed since COD is the default

3. **Text density**: The prompts demand "ABSOLUTE ZERO empty/wasted space" and "INFOGRAPHIC-DENSE", which causes the AI to cram too much text, making sections unreadable

4. **Section ordering**: The guarantee/trust section appears in the middle alongside payment info, creating a cluttered feel

## Changes (all in `supabase/functions/generate-landing-images/index.ts`)

### 1. Fix English leaks in vStitch base prompt
- Remove or translate all English structural labels that could leak ("PAYMENT & TRUST INFOGRAPHIC", etc.)
- Add these patterns to the `stripLeakySceneLabels` regex
- Add "INFOGRAPHIC" and common English leaking words to the catch-all stripping

### 2. Remove card payment references from all block prompts
- Remove "Visa, Mastercard" payment icon references from Block 4 (advanced), Block 3 (detailed), Block 3 (simple) shipping sections
- Replace with COD-only payment badge language: "Cash on Delivery badge" or localized equivalent
- Remove the `guarantee.line3` / `line3desc` fields about "secure payment" from the text prompt JSON since payment is always COD
- Update the shipping section prompt to focus on COD delivery instead of card payments

### 3. Reduce text density — improve image-to-text balance
- In the `vStitch` base prompt, change "CONTENT DENSITY" from "ABSOLUTE ZERO empty space" to a balanced approach: "60% visual content (product photos, icons, graphics) / 40% text" 
- Remove or soften "INFOGRAPHIC-DENSE" instruction — replace with "magazine editorial" density
- Reduce mandatory density elements: remove "PROGRESS BARS / VISUAL METERS", "COMPARISON MICRO-GRAPHICS", "MINI INFO STRIPS" — these create text clutter
- Add explicit instruction: "Leave breathing room between text elements. White space is premium, not wasted."
- Reduce max text elements per zone from "4-5" to "3-4"

### 4. Improve section ordering for better conversion flow
- Reorder the block compositions for a professional sales funnel:
  - **Block 1**: Hero + Price (first impression, emotional hook)
  - **Block 2**: Features + Before/After (rational justification)
  - **Block 3**: Social proof + Reviews (trust building)
  - **Block 4**: Shipping/COD + Guarantee (objection removal)
  - **Block 5**: Offer stack + CTA (close the sale)
- This is already roughly the order, but clean up the mixing (e.g., don't put comparison tables mid-flow)

### 5. Strengthen the English stripping for RTL
- Add more patterns to `stripLeakySceneLabels`: "INFOGRAPHIC", "PAYMENT", "TRUST", "CREDIT"
- In the text copy prompt, add explicit instruction: "Never include English product feature names like 'TURBO', 'Water Modes' etc. — translate ALL product terminology to the target language"

## Files Modified
- `supabase/functions/generate-landing-images/index.ts` — all changes in one file

