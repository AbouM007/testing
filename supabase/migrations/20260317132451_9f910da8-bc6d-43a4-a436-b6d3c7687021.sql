
ALTER TABLE public.pricing_plans ADD COLUMN IF NOT EXISTS paddle_price_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS paddle_customer_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS paddle_subscription_id TEXT;
