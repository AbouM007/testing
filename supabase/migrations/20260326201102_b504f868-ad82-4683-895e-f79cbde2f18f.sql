
DROP FUNCTION IF EXISTS public.deduct_credit(uuid);
DROP FUNCTION IF EXISTS public.deduct_credit(uuid, uuid);
DROP FUNCTION IF EXISTS public.deduct_credit(uuid, uuid, integer);

CREATE OR REPLACE FUNCTION public.deduct_credit(p_user_id uuid, p_project_id uuid DEFAULT NULL::uuid, p_amount integer DEFAULT 5)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_credits numeric;
BEGIN
  SELECT credits INTO current_credits FROM profiles WHERE id = p_user_id FOR UPDATE;
  IF current_credits IS NULL OR current_credits < p_amount THEN
    RETURN false;
  END IF;
  UPDATE profiles SET credits = credits - p_amount, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description, project_id)
    VALUES (p_user_id, -p_amount, 'usage', 'Generation (' || p_amount || ' credits)', p_project_id);
  RETURN true;
END;
$function$;
