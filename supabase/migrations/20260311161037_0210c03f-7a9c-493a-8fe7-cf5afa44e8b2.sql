
-- Protect pixel columns: only Team+ plan users can set tracking pixels
CREATE OR REPLACE FUNCTION public.protect_pixel_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  user_plan text;
BEGIN
  -- If no authenticated user (service role), allow
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- If admin, allow
  IF has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  -- Check if any pixel field is being changed
  IF (NEW.pixel_facebook IS DISTINCT FROM OLD.pixel_facebook)
     OR (NEW.pixel_tiktok IS DISTINCT FROM OLD.pixel_tiktok)
     OR (NEW.pixel_snapchat IS DISTINCT FROM OLD.pixel_snapchat)
     OR (NEW.pixel_google IS DISTINCT FROM OLD.pixel_google)
  THEN
    SELECT plan INTO user_plan FROM profiles WHERE id = auth.uid();
    IF user_plan IS NULL OR user_plan NOT IN ('team', 'studio') THEN
      RAISE EXCEPTION 'Tracking pixels require Team plan or above';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_pixel_plan
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_pixel_fields();
