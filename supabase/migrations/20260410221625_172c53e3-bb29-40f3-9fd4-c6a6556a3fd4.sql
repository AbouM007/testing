
CREATE OR REPLACE FUNCTION public.update_referral_code(p_user_id uuid, p_new_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_clean text;
  v_taken boolean;
BEGIN
  v_clean := lower(trim(p_new_code));

  IF length(v_clean) < 3 OR length(v_clean) > 20 THEN
    RETURN false;
  END IF;

  IF v_clean !~ '^[a-z0-9_-]+$' THEN
    RETURN false;
  END IF;

  SELECT EXISTS(
    SELECT 1 FROM profiles WHERE referral_code = v_clean AND id != p_user_id
  ) INTO v_taken;

  IF v_taken THEN
    RETURN false;
  END IF;

  UPDATE profiles SET referral_code = v_clean, updated_at = now() WHERE id = p_user_id;
  RETURN true;
END;
$$;
