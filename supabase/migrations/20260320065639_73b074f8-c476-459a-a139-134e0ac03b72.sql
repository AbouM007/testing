ALTER TABLE public.projects
ADD COLUMN IF NOT EXISTS generation_flow text;

COMMENT ON COLUMN public.projects.generation_flow IS 'Onboarding flow used when this project was created: subscribe or watermark';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'projects_generation_flow_valid'
  ) THEN
    ALTER TABLE public.projects
    ADD CONSTRAINT projects_generation_flow_valid
    CHECK (generation_flow IS NULL OR generation_flow IN ('subscribe', 'watermark'));
  END IF;
END $$;

UPDATE public.projects
SET generation_flow = 'subscribe'
WHERE generation_flow IS NULL
  AND status = 'pending_payment';