-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 006
-- RBAC ÉGLISE : rôle « member » par défaut + administration réservée
-- aux administrateurs d'église.
--
-- Principes :
--  1. Toute inscription dans une église se fait avec le rôle « member ».
--  2. Seuls les rôles 'admin' et 'super_admin' peuvent configurer
--     l'église, gérer les membres et attribuer des rôles.
--  3. Le créateur d'une église en devient administrateur (onboarding).
--  4. Les colonnes manquantes sur `churches` sont complétées.
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. COLONNES COMPLÉMENTAIRES SUR `churches`
-- --------------------------------------------------------------------
ALTER TABLE public.churches
    ADD COLUMN IF NOT EXISTS phone VARCHAR(50),
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS denomination VARCHAR(150),
    ADD COLUMN IF NOT EXISTS address VARCHAR(255),
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_churches_created_by ON public.churches(created_by);

-- Rétro-initialisation : l'admin le plus ancien de chaque église est
-- considéré comme le créateur historique.
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT cm.church_id, cm.user_id
        FROM public.church_members cm
        WHERE cm.role IN ('admin', 'super_admin')
          AND cm.status = 'active'
        ORDER BY cm.created_at ASC
    LOOP
        UPDATE public.churches
        SET created_by = r.user_id
        WHERE id = r.church_id
          AND created_by IS NULL;
    END LOOP;
END $$;

-- --------------------------------------------------------------------
-- 2. RÔLE PAR DÉFAUT : MEMBRE
-- --------------------------------------------------------------------
ALTER TABLE public.church_members
    ALTER COLUMN role SET DEFAULT 'member';

-- Normalisation des rôles invalides (sécurité)
UPDATE public.church_members
SET role = 'member'
WHERE role IS NULL OR role NOT IN ('super_admin', 'admin', 'group_leader', 'member');

-- --------------------------------------------------------------------
-- 3. FONCTIONS DE SÉCURITÉ
-- --------------------------------------------------------------------
-- L'utilisateur est-il administrateur de l'église donnée ?
CREATE OR REPLACE FUNCTION public.is_church_admin(target_church_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.has_church_role(target_church_id, ARRAY['admin', 'super_admin']);
$$;

-- L'utilisateur est-il le créateur de l'église ?
CREATE OR REPLACE FUNCTION public.is_church_creator(target_church_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.churches c
        WHERE c.id = target_church_id
          AND c.created_by = auth.uid()
    );
$$;

-- --------------------------------------------------------------------
-- 4. POLITIQUES SUR `churches`
-- --------------------------------------------------------------------
DROP POLICY IF EXISTS "Tout utilisateur authentifié peut créer une nouvelle église (Onboarding)" ON public.churches;
CREATE POLICY "Tout utilisateur authentifié peut créer une nouvelle église (Onboarding)"
    ON public.churches FOR INSERT
    WITH CHECK (
        auth.uid() IS NOT NULL
        AND (created_by IS NULL OR created_by = auth.uid())
    );

DROP POLICY IF EXISTS "Seuls les administrateurs d'église peuvent modifier l'église" ON public.churches;
CREATE POLICY "Seuls les administrateurs d'église peuvent modifier l'église"
    ON public.churches FOR UPDATE
    USING (public.has_church_role(id, ARRAY['admin', 'super_admin']))
    WITH CHECK (public.has_church_role(id, ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS "Seuls les administrateurs d'église peuvent supprimer l'église" ON public.churches;
CREATE POLICY "Seuls les administrateurs d'église peuvent supprimer l'église"
    ON public.churches FOR DELETE
    USING (public.has_church_role(id, ARRAY['admin', 'super_admin']));

-- --------------------------------------------------------------------
-- 5. POLITIQUES SUR `church_members`
--    - Auto-adhésion => rôle 'member' exclusivement
--    - Rôles élevés => réservés aux administrateurs (ou au créateur)
-- --------------------------------------------------------------------
DROP POLICY IF EXISTS "Création de membre autorisée lors de l'onboarding église ou par un admin" ON public.church_members;
CREATE POLICY "Adhésion : membre par défaut, administrateur réservé au créateur et aux admins"
    ON public.church_members FOR INSERT
    WITH CHECK (
        (
            user_id = auth.uid()
            AND role = 'member'
            AND status IN ('active', 'pending')
        )
        OR (
            user_id = auth.uid()
            AND role = 'admin'
            AND public.is_church_creator(church_id)
        )
        OR public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

DROP POLICY IF EXISTS "Seuls les administrateurs d'église peuvent modifier les membres de leur église" ON public.church_members;
CREATE POLICY "Seuls les administrateurs d'église peuvent modifier les membres de leur église"
    ON public.church_members FOR UPDATE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    WITH CHECK (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- --------------------------------------------------------------------
-- 6. POLITIQUES SUR `church_invitations` (réservées aux administrateurs)
-- --------------------------------------------------------------------
DROP POLICY IF EXISTS "Les administrateurs gèrent les invitations de leur église" ON public.church_invitations;
CREATE POLICY "Les administrateurs gèrent les invitations de leur église"
    ON public.church_invitations FOR ALL
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    WITH CHECK (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- --------------------------------------------------------------------
-- 7. ACCEPTATION D'INVITATION (RPC)
--    Applique le rôle défini par l'administrateur qui a invité le membre.
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_church_invitation(invite_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_invitation public.church_invitations%ROWTYPE;
    v_role VARCHAR(50);
    v_status VARCHAR(50);
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    SELECT * INTO v_invitation
    FROM public.church_invitations
    WHERE token = upper(trim(invite_token))
      AND accepted_at IS NULL
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Code d''invitation invalide ou déjà utilisé.';
    END IF;

    IF v_invitation.expires_at < timezone('utc'::text, now()) THEN
        RAISE EXCEPTION 'Ce code d''invitation a expiré.';
    END IF;

    v_role := CASE
        WHEN v_invitation.role IN ('admin', 'group_leader', 'member') THEN v_invitation.role
        ELSE 'member'
    END;

    v_status := CASE
        WHEN v_role = 'admin' THEN 'active'
        ELSE 'active'
    END;

    INSERT INTO public.church_members (church_id, user_id, role, status)
    VALUES (v_invitation.church_id, auth.uid(), v_role, v_status)
    ON CONFLICT (church_id, user_id) DO UPDATE
    SET role = public.church_members.role,
        status = 'active';

    UPDATE public.church_invitations
    SET accepted_at = timezone('utc'::text, now())
    WHERE id = v_invitation.id;

    RETURN jsonb_build_object(
        'church_id', v_invitation.church_id,
        'role', v_role,
        'status', v_status
    );
END;
$$;

-- --------------------------------------------------------------------
-- 8. TRIGGER `updated_at` SUR `churches`
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_churches_updated_at ON public.churches;
CREATE TRIGGER trg_churches_updated_at
    BEFORE UPDATE ON public.churches
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- --------------------------------------------------------------------
-- 9. JOURNAL D'AUDIT : tracabilité des actions d'administration
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_church_admin_action()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        INSERT INTO public.audit_logs (church_id, user_id, action, entity_type, entity_id, metadata)
        VALUES (
            NEW.church_id,
            auth.uid(),
            'member.role_updated',
            'church_member',
            NEW.id,
            jsonb_build_object('old_role', OLD.role, 'new_role', NEW.role, 'old_status', OLD.status, 'new_status', NEW.status)
        );
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO public.audit_logs (church_id, user_id, action, entity_type, entity_id, metadata)
        VALUES (
            OLD.church_id,
            auth.uid(),
            'member.removed',
            'church_member',
            OLD.id,
            jsonb_build_object('role', OLD.role)
        );
    ELSIF TG_OP = 'INSERT' THEN
        INSERT INTO public.audit_logs (church_id, user_id, action, entity_type, entity_id, metadata)
        VALUES (
            NEW.church_id,
            auth.uid(),
            'member.added',
            'church_member',
            NEW.id,
            jsonb_build_object('role', NEW.role, 'status', NEW.status)
        );
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_church_member_audit ON public.church_members;
CREATE TRIGGER trg_church_member_audit
    AFTER INSERT OR UPDATE OR DELETE ON public.church_members
    FOR EACH ROW EXECUTE FUNCTION public.log_church_admin_action();
