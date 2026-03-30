CREATE TABLE public.script_generation_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  request_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing',
  request_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  scripts JSONB,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT script_generation_jobs_status_check CHECK (status IN ('processing', 'completed', 'failed')),
  CONSTRAINT script_generation_jobs_user_hash_key UNIQUE (user_id, request_hash)
);

ALTER TABLE public.script_generation_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own script jobs"
ON public.script_generation_jobs
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own script jobs"
ON public.script_generation_jobs
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own script jobs"
ON public.script_generation_jobs
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_script_generation_jobs_user_created_at
ON public.script_generation_jobs (user_id, created_at DESC);

CREATE INDEX idx_script_generation_jobs_status_updated_at
ON public.script_generation_jobs (status, updated_at DESC);

CREATE OR REPLACE FUNCTION public.update_script_generation_jobs_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_script_generation_jobs_updated_at
BEFORE UPDATE ON public.script_generation_jobs
FOR EACH ROW
EXECUTE FUNCTION public.update_script_generation_jobs_updated_at();