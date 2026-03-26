CREATE OR REPLACE FUNCTION public.check_publish_plan()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  user_plan text;
BEGIN
  IF NEW.status = 'published' AND (OLD.status IS DISTINCT FROM 'published') THEN
    SELECT plan INTO user_plan FROM profiles WHERE id = NEW.user_id;
    IF user_plan IS NULL OR user_plan = 'free' THEN
      RAISE EXCEPTION 'Publishing requires a paid plan. Current plan: %', COALESCE(user_plan, 'unknown');
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;