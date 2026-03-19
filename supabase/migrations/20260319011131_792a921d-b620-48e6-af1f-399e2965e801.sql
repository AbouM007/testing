ALTER TABLE public.pricing_plans 
  ADD COLUMN IF NOT EXISTS stripe_price_id_yearly text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS paddle_price_id_yearly text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS whop_plan_id_yearly text DEFAULT NULL;