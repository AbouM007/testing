-- Add FastSpring columns to pricing_plans
ALTER TABLE public.pricing_plans
  ADD COLUMN IF NOT EXISTS fastspring_product_path text,
  ADD COLUMN IF NOT EXISTS fastspring_product_path_yearly text,
  ADD COLUMN IF NOT EXISTS admin_only boolean NOT NULL DEFAULT false;

-- Insert the hidden test plan
INSERT INTO public.pricing_plans (
  name, credits, price_mad, price_per_lp, quota_projects, features,
  is_active, is_popular, sort_order, admin_only, billing_period
) VALUES (
  'test_fastspring', 0, 0.99, 0.99, 1,
  '["FastSpring test plan","1 project included","Admin only"]'::jsonb,
  true, false, 99, true, 'monthly'
);

-- Insert app_settings for FastSpring
INSERT INTO public.app_settings (key, value)
VALUES
  ('fastspring_enabled', 'true'),
  ('fastspring_storefront_path', '')
ON CONFLICT DO NOTHING;