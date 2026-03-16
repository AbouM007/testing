-- Drop the 4-param overload that causes ambiguity with the 5-param version
DROP FUNCTION IF EXISTS public.add_credits(uuid, integer, text, text);
