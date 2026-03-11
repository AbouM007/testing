
-- Add context columns to credit_transactions
ALTER TABLE public.credit_transactions ADD COLUMN IF NOT EXISTS project_id uuid NULL;
ALTER TABLE public.credit_transactions ADD COLUMN IF NOT EXISTS performed_by uuid NULL;

-- Admin can read all credit transactions
CREATE POLICY "Admins can read all transactions"
  ON public.credit_transactions FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Update deduct_credit to accept project_id
CREATE OR REPLACE FUNCTION public.deduct_credit(p_user_id uuid, p_project_id uuid DEFAULT NULL)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_credits numeric;
BEGIN
  SELECT credits INTO current_credits FROM profiles WHERE id = p_user_id FOR UPDATE;
  IF current_credits IS NULL OR current_credits < 5 THEN
    RETURN false;
  END IF;
  UPDATE profiles SET credits = credits - 5, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description, project_id)
    VALUES (p_user_id, -5, 'usage', 'Landing page generation (5 credits)', p_project_id);
  RETURN true;
END;
$function$;

-- Update deduct_edit_credit to accept project_id
CREATE OR REPLACE FUNCTION public.deduct_edit_credit(p_user_id uuid, p_project_id uuid DEFAULT NULL)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_credits numeric;
BEGIN
  SELECT credits INTO current_credits FROM profiles WHERE id = p_user_id FOR UPDATE;
  IF current_credits IS NULL OR current_credits < 1 THEN
    RETURN false;
  END IF;
  UPDATE profiles SET credits = credits - 1, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description, project_id)
    VALUES (p_user_id, -1, 'edit_usage', 'Landing page image edit (1 credit)', p_project_id);
  RETURN true;
END;
$function$;

-- Update add_credits to accept performed_by
CREATE OR REPLACE FUNCTION public.add_credits(p_user_id uuid, p_amount integer, p_type text, p_description text, p_performed_by uuid DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE profiles SET credits = credits + p_amount, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description, performed_by)
    VALUES (p_user_id, p_amount, p_type, p_description, p_performed_by);
END;
$function$;
