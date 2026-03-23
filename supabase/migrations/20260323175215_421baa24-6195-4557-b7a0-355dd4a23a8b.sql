UPDATE projects
SET generated_images = jsonb_set(
  generated_images,
  '{0,videoUrl}',
  to_jsonb('https://yhcyzmdyevqcjmgvnvxz.supabase.co/storage/v1/object/public/landing-images/video-ads/820a4498-0301-4780-8be0-aa3aa5c4c77d/scene-0-video-raw.mp4'::text)
),
updated_at = now()
WHERE id = '820a4498-0301-4780-8be0-aa3aa5c4c77d';