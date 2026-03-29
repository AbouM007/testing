

## Add Captions Option to HG Video Ads via Prompt

The simplest and fastest approach: add captions as a **prompt instruction** to the HeyGen Video Agent. No client-side rendering needed — HeyGen's agent can generate captions natively when instructed via prompt.

### What Changes

1. **Intake form** — Add a "Show Captions" toggle (checkbox/switch) in the HG Video Ad intake form so users can choose whether the video has captions or not. Default: OFF (current behavior).

2. **Pass the flag through the pipeline** — Store `showCaptions` in `text_content.intake_inputs` and pass it to the prompt builder.

3. **Update the HeyGen prompt** — In `buildHeyGenPromptWithTimeline`:
   - If `showCaptions` is ON: replace the "NO captions" rule with an instruction like: *"Add dynamic word-by-word captions/subtitles at the bottom of the video that follow the narration in real-time. Use bold white text with a dark background for readability."*
   - If OFF: keep the current "NO captions, NO subtitles" rule.

### Files to Edit
- `supabase/functions/generate-hg-video-ad/index.ts` — Accept `showCaptions` param, conditionally include/exclude caption instruction in prompt
- `src/components/VideoIntakeForm.tsx` (or the HG-specific intake) — Add a "Show Captions" toggle
- The page that calls the edge function — Pass `showCaptions` in the request body

### No Client-Side Work Needed
HeyGen's Video Agent handles the caption rendering directly in the video output. No ffmpeg, no overlays, no extra processing time.

