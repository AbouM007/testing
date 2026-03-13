ALTER TABLE public.generation_costs 
ADD COLUMN IF NOT EXISTS raw_usage jsonb DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS cost_usd numeric DEFAULT NULL,
ADD COLUMN IF NOT EXISTS response_headers jsonb DEFAULT NULL;