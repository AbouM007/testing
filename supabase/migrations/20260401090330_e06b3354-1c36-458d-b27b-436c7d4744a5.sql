
-- Add status column to orders with default 'new'
ALTER TABLE public.orders ADD COLUMN status text NOT NULL DEFAULT 'new';

-- Allow authenticated project owners to update their orders
CREATE POLICY "Owners can update own project orders"
ON public.orders
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id::text = orders.project_id
    AND projects.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id::text = orders.project_id
    AND projects.user_id = auth.uid()
  )
);

-- Allow authenticated project owners to delete their orders
CREATE POLICY "Owners can delete own project orders"
ON public.orders
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM projects
    WHERE projects.id::text = orders.project_id
    AND projects.user_id = auth.uid()
  )
);

-- Allow admins to update/delete orders
CREATE POLICY "Admins can update orders"
ON public.orders
FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'admin'))
WITH CHECK (has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete orders"
ON public.orders
FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'));
