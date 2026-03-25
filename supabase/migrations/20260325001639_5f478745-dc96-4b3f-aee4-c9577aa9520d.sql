
UPDATE projects SET status = 'failed', updated_at = now() WHERE id = '41e4c90a-6585-452b-83d2-ef5a45e460a8';
SELECT public.add_credits('0d8788a8-1521-4a95-8001-cca14e025d74'::uuid, 12, 'refund', 'Video ad generation failed (Kie.ai insufficient credits) — refund');
