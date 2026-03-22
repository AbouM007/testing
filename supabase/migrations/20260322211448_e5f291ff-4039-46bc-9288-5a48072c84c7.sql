ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_generation_flow_valid;

ALTER TABLE public.projects
ADD CONSTRAINT projects_generation_flow_valid
CHECK (
  generation_flow IS NULL
  OR generation_flow = ANY (ARRAY['subscribe'::text, 'watermark'::text, 'ad_image'::text])
);