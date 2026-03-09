CREATE POLICY "Authenticated users can upload to landing-images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'landing-images');

CREATE POLICY "Authenticated users can update in landing-images"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'landing-images')
WITH CHECK (bucket_id = 'landing-images');