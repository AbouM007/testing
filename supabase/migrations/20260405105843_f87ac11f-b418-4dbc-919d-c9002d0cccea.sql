
-- 1. Add pricing_model and quota_projects to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pricing_model text NOT NULL DEFAULT 'projects',
  ADD COLUMN IF NOT EXISTS quota_projects integer NOT NULL DEFAULT 0;

-- 2. Add quota_projects to pricing_plans
ALTER TABLE public.pricing_plans
  ADD COLUMN IF NOT EXISTS quota_projects integer NOT NULL DEFAULT 0;

-- 3. Set existing paying users to 'credits' model
-- Users who have any credit_transactions OR a non-free plan
UPDATE public.profiles
SET pricing_model = 'credits'
WHERE id IN (
  SELECT DISTINCT user_id FROM public.credit_transactions
)
OR (plan IS NOT NULL AND plan != 'free' AND plan != '');

-- 4. Set quota_projects on pricing_plans
UPDATE public.pricing_plans SET quota_projects = 3 WHERE lower(name) IN ('starter', 'tester', 'quick_start');
UPDATE public.pricing_plans SET quota_projects = 15 WHERE lower(name) IN ('seller', 'solo_seller');
UPDATE public.pricing_plans SET quota_projects = 30 WHERE lower(name) IN ('growth', 'pro', 'growth_master');
UPDATE public.pricing_plans SET quota_projects = 80 WHERE lower(name) IN ('agency', 'agency_elite', 'expert');

-- 5. Create deduct_project_quota RPC
CREATE OR REPLACE FUNCTION public.deduct_project_quota(
  p_user_id uuid,
  p_amount integer,
  p_project_id uuid DEFAULT NULL,
  p_description text DEFAULT 'Project generation'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_quota integer;
BEGIN
  SELECT quota_projects INTO current_quota FROM profiles WHERE id = p_user_id FOR UPDATE;
  IF current_quota IS NULL OR current_quota < p_amount THEN
    RETURN false;
  END IF;
  UPDATE profiles SET quota_projects = quota_projects - p_amount, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description, project_id)
    VALUES (p_user_id, -p_amount, 'project_usage', p_description, p_project_id);
  RETURN true;
END;
$$;

-- 6. Create add_project_quota RPC (for webhooks to grant quota)
CREATE OR REPLACE FUNCTION public.add_project_quota(
  p_user_id uuid,
  p_amount integer,
  p_type text,
  p_description text,
  p_performed_by uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE profiles SET quota_projects = quota_projects + p_amount, updated_at = now() WHERE id = p_user_id;
  INSERT INTO credit_transactions (user_id, amount, type, description, performed_by)
    VALUES (p_user_id, p_amount, p_type, p_description, p_performed_by);
END;
$$;

-- 7. Update protect_profile_fields to also protect pricing_model and quota_projects
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF current_user = 'postgres' THEN
    RETURN NEW;
  END IF;

  IF has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  IF NEW.credits IS DISTINCT FROM OLD.credits THEN
    RAISE EXCEPTION 'You are not allowed to modify credits';
  END IF;

  IF NEW.plan IS DISTINCT FROM OLD.plan THEN
    RAISE EXCEPTION 'You are not allowed to modify plan';
  END IF;

  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    RAISE EXCEPTION 'You are not allowed to modify admin status';
  END IF;

  IF NEW.pricing_model IS DISTINCT FROM OLD.pricing_model THEN
    RAISE EXCEPTION 'You are not allowed to modify pricing_model';
  END IF;

  IF NEW.quota_projects IS DISTINCT FROM OLD.quota_projects THEN
    RAISE EXCEPTION 'You are not allowed to modify quota_projects';
  END IF;

  RETURN NEW;
END;
$$;
