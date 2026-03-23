
UPDATE projects SET status = 'failed', updated_at = now() WHERE id = '470bf141-171c-4ad8-90fc-6e255308b59f';
SELECT public.add_credits('0d8788a8-1521-4a95-8001-cca14e025d74'::uuid, 12, 'refund', 'Video ad generation failed (function not deployed) — refund');
