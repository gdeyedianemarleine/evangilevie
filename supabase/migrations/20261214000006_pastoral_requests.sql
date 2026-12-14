-- Après la migration 20261031000001. Les coordonnées restent dans la demande privée.
ALTER TABLE public.pastoral_requests ADD COLUMN IF NOT EXISTS contact_phone varchar(40);
ALTER TABLE public.pastoral_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pastoral_requests_select ON public.pastoral_requests;
CREATE POLICY pastoral_requests_select ON public.pastoral_requests FOR SELECT TO authenticated
USING (public.is_church_member(church_id) AND (
  user_id = auth.uid() OR public.has_church_role(church_id, ARRAY['admin','super_admin'])
  OR (confidentiality='prayer_team' AND public.has_church_role(church_id, ARRAY['group_leader']))
));
DROP POLICY IF EXISTS pastoral_requests_insert ON public.pastoral_requests;
CREATE POLICY pastoral_requests_insert ON public.pastoral_requests FOR INSERT TO authenticated
WITH CHECK (public.is_church_member(church_id) AND user_id=auth.uid() AND consent_given AND status='submitted');
DROP POLICY IF EXISTS pastoral_requests_delete ON public.pastoral_requests;
CREATE POLICY pastoral_requests_delete ON public.pastoral_requests FOR DELETE TO authenticated
USING (public.is_church_member(church_id) AND (
  user_id = auth.uid() OR public.has_church_role(church_id, ARRAY['admin','super_admin'])
));
REVOKE UPDATE ON public.pastoral_requests FROM PUBLIC,anon,authenticated;
GRANT UPDATE(status) ON public.pastoral_requests TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.pastoral_requests TO authenticated;
NOTIFY pgrst, 'reload schema';
