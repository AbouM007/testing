ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_generation_flow_valid;
ALTER TABLE public.projects ADD CONSTRAINT projects_generation_flow_valid
  CHECK (generation_flow IS NULL OR generation_flow = ANY (ARRAY[
    'subscribe','watermark','ad_image','video_ad','test_lp','veo_video_ad','hg_video_ad','ugc_v2_ad','ugc_v3_ad'
  ]));
