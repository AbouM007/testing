
CREATE TABLE public.orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Anyone can submit an order (public landing pages)
CREATE POLICY "Public can insert orders"
  ON public.orders
  FOR INSERT
  WITH CHECK (true);

-- Only authenticated users can view orders
CREATE POLICY "Authenticated users can view orders"
  ON public.orders
  FOR SELECT
  USING (auth.role() = 'authenticated');
