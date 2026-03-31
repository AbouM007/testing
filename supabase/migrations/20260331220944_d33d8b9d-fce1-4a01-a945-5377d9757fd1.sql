
-- Resolve referral_code to user id (for click tracking and referral attribution)
CREATE OR REPLACE FUNCTION public.resolve_referral_code(p_code text)
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM profiles WHERE referral_code = p_code LIMIT 1;
$$;

-- Attribute a referral (called after signup)
CREATE OR REPLACE FUNCTION public.attribute_referral(p_referral_code text, p_referred_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_referrer_id uuid;
BEGIN
  SELECT id INTO v_referrer_id FROM profiles WHERE referral_code = p_referral_code;
  IF v_referrer_id IS NULL OR v_referrer_id = p_referred_user_id THEN
    RETURN;
  END IF;
  INSERT INTO affiliate_referrals (referrer_id, referred_user_id)
  VALUES (v_referrer_id, p_referred_user_id)
  ON CONFLICT (referred_user_id) DO NOTHING;
END;
$$;

-- Count active subscribers referred by a user
CREATE OR REPLACE FUNCTION public.get_referral_active_subscribers(p_referrer_id uuid)
RETURNS bigint
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)
  FROM affiliate_referrals ar
  JOIN profiles p ON p.id = ar.referred_user_id
  WHERE ar.referrer_id = p_referrer_id
    AND p.plan != 'free'
    AND p.plan != '';
$$;
