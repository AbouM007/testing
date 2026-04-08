INSERT INTO public.app_settings (key, value)
VALUES ('dodo_enabled', 'true')
ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = now();