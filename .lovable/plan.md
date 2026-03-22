

## Plan: Improve Arabic Text Quality Without Removing Text

### Problem
The user wants all Arabic text elements to remain visible in the LP — headlines, features, steps, reviews, etc. — but they must be **correctly written Arabic**, not garbled or broken. Previous fixes went too far by removing text; this fix focuses on making the text the image model receives as render-friendly as possible.

### Root Cause
The image model (`gemini-3.1-flash-image-preview`) struggles with Arabic rendering when:
1. Text strings are too long (more connected Arabic glyphs = more errors)
2. Too many text elements compete in one block
3. Uncommon or complex Arabic words are used

The fix is not to remove text, but to make every Arabic string **ultra-short, ultra-simple, and high-frequency** so the image model has the best chance of rendering it correctly.

### Changes (all in `supabase/functions/generate-landing-images/index.ts`)

#### 1. Tighten the text generation prompt for Arabic
- Add explicit instruction: every Arabic field must use only **common, high-frequency Arabic/Darija words** (no rare vocabulary)
- Enforce **maximum 3-4 words per field** for all supporting text (descriptions, steps, trust lines, review chips)
- Add a rule: "If a word has more than 6 connected Arabic letters, split it into shorter words or use a simpler synonym"
- This gives the image model shorter, simpler strings to render

#### 2. Strengthen the QA pass for Arabic rendering quality
- Add a new QA instruction: "Simplify every Arabic phrase to the shortest possible correct form. Prefer 2-word phrases over 4-word phrases. Use only commonly-written Arabic words."
- Add: "Replace any complex or uncommon Arabic word with a simpler, more common synonym"

#### 3. Add a deterministic Arabic simplification pass
After QA, add a code-level check that:
- Flags any Arabic field longer than 5 words and truncates to the first 3-4 words at a word boundary
- This is a safety net — the AI should already produce short text, but this catches edge cases

#### 4. Keep all text fields in RTL Typography (do NOT remove)
- The current `keepForRTL` set already includes most fields — keep it as-is
- Do NOT strip feature descriptions, step descriptions, review chips, or trust lines
- Instead, make sure those fields contain **very short** Arabic text (2-3 words)

#### 5. Update image prompt Arabic instructions
- Change the current instruction from "skip long descriptions" to "render ALL text elements but keep each one to 2-4 words"
- Add: "For Arabic, prefer large bold text with generous spacing between elements — this improves Arabic glyph rendering accuracy"
- Add: "If any Arabic text element cannot be rendered perfectly, attempt it at a larger font size with fewer surrounding elements"

### Files to update
- `supabase/functions/generate-landing-images/index.ts`

### Expected result
- Arabic LPs keep ALL text elements (headlines, features, steps, reviews, trust, etc.)
- Each text element is ultra-short (2-4 words) using common Arabic vocabulary
- Image model has the best possible chance of rendering Arabic correctly
- No cost or speed impact (only prompt text changes, no model changes)

