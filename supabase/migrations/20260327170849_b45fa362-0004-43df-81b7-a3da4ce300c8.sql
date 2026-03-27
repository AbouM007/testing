-- Atomic function to save a single Kie.ai task ID per block to the project record
CREATE OR REPLACE FUNCTION public.save_kie_task(p_project_id uuid, p_block_index int, p_task_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE projects
  SET text_content = jsonb_set(
    jsonb_set(
      COALESCE(text_content, '{}'::jsonb),
      '{kie_tasks}',
      COALESCE(text_content->'kie_tasks', '{}'::jsonb)
    ),
    ARRAY['kie_tasks', p_block_index::text],
    to_jsonb(p_task_id)
  ),
  updated_at = now()
  WHERE id = p_project_id;
END;
$$;