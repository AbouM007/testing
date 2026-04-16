

# Fix UGC Video: Authentic Dialect Voice-Over + Enhanced B-Roll

## Problems
1. **Robotic voice-over**: The prompt enforces `speed: 1.2x` which distorts natural speech rhythm. The `DIALECT_DIRECTIVES` are too short — HeyGen needs detailed phonetic and reading-style instructions so the avatar **reads the script the way a native local speaker would naturally say it**.
2. **Bad B-roll**: HeyGen generates generic stock-style cutaways. The B-roll instructions need to be far more specific — tying each B-roll moment to the **exact product** and **exact usage scenario** so HeyGen generates relevant product demonstration footage.

## Changes (single file: `supabase/functions/generate-hg-video-ad/index.ts`)

### 1. Voice-Over: Enforce Native Dialect Reading Style

**Remove all `speed: 1.2x` / `speed 1.2` references** (~6 occurrences across `generateHeyGenPrompt` and `buildHeyGenPromptWithTimeline`). Forced speed distorts dialect cadence.

**Expand `DIALECT_DIRECTIVES`** from one-liners to rich phonetic reading instructions. Example for Moroccan Darija:

Current (line 101):
> "Speak ONLY in Moroccan Darija. Use: دابا, بزاف, مزيان, واخا, شنو, غادي. Sound like a native Moroccan from Casablanca."

Replace with:
> "Read the script EXACTLY as a native Moroccan Darija speaker from Casablanca would say it in a casual conversation with a friend. Pronunciation rules: pronounce 'ق' as a glottal stop (not 'qaf'), merge French-borrowed words naturally (تليفون, فارماسي, طوموبيل). Rhythm: use the natural Moroccan melodic speech pattern — rising intonation mid-sentence, soft falling at the end. Contractions: use natural Darija contractions (ماشي not ليس, كيفاش not كيف). Filler words: add natural Moroccan fillers like 'يعني' and 'والله' where they'd naturally appear. Tone: warm, excited, genuine — like recommending something to a close friend. NOT formal Arabic. NOT news-style. NOT robotic."

Same approach for Egyptian (Cairo street cadence, 'ازيك' fillers), Gulf (Khaliji drawl, 'يالله' fillers), Levantine (quick rhythmic pace, 'يعني' fillers), etc.

**Replace VOICE SETTINGS section** in both prompt builders:
- Remove: `SPEED: 1.2 (speak 20% faster than default — this is mandatory)`
- Add: `SPEED: Natural conversational pace (do NOT speed up or slow down artificially)`
- Add: `READING STYLE: The avatar must read the script the way a REAL ${targetCountry} person would naturally say these words out loud. Match the local speech rhythm, pronunciation patterns, and emotional cadence of ${dialect}. The delivery must sound indistinguishable from a real native speaker recording a selfie video.`

### 2. B-Roll: Product-Specific Enhancement

**Do NOT remove B-roll** — instead make the instructions hyper-specific to the actual product.

**In `generateHeyGenPrompt` (meta-prompt section 6)**, replace generic B-roll instruction:
- Current: `"B-ROLL DIRECTIONS — use these specific shots: "${args.brollVisual}""`
- New: `"B-ROLL DIRECTIONS — Generate B-roll that shows the EXACT product from the uploaded reference images being actively used/demonstrated. Specific shots: "${args.brollVisual}". The B-roll must show: (1) Close-up of hands physically using/applying/opening the product, (2) The product in its real-world usage context (e.g., skincare being applied to skin, a blender mixing ingredients, a phone showing its screen). The product in B-roll MUST match the uploaded product image exactly — same packaging, same colors, same labels. NO generic stock footage. NO similar-looking products. NO static product photos with zoom effects."`

**In `buildHeyGenPromptWithTimeline` (static template, line 1112)**, replace the B-roll paragraph:
- Current: `"B-roll segments MUST be real video footage showing the EXACT same product..."`
- New: More detailed instructions that specify:
  - B-roll must show the **exact uploaded product** being physically used
  - Each B-roll clip should demonstrate a specific benefit/feature from the selling points
  - B-roll should show hands-on interaction: unboxing, applying, pouring, wearing, etc.
  - Product packaging/labels must be visible and match the reference images
  - Keep B-roll clips short (2-4 seconds) and always return to presenter

**In timeline generation prompt** (line 710-711), strengthen B-roll scene descriptions:
- Add: `"When a scene includes B-roll or product demonstration, describe EXACTLY what the product looks like and HOW it is being used — e.g., 'Close-up of hands squeezing the white tube of cream and applying it to forearm skin' NOT just 'product being used'."`

### 3. Timeline: Reinforce Natural Reading Flow

In the timeline prompt, add after line 706:
- `"The narration for each scene should be written as natural speech — the way a real person from ${targetCountry} would actually SAY these words, not how they'd be written formally."`

### Files Modified
1. `supabase/functions/generate-hg-video-ad/index.ts` — All changes above

### Deployment
Deploy `generate-hg-video-ad` after changes.

