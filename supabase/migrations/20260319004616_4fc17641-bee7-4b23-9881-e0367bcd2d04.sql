
CREATE OR REPLACE FUNCTION public.protect_pixel_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  user_plan text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  IF (NEW.pixel_facebook IS DISTINCT FROM OLD.pixel_facebook)
     OR (NEW.pixel_tiktok IS DISTINCT FROM OLD.pixel_tiktok)
     OR (NEW.pixel_snapchat IS DISTINCT FROM OLD.pixel_snapchat)
     OR (NEW.pixel_google IS DISTINCT FROM OLD.pixel_google)
  THEN
    SELECT plan INTO user_plan FROM profiles WHERE id = auth.uid();
    -- Solo Seller and above can use tracking pixels
    IF user_plan IS NULL OR user_plan NOT IN ('solo_seller', 'growth_master', 'agency_elite', 'pro', 'team', 'studio') THEN
      RAISE EXCEPTION 'Tracking pixels require Solo Seller plan or above';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
