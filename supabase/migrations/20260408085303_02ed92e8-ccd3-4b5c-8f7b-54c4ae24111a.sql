
-- Add DodoPayments columns to pricing_plans
ALTER TABLE public.pricing_plans
  ADD COLUMN IF NOT EXISTS dodo_product_id text,
  ADD COLUMN IF NOT EXISTS dodo_product_id_yearly text;

-- Rename test plan and clear FastSpring paths
UPDATE public.pricing_plans
SET name = 'test_dodopayments',
    fastspring_product_path = NULL,
    fastspring_product_path_yearly = NULL,
    updated_at = now()
WHERE name = 'test_fastspring';
