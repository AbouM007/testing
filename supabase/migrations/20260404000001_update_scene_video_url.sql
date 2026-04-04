-- Atomically update a single scene's videoUrl in generated_images and return
-- the count of scenes that now have a videoUrl.  This prevents the race condition
-- where concurrent kie-webhook callbacks all read stale state, overwrite each
-- other, and the merge is never triggered.
CREATE OR REPLACE FUNCTION update_scene_video_url(
  p_project_id uuid,
  p_scene_index int,
  p_video_url   text
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_images    jsonb;
  v_completed int;
BEGIN
  UPDATE projects
  SET
    generated_images = jsonb_set(
      generated_images,
      ARRAY[p_scene_index::text, 'videoUrl'],
      to_jsonb(p_video_url),
      false
    ),
    updated_at = now()
  WHERE id = p_project_id
  RETURNING generated_images INTO v_images;

  SELECT count(*)
  INTO v_completed
  FROM jsonb_array_elements(v_images) AS elem
  WHERE (elem->>'videoUrl') IS NOT NULL
    AND (elem->>'videoUrl') <> '';

  RETURN v_completed;
END;
$$;

GRANT EXECUTE ON FUNCTION update_scene_video_url(uuid, int, text) TO service_role;
