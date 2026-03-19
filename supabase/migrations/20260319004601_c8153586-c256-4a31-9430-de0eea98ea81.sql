
CREATE OR REPLACE FUNCTION public.check_publish_plan()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  user_plan text;
BEGIN
  -- Only check when status is being changed to 'published'
  IF NEW.status = 'published' AND (OLD.status IS DISTINCT FROM 'published') THEN
    SELECT plan INTO user_plan FROM profiles WHERE id = NEW.user_id;
    -- Solo Seller and above can publish
    IF user_plan IS NULL OR user_plan NOT IN ('solo_seller', 'growth_master', 'agency_elite', 'pro', 'team', 'studio') THEN
      RAISE EXCEPTION 'Publishing requires Solo Seller plan or above. Current plan: %', COALESCE(user_plan, 'unknown');
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
