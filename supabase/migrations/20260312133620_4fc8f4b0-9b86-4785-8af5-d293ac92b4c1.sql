
CREATE TABLE public.generation_costs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL,
  call_type TEXT NOT NULL DEFAULT 'image',
  model TEXT NOT NULL,
  block_index INTEGER,
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.generation_costs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read all generation costs"
  ON public.generation_costs
  FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Service role can insert costs"
  ON public.generation_costs
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE INDEX idx_generation_costs_project_id ON public.generation_costs(project_id);
