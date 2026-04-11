-- For each duplicate slug, keep the most recently updated row and null out the rest
UPDATE public.projects
SET slug = NULL
WHERE id IN (
  SELECT id FROM (
    SELECT id, slug,
      ROW_NUMBER() OVER (PARTITION BY slug ORDER BY updated_at DESC) as rn
    FROM public.projects
    WHERE slug IS NOT NULL AND slug <> ''
  ) ranked
  WHERE rn > 1
);

-- Now create the unique partial index
CREATE UNIQUE INDEX projects_slug_unique ON public.projects (slug) WHERE slug IS NOT NULL AND slug <> '';