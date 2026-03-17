
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS generation_cooldown_until timestamp with time zone;
