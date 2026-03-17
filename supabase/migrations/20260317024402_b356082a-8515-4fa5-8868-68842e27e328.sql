
-- Add generation_blocked columns to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS generation_blocked boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS generation_block_reason text;

-- Create generation_failures table
CREATE TABLE public.generation_failures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid,
  error_summary text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.generation_failures ENABLE ROW LEVEL SECURITY;

-- Admins can read all failures
CREATE POLICY "Admins can read all generation failures"
  ON public.generation_failures FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Service role can insert failures
CREATE POLICY "Service role can insert generation failures"
  ON public.generation_failures FOR INSERT
  TO public
  WITH CHECK (auth.role() = 'service_role'::text);

-- Admins can delete failures (for cleanup)
CREATE POLICY "Admins can delete generation failures"
  ON public.generation_failures FOR DELETE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));
