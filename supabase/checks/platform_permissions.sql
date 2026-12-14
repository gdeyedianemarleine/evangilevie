-- Session de test privilégiée, sur une base locale migrée.
BEGIN;
DO $$
DECLARE
  actor uuid := gen_random_uuid();
  job text;
BEGIN
  INSERT INTO auth.users(id,email,aud,role,raw_user_meta_data)
    VALUES (actor, actor::text || '@example.org','authenticated','authenticated','{"full_name":"Test plateforme"}');
  INSERT INTO public.saas_super_admins(user_id,email,role,is_active)
    VALUES (actor,actor::text || '@example.org','auditor',true);
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  FOREACH job IN ARRAY ARRAY['auditor','support_agent','billing_manager','platform_moderator','platform_admin','super_admin'] LOOP
    UPDATE public.saas_super_admins SET role=job WHERE user_id=actor;
    IF public.current_platform_role() IS DISTINCT FROM job
      OR public.is_super_admin() IS DISTINCT FROM (job IN ('super_admin','platform_admin')) THEN
      RAISE EXCEPTION 'Rôle plateforme incorrect %',job;
    END IF;
    IF job IN ('auditor','billing_manager','support_agent') THEN
      BEGIN
        PERFORM public.hide_platform_message(gen_random_uuid());
        RAISE EXCEPTION 'Modération permise pour %',job;
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
    END IF;
  END LOOP;
  UPDATE public.saas_super_admins SET is_active=false WHERE user_id=actor;
  IF public.current_platform_role() IS NOT NULL OR public.is_super_admin() THEN
    RAISE EXCEPTION 'Compte désactivé encore autorisé';
  END IF;
END $$;
ROLLBACK;
