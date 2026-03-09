
-- Change credits column to support decimal values
ALTER TABLE public.profiles ALTER COLUMN credits TYPE numeric USING credits::numeric;

-- Create function to deduct 0.2 credits for edits
CREATE OR REPLACE FUNCTION public.deduct_edit_credit(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_credits numeric;
BEGIN
  SELECT credits INTO current_credits FROM profiles WHERE id = p_user_id FOR UPDATE;
  IF current_credits IS NULL OR current_credits < 0.2 THEN
    RETURN false;
  END IF;
  UPDATE profiles SET credits = credits - 0.2, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description)
    VALUES (p_user_id, -1, 'edit_usage', 'Landing page image edit (0.2 credit)');
  RETURN true;
END;
$$;

-- Update deduct_credit to work with numeric too
CREATE OR REPLACE FUNCTION public.deduct_credit(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_credits numeric;
BEGIN
  SELECT credits INTO current_credits FROM profiles WHERE id = p_user_id FOR UPDATE;
  IF current_credits IS NULL OR current_credits < 1 THEN
    RETURN false;
  END IF;
  UPDATE profiles SET credits = credits - 1, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description)
    VALUES (p_user_id, -1, 'usage', 'Landing page generation');
  RETURN true;
END;
$$;

-- Update add_credits to work with numeric
CREATE OR REPLACE FUNCTION public.add_credits(p_user_id uuid, p_amount integer, p_type text, p_description text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE profiles SET credits = credits + p_amount, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description)
    VALUES (p_user_id, p_amount, p_type, p_description);
END;
$$;
