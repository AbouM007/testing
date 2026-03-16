
ALTER TABLE pricing_plans ADD COLUMN IF NOT EXISTS stripe_price_id text DEFAULT NULL;
ALTER TABLE pricing_plans ADD COLUMN IF NOT EXISTS billing_period text DEFAULT 'monthly';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS stripe_customer_id text DEFAULT NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS stripe_subscription_id text DEFAULT NULL;
