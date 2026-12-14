-- Les restrictions sont propres à une adhésion et ne peuvent ajouter aucun droit.
ALTER TABLE public.church_members ADD COLUMN IF NOT EXISTS denied_permissions text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.church_members DROP CONSTRAINT IF EXISTS church_member_denials_valid;
ALTER TABLE public.church_members ADD CONSTRAINT church_member_denials_valid CHECK (
  denied_permissions <@ ARRAY['people.create','followups.create','campaigns.create','groups.create','campaigns.report']
  AND cardinality(denied_permissions) <= 5 AND COALESCE(array_ndims(denied_permissions), 1) = 1
);

CREATE OR REPLACE FUNCTION public.guard_member_denials()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF cardinality(NEW.denied_permissions) = 0 THEN RETURN NEW; END IF;
  ELSE
    IF NEW.denied_permissions IS NOT DISTINCT FROM OLD.denied_permissions THEN RETURN NEW; END IF;
    IF OLD.role = 'super_admin' OR OLD.role <> NEW.role OR OLD.status <> NEW.status
       OR OLD.user_id <> NEW.user_id OR OLD.church_id <> NEW.church_id THEN
      RAISE EXCEPTION 'Modification simultanée de l’adhésion interdite.' USING ERRCODE='42501';
    END IF;
  END IF;
  IF NEW.role = 'super_admin' OR NEW.user_id = auth.uid() OR auth.uid() IS NULL
     OR NOT COALESCE(public.has_church_role(NEW.church_id, ARRAY['admin','super_admin']),false) THEN
    RAISE EXCEPTION 'Modification des droits refusée.' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.audit_member_denials()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF cardinality(NEW.denied_permissions) = 0 THEN RETURN NULL; END IF;
  ELSIF NEW.denied_permissions IS NOT DISTINCT FROM OLD.denied_permissions THEN
    RETURN NULL;
  END IF;
  PERFORM public.log_audit_event(NEW.church_id,'member.permissions_updated','church_member',NEW.id,
    jsonb_build_object('before',CASE WHEN TG_OP = 'UPDATE' THEN OLD.denied_permissions ELSE '{}'::text[] END,
                       'after',NEW.denied_permissions));
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.guard_member_denials(), public.audit_member_denials() FROM PUBLIC;
DROP TRIGGER IF EXISTS guard_member_denials ON public.church_members;
CREATE TRIGGER guard_member_denials BEFORE INSERT OR UPDATE ON public.church_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_member_denials();
DROP TRIGGER IF EXISTS audit_member_denials ON public.church_members;
CREATE TRIGGER audit_member_denials AFTER INSERT OR UPDATE ON public.church_members
  FOR EACH ROW EXECUTE FUNCTION public.audit_member_denials();

-- Seule l'identité courante est évaluée. Les politiques permissives existantes
-- restent nécessaires, notamment le contrôle du consentement pour les suivis.
CREATE OR REPLACE FUNCTION public.can_create_in_church(tenant uuid, action_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT FROM public.church_members m JOIN public.churches c ON c.id=m.church_id
    WHERE m.church_id=tenant AND m.user_id=auth.uid() AND m.status='active' AND c.is_active
      AND NOT (action_name = ANY(m.denied_permissions))
      AND (action_name IN ('people.create','followups.create','campaigns.report')
        OR (action_name IN ('campaigns.create','groups.create') AND m.role IN ('group_leader','admin','super_admin')))
  )
$$;
REVOKE ALL ON FUNCTION public.can_create_in_church(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_create_in_church(uuid,text) TO authenticated;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('evangelized_people','people.create'),('follow_ups','followups.create'),
    ('campaigns','campaigns.create'),('evangelism_groups','groups.create'),
    ('campaign_reports','campaigns.report')
  ) AS rules(tbl,permission) LOOP
    EXECUTE format('DROP POLICY IF EXISTS member_creation_limit ON public.%I',item.tbl);
    EXECUTE format('CREATE POLICY member_creation_limit ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.can_create_in_church(church_id,%L))',item.tbl,item.permission);
  END LOOP;
END $$;
