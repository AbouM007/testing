UPDATE public.pricing_plans
SET admin_only = true,
    updated_at = now()
WHERE id = '9ed102ca-26da-48b2-ad8b-9dce6aae5a6a';

DROP POLICY IF EXISTS "Anyone can read active plans" ON public.pricing_plans;

CREATE POLICY "Anyone can read public active plans"
ON public.pricing_plans
FOR SELECT
TO anon, authenticated
USING (is_active = true AND admin_only = false);

CREATE POLICY "Admins can read admin-only plans"
ON public.pricing_plans
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::public.app_role));