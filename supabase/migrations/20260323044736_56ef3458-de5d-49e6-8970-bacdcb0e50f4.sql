
UPDATE projects 
SET status = 'failed', updated_at = now() 
WHERE id = 'c02e4508-fadc-45fa-bfb1-36afe1db8d9f' AND status = 'generating';

SELECT public.add_credits(
  (SELECT user_id FROM projects WHERE id = 'c02e4508-fadc-45fa-bfb1-36afe1db8d9f'),
  12,
  'refund',
  'Video ad generation failed (API quota exhausted) — refund'
);

INSERT INTO generation_failures (project_id, user_id, error_summary)
VALUES (
  'c02e4508-fadc-45fa-bfb1-36afe1db8d9f',
  (SELECT user_id FROM projects WHERE id = 'c02e4508-fadc-45fa-bfb1-36afe1db8d9f'),
  'Veo API quota exhausted (429) — manual cleanup'
);
