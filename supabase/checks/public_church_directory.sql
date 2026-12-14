-- Exécuter sur une base locale migrée. Aucune donnée persistée.
BEGIN;
INSERT INTO public.churches (id, name, is_active)
VALUES ('cb000000-0000-4000-8000-000000000001', 'Privée', true),
       ('cb000000-0000-4000-8000-000000000002', 'Publiée', true),
       ('cb000000-0000-4000-8000-000000000003', 'Désactivée', false);

UPDATE public.churches SET directory_listed = true
WHERE id IN ('cb000000-0000-4000-8000-000000000002', 'cb000000-0000-4000-8000-000000000003');

SET LOCAL ROLE anon;
DO $$
BEGIN
  IF (SELECT array_agg(id) FROM public.list_public_churches()
      WHERE id IN ('cb000000-0000-4000-8000-000000000001',
                   'cb000000-0000-4000-8000-000000000002',
                   'cb000000-0000-4000-8000-000000000003'))
      IS DISTINCT FROM ARRAY['cb000000-0000-4000-8000-000000000002'::uuid] THEN
    RAISE EXCEPTION 'Publication non conforme dans l’annuaire';
  END IF;
END $$;

RESET ROLE;
UPDATE public.churches SET directory_listed = false WHERE id = 'cb000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.list_public_churches() WHERE id = 'cb000000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'Église encore visible après retrait';
  END IF;
END $$;
ROLLBACK;
