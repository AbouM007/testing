
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  target_country text NOT NULL DEFAULT 'Morocco',
  price text NOT NULL DEFAULT '',
  currency text NOT NULL DEFAULT 'MAD',
  language text NOT NULL DEFAULT 'English',
  image_url text,
  brand_color text DEFAULT '#7C3AED',
  style_seed jsonb,
  sections jsonb DEFAULT '[]'::jsonb,
  generated_images jsonb DEFAULT '[]'::jsonb,
  text_content jsonb DEFAULT '{}'::jsonb,
  is_non_latin boolean DEFAULT false,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('draft', 'generating', 'ready', 'published')),
  slug text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own projects"
  ON public.projects FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own projects"
  ON public.projects FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects"
  ON public.projects FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects"
  ON public.projects FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
