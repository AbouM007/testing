-- Fix stuck generating project and refund credits
UPDATE projects SET status = 'failed', updated_at = now() WHERE id = '4fe0ce39-cf99-4f37-a0a8-00d8726f627b' AND status = 'generating';
SELECT public.add_credits('0d8788a8-1521-4a95-8001-cca14e025d74'::uuid, 5, 'refund', 'Refund: generation timed out (simple LP, 5 credits)', NULL);