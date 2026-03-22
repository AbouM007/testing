
CREATE TABLE public.site_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL,
  user_id uuid,
  page_path text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX idx_site_visits_created_at ON public.site_visits (created_at);
CREATE INDEX idx_site_visits_visitor_id ON public.site_visits (visitor_id);

ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can insert site visits"
ON public.site_visits FOR INSERT
TO anon, authenticated
WITH CHECK (true);

CREATE POLICY "Admins can read all site visits"
ON public.site_visits FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
