
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS payout_method text DEFAULT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS payout_account text DEFAULT NULL;
