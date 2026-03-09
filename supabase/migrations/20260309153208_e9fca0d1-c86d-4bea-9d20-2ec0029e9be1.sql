
-- Allow admins to delete plans
CREATE POLICY "Admins can delete plans"
  ON public.pricing_plans FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
