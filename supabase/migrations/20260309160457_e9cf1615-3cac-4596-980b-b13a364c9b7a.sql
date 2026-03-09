CREATE POLICY "Public can read published projects"
ON public.projects
FOR SELECT
TO anon
USING (status = 'published');