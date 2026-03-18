
ALTER TABLE public.pricing_plans ADD COLUMN IF NOT EXISTS whop_plan_id text DEFAULT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS whop_membership_id text DEFAULT NULL;
