-- Create video-assets bucket for ElevenLabs audio files
INSERT INTO storage.buckets (id, name, public)
VALUES ('video-assets', 'video-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Public read access
CREATE POLICY "Public read access for video-assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'video-assets');

-- Service role can upload (edge functions use service role)
CREATE POLICY "Service role upload for video-assets"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'video-assets');

-- Service role can delete
CREATE POLICY "Service role delete for video-assets"
ON storage.objects FOR DELETE
USING (bucket_id = 'video-assets');