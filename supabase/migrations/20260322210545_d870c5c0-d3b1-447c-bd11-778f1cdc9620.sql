
CREATE OR REPLACE FUNCTION public.deduct_ad_credit(p_user_id uuid, p_project_id uuid DEFAULT NULL::uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  current_credits numeric;
BEGIN
  SELECT credits INTO current_credits FROM profiles WHERE id = p_user_id FOR UPDATE;
  IF current_credits IS NULL OR current_credits < 3 THEN
    RETURN false;
  END IF;
  UPDATE profiles SET credits = credits - 3, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description, project_id)
    VALUES (p_user_id, -3, 'ad_usage', 'Ad image generation (3 credits)', p_project_id);
  RETURN true;
END;
$function$;
