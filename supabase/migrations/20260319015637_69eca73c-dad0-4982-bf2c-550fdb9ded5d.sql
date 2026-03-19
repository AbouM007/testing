
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS billing_period text NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS last_credit_refresh timestamp with time zone;
