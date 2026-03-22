

# Add Video Ad Generation Flow

## Overview
Add a third creation type "Video Ad" to the `/new` page. This is a multi-step AI-powered flow: product intake → market settings + dialect → video preferences (type, size, length, presenter) → AI script selection → AI timeline review → generation. The video is displayed in a dedicated preview mode with download.

## Flow (6 Steps)

```text
Step 0: Product URL fetch + confirm (reuse existing logic)
Step 1: Country, Language, Dialect (Arabic → Darija/Egyptian/Saudi/etc.)
Step 2: Video type (UGC/Review/Promotional/Unboxing), Size (9:16, 3:4, 16:9), Length (15s/30s/60s), Presenter gender (Male/Female), Age range
Step 3: AI generates 3 script options → user picks one or edits
Step 4: AI generates detailed timeline (second-by-second) → user reviews
Step 5: Click Generate → video generation begins
```

## Changes

### 1. Types (`src/types/project.ts`)
- Add `VideoAdSize`: `'9:16' | '3:4' | '16:9'`
- Add `VideoAdLength`: `15 | 30 | 60`
- Add `VideoAdType`: `'ugc' | 'review' | 'promotional' | 'unboxing'`
- Add `PresenterGender`: `'male' | 'female'`
- Add `AgeRange`: `'18-25' | '25-35' | '35-45' | '45+'`
- Add `VideoIntakeFormData` interface with all fields
- Add `VIDEO_AD_CREDIT_COST` constant (decide cost, suggest 10-15 credits)
- Add `VIDEO_SIZES`, `VIDEO_LENGTHS`, `VIDEO_TYPES` arrays with labels/descriptions
- Add `ARABIC_DIALECTS` array: `['Moroccan Darija', 'Egyptian Arabic', 'Saudi Arabic', 'Levantine Arabic', 'Gulf Arabic', 'Tunisian Arabic', 'Algerian Arabic']`

### 2. Update CreationTypeSidebar (`src/components/CreationTypeSidebar.tsx`)
- Add `'video'` to `CreationType`: `'lp' | 'ad' | 'video'`
- Add third menu item: Video icon, "Video Ad", "AI-generated video ad with script"
- Mobile: 3 horizontal pills instead of 2

### 3. Create VideoIntakeForm (`src/components/VideoIntakeForm.tsx`)
Multi-step form component (6 steps):

- **Step 0**: Product URL fetch + manual entry + image upload (reuse same logic from IntakeForm/AdImageIntakeForm)
- **Step 1**: Country selector, Language selector, **Dialect sub-selector** (only shown when language contains "Arabic" — shows Moroccan Darija, Egyptian, Saudi, etc.)
- **Step 2**: Video configuration grid:
  - Video Type: 4 cards (UGC, Review, Promotional, Unboxing) with icons and descriptions
  - Video Size: 3 options (9:16 Story, 3:4 Portrait, 16:9 Landscape)
  - Video Length: 3 options (15s, 30s, 60s)
  - Presenter: Male / Female toggle
  - Age Range: dropdown (18-25, 25-35, 35-45, 45+)
- **Step 3**: "Generating scripts..." loading, then displays 3 AI-generated script cards. User can select one or click "Edit" to modify text. Each script shows a title, tone description, and the full script text.
- **Step 4**: Shows the AI-generated timeline (second-by-second breakdown). Read-only view with scene descriptions, visual cues, and audio notes. User reviews and clicks "Generate Video".
- **Step 5**: Generate button with credit cost display.

### 4. Create Script Generation Edge Function (`supabase/functions/generate-video-scripts/index.ts`)
- Accepts: product info, country, language, dialect, video type, length, presenter details
- Uses Lovable AI Gateway (Gemini flash) to generate 3 script options
- Each script: title, tone, full narration text, key selling points
- Returns JSON with 3 scripts via tool calling for structured output

### 5. Create Timeline Generation Edge Function (`supabase/functions/generate-video-timeline/index.ts`)
- Accepts: chosen script + all video settings
- Uses Lovable AI Gateway to generate a detailed second-by-second timeline
- Each entry: timestamp, visual description, text overlay, audio/narration, transition
- Returns structured JSON timeline

### 6. Create Video Generation Edge Function (`supabase/functions/generate-video-ad/index.ts`)
- Accepts: timeline, script, product info, all settings
- Uses Lovable AI Gateway with an image generation model to create scene frames
- Assembles frames into a video (or generates a video storyboard for now — actual video rendering is complex)
- **Realistic approach**: Generate individual scene images for each timeline segment, store them, and create a slideshow-style video OR integrate with an external video API
- Uploads result to `landing-images` bucket under `video-ads/{projectId}/`
- Updates project status to `ready`

### 7. Database Migration
- Add `'video_ad'` to the `projects_generation_flow_valid` constraint
- Add `'video_usage'` to the credit_transactions type check constraint if needed (or reuse `deduct_credit` with custom amount)

### 8. Update NewProject page (`src/pages/NewProject.tsx`)
- Add `'video'` to creationType state
- Add `handleVideoSubmit` handler
- Render `VideoIntakeForm` when `creationType === 'video'`
- Video preview panel on desktop: show placeholder or script preview
- Credit check: use `VIDEO_AD_CREDIT_COST` when video selected

### 9. Update ProjectPreview (`src/pages/ProjectPreview.tsx`)
- Add `video_ad` branch alongside `ad_image`
- Show video player with download button
- Clean UI: no checkout, no publish, just the video + download + project name

### 10. Update Admin Projects (`src/pages/admin/AdminProjects.tsx`)
- Add `video_ad` to `getProjectType` — badge "Video Ad"
- Add credit cost for video type in `getCreditCost`
- Show video-specific inputs in details dialog (video type, size, length, etc.)

## Technical Details

- Script generation uses structured output (tool calling) via Lovable AI Gateway for reliable JSON
- Timeline generation similarly uses structured output
- Video generation is the most complex part — initial implementation will generate scene-by-scene images and combine them. True video generation would require an external video API.
- All edge functions use `LOVABLE_API_KEY` (already configured)
- Dialect field stored in `text_content.intake_inputs.dialect`

## Files Created
- `src/components/VideoIntakeForm.tsx`
- `supabase/functions/generate-video-scripts/index.ts`
- `supabase/functions/generate-video-timeline/index.ts`
- `supabase/functions/generate-video-ad/index.ts`
- Migration SQL

## Files Modified
- `src/types/project.ts`
- `src/components/CreationTypeSidebar.tsx`
- `src/pages/NewProject.tsx`
- `src/pages/ProjectPreview.tsx`
- `src/pages/admin/AdminProjects.tsx`

