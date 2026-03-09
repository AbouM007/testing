-- Fix overly permissive RLS insert policy on orders
DO $$
BEGIN
  DROP POLICY IF EXISTS "Public can insert orders" ON public.orders;
EXCEPTION WHEN undefined_object THEN NULL;
END $$;

CREATE POLICY "Public can insert orders"
ON public.orders
FOR INSERT
TO public
WITH CHECK (
  project_id IS NOT NULL AND btrim(project_id) <> ''
  AND product_name IS NOT NULL AND btrim(product_name) <> ''
  AND full_name IS NOT NULL AND btrim(full_name) <> ''
  AND phone IS NOT NULL AND btrim(phone) <> ''
  AND address IS NOT NULL AND btrim(address) <> ''
);