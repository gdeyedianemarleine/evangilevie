-- Sur une base locale migrée avec une session de test privilégiée.
BEGIN;
DO $$
DECLARE
  tenant uuid := gen_random_uuid();
  other_tenant uuid := gen_random_uuid();
  manager uuid := gen_random_uuid();
  participant uuid := gen_random_uuid();
  item text;
BEGIN
  INSERT INTO auth.users(id,email,aud,role,raw_user_meta_data)
    SELECT id, id::text || '@example.org','authenticated','authenticated','{"full_name":"Test droits"}'
    FROM unnest(ARRAY[manager,participant]) id;
  INSERT INTO public.churches(id,name,is_active) VALUES (tenant,'Test droits',true),(other_tenant,'Autre',true);
  INSERT INTO public.church_members(church_id,user_id,role,status) VALUES
    (tenant,manager,'admin','active'),(tenant,participant,'group_leader','active'),
    (other_tenant,participant,'member','active');
  PERFORM set_config('request.jwt.claim.sub',manager::text,true);
  UPDATE public.church_members SET denied_permissions=ARRAY['people.create','followups.create','campaigns.create','groups.create','campaigns.report']
    WHERE user_id=participant AND church_id=tenant;
  PERFORM set_config('request.jwt.claim.sub',participant::text,true);
  FOREACH item IN ARRAY ARRAY['people.create','followups.create','campaigns.create','groups.create','campaigns.report'] LOOP
    IF public.can_create_in_church(tenant,item) THEN RAISE EXCEPTION 'Restriction ignorée %',item; END IF;
  END LOOP;
  IF NOT public.can_create_in_church(other_tenant,'people.create') OR public.can_create_in_church(other_tenant,'groups.create') THEN
    RAISE EXCEPTION 'Droits mélangés entre églises ou rôle dépassé';
  END IF;
  BEGIN
    UPDATE public.church_members SET denied_permissions='{}' WHERE user_id=participant AND church_id=tenant;
    RAISE EXCEPTION 'Auto-attribution acceptée';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub',manager::text,true);
  UPDATE public.church_members SET denied_permissions='{}' WHERE user_id=participant AND church_id=tenant;
  PERFORM set_config('request.jwt.claim.sub',participant::text,true);
  IF NOT public.can_create_in_church(tenant,'campaigns.create') THEN RAISE EXCEPTION 'Droit non rétabli'; END IF;
END $$;
ROLLBACK;
