-- Un compte SaaS spécialisé n'est pas administrateur général.
CREATE OR REPLACE FUNCTION public.is_super_admin(user_uuid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.saas_super_admins
    WHERE user_id=user_uuid AND is_active AND role IN ('super_admin','platform_admin'))
$$;

CREATE OR REPLACE FUNCTION public.current_platform_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT role::text FROM public.saas_super_admins WHERE user_id=auth.uid() AND is_active
$$;
REVOKE ALL ON FUNCTION public.current_platform_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_platform_role() TO authenticated;

DROP POLICY IF EXISTS "Super-Admins actifs peuvent gérer les super admins" ON public.saas_super_admins;
DROP POLICY IF EXISTS platform_roles_manage ON public.saas_super_admins;
CREATE POLICY platform_roles_manage ON public.saas_super_admins FOR ALL TO authenticated
  USING (public.current_platform_role()='super_admin' AND user_id<>auth.uid())
  WITH CHECK (public.current_platform_role()='super_admin' AND user_id<>auth.uid());

DROP POLICY IF EXISTS staff_audit_read ON public.saas_audit_logs;
CREATE POLICY staff_audit_read ON public.saas_audit_logs FOR SELECT TO authenticated
  USING (public.current_platform_role()='auditor');
DROP POLICY IF EXISTS staff_support_read ON public.saas_tickets;
CREATE POLICY staff_support_read ON public.saas_tickets FOR SELECT TO authenticated
  USING (public.current_platform_role()='support_agent');
DROP POLICY IF EXISTS staff_support_edit ON public.saas_tickets;
CREATE POLICY staff_support_edit ON public.saas_tickets FOR UPDATE TO authenticated
  USING (public.current_platform_role()='support_agent')
  WITH CHECK (public.current_platform_role()='support_agent');
DROP POLICY IF EXISTS staff_billing_read ON public.saas_transactions;
CREATE POLICY staff_billing_read ON public.saas_transactions FOR SELECT TO authenticated
  USING (public.current_platform_role()='billing_manager');
DROP POLICY IF EXISTS staff_billing_edit ON public.saas_transactions;
CREATE POLICY staff_billing_edit ON public.saas_transactions FOR UPDATE TO authenticated
  USING (public.current_platform_role()='billing_manager')
  WITH CHECK (public.current_platform_role()='billing_manager');
DROP POLICY IF EXISTS staff_billing_add ON public.saas_transactions;
CREATE POLICY staff_billing_add ON public.saas_transactions FOR INSERT TO authenticated
  WITH CHECK (public.current_platform_role()='billing_manager');
DROP POLICY IF EXISTS staff_billing_subscriptions ON public.saas_subscriptions;
CREATE POLICY staff_billing_subscriptions ON public.saas_subscriptions FOR SELECT TO authenticated
  USING (public.current_platform_role()='billing_manager');

-- Le sélecteur de facturation n'a besoin que du nom et de l'identifiant.
CREATE OR REPLACE FUNCTION public.billing_church_options()
RETURNS TABLE(id uuid, name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id,c.name::text FROM public.churches c
  WHERE public.current_platform_role() IN ('billing_manager','platform_admin','super_admin')
  ORDER BY c.name,c.id LIMIT 1000
$$;
REVOKE ALL ON FUNCTION public.billing_church_options() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.billing_church_options() TO authenticated;

-- Masquage uniquement, sans autorisation générale de réécriture du chat.
DROP POLICY IF EXISTS staff_chat_read ON public.live_chat_messages;
CREATE POLICY staff_chat_read ON public.live_chat_messages FOR SELECT TO authenticated
  USING (public.current_platform_role() IN ('platform_moderator','platform_admin','super_admin'));
CREATE OR REPLACE FUNCTION public.hide_platform_message(message_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.current_platform_role() IN ('platform_moderator','platform_admin','super_admin'),false) THEN
    RAISE EXCEPTION 'Modération refusée' USING ERRCODE='42501';
  END IF;
  UPDATE public.live_chat_messages SET is_hidden=true,is_moderated=true
  WHERE id=message_id AND is_hidden IS NOT TRUE;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.hide_platform_message(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hide_platform_message(uuid) TO authenticated;
