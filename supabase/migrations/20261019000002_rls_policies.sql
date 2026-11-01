-- ====================================================================
-- ÉVANGILE CONNECT — POLITIQUES ROW LEVEL SECURITY (RLS) & SÉCURITÉ
-- Migration 002 : Étanchéité multi-tenant & protection des données
-- ====================================================================

-- 1. FONCTIONS DE SÉCURITÉ (Helper RLS)
-- Récupère la liste des églises actives auxquelles appartient l'utilisateur courant
CREATE OR REPLACE FUNCTION public.get_user_church_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT church_id 
    FROM public.church_members 
    WHERE user_id = auth.uid() 
      AND status = 'active';
$$;

-- Vérifie si l'utilisateur possède un rôle spécifique dans une église donnée
CREATE OR REPLACE FUNCTION public.has_church_role(target_church_id UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 
        FROM public.church_members 
        WHERE church_id = target_church_id 
          AND user_id = auth.uid() 
          AND status = 'active'
          AND role = ANY(allowed_roles)
    );
$$;

-- 2. TRIGGER CRÉATION PROFIL AUTOMATIQUE (auth.users -> public.profiles)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, avatar_url)
    VALUES (
        new.id,
        new.email,
        COALESCE(new.raw_user_meta_data->>'full_name', ''),
        new.raw_user_meta_data->>'avatar_url'
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, profiles.full_name);
    RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 3. ACTIVATION RLS SUR TOUTES LES TABLES
ALTER TABLE public.churches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.church_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.church_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evangelism_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evangelized_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bible_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_verses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- --------------------------------------------------------------------
-- POLITIQUES SUR PROFILS
-- --------------------------------------------------------------------
CREATE POLICY "Les utilisateurs peuvent voir leur propre profil et les membres de leurs églises"
    ON public.profiles FOR SELECT
    USING (
        id = auth.uid() OR
        EXISTS (
            SELECT 1 FROM public.church_members cm1
            JOIN public.church_members cm2 ON cm1.church_id = cm2.church_id
            WHERE cm1.user_id = auth.uid() AND cm2.user_id = profiles.id
        )
    );

CREATE POLICY "Les utilisateurs peuvent modifier uniquement leur propre profil"
    ON public.profiles FOR UPDATE
    USING (id = auth.uid());

-- --------------------------------------------------------------------
-- POLITIQUES SUR ÉGLISES (CHURCHES)
-- --------------------------------------------------------------------
CREATE POLICY "Les membres peuvent voir leur propre église"
    ON public.churches FOR SELECT
    USING (id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Tout utilisateur authentifié peut créer une nouvelle église (Onboarding)"
    ON public.churches FOR INSERT
    WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Seuls les administrateurs d'église peuvent modifier l'église"
    ON public.churches FOR UPDATE
    USING (public.has_church_role(id, ARRAY['admin', 'super_admin']));

-- --------------------------------------------------------------------
-- POLITIQUES SUR CHURCH_MEMBERS
-- --------------------------------------------------------------------
CREATE POLICY "Les membres peuvent voir les membres de leur église"
    ON public.church_members FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Création de membre autorisée lors de l'onboarding église ou par un admin"
    ON public.church_members FOR INSERT
    WITH CHECK (
        (user_id = auth.uid() AND role = 'admin') OR
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

CREATE POLICY "Seuls les administrateurs d'église peuvent modifier les membres de leur église"
    ON public.church_members FOR UPDATE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

CREATE POLICY "Seuls les administrateurs d'église peuvent retirer des membres"
    ON public.church_members FOR DELETE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- --------------------------------------------------------------------
-- POLITIQUES SUR GROUPES D'ÉVANGÉLISATION
-- --------------------------------------------------------------------
CREATE POLICY "Les membres voient les groupes de leur église"
    ON public.evangelism_groups FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Les admins et responsables peuvent créer des groupes dans leur église"
    ON public.evangelism_groups FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids()) AND
        public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
    );

CREATE POLICY "Les admins et le responsable du groupe peuvent modifier le groupe"
    ON public.evangelism_groups FOR UPDATE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin']) OR
        (leader_id = auth.uid() AND public.has_church_role(church_id, ARRAY['group_leader']))
    );

-- --------------------------------------------------------------------
-- POLITIQUES SUR CAMPAGNES
-- --------------------------------------------------------------------
CREATE POLICY "Les membres voient les campagnes de leur église"
    ON public.campaigns FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Les admins et responsables peuvent créer des campagnes"
    ON public.campaigns FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids()) AND
        public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
    );

CREATE POLICY "Les admins et le responsable de campagne peuvent modifier la campagne"
    ON public.campaigns FOR UPDATE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin']) OR
        leader_id = auth.uid()
    );

-- --------------------------------------------------------------------
-- POLITIQUES SUR PERSONNES RENCONTRÉES & CONSENTEMENT
-- --------------------------------------------------------------------
CREATE POLICY "Les membres voient les fiches de personnes rencontrées de leur église"
    ON public.evangelized_people FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Les membres actifs peuvent enregistrer une personne rencontrée"
    ON public.evangelized_people FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids()) AND
        recorded_by = auth.uid()
    );

CREATE POLICY "Modification autorisée pour l'auteur, la personne assignée ou un admin"
    ON public.evangelized_people FOR UPDATE
    USING (
        church_id IN (SELECT public.get_user_church_ids()) AND
        (
            recorded_by = auth.uid() OR
            assigned_to = auth.uid() OR
            public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        )
    );

-- Consentements
CREATE POLICY "Lecture des consentements par les membres de l'église"
    ON public.contact_consents FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Enregistrement du consentement par les membres"
    ON public.contact_consents FOR INSERT
    WITH CHECK (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Mise à jour du consentement ou enregistrement de retrait"
    ON public.contact_consents FOR UPDATE
    USING (church_id IN (SELECT public.get_user_church_ids()));

-- --------------------------------------------------------------------
-- POLITIQUES SUR SUIVIS (FOLLOW-UPS)
-- --------------------------------------------------------------------
CREATE POLICY "Consultation des suivis de l'église"
    ON public.follow_ups FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Création de suivi autorisée si consentement actif"
    ON public.follow_ups FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids()) AND
        EXISTS (
            SELECT 1 FROM public.contact_consents cc
            WHERE cc.person_id = follow_ups.person_id
              AND cc.consent_given = true
              AND cc.revoked_at IS NULL
        )
    );

CREATE POLICY "Mise à jour du suivi par la personne assignée ou un admin"
    ON public.follow_ups FOR UPDATE
    USING (
        church_id IN (SELECT public.get_user_church_ids()) AND
        (
            assigned_to = auth.uid() OR
            public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        )
    );

-- --------------------------------------------------------------------
-- POLITIQUES SUR COMPTES RENDUS DE CAMPAGNE
-- --------------------------------------------------------------------
CREATE POLICY "Lecture des rapports de l'église"
    ON public.campaign_reports FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Création de rapport par les membres actifs"
    ON public.campaign_reports FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids()) AND
        submitted_by = auth.uid()
    );

CREATE POLICY "Modification de rapport par l'auteur ou un admin"
    ON public.campaign_reports FOR UPDATE
    USING (
        church_id IN (SELECT public.get_user_church_ids()) AND
        (
            submitted_by = auth.uid() OR
            public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        )
    );

-- --------------------------------------------------------------------
-- POLITIQUES SUR BIBLE FAVORIS & VERSETS
-- --------------------------------------------------------------------
CREATE POLICY "Les utilisateurs gèrent uniquement leurs favoris bibliques personnels"
    ON public.bible_favorites FOR ALL
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Les membres voient les versets partagés de leur église"
    ON public.shared_verses FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Les membres peuvent partager un verset dans leur église"
    ON public.shared_verses FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids()) AND
        user_id = auth.uid()
    );

-- --------------------------------------------------------------------
-- POLITIQUES SUR AUDIT LOGS
-- --------------------------------------------------------------------
CREATE POLICY "Seuls les administrateurs peuvent consulter les audit logs de leur église"
    ON public.audit_logs FOR SELECT
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

CREATE POLICY "Insertion d'audit log permise pour les actions de l'église"
    ON public.audit_logs FOR INSERT
    WITH CHECK (church_id IN (SELECT public.get_user_church_ids()));

-- --------------------------------------------------------------------
-- TRIGGER DE RÈGLE MÉTIER : Retrait du consentement -> Annulation des suivis
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_consent_revocation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF (new.consent_given = false OR new.revoked_at IS NOT NULL) THEN
        -- Annule automatiquement tous les suivis en attente pour cette personne
        UPDATE public.follow_ups
        SET status = 'cancelled',
            result_notes = COALESCE(result_notes, '') || ' [Automatiquement annulé suite au retrait du consentement]',
            updated_at = now()
        WHERE person_id = new.person_id
          AND status = 'pending';
          
        -- Met à jour le statut dans la fiche personne
        UPDATE public.evangelized_people
        SET follow_up_status = 'stopped_by_person',
            updated_at = now()
        WHERE id = new.person_id;
    END IF;
    RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS trg_consent_revocation ON public.contact_consents;
CREATE TRIGGER trg_consent_revocation
    AFTER INSERT OR UPDATE ON public.contact_consents
    FOR EACH ROW EXECUTE PROCEDURE public.handle_consent_revocation();
