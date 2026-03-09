
-- Tighten analytics insert policy to require project_id exists
DROP POLICY "Anyone can insert analytics events" ON public.analytics_events;
CREATE POLICY "Anyone can insert analytics events"
  ON public.analytics_events FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    project_id IS NOT NULL 
    AND event_type IN ('view', 'click', 'order')
    AND EXISTS (SELECT 1 FROM public.projects WHERE id = project_id)
  );
