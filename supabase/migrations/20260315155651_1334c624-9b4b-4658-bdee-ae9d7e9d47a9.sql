CREATE OR REPLACE FUNCTION public.get_project_costs(p_project_ids uuid[])
RETURNS TABLE(project_id uuid, total_cost numeric, cost_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT 
    gc.project_id,
    COALESCE(SUM(gc.cost_usd), 0) as total_cost,
    COUNT(*) as cost_count
  FROM generation_costs gc
  WHERE gc.project_id = ANY(p_project_ids)
  GROUP BY gc.project_id
$$;