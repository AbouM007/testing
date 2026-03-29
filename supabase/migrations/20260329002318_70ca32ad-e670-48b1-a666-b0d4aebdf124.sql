UPDATE projects SET 
  generated_images = jsonb_set(
    COALESCE(generated_images, '[{}]'::jsonb),
    '{0,videoUrl}',
    to_jsonb('https://yhcyzmdyevqcjmgvnvxz.supabase.co/storage/v1/object/public/landing-images/video-ads/' || id::text || '/heygen-final.mp4')
  )
WHERE id IN ('eecf1c21-fcbf-46d3-9f11-bf6bca8c42e2', '23a71745-56bb-47c9-95e2-3ce9b449bf76', 'fb703b10-9177-453c-895a-b45843db8b74');