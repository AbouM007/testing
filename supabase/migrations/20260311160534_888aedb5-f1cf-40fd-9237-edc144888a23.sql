
CREATE OR REPLACE FUNCTION public.check_publish_plan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  user_plan text;
BEGIN
  -- Only check when status is being changed to 'published'
  IF NEW.status = 'published' AND (OLD.status IS DISTINCT FROM 'published') THEN
    SELECT plan INTO user_plan FROM profiles WHERE id = NEW.user_id;
    IF user_plan IS NULL OR user_plan NOT IN ('pro', 'team', 'studio') THEN
      RAISE EXCEPTION 'Publishing requires Pro plan or above. Current plan: %', COALESCE(user_plan, 'unknown');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_publish_plan
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.check_publish_plan();
