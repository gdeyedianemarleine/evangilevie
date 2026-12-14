-- Le programme d'installation historique n'a pas créé d'historique CLI.
-- Consigner seulement les migrations réellement exécutées par ce déploiement.
IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
  RAISE EXCEPTION 'Historique CLI détecté';
END IF;
IF NOT EXISTS (SELECT FROM public.saas_super_admins WHERE role='super_admin' AND is_active)
  THEN RAISE EXCEPTION 'Administrateur actif absent'; END IF;
CREATE SCHEMA IF NOT EXISTS evangile_deploy;
REVOKE ALL ON SCHEMA evangile_deploy FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS evangile_deploy.versions(version text PRIMARY KEY,name text NOT NULL,applied_at timestamptz DEFAULT now());
REVOKE ALL ON evangile_deploy.versions FROM PUBLIC,anon,authenticated;
IF NOT EXISTS (SELECT FROM evangile_deploy.versions) THEN
  IF to_regclass('public.quiz_bank') IS NOT NULL OR to_regclass('public.community_prayers') IS NOT NULL
    OR to_regclass('public.community_media') IS NOT NULL THEN RAISE EXCEPTION 'Installation partielle'; END IF;
  -- Le nom traduit varie selon l'installateur. Remplacer la règle uniquement
  -- si son type, ses rôles et ses expressions correspondent à la version initiale.
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='saas_super_admins' AND cmd<>'SELECT')<>1
  THEN RAISE EXCEPTION 'Politiques de plateforme inattendues'; END IF;
  DECLARE old_policy text;
  BEGIN
    SELECT policyname INTO STRICT old_policy FROM pg_policies
    WHERE schemaname='public' AND tablename='saas_super_admins' AND cmd='ALL'
    AND md5(concat_ws('|',cmd,permissive,roles::text,replace(coalesce(qual,''),'public.',''),
      replace(coalesce(with_check,''),'public.','')))='67d0a49d0cac24f393428514285f8c50';
    EXECUTE format('DROP POLICY %I ON public.saas_super_admins',old_policy);
  END;
  IF EXISTS(SELECT FROM pg_policies WHERE schemaname='public' AND tablename='pastoral_requests'
    AND policyname NOT IN ('pastoral_requests_select','pastoral_requests_insert','pastoral_requests_update'))
    THEN RAISE EXCEPTION 'Politique pastorale non reconnue'; END IF;
  IF NOT EXISTS(SELECT FROM pg_policies WHERE schemaname='public' AND tablename='pastoral_requests' AND policyname='pastoral_requests_update') THEN
    CREATE POLICY pastoral_requests_update ON public.pastoral_requests FOR UPDATE TO authenticated
      USING (public.has_church_role(church_id, ARRAY['admin','super_admin'])
        OR (confidentiality='prayer_team' AND public.has_church_role(church_id, ARRAY['group_leader'])))
      WITH CHECK (public.has_church_role(church_id, ARRAY['admin','super_admin'])
        OR (confidentiality='prayer_team' AND public.has_church_role(church_id, ARRAY['group_leader'])));
  END IF;
ELSIF (SELECT array_agg(version ORDER BY version) FROM evangile_deploy.versions) IS DISTINCT FROM
 ARRAY['20261214000001','20261214000002','20261214000003','20261214000004','20261214000005',
       '20261214000006','20261214000007','20261214000008','20261214000009']::text[]
 THEN RAISE EXCEPTION 'Historique de déploiement incomplet';
END IF;
