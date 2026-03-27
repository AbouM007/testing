-- Refund stuck generating projects and mark as failed

SELECT public.add_credits('62aeb488-0d70-4874-a196-ee2bedae7766'::uuid, 8, 'refund', 'Refund: stuck generating project (deploy issue)', NULL);
SELECT public.add_credits('ac4f7e8a-42ae-4334-8097-92bd0597dc25'::uuid, 10, 'refund', 'Refund: stuck generating project (deploy issue)', NULL);
SELECT public.add_credits('e68667ec-f6c5-4f5b-bfc4-39ef69efe23b'::uuid, 8, 'refund', 'Refund: stuck generating project (deploy issue)', NULL);
SELECT public.add_credits('91dc3e53-1f74-4510-aaa0-57b6b971952f'::uuid, 5, 'refund', 'Refund: stuck generating project (deploy issue)', NULL);
SELECT public.add_credits('dc2d092f-0ba2-4b74-b536-a86c1b6de96c'::uuid, 10, 'refund', 'Refund: 2 stuck generating projects (deploy issue)', NULL);
SELECT public.add_credits('20493a5f-5eee-460d-946e-4826e987cb53'::uuid, 5, 'refund', 'Refund: stuck generating project (deploy issue)', NULL);
SELECT public.add_credits('7b2070e5-77f9-4df6-a8ce-6330d8f24da6'::uuid, 5, 'refund', 'Refund: stuck generating project (deploy issue)', NULL);
SELECT public.add_credits('0f7deccc-02b1-4f9d-8fa5-61ba4b5a5848'::uuid, 5, 'refund', 'Refund: stuck generating project (deploy issue)', NULL);
SELECT public.add_credits('abcf93dc-bd03-4703-a615-37ee5261bc8d'::uuid, 5, 'refund', 'Refund: stuck generating project (deploy issue)', NULL);
SELECT public.add_credits('cb04fa5d-8ad1-4204-925a-0f743699070a'::uuid, 10, 'refund', 'Refund: stuck generating project (deploy issue)', NULL);

UPDATE projects SET status = 'failed', updated_at = now() WHERE status = 'generating';