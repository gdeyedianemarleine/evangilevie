-- L'inscription à l'annuaire est volontaire. Les droits de modification
-- du profil restent ceux de public.churches.
ALTER TABLE public.churches
  ADD COLUMN IF NOT EXISTS directory_listed boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.list_public_churches()
RETURNS TABLE (id uuid, name text, city text, country text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT c.id, c.name::text, c.city::text, c.country::text
  FROM public.churches AS c
  WHERE c.is_active AND c.directory_listed
  ORDER BY c.name, c.id;
$$;
REVOKE ALL ON FUNCTION public.list_public_churches() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_churches() TO anon, authenticated;
