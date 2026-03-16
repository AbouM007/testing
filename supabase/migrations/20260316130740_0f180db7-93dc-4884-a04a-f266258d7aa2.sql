CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  current_flow text := 'subscribe';
  initial_credits integer := 0;
BEGIN
  SELECT value INTO current_flow
  FROM public.app_settings
  WHERE key = 'onboarding_flow'
  LIMIT 1;

  IF COALESCE(current_flow, 'subscribe') = 'watermark' THEN
    initial_credits := 5;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_url, credits, plan)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', ''),
    initial_credits,
    'free'
  );

  IF initial_credits > 0 THEN
    INSERT INTO public.credit_transactions (user_id, amount, type, description, performed_by)
    VALUES (
      NEW.id,
      initial_credits,
      'admin_gift',
      'Welcome credits (watermark flow)',
      NEW.id
    );
  END IF;

  RETURN NEW;
END;
$function$;