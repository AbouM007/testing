-- Create a public bucket for generated landing images
insert into storage.buckets (id, name, public)
values ('landing-images', 'landing-images', true)
on conflict (id) do nothing;

-- Public read access for generated images
DO $$
BEGIN
  CREATE POLICY "Public can read landing images"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'landing-images');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;