-- ====================================================================
-- ÉVANGILE CONNECT — ACTIVATION DU SERVEUR (migrations en attente)
-- Généré à partir de supabase/migrations : NE PAS modifier à la main.
-- À exécuter UNE FOIS dans Supabase > SQL Editor (ou via « supabase db push »).
-- Tout est appliqué dans une seule transaction : en cas d'erreur, rien n'est modifié.
-- ====================================================================
BEGIN;

-- >>>>>>>>>> 20261021000001_rbac_church_admin.sql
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


-- >>>>>>>>>> 20261022000001_schema_extensions.sql
-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 007 : EXTENSIONS DU SCHÉMA MÉTIER
-- Fichier : 20261022000001_schema_extensions.sql
--
-- Objectif : compléter le modèle de données selon EvangileVie.md §21
-- (modifications STRICTEMENT ADDITIVES : aucune colonne/table existante
-- n'est renommée ni supprimée).
--
--  1. Colonnes complémentaires sur les tables existantes
--  2. Nouvelles tables (toutes les données d'église portent `church_id NOT NULL`)
--  3. Index de performance
--  4. Fonctions utilitaires de sécurité (utilisées par les politiques RLS
--     définies dans la migration 20261022000002_security_hardening.sql)
--
-- RLS est ACTIVÉE ici sur chaque nouvelle table : tant que la migration
-- 008 n'a pas créé les politiques, l'accès client est donc refusé par
-- défaut (deny-by-default).
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- --------------------------------------------------------------------
-- 1. COLONNES COMPLÉMENTAIRES (nullable ou avec valeur par défaut)
-- --------------------------------------------------------------------

-- 1.1 Paramètres de l'église (§18 « Paramètres de l'église »)
ALTER TABLE public.churches
    ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'Africa/Abidjan',
    ADD COLUMN IF NOT EXISTS language VARCHAR(10) NOT NULL DEFAULT 'fr',
    ADD COLUMN IF NOT EXISTS data_retention_months INTEGER NOT NULL DEFAULT 24
        CHECK (data_retention_months BETWEEN 1 AND 120),
    ADD COLUMN IF NOT EXISTS consent_policy TEXT,
    ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 1.2 Groupes : objectifs, calendrier, règles, archivage (§11)
ALTER TABLE public.evangelism_groups
    ADD COLUMN IF NOT EXISTS objectives TEXT,
    ADD COLUMN IF NOT EXISTS schedule TEXT,
    ADD COLUMN IF NOT EXISTS rules TEXT,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- 1.3 Membres de groupe : statut & historique de sortie (§11 « Gestion des membres »)
ALTER TABLE public.group_members
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'left')),
    ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS added_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 1.4 Campagnes : ressources, résultats, duplication (§12)
ALTER TABLE public.campaigns
    ADD COLUMN IF NOT EXISTS resources_needed TEXT,
    ADD COLUMN IF NOT EXISTS results JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS duplicated_from UUID REFERENCES public.campaigns(id) ON DELETE SET NULL;

-- 1.5 Participants : date d'inscription déjà présente (created_at) ; rôle facultatif
ALTER TABLE public.campaign_participants
    ADD COLUMN IF NOT EXISTS role VARCHAR(50) NOT NULL DEFAULT 'participant';

-- 1.6 Personnes rencontrées : date/contexte de rencontre, prochaine action,
--     anonymisation (§9 « Formulaire d'enregistrement »)
ALTER TABLE public.evangelized_people
    ADD COLUMN IF NOT EXISTS encountered_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    ADD COLUMN IF NOT EXISTS encounter_context TEXT,
    ADD COLUMN IF NOT EXISTS next_action TEXT,
    ADD COLUMN IF NOT EXISTS next_action_date TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS anonymized_at TIMESTAMPTZ;

-- 1.7 Consentement : auteur du retrait (horodatage déjà présent : revoked_at)
ALTER TABLE public.contact_consents
    ADD COLUMN IF NOT EXISTS revoked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS collection_method VARCHAR(30)
        CHECK (collection_method IS NULL OR collection_method IN ('oral', 'written', 'digital'));

-- 1.8 Comptes rendus : champs du §13 + workflow de revue
ALTER TABLE public.campaign_reports
    ADD COLUMN IF NOT EXISTS resources_used TEXT,
    ADD COLUMN IF NOT EXISTS improvement_proposals TEXT,
    ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS review_comment TEXT;

-- Élargissement (non cassant) des statuts : renvoi pour correction & archivage
ALTER TABLE public.campaign_reports DROP CONSTRAINT IF EXISTS campaign_reports_status_check;
ALTER TABLE public.campaign_reports ADD CONSTRAINT campaign_reports_status_check
    CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'returned', 'archived'));

-- 1.9 Versets partagés : traduction, plage, partage dans un groupe (§14-15)
ALTER TABLE public.shared_verses
    ADD COLUMN IF NOT EXISTS translation VARCHAR(20) NOT NULL DEFAULT 'LSG1910',
    ADD COLUMN IF NOT EXISTS verse_end INT,
    ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.evangelism_groups(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS message TEXT;

-- --------------------------------------------------------------------
-- 2. NOUVELLES TABLES
-- --------------------------------------------------------------------

-- 2.1 Catégories d'activités configurables par l'église (§6.B, §18)
CREATE TABLE IF NOT EXISTS public.activity_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    code VARCHAR(100) NOT NULL,
    label VARCHAR(150) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_activity_category UNIQUE (church_id, code)
);

-- 2.2 Groupes participant à une campagne (§12 « groupes participants »)
CREATE TABLE IF NOT EXISTS public.campaign_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    group_id UUID NOT NULL REFERENCES public.evangelism_groups(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_campaign_group UNIQUE (campaign_id, group_id)
);

-- 2.3 Liste de présence (§12 « liste de présence »)
CREATE TABLE IF NOT EXISTS public.attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'excused')),
    recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_attendance UNIQUE (campaign_id, user_id)
);

-- 2.4 Historique des interactions de suivi (§9 « historique des interactions »)
--     Journal immuable : aucune politique UPDATE/DELETE côté client.
CREATE TABLE IF NOT EXISTS public.follow_up_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    person_id UUID NOT NULL REFERENCES public.evangelized_people(id) ON DELETE CASCADE,
    follow_up_id UUID REFERENCES public.follow_ups(id) ON DELETE SET NULL,
    event_type VARCHAR(50) NOT NULL CHECK (event_type IN (
        'note', 'follow_up_created', 'follow_up_completed', 'follow_up_cancelled',
        'follow_up_rescheduled', 'consent_granted', 'consent_refused', 'consent_revoked',
        'person_anonymized'
    )),
    notes TEXT,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.5 Revues des comptes rendus (§13 « Workflow »)
CREATE TABLE IF NOT EXISTS public.report_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    report_id UUID NOT NULL REFERENCES public.campaign_reports(id) ON DELETE CASCADE,
    reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    decision VARCHAR(20) NOT NULL CHECK (decision IN ('approved', 'returned', 'rejected', 'archived')),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.6 Bible : traductions (métadonnées de licence, §14 « Traductions bibliques »)
--     Référentiel global (non rattaché à une église), lecture seule côté client.
CREATE TABLE IF NOT EXISTS public.bible_translations (
    code VARCHAR(20) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    language VARCHAR(10) NOT NULL DEFAULT 'fr',
    license VARCHAR(100) NOT NULL,
    attribution TEXT,
    is_public_domain BOOLEAN NOT NULL DEFAULT false,
    redistribution_allowed BOOLEAN NOT NULL DEFAULT false,
    source_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.bible_translations (code, name, language, license, attribution, is_public_domain, redistribution_allowed, source_url)
VALUES ('LSG1910', 'Louis Segond 1910', 'fr', 'Domaine public',
        'Texte de la Bible Louis Segond (1910), domaine public.', true, true, NULL)
ON CONFLICT (code) DO NOTHING;

-- 2.7 Bible : signets, notes personnelles, historique de lecture (données PERSONNELLES,
--     isolées par user_id, comme bible_favorites)
CREATE TABLE IF NOT EXISTS public.bible_bookmarks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    translation VARCHAR(20) NOT NULL DEFAULT 'LSG1910',
    book VARCHAR(50) NOT NULL,
    chapter INT NOT NULL CHECK (chapter > 0),
    verse INT CHECK (verse IS NULL OR verse > 0),
    label VARCHAR(150),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_bible_bookmark
    ON public.bible_bookmarks (user_id, translation, book, chapter, COALESCE(verse, 0));

CREATE TABLE IF NOT EXISTS public.bible_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    translation VARCHAR(20) NOT NULL DEFAULT 'LSG1910',
    book VARCHAR(50) NOT NULL,
    chapter INT NOT NULL CHECK (chapter > 0),
    verse INT NOT NULL CHECK (verse > 0),
    note TEXT NOT NULL CHECK (char_length(note) <= 5000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.bible_reading_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    translation VARCHAR(20) NOT NULL DEFAULT 'LSG1910',
    book VARCHAR(50) NOT NULL,
    chapter INT NOT NULL CHECK (chapter > 0),
    read_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_bible_reading UNIQUE (user_id, translation, book, chapter)
);

-- 2.8 Collections de versets (§15) — rattachées à une église
CREATE TABLE IF NOT EXISTS public.verse_collections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    category VARCHAR(50),
    visibility VARCHAR(20) NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'church')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.verse_collection_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    collection_id UUID NOT NULL REFERENCES public.verse_collections(id) ON DELETE CASCADE,
    translation VARCHAR(20) NOT NULL DEFAULT 'LSG1910',
    book VARCHAR(50) NOT NULL,
    chapter INT NOT NULL CHECK (chapter > 0),
    verse_start INT NOT NULL CHECK (verse_start > 0),
    verse_end INT CHECK (verse_end IS NULL OR verse_end >= verse_start),
    verse_text TEXT,
    note TEXT,
    position INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.9 Annonces (§16-17)
CREATE TABLE IF NOT EXISTS public.announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    audience VARCHAR(20) NOT NULL DEFAULT 'church' CHECK (audience IN ('church', 'group', 'campaign')),
    group_id UUID REFERENCES public.evangelism_groups(id) ON DELETE CASCADE,
    campaign_id UUID REFERENCES public.campaigns(id) ON DELETE CASCADE,
    is_pinned BOOLEAN NOT NULL DEFAULT false,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    published_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_announcement_audience CHECK (
        (audience = 'church')
        OR (audience = 'group' AND group_id IS NOT NULL)
        OR (audience = 'campaign' AND campaign_id IS NOT NULL)
    )
);

-- 2.10 Centre de notifications (§17) — produites CÔTÉ SERVEUR uniquement
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL CHECK (type IN (
        'group_invitation', 'new_activity', 'campaign_update', 'task_reminder',
        'follow_up_assigned', 'announcement', 'report_due', 'invitation_expiring', 'system'
    )),
    title VARCHAR(200) NOT NULL,
    body TEXT,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    dedup_key VARCHAR(255),
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
-- Prévention des notifications en double (§10 « Rappels »)
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_dedup
    ON public.notifications (user_id, dedup_key) WHERE dedup_key IS NOT NULL;

-- 2.11 Préférences de notification (§17)
CREATE TABLE IF NOT EXISTS public.notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    in_app_enabled BOOLEAN NOT NULL DEFAULT true,
    push_enabled BOOLEAN NOT NULL DEFAULT true,
    follow_up_reminders BOOLEAN NOT NULL DEFAULT true,
    announcements BOOLEAN NOT NULL DEFAULT true,
    campaign_updates BOOLEAN NOT NULL DEFAULT true,
    group_updates BOOLEAN NOT NULL DEFAULT true,
    quiet_hours_start TIME,
    quiet_hours_end TIME,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Africa/Abidjan',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_notification_prefs UNIQUE (user_id, church_id)
);

-- --------------------------------------------------------------------
-- 3. INDEX DE PERFORMANCE (filtres réels des écrans)
-- --------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_group_members_user ON public.group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_group_members_church ON public.group_members(church_id);
CREATE INDEX IF NOT EXISTS idx_campaign_participants_campaign ON public.campaign_participants(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_participants_user ON public.campaign_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_church_start ON public.campaigns(church_id, start_date);
CREATE INDEX IF NOT EXISTS idx_people_church_created ON public.evangelized_people(church_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_people_recorded_by ON public.evangelized_people(recorded_by);
CREATE INDEX IF NOT EXISTS idx_people_assigned_to ON public.evangelized_people(assigned_to);
CREATE INDEX IF NOT EXISTS idx_people_campaign ON public.evangelized_people(campaign_id);
CREATE INDEX IF NOT EXISTS idx_people_group ON public.evangelized_people(group_id);
CREATE INDEX IF NOT EXISTS idx_contact_consents_church ON public.contact_consents(church_id);
CREATE INDEX IF NOT EXISTS idx_contact_consents_active ON public.contact_consents(person_id) WHERE consent_given = true AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_follow_ups_assigned_status ON public.follow_ups(assigned_to, status, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_follow_ups_church_status ON public.follow_ups(church_id, status, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_campaign_reports_church ON public.campaign_reports(church_id);
CREATE INDEX IF NOT EXISTS idx_campaign_reports_campaign ON public.campaign_reports(campaign_id);
CREATE INDEX IF NOT EXISTS idx_shared_verses_church ON public.shared_verses(church_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bible_favorites_user ON public.bible_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_church_invitations_church ON public.church_invitations(church_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_church_created ON public.audit_logs(church_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_categories_church ON public.activity_categories(church_id);
CREATE INDEX IF NOT EXISTS idx_campaign_groups_campaign ON public.campaign_groups(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_groups_group ON public.campaign_groups(group_id);
CREATE INDEX IF NOT EXISTS idx_attendance_campaign ON public.attendance_records(campaign_id);
CREATE INDEX IF NOT EXISTS idx_follow_up_events_person ON public.follow_up_events(person_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_follow_up_events_church ON public.follow_up_events(church_id);
CREATE INDEX IF NOT EXISTS idx_report_reviews_report ON public.report_reviews(report_id);
CREATE INDEX IF NOT EXISTS idx_bible_notes_user ON public.bible_notes(user_id, book, chapter);
CREATE INDEX IF NOT EXISTS idx_bible_reading_user ON public.bible_reading_history(user_id, read_at DESC);
CREATE INDEX IF NOT EXISTS idx_verse_collections_church ON public.verse_collections(church_id);
CREATE INDEX IF NOT EXISTS idx_verse_collections_owner ON public.verse_collections(owner_id);
CREATE INDEX IF NOT EXISTS idx_verse_collection_items_collection ON public.verse_collection_items(collection_id, position);
CREATE INDEX IF NOT EXISTS idx_announcements_church ON public.announcements(church_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, created_at DESC) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, created_at DESC);

-- --------------------------------------------------------------------
-- 4. ACTIVATION RLS SUR LES NOUVELLES TABLES (deny-by-default)
-- --------------------------------------------------------------------
ALTER TABLE public.activity_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bible_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bible_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bible_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bible_reading_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_collection_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

-- --------------------------------------------------------------------
-- 5. FONCTIONS UTILITAIRES DE SÉCURITÉ
--    Toutes les fonctions SECURITY DEFINER fixent `search_path = public`
--    et ne s'appuient que sur auth.uid() (jamais sur un paramètre
--    utilisateur arbitraire pour décider d'un droit).
-- --------------------------------------------------------------------

-- 5.0 Correctif : set_updated_at() sans search_path fixé (alerte linter Supabase)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$;

-- 5.1 Le rôle SQL courant est-il un rôle client (PostgREST) ?
--     SECURITY INVOKER volontairement : renvoie `false` pour service_role,
--     postgres et dans le corps des fonctions SECURITY DEFINER (triggers internes).
CREATE OR REPLACE FUNCTION public.is_client_role()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT current_user IN ('authenticated', 'anon');
$$;

-- 5.2 L'utilisateur courant est-il membre ACTIF de l'église ?
CREATE OR REPLACE FUNCTION public.is_church_member(target_church_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.church_members
        WHERE church_id = target_church_id
          AND user_id = auth.uid()
          AND status = 'active'
    );
$$;

-- 5.3 L'utilisateur courant dirige-t-il ce groupe (leader_id ou rôle de responsable) ?
CREATE OR REPLACE FUNCTION public.is_group_leader(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.evangelism_groups g
        WHERE g.id = p_group_id
          AND public.is_church_member(g.church_id)
          AND (
              g.leader_id = auth.uid()
              OR EXISTS (
                  SELECT 1 FROM public.group_members gm
                  WHERE gm.group_id = g.id
                    AND gm.user_id = auth.uid()
                    AND gm.status = 'active'
                    AND gm.role_in_group IN ('leader', 'co_leader', 'responsable')
              )
          )
    );
$$;

-- 5.4 L'utilisateur courant est-il membre actif de ce groupe ?
CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = p_group_id
          AND gm.user_id = auth.uid()
          AND gm.status = 'active'
    );
$$;

-- 5.5 L'utilisateur courant est-il responsable de cette campagne ?
CREATE OR REPLACE FUNCTION public.is_campaign_leader(p_campaign_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.campaigns c
        WHERE c.id = p_campaign_id
          AND c.leader_id = auth.uid()
          AND public.is_church_member(c.church_id)
    );
$$;

-- 5.6 L'utilisateur courant a-t-il un suivi attribué pour cette personne ?
CREATE OR REPLACE FUNCTION public.is_follow_up_assignee(p_person_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.follow_ups f
        WHERE f.person_id = p_person_id
          AND f.assigned_to = auth.uid()
    );
$$;

-- 5.7 Accès à une fiche « personne rencontrée » (matrice §6 / règle métier n°7)
--     - administrateur de l'église : toutes les fiches
--     - auteur de la fiche, personne assignée, ou titulaire d'un suivi
--     - responsable du groupe associé à la fiche
CREATE OR REPLACE FUNCTION public.can_access_person(p_person_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.evangelized_people p
        WHERE p.id = p_person_id
          AND public.is_church_member(p.church_id)
          AND (
              public.has_church_role(p.church_id, ARRAY['admin', 'super_admin'])
              OR p.recorded_by = auth.uid()
              OR p.assigned_to = auth.uid()
              OR (p.group_id IS NOT NULL AND public.is_group_leader(p.group_id))
              OR EXISTS (
                  SELECT 1 FROM public.follow_ups f
                  WHERE f.person_id = p.id AND f.assigned_to = auth.uid()
              )
          )
    );
$$;

-- 5.8 Consentement actif (au moins un consentement accordé et non retiré).
--     Le trigger de retrait (migration 008) garantit qu'un retrait clôt
--     TOUS les consentements ouverts de la personne.
CREATE OR REPLACE FUNCTION public.has_active_consent(p_person_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.contact_consents cc
        WHERE cc.person_id = p_person_id
          AND cc.consent_given = true
          AND cc.revoked_at IS NULL
    );
$$;

-- 5.9 Le consentement actif autorise-t-il ce type d'action ?
--     call → canal 'call' ; message → 'sms' | 'whatsapp' | 'email' ;
--     visit → 'visit' ; prayer / bible_study → consentement actif suffisant.
--     Un consentement sans canal renseigné (historique) est considéré
--     comme autorisant tous les canaux.
CREATE OR REPLACE FUNCTION public.consent_allows_action(p_person_id UUID, p_action_type TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.contact_consents cc
        WHERE cc.person_id = p_person_id
          AND cc.consent_given = true
          AND cc.revoked_at IS NULL
          AND (
              p_action_type IN ('prayer', 'bible_study')
              OR COALESCE(cardinality(cc.channels_authorized), 0) = 0
              OR cc.channels_authorized && (
                  CASE p_action_type
                      WHEN 'call' THEN ARRAY['call', 'phone']
                      WHEN 'message' THEN ARRAY['sms', 'whatsapp', 'message', 'email']
                      WHEN 'visit' THEN ARRAY['visit']
                      ELSE ARRAY[p_action_type]
                  END
              )
          )
    );
$$;

-- 5.10 Collections de versets : visibilité / édition
CREATE OR REPLACE FUNCTION public.can_view_collection(p_collection_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.verse_collections vc
        WHERE vc.id = p_collection_id
          AND public.is_church_member(vc.church_id)
          AND (vc.owner_id = auth.uid() OR vc.visibility = 'church')
    );
$$;

CREATE OR REPLACE FUNCTION public.can_edit_collection(p_collection_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.verse_collections vc
        WHERE vc.id = p_collection_id
          AND public.is_church_member(vc.church_id)
          AND (
              vc.owner_id = auth.uid()
              OR public.has_church_role(vc.church_id, ARRAY['admin', 'super_admin'])
          )
    );
$$;

-- 5.11 Journalisation d'audit INTERNE (non appelable par les clients).
--      Si l'église n'existe plus (suppression en cascade), l'événement est
--      ignoré pour ne pas casser la suppression (violation de FK).
CREATE OR REPLACE FUNCTION public.log_audit_event(
    p_church_id UUID,
    p_action TEXT,
    p_entity_type TEXT,
    p_entity_id UUID,
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_church_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.churches WHERE id = p_church_id) THEN
        RETURN;
    END IF;

    INSERT INTO public.audit_logs (church_id, user_id, action, entity_type, entity_id, metadata)
    VALUES (
        p_church_id,
        (SELECT p.id FROM public.profiles p WHERE p.id = auth.uid()),
        p_action,
        p_entity_type,
        p_entity_id,
        COALESCE(p_metadata, '{}'::jsonb)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.log_audit_event(UUID, TEXT, TEXT, UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_audit_event(UUID, TEXT, TEXT, UUID, JSONB) FROM anon, authenticated;

-- 5.12 Préférences de notification (absence de ligne = tout activé)
CREATE OR REPLACE FUNCTION public.notification_allowed(p_user_id UUID, p_church_id UUID, p_type TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT CASE
        WHEN p_type IN ('invitation_expiring', 'system') THEN true
        ELSE COALESCE((
            SELECT np.in_app_enabled AND CASE
                WHEN p_type IN ('follow_up_assigned', 'task_reminder') THEN np.follow_up_reminders
                WHEN p_type = 'announcement' THEN np.announcements
                WHEN p_type IN ('campaign_update', 'new_activity', 'report_due') THEN np.campaign_updates
                WHEN p_type = 'group_invitation' THEN np.group_updates
                ELSE true
            END
            FROM public.notification_preferences np
            WHERE np.user_id = p_user_id AND np.church_id = p_church_id
        ), true)
    END;
$$;

REVOKE ALL ON FUNCTION public.notification_allowed(UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notification_allowed(UUID, UUID, TEXT) FROM anon, authenticated;

-- 5.13 Création d'une notification (INTERNE : triggers & RPC SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.notify_user(
    p_user_id UUID,
    p_church_id UUID,
    p_type TEXT,
    p_title TEXT,
    p_body TEXT,
    p_data JSONB DEFAULT '{}'::jsonb,
    p_dedup_key TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_user_id IS NULL OR p_church_id IS NULL THEN
        RETURN;
    END IF;
    IF NOT public.notification_allowed(p_user_id, p_church_id, p_type) THEN
        RETURN;
    END IF;

    INSERT INTO public.notifications (church_id, user_id, type, title, body, data, dedup_key)
    VALUES (p_church_id, p_user_id, p_type, p_title, p_body, COALESCE(p_data, '{}'::jsonb), p_dedup_key)
    ON CONFLICT (user_id, dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_user(UUID, UUID, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_user(UUID, UUID, TEXT, TEXT, TEXT, JSONB, TEXT) FROM anon, authenticated;

-- 5.14 Quotas du plan (limites configurées en base, §20)
--      Priorité : custom_quotas de l'abonnement actif > saas_plans (via churches.plan).
--      Renvoie NULL si aucune limite connue ; -1 = illimité.
CREATE OR REPLACE FUNCTION public.get_church_quota(p_church_id UUID, p_key TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_custom JSONB;
    v_limit INTEGER;
BEGIN
    IF p_key NOT IN ('max_members', 'max_groups', 'max_storage_mb', 'max_live_stream_hours_per_month') THEN
        RAISE EXCEPTION 'Clé de quota inconnue : %', p_key;
    END IF;

    SELECT s.custom_quotas INTO v_custom
    FROM public.saas_subscriptions s
    WHERE s.church_id = p_church_id
      AND s.status IN ('active', 'trialing')
    ORDER BY s.current_period_end DESC
    LIMIT 1;

    IF v_custom IS NOT NULL AND v_custom ? p_key THEN
        RETURN (v_custom ->> p_key)::INTEGER;
    END IF;

    EXECUTE format(
        'SELECT p.%I FROM public.saas_plans p JOIN public.churches c ON c.plan = p.code WHERE c.id = $1',
        p_key
    ) INTO v_limit USING p_church_id;

    RETURN v_limit;
END;
$$;


-- >>>>>>>>>> 20261022000002_security_hardening.sql
-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 008 : DURCISSEMENT SÉCURITÉ & RLS
-- Fichier : 20261022000002_security_hardening.sql
--
-- Failles corrigées (audit du 2026-10-22) :
--  F1. Auto-adhésion : tout utilisateur pouvait s'inscrire `active` dans
--      N'IMPORTE QUELLE église (lecture de toutes ses données).
--      → l'auto-adhésion directe est désormais `pending` uniquement.
--  F2. Références croisées entre églises (ex. consentement de l'église A
--      pointant une personne de l'église B → le trigger SECURITY DEFINER de
--      retrait modifiait les données de B). → trigger d'intégrité tenant.
--  F3. `church_id` modifiable par UPDATE (déplacement de données entre
--      églises). → immuable pour les clients.
--  F4. Un admin d'église pouvait changer `plan` / `is_active` (contournement
--      de facturation / réactivation d'une église suspendue).
--  F5. Un utilisateur pouvait modifier son propre rôle / s'octroyer
--      `super_admin` au niveau église.
--  F6. Fiches « personnes rencontrées », consentements et suivis visibles par
--      TOUS les membres de l'église (règle métier n°7 non respectée).
--  F7. Consentement retiré « réactivable » par simple UPDATE ; suivis
--      re-planifiables après retrait. → triggers bloquants côté BD.
--  F8. Journaux d'audit falsifiables (INSERT libre de user_id/action).
--  F9. Vue `saas_platform_metrics` exécutée avec les droits du propriétaire
--      (contournement RLS : métriques plateforme lisibles par anon).
--  F10. `group_members`, `campaign_participants` : RLS activée sans aucune
--       politique (tables inutilisables) ; DELETE manquants.
--  F11. Chat en direct : `user_id` usurpable ; tickets support : UPDATE sans
--       WITH CHECK (déplacement vers une autre église).
--  F12. Suppression d'une église impossible : le trigger d'audit des membres
--       insérait un log référençant l'église en cours de suppression.
--  F13. Retour (RETURNING) de la création d'église refusé par RLS (le
--       créateur n'est pas encore membre au moment du SELECT).
-- ====================================================================

-- ====================================================================
-- 1. TRIGGERS D'INTÉGRITÉ MULTI-TENANT (F2, F3)
-- ====================================================================
-- Arguments du trigger : liste de 'colonne:cible'
--   cible = nom d'une table publique possédant (id, church_id)
--           suffixe '?' : une ligne globale (church_id NULL) est acceptée
--   cible = 'member' : la colonne doit référencer un membre ACTIF de l'église
-- SECURITY INVOKER : les recherches respectent la RLS de l'appelant (une
-- ligne invisible est traitée comme inexistante).
CREATE OR REPLACE FUNCTION public.enforce_tenant_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_new JSONB := to_jsonb(NEW);
    v_old JSONB := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END;
    v_church UUID := (to_jsonb(NEW) ->> 'church_id')::UUID;
    v_spec TEXT;
    v_col TEXT;
    v_target TEXT;
    v_allow_global BOOLEAN;
    v_val UUID;
    v_parent UUID;
    v_found BOOLEAN;
    i INT;
BEGIN
    IF TG_OP = 'UPDATE'
       AND (v_new ->> 'church_id') IS DISTINCT FROM (v_old ->> 'church_id')
       AND public.is_client_role()
       AND NOT public.is_super_admin(auth.uid()) THEN
        RAISE EXCEPTION 'CHURCH_ID_IMMUTABLE: le rattachement d''une ligne de % à une église ne peut pas être modifié.', TG_TABLE_NAME
            USING ERRCODE = '42501';
    END IF;

    IF TG_NARGS = 0 THEN
        RETURN NEW;
    END IF;

    FOR i IN 0 .. TG_NARGS - 1 LOOP
        v_spec := TG_ARGV[i];
        v_col := split_part(v_spec, ':', 1);
        v_target := split_part(v_spec, ':', 2);
        v_allow_global := right(v_target, 1) = '?';
        v_target := rtrim(v_target, '?');

        CONTINUE WHEN (v_new ->> v_col) IS NULL;
        CONTINUE WHEN TG_OP = 'UPDATE'
            AND (v_new ->> v_col) IS NOT DISTINCT FROM (v_old ->> v_col)
            AND (v_new ->> 'church_id') IS NOT DISTINCT FROM (v_old ->> 'church_id');

        v_val := (v_new ->> v_col)::UUID;

        IF v_target = 'member' THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.church_members cm
                WHERE cm.church_id = v_church
                  AND cm.user_id = v_val
                  AND cm.status = 'active'
            ) THEN
                RAISE EXCEPTION 'CROSS_TENANT_REFERENCE: %.% doit désigner un membre actif de la même église.', TG_TABLE_NAME, v_col
                    USING ERRCODE = '42501';
            END IF;
        ELSE
            v_parent := NULL;
            v_found := false;
            EXECUTE format('SELECT church_id, true FROM public.%I WHERE id = $1', v_target)
                INTO v_parent, v_found
                USING v_val;

            IF NOT COALESCE(v_found, false)
               OR NOT COALESCE(v_parent = v_church OR (v_allow_global AND v_parent IS NULL), false) THEN
                RAISE EXCEPTION 'CROSS_TENANT_REFERENCE: %.% référence une ressource d''une autre église ou inexistante.', TG_TABLE_NAME, v_col
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    END LOOP;

    RETURN NEW;
END;
$$;

-- Pose des triggers (préfixe trg_00_ : exécutés en premier, ordre alphabétique)
DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.evangelism_groups;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.evangelism_groups
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('leader_id:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.group_members;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.group_members
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('group_id:evangelism_groups', 'user_id:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.campaigns;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.campaigns
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('leader_id:member', 'duplicated_from:campaigns');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.campaign_participants;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.campaign_participants
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('campaign_id:campaigns', 'user_id:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.evangelized_people;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.evangelized_people
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity(
        'campaign_id:campaigns', 'group_id:evangelism_groups', 'recorded_by:member', 'assigned_to:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.contact_consents;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.contact_consents
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('person_id:evangelized_people', 'recorded_by:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.follow_ups;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.follow_ups
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('person_id:evangelized_people', 'assigned_to:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.campaign_reports;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.campaign_reports
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity(
        'campaign_id:campaigns', 'group_id:evangelism_groups', 'submitted_by:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.shared_verses;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.shared_verses
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('group_id:evangelism_groups', 'user_id:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.church_invitations;
CREATE TRIGGER trg_00_tenant_integrity BEFORE UPDATE ON public.church_invitations
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity();

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.media_series;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.media_series
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('category_id:media_categories?');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.media_items;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.media_items
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('series_id:media_series', 'category_id:media_categories?');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.live_streams;
CREATE TRIGGER trg_00_tenant_integrity BEFORE UPDATE ON public.live_streams
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity();

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.live_chat_messages;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.live_chat_messages
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('stream_id:live_streams');

-- Nouvelles tables
DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.activity_categories;
CREATE TRIGGER trg_00_tenant_integrity BEFORE UPDATE ON public.activity_categories
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity();

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.campaign_groups;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.campaign_groups
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('campaign_id:campaigns', 'group_id:evangelism_groups');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.attendance_records;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.attendance_records
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('campaign_id:campaigns', 'user_id:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.follow_up_events;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.follow_up_events
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('person_id:evangelized_people', 'follow_up_id:follow_ups');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.report_reviews;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.report_reviews
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('report_id:campaign_reports');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.verse_collections;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.verse_collections
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('owner_id:member');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.verse_collection_items;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.verse_collection_items
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('collection_id:verse_collections');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.announcements;
CREATE TRIGGER trg_00_tenant_integrity BEFORE INSERT OR UPDATE ON public.announcements
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity('group_id:evangelism_groups', 'campaign_id:campaigns');

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.notifications;
CREATE TRIGGER trg_00_tenant_integrity BEFORE UPDATE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity();

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.notification_preferences;
CREATE TRIGGER trg_00_tenant_integrity BEFORE UPDATE ON public.notification_preferences
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity();

-- ====================================================================
-- 2. COLONNES PRIVILÉGIÉES : églises & rôles (F4, F5)
-- ====================================================================
-- SECURITY INVOKER : `current_user` reflète le rôle réel (authenticated
-- pour un client PostgREST ; service_role / postgres pour le serveur).
CREATE OR REPLACE FUNCTION public.guard_church_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_client_role() OR public.is_super_admin(auth.uid()) THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        -- Onboarding : formule gratuite, espace actif, créateur = appelant
        NEW.plan := 'decouverte';
        NEW.is_active := true;
        NEW.created_by := auth.uid();
        RETURN NEW;
    END IF;

    IF NEW.plan IS DISTINCT FROM OLD.plan
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
        RAISE EXCEPTION 'FORBIDDEN_CHURCH_FIELD: le plan, le statut d''activation et le créateur sont gérés par la plateforme.'
            USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_01_guard_church_privileged ON public.churches;
CREATE TRIGGER trg_01_guard_church_privileged
    BEFORE INSERT OR UPDATE ON public.churches
    FOR EACH ROW EXECUTE FUNCTION public.guard_church_privileged_columns();

CREATE OR REPLACE FUNCTION public.guard_church_member_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_client_role() OR public.is_super_admin(auth.uid()) THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.role = 'super_admin' THEN
            RAISE EXCEPTION 'FORBIDDEN_ROLE: le rôle super_admin est réservé à la plateforme.' USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.church_id IS DISTINCT FROM OLD.church_id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
        RAISE EXCEPTION 'FORBIDDEN_MEMBER_CHANGE: église et utilisateur d''une adhésion sont immuables.' USING ERRCODE = '42501';
    END IF;

    IF NEW.role IS DISTINCT FROM OLD.role THEN
        IF OLD.user_id = auth.uid() THEN
            RAISE EXCEPTION 'FORBIDDEN_ROLE_CHANGE: un utilisateur ne peut pas modifier son propre rôle.' USING ERRCODE = '42501';
        END IF;
        IF NEW.role = 'super_admin' OR OLD.role = 'super_admin' THEN
            RAISE EXCEPTION 'FORBIDDEN_ROLE: le rôle super_admin est réservé à la plateforme.' USING ERRCODE = '42501';
        END IF;
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status AND OLD.user_id = auth.uid() THEN
        RAISE EXCEPTION 'FORBIDDEN_STATUS_CHANGE: un utilisateur ne peut pas modifier son propre statut.' USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_01_guard_member_changes ON public.church_members;
CREATE TRIGGER trg_01_guard_member_changes
    BEFORE INSERT OR UPDATE ON public.church_members
    FOR EACH ROW EXECUTE FUNCTION public.guard_church_member_changes();

-- ====================================================================
-- 3. QUOTAS DU PLAN VÉRIFIÉS CÔTÉ SERVEUR (§20, règle métier n°13)
-- ====================================================================
CREATE OR REPLACE FUNCTION public.enforce_plan_quota()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_limit INTEGER;
    v_count INTEGER;
BEGIN
    IF public.is_super_admin(auth.uid()) THEN
        RETURN NEW;
    END IF;

    IF TG_TABLE_NAME = 'church_members' THEN
        IF NEW.status <> 'active' OR (TG_OP = 'UPDATE' AND OLD.status = 'active') THEN
            RETURN NEW;
        END IF;
        v_limit := public.get_church_quota(NEW.church_id, 'max_members');
        IF v_limit IS NULL OR v_limit < 0 THEN
            RETURN NEW;
        END IF;
        SELECT count(*) INTO v_count FROM public.church_members
        WHERE church_id = NEW.church_id AND status = 'active' AND id <> NEW.id;
        IF v_count >= v_limit THEN
            RAISE EXCEPTION 'PLAN_QUOTA_EXCEEDED: limite de % membres actifs atteinte pour la formule de cette église.', v_limit
                USING ERRCODE = 'P0001';
        END IF;
    ELSIF TG_TABLE_NAME = 'evangelism_groups' THEN
        IF NOT NEW.is_active OR (TG_OP = 'UPDATE' AND OLD.is_active) THEN
            RETURN NEW;
        END IF;
        v_limit := public.get_church_quota(NEW.church_id, 'max_groups');
        IF v_limit IS NULL OR v_limit < 0 THEN
            RETURN NEW;
        END IF;
        SELECT count(*) INTO v_count FROM public.evangelism_groups
        WHERE church_id = NEW.church_id AND is_active AND id <> NEW.id;
        IF v_count >= v_limit THEN
            RAISE EXCEPTION 'PLAN_QUOTA_EXCEEDED: limite de % groupes actifs atteinte pour la formule de cette église.', v_limit
                USING ERRCODE = 'P0001';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_02_plan_quota ON public.church_members;
CREATE TRIGGER trg_02_plan_quota BEFORE INSERT OR UPDATE OF status ON public.church_members
    FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_quota();

DROP TRIGGER IF EXISTS trg_02_plan_quota ON public.evangelism_groups;
CREATE TRIGGER trg_02_plan_quota BEFORE INSERT OR UPDATE OF is_active ON public.evangelism_groups
    FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_quota();

-- ====================================================================
-- 4. CONSENTEMENT : HORODATÉ, RÉVOCABLE, BLOQUANT (F7, §9, §10)
-- ====================================================================

-- 4.1 Garde-fous sur contact_consents (BEFORE)
--  - horodatage serveur du consentement et du retrait ;
--  - un consentement retiré/refusé est CLOS : il ne peut pas être réactivé
--    (un nouveau consentement = nouvelle ligne, donc nouvel horodatage) ;
--  - person_id, consented_at, created_at immuables.
CREATE OR REPLACE FUNCTION public.guard_consent_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.revoked_at IS NOT NULL THEN
            NEW.consent_given := false;
            NEW.revoked_at := timezone('utc'::text, now());
            NEW.revoked_by := COALESCE(NEW.revoked_by, auth.uid());
        END IF;
        IF NEW.consent_given THEN
            NEW.consented_at := COALESCE(NEW.consented_at, timezone('utc'::text, now()));
        ELSE
            NEW.channels_authorized := ARRAY[]::TEXT[];
        END IF;
        NEW.recorded_by := COALESCE(NEW.recorded_by, auth.uid());
        RETURN NEW;
    END IF;

    -- UPDATE
    IF NEW.person_id IS DISTINCT FROM OLD.person_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR (OLD.consented_at IS NOT NULL AND NEW.consented_at IS DISTINCT FROM OLD.consented_at) THEN
        RAISE EXCEPTION 'CONSENT_IMMUTABLE: la personne et l''horodatage d''un consentement ne peuvent pas être modifiés.'
            USING ERRCODE = 'P0001';
    END IF;

    IF OLD.revoked_at IS NOT NULL OR OLD.consent_given = false THEN
        -- Consentement clos (retiré ou refusé)
        IF NEW.consent_given
           OR (OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL)
           OR COALESCE(cardinality(NEW.channels_authorized), 0) > 0 THEN
            RAISE EXCEPTION 'CONSENT_CLOSED: un consentement retiré ou refusé ne peut pas être réactivé ; enregistrez un nouveau consentement explicite.'
                USING ERRCODE = 'P0001';
        END IF;
        NEW.revoked_at := OLD.revoked_at;  -- horodatage d'origine conservé
        RETURN NEW;
    END IF;

    -- Consentement actif : détection d'un retrait
    IF NEW.consent_given = false OR NEW.revoked_at IS NOT NULL THEN
        NEW.consent_given := false;
        NEW.revoked_at := timezone('utc'::text, now());
        NEW.revoked_by := COALESCE(auth.uid(), NEW.revoked_by);
        NEW.channels_authorized := ARRAY[]::TEXT[];
        NEW.revocation_reason := COALESCE(NULLIF(trim(NEW.revocation_reason), ''), 'Retrait du consentement');
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_guard_consent ON public.contact_consents;
CREATE TRIGGER trg_10_guard_consent
    BEFORE INSERT OR UPDATE ON public.contact_consents
    FOR EACH ROW EXECUTE FUNCTION public.guard_consent_changes();

-- 4.2 Effets du retrait (AFTER) — remplace la version de la migration 002.
--  - clôt TOUS les autres consentements ouverts de la personne ;
--  - annule immédiatement les suivis en attente ;
--  - passe la fiche en « Suivi arrêté à la demande de la personne » ;
--  - historise (follow_up_events) et journalise (audit_logs).
CREATE OR REPLACE FUNCTION public.handle_consent_revocation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_closing BOOLEAN;
    v_revoked_others INT := 0;
    v_cancelled INT := 0;
    v_actor UUID := (SELECT p.id FROM public.profiles p WHERE p.id = auth.uid());
BEGIN
    -- Les mises à jour en cascade effectuées ci-dessous ne doivent pas re-déclencher la logique
    IF pg_trigger_depth() > 1 THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        v_is_closing := NOT NEW.consent_given;
    ELSE
        v_is_closing := OLD.consent_given AND NOT NEW.consent_given;
    END IF;

    IF v_is_closing THEN
        UPDATE public.contact_consents
        SET consent_given = false,
            revoked_at = timezone('utc'::text, now()),
            revoked_by = COALESCE(v_actor, revoked_by),
            revocation_reason = COALESCE(revocation_reason, NEW.revocation_reason, 'Retrait du consentement'),
            channels_authorized = ARRAY[]::TEXT[]
        WHERE person_id = NEW.person_id
          AND id <> NEW.id
          AND consent_given = true
          AND revoked_at IS NULL;
        GET DIAGNOSTICS v_revoked_others = ROW_COUNT;

        UPDATE public.follow_ups
        SET status = 'cancelled',
            result_notes = COALESCE(result_notes || ' ', '') || '[Annulé automatiquement : retrait ou absence de consentement]',
            updated_at = timezone('utc'::text, now())
        WHERE person_id = NEW.person_id
          AND status = 'pending';
        GET DIAGNOSTICS v_cancelled = ROW_COUNT;

        IF TG_OP = 'UPDATE' OR v_revoked_others > 0 OR NEW.revoked_at IS NOT NULL THEN
            -- Retrait d'un consentement précédemment donné
            UPDATE public.evangelized_people
            SET follow_up_status = 'stopped_by_person',
                updated_at = timezone('utc'::text, now())
            WHERE id = NEW.person_id
              AND follow_up_status <> 'to_delete';

            INSERT INTO public.follow_up_events (church_id, person_id, event_type, notes, actor_id)
            VALUES (NEW.church_id, NEW.person_id, 'consent_revoked',
                    format('%s suivi(s) annulé(s) automatiquement.', v_cancelled), v_actor);

            PERFORM public.log_audit_event(NEW.church_id, 'consent.revoked', 'contact_consent', NEW.id,
                jsonb_build_object('person_id', NEW.person_id, 'cancelled_follow_ups', v_cancelled,
                                   'closed_consents', v_revoked_others + 1));
        ELSE
            -- Refus initial : simple rencontre, aucun suivi possible
            UPDATE public.evangelized_people
            SET follow_up_status = 'none',
                updated_at = timezone('utc'::text, now())
            WHERE id = NEW.person_id
              AND follow_up_status IN ('accepted', 'to_plan', 'planned', 'pending');

            INSERT INTO public.follow_up_events (church_id, person_id, event_type, actor_id)
            VALUES (NEW.church_id, NEW.person_id, 'consent_refused', v_actor);
        END IF;
    ELSIF TG_OP = 'INSERT' AND NEW.consent_given THEN
        INSERT INTO public.follow_up_events (church_id, person_id, event_type, notes, actor_id)
        VALUES (NEW.church_id, NEW.person_id, 'consent_granted',
                'Canaux autorisés : ' || COALESCE(NULLIF(array_to_string(NEW.channels_authorized, ', '), ''), 'non précisés'),
                v_actor);
        PERFORM public.log_audit_event(NEW.church_id, 'consent.granted', 'contact_consent', NEW.id,
            jsonb_build_object('person_id', NEW.person_id, 'channels', NEW.channels_authorized));
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_consent_revocation ON public.contact_consents;
CREATE TRIGGER trg_consent_revocation
    AFTER INSERT OR UPDATE ON public.contact_consents
    FOR EACH ROW EXECUTE FUNCTION public.handle_consent_revocation();

-- 4.3 Suivis : aucun contact planifié/réalisé sans consentement actif
--     couvrant le canal (règles métier n°8 et n°9).
CREATE OR REPLACE FUNCTION public.guard_follow_up_consent()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
        NEW.completed_at := timezone('utc'::text, now());
    END IF;

    IF TG_OP = 'UPDATE' AND NEW.person_id IS DISTINCT FROM OLD.person_id THEN
        RAISE EXCEPTION 'FOLLOW_UP_IMMUTABLE: un suivi ne peut pas être rattaché à une autre personne.' USING ERRCODE = 'P0001';
    END IF;

    IF NEW.status IN ('pending', 'completed') AND (
        TG_OP = 'INSERT'
        OR OLD.status IS DISTINCT FROM NEW.status
        OR (NEW.status = 'pending' AND (
                NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date
                OR NEW.action_type IS DISTINCT FROM OLD.action_type))
    ) THEN
        IF NOT public.consent_allows_action(NEW.person_id, NEW.action_type) THEN
            RAISE EXCEPTION 'CONSENT_REQUIRED: aucun consentement actif n''autorise ce suivi (%) pour cette personne.', NEW.action_type
                USING ERRCODE = 'P0001',
                      HINT = 'Le consentement est absent, retiré, ou le canal n''est pas autorisé.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_guard_follow_up_consent ON public.follow_ups;
CREATE TRIGGER trg_10_guard_follow_up_consent
    BEFORE INSERT OR UPDATE ON public.follow_ups
    FOR EACH ROW EXECUTE FUNCTION public.guard_follow_up_consent();

-- 4.4 Fiche personne : pas de statut de suivi actif sans consentement actif
CREATE OR REPLACE FUNCTION public.guard_person_follow_up_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.follow_up_status IS DISTINCT FROM OLD.follow_up_status
       AND NEW.follow_up_status IN ('accepted', 'to_plan', 'planned', 'pending')
       AND NOT public.has_active_consent(NEW.id) THEN
        RAISE EXCEPTION 'CONSENT_REQUIRED: le statut « % » exige un consentement actif de la personne rencontrée.', NEW.follow_up_status
            USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_guard_person_status ON public.evangelized_people;
CREATE TRIGGER trg_10_guard_person_status
    BEFORE UPDATE ON public.evangelized_people
    FOR EACH ROW EXECUTE FUNCTION public.guard_person_follow_up_status();

-- 4.5 Historique des suivis (création / réalisation / annulation / report)
CREATE OR REPLACE FUNCTION public.log_follow_up_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_event TEXT;
    v_actor UUID := (SELECT p.id FROM public.profiles p WHERE p.id = auth.uid());
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_event := 'follow_up_created';
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
        v_event := CASE NEW.status
            WHEN 'completed' THEN 'follow_up_completed'
            WHEN 'cancelled' THEN 'follow_up_cancelled'
            ELSE 'follow_up_rescheduled'
        END;
    ELSIF NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date THEN
        v_event := 'follow_up_rescheduled';
    ELSE
        RETURN NEW;
    END IF;

    INSERT INTO public.follow_up_events (church_id, person_id, follow_up_id, event_type, actor_id)
    VALUES (NEW.church_id, NEW.person_id, NEW.id, v_event, v_actor);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_20_follow_up_history ON public.follow_ups;
CREATE TRIGGER trg_20_follow_up_history
    AFTER INSERT OR UPDATE ON public.follow_ups
    FOR EACH ROW EXECUTE FUNCTION public.log_follow_up_history();

-- ====================================================================
-- 5. COMPTES RENDUS : workflow de revue réservé aux administrateurs
-- ====================================================================
CREATE OR REPLACE FUNCTION public.guard_report_workflow()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_is_admin BOOLEAN;
BEGIN
    IF NOT public.is_client_role() THEN
        RETURN NEW;
    END IF;
    v_is_admin := public.has_church_role(NEW.church_id, ARRAY['admin', 'super_admin']);

    IF TG_OP = 'INSERT' THEN
        IF NEW.status NOT IN ('draft', 'submitted') AND NOT v_is_admin THEN
            RAISE EXCEPTION 'FORBIDDEN_REPORT_STATUS: un compte rendu est créé en brouillon ou soumis.' USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.submitted_by IS DISTINCT FROM OLD.submitted_by THEN
        RAISE EXCEPTION 'FORBIDDEN_REPORT_CHANGE: l''auteur d''un compte rendu est immuable.' USING ERRCODE = '42501';
    END IF;

    IF NOT v_is_admin THEN
        IF OLD.status IN ('approved', 'archived', 'rejected') THEN
            RAISE EXCEPTION 'REPORT_LOCKED: ce compte rendu a été revu et n''est plus modifiable.' USING ERRCODE = '42501';
        END IF;
        IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status NOT IN ('draft', 'submitted') THEN
            RAISE EXCEPTION 'FORBIDDEN_REPORT_STATUS: seule l''administration peut approuver, renvoyer ou archiver.' USING ERRCODE = '42501';
        END IF;
        IF NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
           OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
           OR NEW.review_comment IS DISTINCT FROM OLD.review_comment THEN
            RAISE EXCEPTION 'FORBIDDEN_REPORT_CHANGE: les champs de revue sont réservés à l''administration.' USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_10_guard_report_workflow ON public.campaign_reports;
CREATE TRIGGER trg_10_guard_report_workflow
    BEFORE INSERT OR UPDATE ON public.campaign_reports
    FOR EACH ROW EXECUTE FUNCTION public.guard_report_workflow();

-- ====================================================================
-- 6. JOURNALISATION D'AUDIT (règle métier n°11) — F12
-- ====================================================================
-- Remplace la version de la migration 006 : ignore les suppressions en
-- cascade d'une église (sinon la suppression d'une église échouait).
CREATE OR REPLACE FUNCTION public.log_church_admin_action()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status THEN
            PERFORM public.log_audit_event(NEW.church_id, 'member.role_updated', 'church_member', NEW.id,
                jsonb_build_object('user_id', NEW.user_id, 'old_role', OLD.role, 'new_role', NEW.role,
                                   'old_status', OLD.status, 'new_status', NEW.status));
        END IF;
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM public.log_audit_event(OLD.church_id, 'member.removed', 'church_member', OLD.id,
            jsonb_build_object('user_id', OLD.user_id, 'role', OLD.role));
    ELSIF TG_OP = 'INSERT' THEN
        PERFORM public.log_audit_event(NEW.church_id, 'member.added', 'church_member', NEW.id,
            jsonb_build_object('user_id', NEW.user_id, 'role', NEW.role, 'status', NEW.status));
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$;

-- Audit générique (sans données personnelles dans les métadonnées)
CREATE OR REPLACE FUNCTION public.audit_sensitive_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_row JSONB := to_jsonb(COALESCE(NEW, OLD));
    v_church UUID;
    v_meta JSONB := '{}'::jsonb;
BEGIN
    v_church := CASE WHEN TG_TABLE_NAME = 'churches' THEN (v_row ->> 'id')::UUID ELSE (v_row ->> 'church_id')::UUID END;

    IF TG_TABLE_NAME = 'churches' THEN
        IF TG_OP <> 'UPDATE' OR (NEW.plan IS NOT DISTINCT FROM OLD.plan AND NEW.is_active IS NOT DISTINCT FROM OLD.is_active) THEN
            RETURN COALESCE(NEW, OLD);
        END IF;
        v_meta := jsonb_build_object('old_plan', OLD.plan, 'new_plan', NEW.plan,
                                     'old_is_active', OLD.is_active, 'new_is_active', NEW.is_active);
    ELSIF TG_TABLE_NAME = 'church_invitations' THEN
        v_meta := jsonb_build_object('role', v_row ->> 'role', 'expires_at', v_row ->> 'expires_at',
                                     'accepted', (v_row ->> 'accepted_at') IS NOT NULL);
        IF TG_OP = 'UPDATE' AND (NEW.accepted_at IS NOT DISTINCT FROM OLD.accepted_at) THEN
            RETURN NEW;
        END IF;
    ELSIF TG_TABLE_NAME = 'evangelized_people' THEN
        -- Seule la suppression est journalisée ici (l'anonymisation l'est par sa RPC)
        IF TG_OP <> 'DELETE' THEN
            RETURN NEW;
        END IF;
        v_meta := jsonb_build_object('follow_up_status', OLD.follow_up_status);
    ELSIF TG_TABLE_NAME = 'campaign_reports' THEN
        IF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
            RETURN NEW;
        END IF;
        v_meta := jsonb_build_object('status', v_row ->> 'status', 'campaign_id', v_row ->> 'campaign_id');
    END IF;

    PERFORM public.log_audit_event(
        v_church,
        TG_TABLE_NAME || '.' || lower(TG_OP),
        TG_TABLE_NAME,
        (v_row ->> 'id')::UUID,
        v_meta
    );
    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_90_audit ON public.churches;
CREATE TRIGGER trg_90_audit AFTER UPDATE ON public.churches
    FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_change();

DROP TRIGGER IF EXISTS trg_90_audit ON public.church_invitations;
CREATE TRIGGER trg_90_audit AFTER INSERT OR UPDATE OR DELETE ON public.church_invitations
    FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_change();

DROP TRIGGER IF EXISTS trg_90_audit ON public.evangelized_people;
CREATE TRIGGER trg_90_audit AFTER DELETE ON public.evangelized_people
    FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_change();

DROP TRIGGER IF EXISTS trg_90_audit ON public.campaign_reports;
CREATE TRIGGER trg_90_audit AFTER INSERT OR UPDATE OR DELETE ON public.campaign_reports
    FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_change();

-- ====================================================================
-- 7. NOTIFICATIONS PRODUITES CÔTÉ SERVEUR (§17)
--    Aucune donnée personnelle des personnes rencontrées dans les textes
--    (affichage possible sur écran verrouillé).
-- ====================================================================
CREATE OR REPLACE FUNCTION public.notify_follow_up_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.assigned_to IS NULL OR NEW.status <> 'pending' THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT DISTINCT FROM OLD.assigned_to THEN
        RETURN NEW;
    END IF;
    IF NEW.assigned_to = auth.uid() THEN
        RETURN NEW;
    END IF;

    PERFORM public.notify_user(
        NEW.assigned_to,
        NEW.church_id,
        'follow_up_assigned',
        'Nouveau suivi attribué',
        format('Un suivi (%s) vous a été attribué pour le %s.',
               CASE NEW.action_type
                   WHEN 'call' THEN 'appel' WHEN 'message' THEN 'message' WHEN 'visit' THEN 'visite'
                   WHEN 'prayer' THEN 'prière' WHEN 'bible_study' THEN 'étude biblique' ELSE NEW.action_type END,
               to_char(NEW.scheduled_date, 'DD/MM/YYYY')),
        jsonb_build_object('follow_up_id', NEW.id),
        'follow_up_assigned:' || NEW.id::TEXT || ':' || NEW.assigned_to::TEXT
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_30_notify_follow_up ON public.follow_ups;
CREATE TRIGGER trg_30_notify_follow_up
    AFTER INSERT OR UPDATE OF assigned_to ON public.follow_ups
    FOR EACH ROW EXECUTE FUNCTION public.notify_follow_up_assignment();

CREATE OR REPLACE FUNCTION public.notify_campaign_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_member RECORD;
BEGIN
    IF (TG_OP = 'INSERT' AND NEW.status = 'scheduled')
       OR (TG_OP = 'UPDATE' AND OLD.status = 'draft' AND NEW.status = 'scheduled') THEN
        FOR v_member IN
            SELECT cm.user_id FROM public.church_members cm
            WHERE cm.church_id = NEW.church_id AND cm.status = 'active'
              AND cm.user_id IS DISTINCT FROM auth.uid()
        LOOP
            PERFORM public.notify_user(v_member.user_id, NEW.church_id, 'new_activity',
                'Nouvelle activité planifiée',
                format('« %s » est prévue le %s.', NEW.title, to_char(NEW.start_date, 'DD/MM/YYYY')),
                jsonb_build_object('campaign_id', NEW.id),
                'new_activity:' || NEW.id::TEXT);
        END LOOP;
    ELSIF TG_OP = 'UPDATE' AND NEW.status <> 'draft' AND (
        NEW.start_date IS DISTINCT FROM OLD.start_date
        OR NEW.end_date IS DISTINCT FROM OLD.end_date
        OR NEW.location IS DISTINCT FROM OLD.location
        OR NEW.status IS DISTINCT FROM OLD.status
    ) THEN
        FOR v_member IN
            SELECT cp.user_id FROM public.campaign_participants cp
            WHERE cp.campaign_id = NEW.id
              AND cp.user_id IS DISTINCT FROM auth.uid()
        LOOP
            PERFORM public.notify_user(v_member.user_id, NEW.church_id, 'campaign_update',
                'Activité modifiée',
                format('« %s » a été mise à jour (statut : %s, date : %s).', NEW.title, NEW.status,
                       to_char(NEW.start_date, 'DD/MM/YYYY')),
                jsonb_build_object('campaign_id', NEW.id),
                'campaign_update:' || NEW.id::TEXT || ':' ||
                    md5(COALESCE(NEW.start_date::TEXT, '') || COALESCE(NEW.end_date::TEXT, '') ||
                        COALESCE(NEW.location, '') || NEW.status));
        END LOOP;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_30_notify_campaign ON public.campaigns;
CREATE TRIGGER trg_30_notify_campaign
    AFTER INSERT OR UPDATE ON public.campaigns
    FOR EACH ROW EXECUTE FUNCTION public.notify_campaign_change();

CREATE OR REPLACE FUNCTION public.notify_group_member_added()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_group_name TEXT;
BEGIN
    IF NEW.user_id = auth.uid() OR NEW.status <> 'active' THEN
        RETURN NEW;
    END IF;
    SELECT name INTO v_group_name FROM public.evangelism_groups WHERE id = NEW.group_id;
    PERFORM public.notify_user(NEW.user_id, NEW.church_id, 'group_invitation',
        'Ajout à un groupe',
        format('Vous avez été ajouté(e) au groupe « %s ».', v_group_name),
        jsonb_build_object('group_id', NEW.group_id),
        'group_invitation:' || NEW.group_id::TEXT || ':' || NEW.user_id::TEXT);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_30_notify_group_member ON public.group_members;
CREATE TRIGGER trg_30_notify_group_member
    AFTER INSERT ON public.group_members
    FOR EACH ROW EXECUTE FUNCTION public.notify_group_member_added();

CREATE OR REPLACE FUNCTION public.notify_announcement()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_member RECORD;
BEGIN
    FOR v_member IN
        SELECT DISTINCT u.user_id FROM (
            SELECT cm.user_id FROM public.church_members cm
            WHERE NEW.audience = 'church' AND cm.church_id = NEW.church_id AND cm.status = 'active'
            UNION
            SELECT gm.user_id FROM public.group_members gm
            WHERE NEW.audience = 'group' AND gm.group_id = NEW.group_id AND gm.status = 'active'
            UNION
            SELECT cp.user_id FROM public.campaign_participants cp
            WHERE NEW.audience = 'campaign' AND cp.campaign_id = NEW.campaign_id
        ) u
        WHERE u.user_id IS DISTINCT FROM NEW.created_by
    LOOP
        PERFORM public.notify_user(v_member.user_id, NEW.church_id, 'announcement',
            left(NEW.title, 200), left(NEW.body, 280),
            jsonb_build_object('announcement_id', NEW.id),
            'announcement:' || NEW.id::TEXT);
    END LOOP;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_30_notify_announcement ON public.announcements;
CREATE TRIGGER trg_30_notify_announcement
    AFTER INSERT ON public.announcements
    FOR EACH ROW EXECUTE FUNCTION public.notify_announcement();

-- Présence → participation (cohérence liste de présence / participants)
CREATE OR REPLACE FUNCTION public.sync_attendance_to_participants()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.campaign_participants (campaign_id, church_id, user_id, attended)
    VALUES (NEW.campaign_id, NEW.church_id, NEW.user_id, NEW.status = 'present')
    ON CONFLICT (campaign_id, user_id) DO UPDATE SET attended = EXCLUDED.attended;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_20_sync_attendance ON public.attendance_records;
CREATE TRIGGER trg_20_sync_attendance
    AFTER INSERT OR UPDATE OF status ON public.attendance_records
    FOR EACH ROW EXECUTE FUNCTION public.sync_attendance_to_participants();

-- Les fonctions de trigger ne doivent pas être appelables par les clients
REVOKE ALL ON FUNCTION public.enforce_tenant_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_church_privileged_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_church_member_changes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_plan_quota() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_consent_changes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_consent_revocation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_follow_up_consent() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_person_follow_up_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_follow_up_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_report_workflow() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_church_admin_action() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.audit_sensitive_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_follow_up_assignment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_campaign_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_group_member_added() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_announcement() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_attendance_to_participants() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_church_plan_from_subscription() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_church_quota(UUID, TEXT) FROM PUBLIC, anon;

-- ====================================================================
-- 8. TRIGGERS updated_at MANQUANTS
-- ====================================================================
DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'profiles', 'church_members', 'evangelism_groups', 'campaigns', 'evangelized_people',
        'follow_ups', 'campaign_reports', 'saas_super_admins', 'saas_plans', 'saas_subscriptions',
        'saas_transactions', 'saas_tickets', 'activity_categories', 'bible_notes',
        'verse_collections', 'announcements', 'notification_preferences'
    ] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_set_updated_at ON public.%I', t);
        EXECUTE format('CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.%I
                        FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t);
    END LOOP;
END $$;

-- ====================================================================
-- 9. POLITIQUES RLS — TABLES EXISTANTES (corrections)
-- ====================================================================

-- 9.1 PROFILES : membres actifs des mêmes églises uniquement
DROP POLICY IF EXISTS "Les utilisateurs peuvent voir leur propre profil et les membres de leurs églises" ON public.profiles;
DROP POLICY IF EXISTS "ec_profiles_select" ON public.profiles;
CREATE POLICY "ec_profiles_select" ON public.profiles FOR SELECT
    USING (
        id = auth.uid()
        OR EXISTS (
            SELECT 1 FROM public.church_members cm
            WHERE cm.user_id = profiles.id
              AND cm.church_id IN (SELECT public.get_user_church_ids())
        )
    );

DROP POLICY IF EXISTS "Les utilisateurs peuvent modifier uniquement leur propre profil" ON public.profiles;
DROP POLICY IF EXISTS "ec_profiles_update_own" ON public.profiles;
CREATE POLICY "ec_profiles_update_own" ON public.profiles FOR UPDATE
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

-- 9.2 CHURCHES : le créateur et les demandeurs (pending) voient l'église (F13)
DROP POLICY IF EXISTS "ec_churches_select_creator_or_applicant" ON public.churches;
CREATE POLICY "ec_churches_select_creator_or_applicant" ON public.churches FOR SELECT
    USING (
        created_by = auth.uid()
        OR id IN (SELECT cm.church_id FROM public.church_members cm WHERE cm.user_id = auth.uid())
    );

-- 9.3 CHURCH_MEMBERS (F1)
DROP POLICY IF EXISTS "Adhésion : membre par défaut, administrateur réservé au créateur et aux admins" ON public.church_members;
DROP POLICY IF EXISTS "ec_church_members_insert" ON public.church_members;
CREATE POLICY "ec_church_members_insert" ON public.church_members FOR INSERT
    WITH CHECK (
        -- Demande d'adhésion : toujours en attente de validation
        (user_id = auth.uid() AND role = 'member' AND status = 'pending')
        -- Onboarding : le créateur de l'église en devient administrateur
        OR (user_id = auth.uid() AND role = 'admin' AND public.is_church_creator(church_id))
        -- Administrateurs de l'église
        OR public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

DROP POLICY IF EXISTS "ec_church_members_select_own" ON public.church_members;
CREATE POLICY "ec_church_members_select_own" ON public.church_members FOR SELECT
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "ec_church_members_leave" ON public.church_members;
CREATE POLICY "ec_church_members_leave" ON public.church_members FOR DELETE
    USING (user_id = auth.uid() AND role <> 'super_admin');

-- 9.4 EVANGELISM_GROUPS
DROP POLICY IF EXISTS "Les admins et le responsable du groupe peuvent modifier le groupe" ON public.evangelism_groups;
DROP POLICY IF EXISTS "ec_groups_update" ON public.evangelism_groups;
CREATE POLICY "ec_groups_update" ON public.evangelism_groups FOR UPDATE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR (leader_id = auth.uid() AND public.has_church_role(church_id, ARRAY['group_leader']))
    )
    WITH CHECK (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR (public.has_church_role(church_id, ARRAY['group_leader']) AND public.is_church_member(church_id))
    );

DROP POLICY IF EXISTS "ec_groups_delete" ON public.evangelism_groups;
CREATE POLICY "ec_groups_delete" ON public.evangelism_groups FOR DELETE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- 9.5 GROUP_MEMBERS (F10)
DROP POLICY IF EXISTS "ec_group_members_select" ON public.group_members;
CREATE POLICY "ec_group_members_select" ON public.group_members FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

DROP POLICY IF EXISTS "ec_group_members_insert" ON public.group_members;
CREATE POLICY "ec_group_members_insert" ON public.group_members FOR INSERT
    WITH CHECK (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR public.is_group_leader(group_id)
    );

DROP POLICY IF EXISTS "ec_group_members_update" ON public.group_members;
CREATE POLICY "ec_group_members_update" ON public.group_members FOR UPDATE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR public.is_group_leader(group_id)
    )
    WITH CHECK (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR public.is_group_leader(group_id)
    );

DROP POLICY IF EXISTS "ec_group_members_delete" ON public.group_members;
CREATE POLICY "ec_group_members_delete" ON public.group_members FOR DELETE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR public.is_group_leader(group_id)
        OR (user_id = auth.uid() AND public.is_church_member(church_id))
    );

-- 9.6 CAMPAIGNS
DROP POLICY IF EXISTS "Les admins et le responsable de campagne peuvent modifier la campagne" ON public.campaigns;
DROP POLICY IF EXISTS "ec_campaigns_update" ON public.campaigns;
CREATE POLICY "ec_campaigns_update" ON public.campaigns FOR UPDATE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR (leader_id = auth.uid() AND public.is_church_member(church_id))
    )
    WITH CHECK (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR public.is_church_member(church_id)
    );

DROP POLICY IF EXISTS "ec_campaigns_delete" ON public.campaigns;
CREATE POLICY "ec_campaigns_delete" ON public.campaigns FOR DELETE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- 9.7 CAMPAIGN_PARTICIPANTS (F10)
DROP POLICY IF EXISTS "ec_campaign_participants_select" ON public.campaign_participants;
CREATE POLICY "ec_campaign_participants_select" ON public.campaign_participants FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

DROP POLICY IF EXISTS "ec_campaign_participants_insert" ON public.campaign_participants;
CREATE POLICY "ec_campaign_participants_insert" ON public.campaign_participants FOR INSERT
    WITH CHECK (
        public.is_church_member(church_id)
        AND (
            user_id = auth.uid()
            OR public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
            OR public.is_campaign_leader(campaign_id)
        )
    );

DROP POLICY IF EXISTS "ec_campaign_participants_update" ON public.campaign_participants;
CREATE POLICY "ec_campaign_participants_update" ON public.campaign_participants FOR UPDATE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
        OR public.is_campaign_leader(campaign_id)
    )
    WITH CHECK (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
        OR public.is_campaign_leader(campaign_id)
    );

DROP POLICY IF EXISTS "ec_campaign_participants_delete" ON public.campaign_participants;
CREATE POLICY "ec_campaign_participants_delete" ON public.campaign_participants FOR DELETE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
        OR public.is_campaign_leader(campaign_id)
        OR (user_id = auth.uid() AND public.is_church_member(church_id))
    );

-- 9.8 EVANGELIZED_PEOPLE (F6) — politique « inline » (pas de recherche par id)
--     pour que le RETURNING d'une insertion reste visible par son auteur.
DROP POLICY IF EXISTS "Les membres voient les fiches de personnes rencontrées de leur église" ON public.evangelized_people;
DROP POLICY IF EXISTS "ec_people_select" ON public.evangelized_people;
CREATE POLICY "ec_people_select" ON public.evangelized_people FOR SELECT
    USING (
        church_id IN (SELECT public.get_user_church_ids())
        AND (
            public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
            OR recorded_by = auth.uid()
            OR assigned_to = auth.uid()
            OR (group_id IS NOT NULL AND public.is_group_leader(group_id))
            OR public.is_follow_up_assignee(id)
        )
    );

DROP POLICY IF EXISTS "Modification autorisée pour l'auteur, la personne assignée ou un admin" ON public.evangelized_people;
DROP POLICY IF EXISTS "ec_people_update" ON public.evangelized_people;
CREATE POLICY "ec_people_update" ON public.evangelized_people FOR UPDATE
    USING (
        church_id IN (SELECT public.get_user_church_ids())
        AND (
            public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
            OR recorded_by = auth.uid()
            OR assigned_to = auth.uid()
            OR (group_id IS NOT NULL AND public.is_group_leader(group_id))
        )
    )
    WITH CHECK (church_id IN (SELECT public.get_user_church_ids()));

DROP POLICY IF EXISTS "ec_people_delete" ON public.evangelized_people;
CREATE POLICY "ec_people_delete" ON public.evangelized_people FOR DELETE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- 9.9 CONTACT_CONSENTS : mêmes droits que la fiche ; jamais de DELETE
--     (historique conservé ; suppression uniquement en cascade de la fiche).
DROP POLICY IF EXISTS "Lecture des consentements par les membres de l'église" ON public.contact_consents;
DROP POLICY IF EXISTS "ec_consents_select" ON public.contact_consents;
CREATE POLICY "ec_consents_select" ON public.contact_consents FOR SELECT
    USING (public.can_access_person(person_id));

DROP POLICY IF EXISTS "Enregistrement du consentement par les membres" ON public.contact_consents;
DROP POLICY IF EXISTS "ec_consents_insert" ON public.contact_consents;
CREATE POLICY "ec_consents_insert" ON public.contact_consents FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids())
        AND public.can_access_person(person_id)
        AND (recorded_by IS NULL OR recorded_by = auth.uid())
    );

DROP POLICY IF EXISTS "Mise à jour du consentement ou enregistrement de retrait" ON public.contact_consents;
DROP POLICY IF EXISTS "ec_consents_update" ON public.contact_consents;
CREATE POLICY "ec_consents_update" ON public.contact_consents FOR UPDATE
    USING (public.can_access_person(person_id))
    WITH CHECK (public.can_access_person(person_id));

-- 9.10 FOLLOW_UPS
DROP POLICY IF EXISTS "Consultation des suivis de l'église" ON public.follow_ups;
DROP POLICY IF EXISTS "ec_follow_ups_select" ON public.follow_ups;
CREATE POLICY "ec_follow_ups_select" ON public.follow_ups FOR SELECT
    USING (
        church_id IN (SELECT public.get_user_church_ids())
        AND (assigned_to = auth.uid() OR public.can_access_person(person_id))
    );

DROP POLICY IF EXISTS "Création de suivi autorisée si consentement actif" ON public.follow_ups;
DROP POLICY IF EXISTS "ec_follow_ups_insert" ON public.follow_ups;
CREATE POLICY "ec_follow_ups_insert" ON public.follow_ups FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids())
        AND public.can_access_person(person_id)
        AND public.has_active_consent(person_id)
    );

DROP POLICY IF EXISTS "Mise à jour du suivi par la personne assignée ou un admin" ON public.follow_ups;
DROP POLICY IF EXISTS "ec_follow_ups_update" ON public.follow_ups;
CREATE POLICY "ec_follow_ups_update" ON public.follow_ups FOR UPDATE
    USING (
        church_id IN (SELECT public.get_user_church_ids())
        AND (assigned_to = auth.uid() OR public.can_access_person(person_id))
    )
    WITH CHECK (church_id IN (SELECT public.get_user_church_ids()));

DROP POLICY IF EXISTS "ec_follow_ups_delete" ON public.follow_ups;
CREATE POLICY "ec_follow_ups_delete" ON public.follow_ups FOR DELETE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- 9.11 CAMPAIGN_REPORTS
DROP POLICY IF EXISTS "Modification de rapport par l'auteur ou un admin" ON public.campaign_reports;
DROP POLICY IF EXISTS "ec_reports_update" ON public.campaign_reports;
CREATE POLICY "ec_reports_update" ON public.campaign_reports FOR UPDATE
    USING (
        church_id IN (SELECT public.get_user_church_ids())
        AND (submitted_by = auth.uid() OR public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    )
    WITH CHECK (church_id IN (SELECT public.get_user_church_ids()));

DROP POLICY IF EXISTS "ec_reports_delete" ON public.campaign_reports;
CREATE POLICY "ec_reports_delete" ON public.campaign_reports FOR DELETE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR (submitted_by = auth.uid() AND status = 'draft' AND public.is_church_member(church_id))
    );

-- 9.12 SHARED_VERSES
DROP POLICY IF EXISTS "ec_shared_verses_delete" ON public.shared_verses;
CREATE POLICY "ec_shared_verses_delete" ON public.shared_verses FOR DELETE
    USING (
        (user_id = auth.uid() AND public.is_church_member(church_id))
        OR public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

-- 9.13 AUDIT_LOGS (F8) : insertion client limitée à ses propres actions
DROP POLICY IF EXISTS "Insertion d'audit log permise pour les actions de l'église" ON public.audit_logs;
DROP POLICY IF EXISTS "ec_audit_logs_insert_own" ON public.audit_logs;
CREATE POLICY "ec_audit_logs_insert_own" ON public.audit_logs FOR INSERT
    WITH CHECK (
        user_id = auth.uid()
        AND church_id IN (SELECT public.get_user_church_ids())
    );

-- 9.14 MÉDIAS
DROP POLICY IF EXISTS "ec_media_categories_admin" ON public.media_categories;
CREATE POLICY "ec_media_categories_admin" ON public.media_categories FOR ALL
    USING (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    WITH CHECK (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS "ec_media_series_admin" ON public.media_series;
CREATE POLICY "ec_media_series_admin" ON public.media_series FOR ALL
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    WITH CHECK (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS "media_items_admin" ON public.media_items;
CREATE POLICY "media_items_admin" ON public.media_items FOR ALL
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    WITH CHECK (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS "live_streams_admin" ON public.live_streams;
CREATE POLICY "live_streams_admin" ON public.live_streams FOR ALL
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    WITH CHECK (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS "live_chat_insert" ON public.live_chat_messages;
CREATE POLICY "live_chat_insert" ON public.live_chat_messages FOR INSERT
    WITH CHECK (
        user_id = auth.uid()
        AND public.is_church_member(church_id)
        AND is_hidden = false
        AND is_moderated = false
    );

DROP POLICY IF EXISTS "live_chat_moderation" ON public.live_chat_messages;
CREATE POLICY "live_chat_moderation" ON public.live_chat_messages FOR UPDATE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    WITH CHECK (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

DROP POLICY IF EXISTS "user_media_progress_policy" ON public.user_media_progress;
CREATE POLICY "user_media_progress_policy" ON public.user_media_progress FOR ALL
    USING (user_id = auth.uid())
    WITH CHECK (
        user_id = auth.uid()
        AND EXISTS (SELECT 1 FROM public.media_items m WHERE m.id = media_id)
    );

DROP POLICY IF EXISTS "user_media_favorites_policy" ON public.user_media_favorites;
CREATE POLICY "user_media_favorites_policy" ON public.user_media_favorites FOR ALL
    USING (user_id = auth.uid())
    WITH CHECK (
        user_id = auth.uid()
        AND EXISTS (SELECT 1 FROM public.media_items m WHERE m.id = media_id)
    );

-- 9.15 SAAS (F8, F9, F11)
DROP POLICY IF EXISTS "Insertion des logs d'audit SaaS autorisée pour utilisateurs authentifiés" ON public.saas_audit_logs;
DROP POLICY IF EXISTS "ec_saas_audit_insert" ON public.saas_audit_logs;
CREATE POLICY "ec_saas_audit_insert" ON public.saas_audit_logs FOR INSERT
    WITH CHECK (
        public.is_super_admin(auth.uid())
        OR (auth.uid() IS NOT NULL AND actor_id = auth.uid() AND severity IN ('info', 'warning'))
    );

DROP POLICY IF EXISTS "L'auteur du ticket peut le mettre à jour s'il est ouvert" ON public.saas_tickets;
DROP POLICY IF EXISTS "ec_saas_tickets_update_author" ON public.saas_tickets;
CREATE POLICY "ec_saas_tickets_update_author" ON public.saas_tickets FOR UPDATE
    USING (submitted_by = auth.uid() AND status IN ('open', 'waiting_on_church', 'waiting_church'))
    WITH CHECK (
        submitted_by = auth.uid()
        AND church_id IN (SELECT public.get_user_church_ids())
        AND status IN ('open', 'waiting_on_church', 'waiting_church', 'closed')
    );

DROP POLICY IF EXISTS "Les administrateurs d'église peuvent acquitter leurs alertes" ON public.saas_alerts;
DROP POLICY IF EXISTS "ec_saas_alerts_ack" ON public.saas_alerts;
CREATE POLICY "ec_saas_alerts_ack" ON public.saas_alerts FOR UPDATE
    USING (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    WITH CHECK (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- Vue métriques : exécution avec les droits de l'appelant (RLS appliquée)
ALTER VIEW public.saas_platform_metrics SET (security_invoker = true);
REVOKE ALL ON public.saas_platform_metrics FROM anon;

-- ====================================================================
-- 10. POLITIQUES RLS — NOUVELLES TABLES
-- ====================================================================

-- 10.1 activity_categories
DROP POLICY IF EXISTS "ec_activity_categories_select" ON public.activity_categories;
CREATE POLICY "ec_activity_categories_select" ON public.activity_categories FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));
DROP POLICY IF EXISTS "ec_activity_categories_insert" ON public.activity_categories;
CREATE POLICY "ec_activity_categories_insert" ON public.activity_categories FOR INSERT
    WITH CHECK (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));
DROP POLICY IF EXISTS "ec_activity_categories_update" ON public.activity_categories;
CREATE POLICY "ec_activity_categories_update" ON public.activity_categories FOR UPDATE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
    WITH CHECK (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));
DROP POLICY IF EXISTS "ec_activity_categories_delete" ON public.activity_categories;
CREATE POLICY "ec_activity_categories_delete" ON public.activity_categories FOR DELETE
    USING (public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- 10.2 campaign_groups
DROP POLICY IF EXISTS "ec_campaign_groups_select" ON public.campaign_groups;
CREATE POLICY "ec_campaign_groups_select" ON public.campaign_groups FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));
DROP POLICY IF EXISTS "ec_campaign_groups_insert" ON public.campaign_groups;
CREATE POLICY "ec_campaign_groups_insert" ON public.campaign_groups FOR INSERT
    WITH CHECK (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR public.is_campaign_leader(campaign_id)
        OR public.is_group_leader(group_id)
    );
DROP POLICY IF EXISTS "ec_campaign_groups_delete" ON public.campaign_groups;
CREATE POLICY "ec_campaign_groups_delete" ON public.campaign_groups FOR DELETE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR public.is_campaign_leader(campaign_id)
    );

-- 10.3 attendance_records
DROP POLICY IF EXISTS "ec_attendance_select" ON public.attendance_records;
CREATE POLICY "ec_attendance_select" ON public.attendance_records FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));
DROP POLICY IF EXISTS "ec_attendance_insert" ON public.attendance_records;
CREATE POLICY "ec_attendance_insert" ON public.attendance_records FOR INSERT
    WITH CHECK (
        (recorded_by IS NULL OR recorded_by = auth.uid())
        AND (
            public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
            OR public.is_campaign_leader(campaign_id)
        )
    );
DROP POLICY IF EXISTS "ec_attendance_update" ON public.attendance_records;
CREATE POLICY "ec_attendance_update" ON public.attendance_records FOR UPDATE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
        OR public.is_campaign_leader(campaign_id)
    )
    WITH CHECK (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
        OR public.is_campaign_leader(campaign_id)
    );
DROP POLICY IF EXISTS "ec_attendance_delete" ON public.attendance_records;
CREATE POLICY "ec_attendance_delete" ON public.attendance_records FOR DELETE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR public.is_campaign_leader(campaign_id)
    );

-- 10.4 follow_up_events (journal immuable : pas d'UPDATE/DELETE client)
DROP POLICY IF EXISTS "ec_follow_up_events_select" ON public.follow_up_events;
CREATE POLICY "ec_follow_up_events_select" ON public.follow_up_events FOR SELECT
    USING (public.can_access_person(person_id));
DROP POLICY IF EXISTS "ec_follow_up_events_insert_note" ON public.follow_up_events;
CREATE POLICY "ec_follow_up_events_insert_note" ON public.follow_up_events FOR INSERT
    WITH CHECK (
        event_type = 'note'
        AND actor_id = auth.uid()
        AND church_id IN (SELECT public.get_user_church_ids())
        AND public.can_access_person(person_id)
    );

-- 10.5 report_reviews (écriture via la RPC review_campaign_report)
DROP POLICY IF EXISTS "ec_report_reviews_select" ON public.report_reviews;
CREATE POLICY "ec_report_reviews_select" ON public.report_reviews FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

-- 10.6 bible_translations (référentiel global en lecture)
DROP POLICY IF EXISTS "ec_bible_translations_select" ON public.bible_translations;
CREATE POLICY "ec_bible_translations_select" ON public.bible_translations FOR SELECT
    USING (is_active OR public.is_super_admin(auth.uid()));
DROP POLICY IF EXISTS "ec_bible_translations_admin" ON public.bible_translations;
CREATE POLICY "ec_bible_translations_admin" ON public.bible_translations FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

-- 10.7 Données bibliques personnelles
DROP POLICY IF EXISTS "ec_bible_bookmarks_own" ON public.bible_bookmarks;
CREATE POLICY "ec_bible_bookmarks_own" ON public.bible_bookmarks FOR ALL
    USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "ec_bible_notes_own" ON public.bible_notes;
CREATE POLICY "ec_bible_notes_own" ON public.bible_notes FOR ALL
    USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "ec_bible_reading_own" ON public.bible_reading_history;
CREATE POLICY "ec_bible_reading_own" ON public.bible_reading_history FOR ALL
    USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- 10.8 verse_collections / verse_collection_items
DROP POLICY IF EXISTS "ec_verse_collections_select" ON public.verse_collections;
CREATE POLICY "ec_verse_collections_select" ON public.verse_collections FOR SELECT
    USING (
        church_id IN (SELECT public.get_user_church_ids())
        AND (owner_id = auth.uid() OR visibility = 'church')
    );
DROP POLICY IF EXISTS "ec_verse_collections_insert" ON public.verse_collections;
CREATE POLICY "ec_verse_collections_insert" ON public.verse_collections FOR INSERT
    WITH CHECK (
        owner_id = auth.uid()
        AND public.is_church_member(church_id)
        AND (
            visibility = 'private'
            OR public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
        )
    );
DROP POLICY IF EXISTS "ec_verse_collections_update" ON public.verse_collections;
CREATE POLICY "ec_verse_collections_update" ON public.verse_collections FOR UPDATE
    USING (
        (owner_id = auth.uid() AND public.is_church_member(church_id))
        OR public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    )
    WITH CHECK (
        public.is_church_member(church_id)
        AND (
            visibility = 'private'
            OR public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
        )
    );
DROP POLICY IF EXISTS "ec_verse_collections_delete" ON public.verse_collections;
CREATE POLICY "ec_verse_collections_delete" ON public.verse_collections FOR DELETE
    USING (
        (owner_id = auth.uid() AND public.is_church_member(church_id))
        OR public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

DROP POLICY IF EXISTS "ec_verse_items_select" ON public.verse_collection_items;
CREATE POLICY "ec_verse_items_select" ON public.verse_collection_items FOR SELECT
    USING (public.can_view_collection(collection_id));
DROP POLICY IF EXISTS "ec_verse_items_insert" ON public.verse_collection_items;
CREATE POLICY "ec_verse_items_insert" ON public.verse_collection_items FOR INSERT
    WITH CHECK (public.can_edit_collection(collection_id));
DROP POLICY IF EXISTS "ec_verse_items_update" ON public.verse_collection_items;
CREATE POLICY "ec_verse_items_update" ON public.verse_collection_items FOR UPDATE
    USING (public.can_edit_collection(collection_id))
    WITH CHECK (public.can_edit_collection(collection_id));
DROP POLICY IF EXISTS "ec_verse_items_delete" ON public.verse_collection_items;
CREATE POLICY "ec_verse_items_delete" ON public.verse_collection_items FOR DELETE
    USING (public.can_edit_collection(collection_id));

-- 10.9 announcements
DROP POLICY IF EXISTS "ec_announcements_select" ON public.announcements;
CREATE POLICY "ec_announcements_select" ON public.announcements FOR SELECT
    USING (
        church_id IN (SELECT public.get_user_church_ids())
        AND (
            audience = 'church'
            OR public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
            OR (audience = 'group' AND public.is_group_member(group_id))
            OR (audience = 'campaign' AND EXISTS (
                SELECT 1 FROM public.campaign_participants cp
                WHERE cp.campaign_id = announcements.campaign_id AND cp.user_id = auth.uid()))
            OR created_by = auth.uid()
        )
    );
DROP POLICY IF EXISTS "ec_announcements_insert" ON public.announcements;
CREATE POLICY "ec_announcements_insert" ON public.announcements FOR INSERT
    WITH CHECK (
        created_by = auth.uid()
        AND (
            public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
            OR (audience = 'group' AND public.is_group_leader(group_id))
            OR (audience = 'campaign' AND public.is_campaign_leader(campaign_id))
        )
    );
DROP POLICY IF EXISTS "ec_announcements_update" ON public.announcements;
CREATE POLICY "ec_announcements_update" ON public.announcements FOR UPDATE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR (created_by = auth.uid() AND public.is_church_member(church_id))
    )
    WITH CHECK (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR (audience = 'group' AND public.is_group_leader(group_id))
        OR (audience = 'campaign' AND public.is_campaign_leader(campaign_id))
    );
DROP POLICY IF EXISTS "ec_announcements_delete" ON public.announcements;
CREATE POLICY "ec_announcements_delete" ON public.announcements FOR DELETE
    USING (
        public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
        OR (created_by = auth.uid() AND public.is_church_member(church_id))
    );

-- 10.10 notifications : destinataire uniquement ; pas d'INSERT client
DROP POLICY IF EXISTS "ec_notifications_select_own" ON public.notifications;
CREATE POLICY "ec_notifications_select_own" ON public.notifications FOR SELECT
    USING (user_id = auth.uid());
DROP POLICY IF EXISTS "ec_notifications_update_own" ON public.notifications;
CREATE POLICY "ec_notifications_update_own" ON public.notifications FOR UPDATE
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "ec_notifications_delete_own" ON public.notifications;
CREATE POLICY "ec_notifications_delete_own" ON public.notifications FOR DELETE
    USING (user_id = auth.uid());

-- 10.11 notification_preferences
DROP POLICY IF EXISTS "ec_notification_prefs_own" ON public.notification_preferences;
CREATE POLICY "ec_notification_prefs_own" ON public.notification_preferences FOR ALL
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid() AND public.is_church_member(church_id));


-- >>>>>>>>>> 20261022000003_frontend_rpc.sql
-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 009 : RPC & VUES POUR LES FRONTENDS
-- Fichier : 20261022000003_frontend_rpc.sql
--
-- Principes :
--  * SECURITY INVOKER par défaut : les statistiques ne comptent QUE les
--    lignes visibles par l'appelant (règle métier n°20 : « Les statistiques
--    ne doivent inclure que les données auxquelles l'utilisateur est
--    autorisé à accéder »).
--  * SECURITY DEFINER uniquement lorsqu'une écriture privilégiée est
--    nécessaire (anonymisation, revue de rapport), toujours avec
--    vérification explicite d'appartenance/rôle + search_path fixé.
--  * Toutes les RPC sont révoquées pour `anon`.
-- ====================================================================

-- --------------------------------------------------------------------
-- 0. Garde commune : l'appelant est-il membre actif de l'église ?
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assert_church_member(p_church_id UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'AUTH_REQUIRED: authentification requise.' USING ERRCODE = '42501';
    END IF;
    IF p_church_id IS NULL OR NOT public.is_church_member(p_church_id) THEN
        RAISE EXCEPTION 'FORBIDDEN: vous n''êtes pas membre actif de cette église.' USING ERRCODE = '42501';
    END IF;
END;
$$;

-- --------------------------------------------------------------------
-- 1. VUE : annuaire des personnes rencontrées avec masquage des
--    coordonnées en l'absence de consentement actif (minimisation).
-- --------------------------------------------------------------------
CREATE OR REPLACE VIEW public.people_directory
WITH (security_invoker = true)
AS
SELECT
    p.id,
    p.church_id,
    p.first_name,
    p.last_name,
    CASE WHEN public.has_active_consent(p.id) THEN p.phone END AS phone,
    CASE WHEN public.has_active_consent(p.id) THEN p.email END AS email,
    p.general_area,
    p.campaign_id,
    p.group_id,
    p.recorded_by,
    p.assigned_to,
    p.follow_up_status,
    p.encountered_at,
    p.encounter_context,
    p.next_action,
    p.next_action_date,
    p.anonymized_at,
    p.created_at,
    p.updated_at,
    public.has_active_consent(p.id) AS consent_active,
    COALESCE((
        SELECT array_agg(DISTINCT ch ORDER BY ch)
        FROM public.contact_consents cc, unnest(cc.channels_authorized) AS ch
        WHERE cc.person_id = p.id AND cc.consent_given AND cc.revoked_at IS NULL
    ), ARRAY[]::TEXT[]) AS channels_authorized,
    (
        SELECT min(f.scheduled_date) FROM public.follow_ups f
        WHERE f.person_id = p.id AND f.status = 'pending'
    ) AS next_follow_up_at,
    p.notes
FROM public.evangelized_people p;

REVOKE ALL ON public.people_directory FROM anon;
GRANT SELECT ON public.people_directory TO authenticated;

-- --------------------------------------------------------------------
-- 2. TABLEAU DE BORD (§8)
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(
    p_church_id UUID,
    p_from TIMESTAMPTZ DEFAULT NULL,
    p_to TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_from TIMESTAMPTZ := COALESCE(p_from, '-infinity'::TIMESTAMPTZ);
    v_to TIMESTAMPTZ := COALESCE(p_to, 'infinity'::TIMESTAMPTZ);
    v_is_admin BOOLEAN;
    v_target NUMERIC;
    v_achieved NUMERIC;
BEGIN
    PERFORM public.assert_church_member(p_church_id);
    v_is_admin := public.has_church_role(p_church_id, ARRAY['admin', 'super_admin']);

    -- Taux de réalisation des objectifs : target_goals->>'encounters' vs rencontres déclarées
    SELECT
        sum((c.target_goals ->> 'encounters')::NUMERIC),
        sum(LEAST(
            COALESCE((SELECT sum(r.encounters_count) FROM public.campaign_reports r
                      WHERE r.campaign_id = c.id AND r.status IN ('submitted', 'approved', 'archived')), 0),
            (c.target_goals ->> 'encounters')::NUMERIC))
    INTO v_target, v_achieved
    FROM public.campaigns c
    WHERE c.church_id = p_church_id
      AND c.start_date BETWEEN v_from AND v_to
      AND c.status <> 'cancelled'
      AND jsonb_typeof(c.target_goals -> 'encounters') = 'number'
      AND (c.target_goals ->> 'encounters')::NUMERIC > 0;

    RETURN jsonb_build_object(
        'church_id', p_church_id,
        'scope', CASE WHEN v_is_admin THEN 'church' ELSE 'personal' END,
        'period_from', p_from,
        'period_to', p_to,
        'active_members', (SELECT count(*) FROM public.church_members
                           WHERE church_id = p_church_id AND status = 'active'),
        'pending_members', (SELECT count(*) FROM public.church_members
                            WHERE church_id = p_church_id AND status = 'pending'),
        'active_groups', (SELECT count(*) FROM public.evangelism_groups
                          WHERE church_id = p_church_id AND is_active),
        'campaigns_total', (SELECT count(*) FROM public.campaigns
                            WHERE church_id = p_church_id AND start_date BETWEEN v_from AND v_to),
        'outings_completed', (SELECT count(*) FROM public.campaigns
                              WHERE church_id = p_church_id AND status = 'completed'
                                AND start_date BETWEEN v_from AND v_to),
        'upcoming_activities', (SELECT count(*) FROM public.campaigns
                                WHERE church_id = p_church_id AND status IN ('scheduled', 'in_progress')
                                  AND COALESCE(end_date, start_date) >= now()),
        'encounters', (SELECT count(*) FROM public.evangelized_people
                       WHERE church_id = p_church_id AND encountered_at BETWEEN v_from AND v_to),
        'follow_ups_pending', (SELECT count(*) FROM public.follow_ups
                               WHERE church_id = p_church_id AND status = 'pending'),
        'follow_ups_overdue', (SELECT count(*) FROM public.follow_ups
                               WHERE church_id = p_church_id AND status = 'pending' AND scheduled_date < now()),
        'follow_ups_planned', (SELECT count(*) FROM public.follow_ups
                               WHERE church_id = p_church_id AND status = 'pending' AND scheduled_date >= now()),
        'follow_ups_done', (SELECT count(*) FROM public.follow_ups
                            WHERE church_id = p_church_id AND status = 'completed'
                              AND COALESCE(completed_at, updated_at) BETWEEN v_from AND v_to),
        'people_with_active_consent', (SELECT count(DISTINCT cc.person_id) FROM public.contact_consents cc
                                       WHERE cc.church_id = p_church_id AND cc.consent_given AND cc.revoked_at IS NULL),
        'reports_awaiting_review', (SELECT count(*) FROM public.campaign_reports
                                    WHERE church_id = p_church_id AND status = 'submitted'),
        'goal_target_encounters', v_target,
        'goal_achieved_encounters', v_achieved,
        'goal_completion_rate', CASE WHEN COALESCE(v_target, 0) > 0
                                     THEN round(v_achieved / v_target, 4) END
    );
END;
$$;

-- Évolution de l'activité par période (graphiques §8)
CREATE OR REPLACE FUNCTION public.get_activity_timeseries(
    p_church_id UUID,
    p_granularity TEXT DEFAULT 'week',
    p_from TIMESTAMPTZ DEFAULT NULL,
    p_to TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
    period_start DATE,
    encounters BIGINT,
    follow_ups_done BIGINT,
    campaigns BIGINT,
    reports BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
    v_unit TEXT := lower(COALESCE(p_granularity, 'week'));
    v_to TIMESTAMPTZ := COALESCE(p_to, now());
    v_from TIMESTAMPTZ;
BEGIN
    PERFORM public.assert_church_member(p_church_id);
    IF v_unit NOT IN ('day', 'week', 'month') THEN
        RAISE EXCEPTION 'INVALID_GRANULARITY: valeurs acceptées : day, week, month.' USING ERRCODE = '22023';
    END IF;
    v_from := COALESCE(p_from, v_to - CASE v_unit WHEN 'day' THEN INTERVAL '30 days'
                                                   WHEN 'week' THEN INTERVAL '12 weeks'
                                                   ELSE INTERVAL '12 months' END);
    IF v_to - v_from > INTERVAL '3 years' THEN
        RAISE EXCEPTION 'RANGE_TOO_LARGE: période limitée à 3 ans.' USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    WITH periods AS (
        SELECT gs AS ps, gs + ('1 ' || v_unit)::INTERVAL AS pe
        FROM generate_series(date_trunc(v_unit, v_from), date_trunc(v_unit, v_to), ('1 ' || v_unit)::INTERVAL) AS gs
    )
    SELECT
        periods.ps::DATE,
        (SELECT count(*) FROM public.evangelized_people p
         WHERE p.church_id = p_church_id AND p.encountered_at >= periods.ps AND p.encountered_at < periods.pe),
        (SELECT count(*) FROM public.follow_ups f
         WHERE f.church_id = p_church_id AND f.status = 'completed'
           AND f.completed_at >= periods.ps AND f.completed_at < periods.pe),
        (SELECT count(*) FROM public.campaigns c
         WHERE c.church_id = p_church_id AND c.start_date >= periods.ps AND c.start_date < periods.pe),
        (SELECT count(*) FROM public.campaign_reports r
         WHERE r.church_id = p_church_id AND r.report_date >= periods.ps::DATE AND r.report_date < periods.pe::DATE)
    FROM periods
    ORDER BY periods.ps;
END;
$$;

-- Répartition des activités par groupe
CREATE OR REPLACE FUNCTION public.get_group_breakdown(p_church_id UUID)
RETURNS TABLE (
    group_id UUID,
    group_name TEXT,
    is_active BOOLEAN,
    leader_id UUID,
    members_count BIGINT,
    campaigns_count BIGINT,
    encounters_count BIGINT,
    reports_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
    PERFORM public.assert_church_member(p_church_id);
    RETURN QUERY
    SELECT
        g.id,
        g.name::TEXT,
        g.is_active,
        g.leader_id,
        (SELECT count(*) FROM public.group_members gm WHERE gm.group_id = g.id AND gm.status = 'active'),
        (SELECT count(*) FROM public.campaign_groups cg WHERE cg.group_id = g.id),
        (SELECT count(*) FROM public.evangelized_people p WHERE p.group_id = g.id),
        (SELECT count(*) FROM public.campaign_reports r WHERE r.group_id = g.id)
    FROM public.evangelism_groups g
    WHERE g.church_id = p_church_id
    ORDER BY g.is_active DESC, g.name;
END;
$$;

-- --------------------------------------------------------------------
-- 3. CAMPAGNES (§12)
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_campaign_stats(p_campaign_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_c public.campaigns%ROWTYPE;
    v_reported_encounters NUMERIC;
    v_target NUMERIC;
BEGIN
    SELECT * INTO v_c FROM public.campaigns WHERE id = p_campaign_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: campagne introuvable ou inaccessible.' USING ERRCODE = 'P0002';
    END IF;
    PERFORM public.assert_church_member(v_c.church_id);

    SELECT COALESCE(sum(r.encounters_count), 0) INTO v_reported_encounters
    FROM public.campaign_reports r
    WHERE r.campaign_id = p_campaign_id AND r.status IN ('submitted', 'approved', 'archived');

    v_target := CASE WHEN jsonb_typeof(v_c.target_goals -> 'encounters') = 'number'
                     THEN (v_c.target_goals ->> 'encounters')::NUMERIC END;

    RETURN jsonb_build_object(
        'campaign_id', v_c.id,
        'church_id', v_c.church_id,
        'title', v_c.title,
        'status', v_c.status,
        'start_date', v_c.start_date,
        'end_date', v_c.end_date,
        'target_goals', v_c.target_goals,
        'results', v_c.results,
        'groups_count', (SELECT count(*) FROM public.campaign_groups WHERE campaign_id = p_campaign_id),
        'participants_registered', (SELECT count(*) FROM public.campaign_participants WHERE campaign_id = p_campaign_id),
        'participants_attended', (SELECT count(*) FROM public.campaign_participants WHERE campaign_id = p_campaign_id AND attended),
        'attendance', (SELECT jsonb_build_object(
                            'present', count(*) FILTER (WHERE status = 'present'),
                            'absent', count(*) FILTER (WHERE status = 'absent'),
                            'excused', count(*) FILTER (WHERE status = 'excused'))
                       FROM public.attendance_records WHERE campaign_id = p_campaign_id),
        'encounters_visible', (SELECT count(*) FROM public.evangelized_people WHERE campaign_id = p_campaign_id),
        'reports_count', (SELECT count(*) FROM public.campaign_reports WHERE campaign_id = p_campaign_id),
        'reports_approved', (SELECT count(*) FROM public.campaign_reports WHERE campaign_id = p_campaign_id AND status = 'approved'),
        'reported_participants', (SELECT COALESCE(sum(participants_count), 0) FROM public.campaign_reports
                                  WHERE campaign_id = p_campaign_id AND status IN ('submitted', 'approved', 'archived')),
        'reported_encounters', v_reported_encounters,
        'goal_completion_rate', CASE WHEN COALESCE(v_target, 0) > 0
                                     THEN round(LEAST(v_reported_encounters, v_target) / v_target, 4) END
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_campaigns_overview(
    p_church_id UUID,
    p_from TIMESTAMPTZ DEFAULT NULL,
    p_to TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
    campaign_id UUID,
    title TEXT,
    status TEXT,
    start_date TIMESTAMPTZ,
    participants BIGINT,
    attended BIGINT,
    reports BIGINT,
    reported_encounters BIGINT,
    target_encounters NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
    PERFORM public.assert_church_member(p_church_id);
    RETURN QUERY
    SELECT
        c.id,
        c.title::TEXT,
        c.status::TEXT,
        c.start_date,
        (SELECT count(*) FROM public.campaign_participants cp WHERE cp.campaign_id = c.id),
        (SELECT count(*) FROM public.campaign_participants cp WHERE cp.campaign_id = c.id AND cp.attended),
        (SELECT count(*) FROM public.campaign_reports r WHERE r.campaign_id = c.id),
        (SELECT COALESCE(sum(r.encounters_count), 0)::BIGINT FROM public.campaign_reports r
         WHERE r.campaign_id = c.id AND r.status IN ('submitted', 'approved', 'archived')),
        CASE WHEN jsonb_typeof(c.target_goals -> 'encounters') = 'number'
             THEN (c.target_goals ->> 'encounters')::NUMERIC END
    FROM public.campaigns c
    WHERE c.church_id = p_church_id
      AND c.start_date BETWEEN COALESCE(p_from, '-infinity'::TIMESTAMPTZ) AND COALESCE(p_to, 'infinity'::TIMESTAMPTZ)
    ORDER BY c.start_date DESC;
END;
$$;

-- Duplication d'une campagne récurrente (RLS INSERT appliquée)
CREATE OR REPLACE FUNCTION public.duplicate_campaign(
    p_campaign_id UUID,
    p_start_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_src public.campaigns%ROWTYPE;
    v_new_id UUID;
    v_leader UUID;
BEGIN
    SELECT * INTO v_src FROM public.campaigns WHERE id = p_campaign_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'NOT_FOUND: campagne introuvable ou inaccessible.' USING ERRCODE = 'P0002';
    END IF;
    PERFORM public.assert_church_member(v_src.church_id);

    v_leader := CASE
        WHEN v_src.leader_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.church_members cm
            WHERE cm.church_id = v_src.church_id AND cm.user_id = v_src.leader_id AND cm.status = 'active')
        THEN v_src.leader_id
        ELSE auth.uid()
    END;

    INSERT INTO public.campaigns (church_id, title, description, activity_type, start_date, end_date,
                                  location, leader_id, status, target_goals, resources_needed, duplicated_from)
    VALUES (
        v_src.church_id,
        left(v_src.title || ' (copie)', 255),
        v_src.description,
        v_src.activity_type,
        COALESCE(p_start_date, v_src.start_date),
        CASE WHEN v_src.end_date IS NOT NULL
             THEN COALESCE(p_start_date, v_src.start_date) + (v_src.end_date - v_src.start_date) END,
        v_src.location,
        v_leader,
        'draft',
        v_src.target_goals,
        v_src.resources_needed,
        v_src.id
    )
    RETURNING id INTO v_new_id;

    INSERT INTO public.campaign_groups (church_id, campaign_id, group_id)
    SELECT v_src.church_id, v_new_id, cg.group_id
    FROM public.campaign_groups cg
    WHERE cg.campaign_id = v_src.id;

    RETURN v_new_id;
END;
$$;

-- Revue d'un compte rendu (§13 Workflow) — réservé aux administrateurs
CREATE OR REPLACE FUNCTION public.review_campaign_report(
    p_report_id UUID,
    p_decision TEXT,
    p_comment TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_report public.campaign_reports%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'AUTH_REQUIRED: authentification requise.' USING ERRCODE = '42501';
    END IF;
    IF p_decision NOT IN ('approved', 'returned', 'rejected', 'archived') THEN
        RAISE EXCEPTION 'INVALID_DECISION: approved, returned, rejected ou archived attendu.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_report FROM public.campaign_reports WHERE id = p_report_id;
    IF NOT FOUND OR NOT public.has_church_role(v_report.church_id, ARRAY['admin', 'super_admin']) THEN
        RAISE EXCEPTION 'FORBIDDEN: revue réservée aux administrateurs de l''église.' USING ERRCODE = '42501';
    END IF;
    IF p_decision = 'returned' AND COALESCE(trim(p_comment), '') = '' THEN
        RAISE EXCEPTION 'COMMENT_REQUIRED: un commentaire est requis pour renvoyer un rapport en correction.' USING ERRCODE = '22023';
    END IF;

    UPDATE public.campaign_reports
    SET status = p_decision,
        reviewed_by = auth.uid(),
        reviewed_at = timezone('utc'::text, now()),
        review_comment = NULLIF(trim(p_comment), '')
    WHERE id = p_report_id
    RETURNING * INTO v_report;

    INSERT INTO public.report_reviews (church_id, report_id, reviewer_id, decision, comment)
    VALUES (v_report.church_id, v_report.id, auth.uid(), p_decision, NULLIF(trim(p_comment), ''));

    IF p_decision = 'returned' AND v_report.submitted_by IS DISTINCT FROM auth.uid() THEN
        PERFORM public.notify_user(v_report.submitted_by, v_report.church_id, 'report_due',
            'Compte rendu à corriger',
            'Un compte rendu que vous avez soumis a été renvoyé pour correction.',
            jsonb_build_object('report_id', v_report.id),
            'report_returned:' || v_report.id::TEXT || ':' || extract(epoch FROM now())::BIGINT::TEXT);
    END IF;

    RETURN to_jsonb(v_report);
END;
$$;

-- --------------------------------------------------------------------
-- 4. PERSONNES RENCONTRÉES & CONSENTEMENT (§9)
-- --------------------------------------------------------------------

-- Création atomique fiche + consentement éventuel (RLS appliquée)
-- p_person : {first_name?, last_name?, phone?, email?, general_area?, campaign_id?, group_id?,
--             notes?, encounter_context?, encountered_at?, next_action?, next_action_date?, assigned_to?}
-- p_consent : {given: bool, channels: text[], collection_method?: 'oral'|'written'|'digital'} | null
CREATE OR REPLACE FUNCTION public.create_person_with_consent(
    p_church_id UUID,
    p_person JSONB,
    p_consent JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_person public.evangelized_people%ROWTYPE;
    v_consent_id UUID;
    v_given BOOLEAN := COALESCE((p_consent ->> 'given')::BOOLEAN, false);
    v_channels TEXT[];
BEGIN
    PERFORM public.assert_church_member(p_church_id);
    IF p_person IS NULL OR jsonb_typeof(p_person) <> 'object' THEN
        RAISE EXCEPTION 'INVALID_INPUT: p_person doit être un objet JSON.' USING ERRCODE = '22023';
    END IF;

    v_channels := CASE WHEN jsonb_typeof(p_consent -> 'channels') = 'array'
                       THEN ARRAY(SELECT DISTINCT jsonb_array_elements_text(p_consent -> 'channels'))
                       ELSE ARRAY[]::TEXT[] END;
    IF EXISTS (SELECT 1 FROM unnest(v_channels) c WHERE c NOT IN ('call', 'sms', 'whatsapp', 'email', 'visit')) THEN
        RAISE EXCEPTION 'INVALID_CHANNEL: canaux acceptés : call, sms, whatsapp, email, visit.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.evangelized_people (
        church_id, first_name, last_name, phone, email, general_area, campaign_id, group_id,
        recorded_by, assigned_to, follow_up_status, notes, encounter_context, encountered_at,
        next_action, next_action_date
    )
    VALUES (
        p_church_id,
        NULLIF(left(trim(p_person ->> 'first_name'), 100), ''),
        NULLIF(left(trim(p_person ->> 'last_name'), 100), ''),
        NULLIF(left(trim(p_person ->> 'phone'), 50), ''),
        NULLIF(left(lower(trim(p_person ->> 'email')), 255), ''),
        NULLIF(left(trim(p_person ->> 'general_area'), 255), ''),
        NULLIF(p_person ->> 'campaign_id', '')::UUID,
        NULLIF(p_person ->> 'group_id', '')::UUID,
        auth.uid(),
        NULLIF(p_person ->> 'assigned_to', '')::UUID,
        CASE WHEN v_given THEN 'accepted' ELSE 'none' END,
        NULLIF(trim(p_person ->> 'notes'), ''),
        NULLIF(trim(p_person ->> 'encounter_context'), ''),
        COALESCE(NULLIF(p_person ->> 'encountered_at', '')::TIMESTAMPTZ, timezone('utc'::text, now())),
        NULLIF(trim(p_person ->> 'next_action'), ''),
        NULLIF(p_person ->> 'next_action_date', '')::TIMESTAMPTZ
    )
    RETURNING * INTO v_person;

    IF p_consent IS NOT NULL AND jsonb_typeof(p_consent) = 'object' THEN
        INSERT INTO public.contact_consents (church_id, person_id, consent_given, channels_authorized,
                                             consented_at, recorded_by, collection_method)
        VALUES (p_church_id, v_person.id, v_given, CASE WHEN v_given THEN v_channels ELSE ARRAY[]::TEXT[] END,
                CASE WHEN v_given THEN timezone('utc'::text, now()) END, auth.uid(),
                NULLIF(p_consent ->> 'collection_method', ''))
        RETURNING id INTO v_consent_id;
    END IF;

    SELECT * INTO v_person FROM public.evangelized_people WHERE id = v_person.id;

    RETURN jsonb_build_object('person', to_jsonb(v_person), 'consent_id', v_consent_id);
END;
$$;

-- Nouveau consentement explicite (horodaté côté serveur)
CREATE OR REPLACE FUNCTION public.grant_person_consent(
    p_person_id UUID,
    p_channels TEXT[] DEFAULT ARRAY[]::TEXT[],
    p_collection_method TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_church UUID;
    v_consent public.contact_consents%ROWTYPE;
BEGIN
    IF NOT public.can_access_person(p_person_id) THEN
        RAISE EXCEPTION 'FORBIDDEN: fiche inaccessible.' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM unnest(COALESCE(p_channels, ARRAY[]::TEXT[])) c
               WHERE c NOT IN ('call', 'sms', 'whatsapp', 'email', 'visit')) THEN
        RAISE EXCEPTION 'INVALID_CHANNEL: canaux acceptés : call, sms, whatsapp, email, visit.' USING ERRCODE = '22023';
    END IF;
    SELECT church_id INTO v_church FROM public.evangelized_people WHERE id = p_person_id;

    INSERT INTO public.contact_consents (church_id, person_id, consent_given, channels_authorized,
                                         consented_at, recorded_by, collection_method)
    VALUES (v_church, p_person_id, true, COALESCE(p_channels, ARRAY[]::TEXT[]),
            timezone('utc'::text, now()), auth.uid(), p_collection_method)
    RETURNING * INTO v_consent;

    RETURN to_jsonb(v_consent);
END;
$$;

-- Retrait du consentement : effet IMMÉDIAT (suivis annulés, relances bloquées)
CREATE OR REPLACE FUNCTION public.revoke_person_consent(
    p_person_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_church UUID;
    v_count INT;
    v_pending_before INT;
    v_pending_after INT;
    v_reason TEXT := COALESCE(NULLIF(trim(p_reason), ''), 'Retrait demandé par la personne');
BEGIN
    IF NOT public.can_access_person(p_person_id) THEN
        RAISE EXCEPTION 'FORBIDDEN: fiche inaccessible.' USING ERRCODE = '42501';
    END IF;
    SELECT church_id INTO v_church FROM public.evangelized_people WHERE id = p_person_id;
    SELECT count(*) INTO v_pending_before FROM public.follow_ups WHERE person_id = p_person_id AND status = 'pending';

    UPDATE public.contact_consents
    SET consent_given = false,
        revocation_reason = v_reason
    WHERE person_id = p_person_id
      AND consent_given = true
      AND revoked_at IS NULL;
    GET DIAGNOSTICS v_count = ROW_COUNT;

    IF v_count = 0 THEN
        -- Aucun consentement ouvert : trace explicite du retrait (bloque toute relance)
        INSERT INTO public.contact_consents (church_id, person_id, consent_given, revoked_at,
                                             revocation_reason, recorded_by)
        VALUES (v_church, p_person_id, false, timezone('utc'::text, now()), v_reason, auth.uid());
    END IF;

    SELECT count(*) INTO v_pending_after FROM public.follow_ups WHERE person_id = p_person_id AND status = 'pending';

    RETURN jsonb_build_object(
        'person_id', p_person_id,
        'revoked_consents', v_count,
        'cancelled_follow_ups', v_pending_before - v_pending_after,
        'follow_up_status', (SELECT follow_up_status FROM public.evangelized_people WHERE id = p_person_id),
        'revoked_at', timezone('utc'::text, now())
    );
END;
$$;

-- Anonymisation (§9, §23) — administrateur ou auteur de la fiche
CREATE OR REPLACE FUNCTION public.anonymize_person(p_person_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_person public.evangelized_people%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'AUTH_REQUIRED: authentification requise.' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_person FROM public.evangelized_people WHERE id = p_person_id;
    IF NOT FOUND
       OR NOT public.is_church_member(v_person.church_id)
       OR NOT (public.has_church_role(v_person.church_id, ARRAY['admin', 'super_admin'])
               OR v_person.recorded_by = auth.uid()) THEN
        RAISE EXCEPTION 'FORBIDDEN: anonymisation réservée à l''administration ou à l''auteur de la fiche.' USING ERRCODE = '42501';
    END IF;
    IF v_person.anonymized_at IS NOT NULL THEN
        RETURN jsonb_build_object('person_id', p_person_id, 'anonymized_at', v_person.anonymized_at, 'already', true);
    END IF;

    -- 1. Clôture des consentements (déclenche l'annulation des suivis)
    UPDATE public.contact_consents
    SET consent_given = false, revocation_reason = 'Anonymisation des données'
    WHERE person_id = p_person_id AND consent_given AND revoked_at IS NULL;

    UPDATE public.follow_ups
    SET status = CASE WHEN status = 'pending' THEN 'cancelled' ELSE status END,
        result_notes = NULL
    WHERE person_id = p_person_id;

    UPDATE public.follow_up_events SET notes = NULL WHERE person_id = p_person_id;

    -- 2. Effacement des données identifiantes
    UPDATE public.evangelized_people
    SET first_name = NULL,
        last_name = NULL,
        phone = NULL,
        email = NULL,
        general_area = NULL,
        notes = NULL,
        encounter_context = NULL,
        next_action = NULL,
        next_action_date = NULL,
        assigned_to = NULL,
        follow_up_status = CASE WHEN follow_up_status = 'none' THEN 'none' ELSE 'stopped_by_person' END,
        anonymized_at = timezone('utc'::text, now())
    WHERE id = p_person_id
    RETURNING * INTO v_person;

    INSERT INTO public.follow_up_events (church_id, person_id, event_type, actor_id)
    VALUES (v_person.church_id, p_person_id, 'person_anonymized', auth.uid());

    PERFORM public.log_audit_event(v_person.church_id, 'person.anonymized', 'evangelized_person', p_person_id, '{}'::jsonb);

    RETURN jsonb_build_object('person_id', p_person_id, 'anonymized_at', v_person.anonymized_at, 'already', false);
END;
$$;

-- --------------------------------------------------------------------
-- 5. SUIVIS À FAIRE (§10)
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_follow_ups_todo(
    p_church_id UUID,
    p_scope TEXT DEFAULT 'mine',
    p_until TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
    follow_up_id UUID,
    person_id UUID,
    person_display_name TEXT,
    action_type TEXT,
    scheduled_date TIMESTAMPTZ,
    status TEXT,
    assigned_to UUID,
    assigned_to_name TEXT,
    is_overdue BOOLEAN,
    consent_active BOOLEAN,
    channels_authorized TEXT[]
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
    PERFORM public.assert_church_member(p_church_id);
    IF p_scope NOT IN ('mine', 'all') THEN
        RAISE EXCEPTION 'INVALID_SCOPE: mine ou all attendu.' USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    SELECT
        f.id,
        f.person_id,
        COALESCE(NULLIF(trim(concat_ws(' ', p.first_name, left(p.last_name, 1) || CASE WHEN p.last_name IS NOT NULL THEN '.' END)), ''),
                 'Personne rencontrée'),
        f.action_type::TEXT,
        f.scheduled_date,
        f.status::TEXT,
        f.assigned_to,
        pr.full_name::TEXT,
        f.scheduled_date < now(),
        public.has_active_consent(f.person_id),
        COALESCE((
            SELECT array_agg(DISTINCT ch ORDER BY ch)
            FROM public.contact_consents cc, unnest(cc.channels_authorized) AS ch
            WHERE cc.person_id = f.person_id AND cc.consent_given AND cc.revoked_at IS NULL
        ), ARRAY[]::TEXT[])
    FROM public.follow_ups f
    LEFT JOIN public.evangelized_people p ON p.id = f.person_id
    LEFT JOIN public.profiles pr ON pr.id = f.assigned_to
    WHERE f.church_id = p_church_id
      AND f.status = 'pending'
      AND (p_scope = 'all' OR f.assigned_to = auth.uid())
      AND (p_until IS NULL OR f.scheduled_date <= p_until)
    ORDER BY f.scheduled_date ASC;
END;
$$;

-- --------------------------------------------------------------------
-- 6. NOTIFICATIONS (§17)
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_notifications_read(
    p_ids UUID[] DEFAULT NULL,
    p_church_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'AUTH_REQUIRED: authentification requise.' USING ERRCODE = '42501';
    END IF;
    UPDATE public.notifications
    SET read_at = timezone('utc'::text, now())
    WHERE user_id = auth.uid()
      AND read_at IS NULL
      AND (p_ids IS NULL OR id = ANY (p_ids))
      AND (p_church_id IS NULL OR church_id = p_church_id);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_unread_notifications_count(p_church_id UUID DEFAULT NULL)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
    SELECT count(*)::INTEGER FROM public.notifications
    WHERE user_id = auth.uid()
      AND read_at IS NULL
      AND (p_church_id IS NULL OR church_id = p_church_id);
$$;

-- --------------------------------------------------------------------
-- 7. DROITS D'EXÉCUTION
-- --------------------------------------------------------------------
DO $$
DECLARE
    f TEXT;
BEGIN
    FOREACH f IN ARRAY ARRAY[
        'public.assert_church_member(uuid)',
        'public.get_dashboard_stats(uuid, timestamptz, timestamptz)',
        'public.get_activity_timeseries(uuid, text, timestamptz, timestamptz)',
        'public.get_group_breakdown(uuid)',
        'public.get_campaign_stats(uuid)',
        'public.get_campaigns_overview(uuid, timestamptz, timestamptz)',
        'public.duplicate_campaign(uuid, timestamptz)',
        'public.review_campaign_report(uuid, text, text)',
        'public.create_person_with_consent(uuid, jsonb, jsonb)',
        'public.grant_person_consent(uuid, text[], text)',
        'public.revoke_person_consent(uuid, text)',
        'public.anonymize_person(uuid)',
        'public.get_follow_ups_todo(uuid, text, timestamptz)',
        'public.mark_notifications_read(uuid[], uuid)',
        'public.get_unread_notifications_count(uuid)'
    ] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
    END LOOP;
END $$;


-- >>>>>>>>>> 20261023000001_public_content_evangelized_space.sql
-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 010 : CONTENUS PUBLICS & ESPACE DES
-- PERSONNES RENCONTRÉES
-- Fichier : 20261023000001_public_content_evangelized_space.sql
--
-- Modèle d'accès :
--  * Le code d'église (invitation) n'est OBLIGATOIRE que pour les
--    administrateurs / responsables de communauté. Un utilisateur simple
--    peut utiliser l'application SANS église.
--  * Utilisateur sans église : reçoit tous les contenus PUBLICS publiés
--    par les églises (messages, enseignements, prédications) — fil public.
--  * Personne rencontrée enregistrée par une église (avec consentement
--    actif) : son compte est relié à sa fiche ; elle reçoit les messages
--    du département d'évangélisation de cette église et peut y répondre.
--
-- Modifications STRICTEMENT ADDITIVES. Le consentement reste la règle :
-- sans consentement actif, aucune liaison et aucun nouveau message.
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. VISIBILITÉ DES CONTENUS ('church' = membres uniquement, 'public')
-- --------------------------------------------------------------------
ALTER TABLE public.media_items
    ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'church'
        CHECK (visibility IN ('church', 'public'));
ALTER TABLE public.media_series
    ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'church'
        CHECK (visibility IN ('church', 'public'));
ALTER TABLE public.live_streams
    ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'church'
        CHECK (visibility IN ('church', 'public'));

ALTER TABLE public.announcements
    ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'church'
        CHECK (visibility IN ('church', 'public')),
    ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'message'
        CHECK (kind IN ('message', 'teaching', 'preaching', 'exhortation', 'event'));

-- Une annonce publique s'adresse forcément à toute l'église (jamais un groupe/une campagne)
ALTER TABLE public.announcements DROP CONSTRAINT IF EXISTS chk_announcement_public_audience;
ALTER TABLE public.announcements ADD CONSTRAINT chk_announcement_public_audience
    CHECK (visibility = 'church' OR audience = 'church');

CREATE INDEX IF NOT EXISTS idx_media_items_public ON public.media_items(created_at DESC) WHERE visibility = 'public';
CREATE INDEX IF NOT EXISTS idx_announcements_public ON public.announcements(published_at DESC) WHERE visibility = 'public';

-- Église autorisée à diffuser publiquement (active)
CREATE OR REPLACE FUNCTION public.is_church_publicly_visible(p_church_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM public.churches c WHERE c.id = p_church_id AND c.is_active = true);
$$;

-- Lecture publique (politiques permissives qui S'AJOUTENT à celles des membres).
-- Les écritures restent réservées aux administrateurs (politiques existantes).
DROP POLICY IF EXISTS "ec_media_items_public_select" ON public.media_items;
CREATE POLICY "ec_media_items_public_select" ON public.media_items FOR SELECT
    TO anon, authenticated
    USING (visibility = 'public' AND is_published = true AND public.is_church_publicly_visible(church_id));

DROP POLICY IF EXISTS "ec_media_series_public_select" ON public.media_series;
CREATE POLICY "ec_media_series_public_select" ON public.media_series FOR SELECT
    TO anon, authenticated
    USING (visibility = 'public' AND is_published = true AND public.is_church_publicly_visible(church_id));

DROP POLICY IF EXISTS "ec_live_streams_public_select" ON public.live_streams;
CREATE POLICY "ec_live_streams_public_select" ON public.live_streams FOR SELECT
    TO anon, authenticated
    USING (visibility = 'public' AND public.is_church_publicly_visible(church_id));

DROP POLICY IF EXISTS "ec_announcements_public_select" ON public.announcements;
CREATE POLICY "ec_announcements_public_select" ON public.announcements FOR SELECT
    TO anon, authenticated
    USING (
        visibility = 'public'
        AND audience = 'church'
        AND published_at <= timezone('utc'::text, now())
        AND (expires_at IS NULL OR expires_at > timezone('utc'::text, now()))
        AND public.is_church_publicly_visible(church_id)
    );

-- --------------------------------------------------------------------
-- 2. FIL PUBLIC (annonces publiques + médias publics, toutes églises)
--    SECURITY DEFINER : seul le nom/la ville de l'église est exposé
--    (déjà publics via l'annuaire) ; aucune donnée personnelle.
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_feed(
    p_limit INTEGER DEFAULT 30,
    p_before TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    source TEXT,
    kind TEXT,
    title TEXT,
    body TEXT,
    media_type TEXT,
    media_url TEXT,
    thumbnail_url TEXT,
    duration_seconds INTEGER,
    speaker_name TEXT,
    church_id UUID,
    church_name TEXT,
    church_city TEXT,
    published_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT * FROM (
        SELECT a.id, 'announcement'::TEXT, a.kind::TEXT, a.title::TEXT, a.body,
               NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::INTEGER, NULL::TEXT,
               c.id, c.name::TEXT, c.city::TEXT, a.published_at
        FROM public.announcements a
        JOIN public.churches c ON c.id = a.church_id AND c.is_active = true
        WHERE a.visibility = 'public'
          AND a.audience = 'church'
          AND a.published_at <= timezone('utc'::text, now())
          AND (a.expires_at IS NULL OR a.expires_at > timezone('utc'::text, now()))
        UNION ALL
        SELECT m.id, 'media'::TEXT,
               CASE WHEN m.type = 'audio' THEN 'preaching' ELSE 'teaching' END,
               m.title, m.description,
               m.type, m.media_url, m.thumbnail_url, m.duration_seconds, m.speaker_name,
               c.id, c.name::TEXT, c.city::TEXT, m.created_at
        FROM public.media_items m
        JOIN public.churches c ON c.id = m.church_id AND c.is_active = true
        WHERE m.visibility = 'public' AND m.is_published = true
    ) feed (id, source, kind, title, body, media_type, media_url, thumbnail_url,
            duration_seconds, speaker_name, church_id, church_name, church_city, published_at)
    WHERE p_before IS NULL OR feed.published_at < p_before
    ORDER BY feed.published_at DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 30), 1), 100);
$$;

-- --------------------------------------------------------------------
-- 3. LIAISON D'UN COMPTE À SA FICHE « PERSONNE RENCONTRÉE »
-- --------------------------------------------------------------------
ALTER TABLE public.evangelized_people
    ADD COLUMN IF NOT EXISTS linked_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS linked_at TIMESTAMPTZ;

-- Un compte est relié à au plus UNE fiche par église
CREATE UNIQUE INDEX IF NOT EXISTS uq_evangelized_people_linked_user
    ON public.evangelized_people (church_id, linked_user_id) WHERE linked_user_id IS NOT NULL;

-- La liaison n'est jamais modifiable directement par un client : elle passe
-- par claim_my_evangelized_records() / unlink_my_church_follow_up().
CREATE OR REPLACE FUNCTION public.guard_person_link()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF public.is_client_role() THEN
        IF TG_OP = 'INSERT' THEN
            NEW.linked_user_id := NULL;
            NEW.linked_at := NULL;
        ELSIF NEW.linked_user_id IS DISTINCT FROM OLD.linked_user_id
              OR NEW.linked_at IS DISTINCT FROM OLD.linked_at THEN
            RAISE EXCEPTION 'PERSON_LINK_PROTECTED: la liaison d''un compte à une fiche est réservée à la personne elle-même.'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    -- Anonymisation : la fiche n'est plus reliée à aucun compte
    IF NEW.anonymized_at IS NOT NULL THEN
        NEW.linked_user_id := NULL;
        NEW.linked_at := NULL;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_05_guard_person_link ON public.evangelized_people;
CREATE TRIGGER trg_05_guard_person_link
    BEFORE INSERT OR UPDATE ON public.evangelized_people
    FOR EACH ROW EXECUTE FUNCTION public.guard_person_link();

-- L'utilisateur courant est-il la personne rencontrée de cette fiche (dans cette église) ?
CREATE OR REPLACE FUNCTION public.is_linked_person(p_person_id UUID, p_church_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.evangelized_people p
        WHERE p.id = p_person_id
          AND p.church_id = p_church_id
          AND p.linked_user_id = auth.uid()
          AND p.anonymized_at IS NULL
    );
$$;

-- L'utilisateur courant est-il une personne rencontrée JOIGNABLE (consentement actif) de l'église ?
CREATE OR REPLACE FUNCTION public.is_reachable_linked_person_of(p_church_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.evangelized_people p
        WHERE p.church_id = p_church_id
          AND p.linked_user_id = auth.uid()
          AND p.anonymized_at IS NULL
          AND public.has_active_consent(p.id)
    );
$$;

-- La fiche appartient-elle à cette église ? (contrôle anti-référence croisée)
CREATE OR REPLACE FUNCTION public.person_belongs_to_church(p_person_id UUID, p_church_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM public.evangelized_people p WHERE p.id = p_person_id AND p.church_id = p_church_id);
$$;

-- Liaison automatique : fiches dont l'e-mail ou le téléphone correspond
-- EXACTEMENT à l'identifiant VÉRIFIÉ du compte, avec consentement actif.
CREATE OR REPLACE FUNCTION public.claim_my_evangelized_records()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_email TEXT;
    v_phone TEXT;
    v_count INTEGER := 0;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'AUTH_REQUIRED: authentification requise.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN
        RETURN 0;
    END IF;

    SELECT CASE WHEN u.email_confirmed_at IS NOT NULL THEN lower(trim(u.email)) END,
           CASE WHEN u.phone_confirmed_at IS NOT NULL THEN NULLIF(regexp_replace(COALESCE(u.phone, ''), '\D', '', 'g'), '') END
      INTO v_email, v_phone
      FROM auth.users u WHERE u.id = v_uid;

    IF v_email IS NULL AND v_phone IS NULL THEN
        RETURN 0;
    END IF;

    WITH candidates AS (
        SELECT DISTINCT ON (p.church_id) p.id, p.church_id
        FROM public.evangelized_people p
        WHERE p.linked_user_id IS NULL
          AND p.anonymized_at IS NULL
          AND public.has_active_consent(p.id)
          AND (
              (v_email IS NOT NULL AND lower(trim(p.email)) = v_email)
              OR (v_phone IS NOT NULL AND length(v_phone) >= 8
                  AND regexp_replace(COALESCE(p.phone, ''), '\D', '', 'g') = v_phone)
          )
          AND NOT EXISTS (
              SELECT 1 FROM public.evangelized_people other
              WHERE other.church_id = p.church_id AND other.linked_user_id = v_uid
          )
        ORDER BY p.church_id, p.created_at DESC
    )
    , linked AS (
        UPDATE public.evangelized_people p
        SET linked_user_id = v_uid,
            linked_at = timezone('utc'::text, now()),
            updated_at = timezone('utc'::text, now())
        FROM candidates c
        WHERE p.id = c.id
        RETURNING p.id, p.church_id
    )
    INSERT INTO public.follow_up_events (church_id, person_id, event_type, notes, actor_id)
    SELECT l.church_id, l.id, 'account_linked', 'La personne a relié son compte Évangile Connect.', v_uid
    FROM linked l;
    GET DIAGNOSTICS v_count = ROW_COUNT;

    RETURN v_count;
END;
$$;

-- Le journal de suivi accepte le nouvel événement « account_linked » / « account_unlinked »
ALTER TABLE public.follow_up_events DROP CONSTRAINT IF EXISTS follow_up_events_event_type_check;
ALTER TABLE public.follow_up_events ADD CONSTRAINT follow_up_events_event_type_check CHECK (event_type IN (
    'note', 'follow_up_created', 'follow_up_completed', 'follow_up_cancelled',
    'follow_up_rescheduled', 'consent_granted', 'consent_refused', 'consent_revoked',
    'person_anonymized', 'account_linked', 'account_unlinked'
));

-- Retrait du consentement PAR LA PERSONNE ELLE-MÊME (révocable à tout moment) :
-- les déclencheurs existants annulent immédiatement suivis et relances.
CREATE OR REPLACE FUNCTION public.revoke_my_consent(p_person_id UUID, p_reason TEXT DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_church UUID;
    v_count INTEGER;
BEGIN
    SELECT p.church_id INTO v_church FROM public.evangelized_people p
    WHERE p.id = p_person_id AND p.linked_user_id = auth.uid() AND auth.uid() IS NOT NULL;
    IF v_church IS NULL THEN
        RAISE EXCEPTION 'FORBIDDEN: cette fiche n''est pas reliée à votre compte.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.contact_consents
    SET consent_given = false,
        revocation_reason = COALESCE(NULLIF(trim(p_reason), ''), 'Retrait demandé par la personne depuis son espace')
    WHERE person_id = p_person_id AND consent_given = true AND revoked_at IS NULL;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

-- Délier son compte d'une église (la fiche reste gérée par l'église)
CREATE OR REPLACE FUNCTION public.unlink_my_church_follow_up(p_person_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_church UUID;
BEGIN
    UPDATE public.evangelized_people
    SET linked_user_id = NULL, linked_at = NULL, updated_at = timezone('utc'::text, now())
    WHERE id = p_person_id AND linked_user_id = auth.uid() AND auth.uid() IS NOT NULL
    RETURNING church_id INTO v_church;
    IF v_church IS NULL THEN
        RAISE EXCEPTION 'FORBIDDEN: cette fiche n''est pas reliée à votre compte.' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.follow_up_events (church_id, person_id, event_type, notes, actor_id)
    VALUES (v_church, p_person_id, 'account_unlinked', 'La personne a délié son compte.', auth.uid());
END;
$$;

-- --------------------------------------------------------------------
-- 4. MESSAGERIE ÉGLISE ↔ PERSONNE RENCONTRÉE
--    direction 'church' : département d'évangélisation → personne
--    direction 'person' : réponse de la personne → équipe
--    person_id NULL     : diffusion à toutes les personnes joignables
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.church_person_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    person_id UUID REFERENCES public.evangelized_people(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    direction VARCHAR(10) NOT NULL CHECK (direction IN ('church', 'person')),
    kind VARCHAR(20) NOT NULL DEFAULT 'message'
        CHECK (kind IN ('message', 'exhortation', 'verse', 'teaching')),
    title VARCHAR(200),
    body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 4000),
    verse_reference VARCHAR(100),
    media_id UUID REFERENCES public.media_items(id) ON DELETE SET NULL,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_person_message_target CHECK (direction = 'church' OR person_id IS NOT NULL),
    CONSTRAINT chk_person_message_kind CHECK (direction = 'church' OR kind = 'message')
);

CREATE INDEX IF NOT EXISTS idx_person_messages_thread ON public.church_person_messages (person_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_person_messages_broadcast ON public.church_person_messages (church_id, created_at DESC) WHERE person_id IS NULL;

-- (Définie après church_person_messages : une fonction SQL est validée à sa création.)
-- Espace de la personne : églises qui l'accompagnent (données minimales,
-- jamais les notes internes de l'équipe).
CREATE OR REPLACE FUNCTION public.get_my_church_follow_ups()
RETURNS TABLE (
    person_id UUID,
    church_id UUID,
    church_name TEXT,
    church_city TEXT,
    church_logo_url TEXT,
    first_name TEXT,
    linked_at TIMESTAMPTZ,
    consent_active BOOLEAN,
    unread_count INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT p.id, c.id, c.name::TEXT, c.city::TEXT, c.logo_url, p.first_name::TEXT, p.linked_at,
           public.has_active_consent(p.id),
           (SELECT count(*)::INTEGER FROM public.church_person_messages m
             WHERE m.person_id = p.id AND m.direction = 'church' AND m.read_at IS NULL)
    FROM public.evangelized_people p
    JOIN public.churches c ON c.id = p.church_id AND c.is_active = true
    WHERE auth.uid() IS NOT NULL
      AND p.linked_user_id = auth.uid()
      AND p.anonymized_at IS NULL
    ORDER BY p.linked_at DESC NULLS LAST;
$$;


ALTER TABLE public.church_person_messages ENABLE ROW LEVEL SECURITY;

-- Garde-fous : cohérence multi-tenant, horodatage serveur, seul read_at modifiable
CREATE OR REPLACE FUNCTION public.guard_person_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.person_id IS NOT NULL AND NOT public.person_belongs_to_church(NEW.person_id, NEW.church_id) THEN
            RAISE EXCEPTION 'CROSS_TENANT_REFERENCE: la personne rencontrée n''appartient pas à cette église.' USING ERRCODE = '42501';
        END IF;
        IF NEW.media_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.media_items m WHERE m.id = NEW.media_id AND m.church_id = NEW.church_id) THEN
            RAISE EXCEPTION 'CROSS_TENANT_REFERENCE: le média n''appartient pas à cette église.' USING ERRCODE = '42501';
        END IF;
        IF public.is_client_role() THEN
            NEW.sender_id := auth.uid();
            NEW.read_at := NULL;
            NEW.created_at := timezone('utc'::text, now());
        END IF;
        RETURN NEW;
    END IF;

    IF public.is_client_role() AND (
        NEW.church_id IS DISTINCT FROM OLD.church_id
        OR NEW.person_id IS DISTINCT FROM OLD.person_id
        OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
        OR NEW.direction IS DISTINCT FROM OLD.direction
        OR NEW.kind IS DISTINCT FROM OLD.kind
        OR NEW.title IS DISTINCT FROM OLD.title
        OR NEW.body IS DISTINCT FROM OLD.body
        OR NEW.verse_reference IS DISTINCT FROM OLD.verse_reference
        OR NEW.media_id IS DISTINCT FROM OLD.media_id
        OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN
        RAISE EXCEPTION 'MESSAGE_IMMUTABLE: seul l''accusé de lecture d''un message peut être modifié.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_00_guard_person_message ON public.church_person_messages;
CREATE TRIGGER trg_00_guard_person_message
    BEFORE INSERT OR UPDATE ON public.church_person_messages
    FOR EACH ROW EXECUTE FUNCTION public.guard_person_message();

-- Lecture :
--  * fil individuel : la personne reliée, ou l'équipe ayant accès à la fiche ;
--  * diffusion : membres de l'église, ou personnes reliées ENCORE joignables.
DROP POLICY IF EXISTS "ec_person_messages_select" ON public.church_person_messages;
CREATE POLICY "ec_person_messages_select" ON public.church_person_messages FOR SELECT
    TO authenticated
    USING (
        (person_id IS NOT NULL AND (
            public.is_linked_person(person_id, church_id)
            OR public.can_access_person(person_id)
        ))
        OR (person_id IS NULL AND (
            public.is_church_member(church_id)
            OR public.is_reachable_linked_person_of(church_id)
        ))
    );

-- Écriture : jamais sans consentement actif (le retrait bloque tout contact)
DROP POLICY IF EXISTS "ec_person_messages_insert" ON public.church_person_messages;
CREATE POLICY "ec_person_messages_insert" ON public.church_person_messages FOR INSERT
    TO authenticated
    WITH CHECK (
        (
            direction = 'church'
            AND public.is_church_member(church_id)
            AND (
                (person_id IS NOT NULL
                    AND public.can_access_person(person_id)
                    AND public.has_active_consent(person_id))
                OR (person_id IS NULL
                    AND public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader']))
            )
        )
        OR (
            direction = 'person'
            AND person_id IS NOT NULL
            AND kind = 'message'
            AND public.is_linked_person(person_id, church_id)
            AND public.has_active_consent(person_id)
        )
    );

-- Accusé de lecture : par le destinataire uniquement
DROP POLICY IF EXISTS "ec_person_messages_mark_read" ON public.church_person_messages;
CREATE POLICY "ec_person_messages_mark_read" ON public.church_person_messages FOR UPDATE
    TO authenticated
    USING (
        person_id IS NOT NULL AND (
            (direction = 'church' AND public.is_linked_person(person_id, church_id))
            OR (direction = 'person' AND public.can_access_person(person_id))
        )
    )
    WITH CHECK (person_id IS NOT NULL);

-- Suppression : l'auteur, ou un administrateur de l'église
DROP POLICY IF EXISTS "ec_person_messages_delete" ON public.church_person_messages;
CREATE POLICY "ec_person_messages_delete" ON public.church_person_messages FOR DELETE
    TO authenticated
    USING (sender_id = auth.uid() OR public.has_church_role(church_id, ARRAY['admin', 'super_admin']));

-- Notifications : nouveau type « direct_message »
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type IN (
    'group_invitation', 'new_activity', 'campaign_update', 'task_reminder',
    'follow_up_assigned', 'announcement', 'report_due', 'invitation_expiring', 'system',
    'direct_message'
));

CREATE OR REPLACE FUNCTION public.notify_person_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_church_name TEXT := (SELECT name FROM public.churches WHERE id = NEW.church_id);
    v_title TEXT;
    r RECORD;
BEGIN
    v_title := COALESCE(NULLIF(trim(NEW.title), ''), CASE NEW.kind
        WHEN 'exhortation' THEN 'Nouvelle exhortation'
        WHEN 'verse' THEN 'Un verset pour vous'
        WHEN 'teaching' THEN 'Nouvel enseignement'
        ELSE 'Nouveau message' END);

    IF NEW.direction = 'church' AND NEW.person_id IS NOT NULL THEN
        FOR r IN SELECT p.linked_user_id AS uid FROM public.evangelized_people p
                 WHERE p.id = NEW.person_id AND p.linked_user_id IS NOT NULL LOOP
            PERFORM public.notify_user(r.uid, NEW.church_id, 'direct_message', v_title,
                left(NEW.body, 160) || ' — ' || COALESCE(v_church_name, 'Votre église'),
                jsonb_build_object('message_id', NEW.id, 'person_id', NEW.person_id), 'msg:' || NEW.id);
        END LOOP;
    ELSIF NEW.direction = 'church' THEN
        FOR r IN SELECT p.linked_user_id AS uid FROM public.evangelized_people p
                 WHERE p.church_id = NEW.church_id AND p.linked_user_id IS NOT NULL
                   AND p.anonymized_at IS NULL AND public.has_active_consent(p.id) LOOP
            PERFORM public.notify_user(r.uid, NEW.church_id, 'direct_message', v_title,
                left(NEW.body, 160) || ' — ' || COALESCE(v_church_name, 'Votre église'),
                jsonb_build_object('message_id', NEW.id), 'msg:' || NEW.id);
        END LOOP;
    ELSE
        FOR r IN SELECT DISTINCT uid FROM (
                     SELECT p.assigned_to AS uid FROM public.evangelized_people p WHERE p.id = NEW.person_id
                     UNION SELECT p.recorded_by FROM public.evangelized_people p WHERE p.id = NEW.person_id
                 ) t WHERE uid IS NOT NULL LOOP
            PERFORM public.notify_user(r.uid, NEW.church_id, 'direct_message',
                'Réponse d''une personne rencontrée', left(NEW.body, 160),
                jsonb_build_object('message_id', NEW.id, 'person_id', NEW.person_id), 'msg:' || NEW.id || ':' || r.uid);
        END LOOP;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_50_notify_person_message ON public.church_person_messages;
CREATE TRIGGER trg_50_notify_person_message
    AFTER INSERT ON public.church_person_messages
    FOR EACH ROW EXECUTE FUNCTION public.notify_person_message();

-- --------------------------------------------------------------------
-- 5. DROITS D'EXÉCUTION
-- --------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.guard_person_link() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_person_message() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_person_message() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_public_feed(integer, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_feed(integer, timestamptz) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_church_publicly_visible(uuid) TO anon, authenticated, service_role;

DO $$
DECLARE
    f TEXT;
BEGIN
    FOREACH f IN ARRAY ARRAY[
        'public.is_linked_person(uuid, uuid)',
        'public.is_reachable_linked_person_of(uuid)',
        'public.person_belongs_to_church(uuid, uuid)',
        'public.claim_my_evangelized_records()',
        'public.get_my_church_follow_ups()',
        'public.revoke_my_consent(uuid, text)',
        'public.unlink_my_church_follow_up(uuid)'
    ] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
    END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.church_person_messages TO authenticated;


-- >>>>>>>>>> 20261024000001_feed_search_growth_courses.sql
-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 011 : FIL D'ACTUALITÉ AVEC RECHERCHE,
-- CROISSANCE SPIRITUELLE & COURS BIBLIQUES
-- Fichier : 20261024000001_feed_search_growth_courses.sql
--
--  * get_public_feed : recherche plein texte (titre, contenu, église,
--    orateur) et filtre par source (annonces / médias) ;
--  * journal de croissance spirituelle (émotions, besoins, réponses du
--    compagnon IA) : données PERSONNELLES, visibles du seul auteur ;
--  * progression des cours bibliques : visible du seul utilisateur.
-- Ces deux tables ne contiennent aucune donnée d'église (pas de church_id).
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. FIL D'ACTUALITÉ : recherche et filtre
-- --------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_public_feed(integer, timestamptz);

CREATE OR REPLACE FUNCTION public.get_public_feed(
    p_limit INTEGER DEFAULT 30,
    p_before TIMESTAMPTZ DEFAULT NULL,
    p_search TEXT DEFAULT NULL,
    p_source TEXT DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    source TEXT,
    kind TEXT,
    title TEXT,
    body TEXT,
    media_type TEXT,
    media_url TEXT,
    thumbnail_url TEXT,
    duration_seconds INTEGER,
    speaker_name TEXT,
    church_id UUID,
    church_name TEXT,
    church_city TEXT,
    published_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    WITH params AS (
        SELECT NULLIF('%' || replace(replace(replace(trim(COALESCE(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%', '%%') AS pattern
    )
    SELECT feed.* FROM (
        SELECT a.id, 'announcement'::TEXT AS source, a.kind::TEXT AS kind, a.title::TEXT AS title, a.body,
               NULL::TEXT AS media_type, NULL::TEXT AS media_url, NULL::TEXT AS thumbnail_url,
               NULL::INTEGER AS duration_seconds, NULL::TEXT AS speaker_name,
               c.id AS church_id, c.name::TEXT AS church_name, c.city::TEXT AS church_city, a.published_at
        FROM public.announcements a
        JOIN public.churches c ON c.id = a.church_id AND c.is_active = true
        WHERE a.visibility = 'public'
          AND a.audience = 'church'
          AND a.published_at <= timezone('utc'::text, now())
          AND (a.expires_at IS NULL OR a.expires_at > timezone('utc'::text, now()))
        UNION ALL
        SELECT m.id, 'media'::TEXT,
               CASE WHEN m.type = 'audio' THEN 'preaching' ELSE 'teaching' END,
               m.title, m.description,
               m.type, m.media_url, m.thumbnail_url, m.duration_seconds, m.speaker_name,
               c.id, c.name::TEXT, c.city::TEXT, m.created_at
        FROM public.media_items m
        JOIN public.churches c ON c.id = m.church_id AND c.is_active = true
        WHERE m.visibility = 'public' AND m.is_published = true
    ) feed, params
    WHERE (p_before IS NULL OR feed.published_at < p_before)
      AND (p_source IS NULL OR feed.source = p_source)
      AND (
          params.pattern IS NULL
          OR feed.title ILIKE params.pattern
          OR feed.body ILIKE params.pattern
          OR feed.church_name ILIKE params.pattern
          OR feed.speaker_name ILIKE params.pattern
      )
    ORDER BY feed.published_at DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 30), 1), 100);
$$;

REVOKE ALL ON FUNCTION public.get_public_feed(integer, timestamptz, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_feed(integer, timestamptz, text, text) TO anon, authenticated, service_role;

-- --------------------------------------------------------------------
-- 2. JOURNAL DE CROISSANCE SPIRITUELLE (personnel)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.spiritual_journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    emotion VARCHAR(30),
    need TEXT CHECK (need IS NULL OR char_length(need) <= 600),
    title VARCHAR(200),
    content JSONB NOT NULL DEFAULT '{}'::jsonb,
    note TEXT CHECK (note IS NULL OR char_length(note) <= 2000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_spiritual_journal_user ON public.spiritual_journal_entries (user_id, created_at DESC);

ALTER TABLE public.spiritual_journal_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ec_journal_own" ON public.spiritual_journal_entries;
CREATE POLICY "ec_journal_own" ON public.spiritual_journal_entries FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.spiritual_journal_entries TO authenticated;

-- --------------------------------------------------------------------
-- 3. PROGRESSION DES COURS BIBLIQUES (personnelle)
--    Le contenu des cours est livré avec l'application (références
--    Louis Segond 1910) : seule la progression est stockée ici.
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bible_course_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id VARCHAR(60) NOT NULL,
    lesson_id VARCHAR(60) NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_course_progress UNIQUE (user_id, course_id, lesson_id)
);

ALTER TABLE public.bible_course_progress ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ec_course_progress_own" ON public.bible_course_progress;
CREATE POLICY "ec_course_progress_own" ON public.bible_course_progress FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bible_course_progress TO authenticated;

-- >>>>>>>>>> 20261025000001_fix_auth_users_null_tokens.sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$
DECLARE
    super_admin_uuid UUID;
BEGIN
    UPDATE auth.users
    SET confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change = COALESCE(email_change, ''),
        phone_change = COALESCE(phone_change, ''),
        phone_change_token = COALESCE(phone_change_token, ''),
        email_change_token_current = COALESCE(email_change_token_current, ''),
        reauthentication_token = COALESCE(reauthentication_token, '')
    WHERE confirmation_token IS NULL
       OR recovery_token IS NULL
       OR email_change_token_new IS NULL
       OR email_change IS NULL
       OR phone_change IS NULL
       OR phone_change_token IS NULL
       OR email_change_token_current IS NULL
       OR reauthentication_token IS NULL;

    UPDATE auth.users
    SET encrypted_password = CASE
            WHEN encrypted_password IS NULL OR encrypted_password = ''
            THEN crypt('Lebest2026@', gen_salt('bf'))
            ELSE encrypted_password
        END,
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        raw_app_meta_data = '{"provider":"email","providers":["email"],"role":"super_admin"}'::jsonb,
        updated_at = now()
    WHERE email = 'lebest2london@gmail.com'
    RETURNING id INTO super_admin_uuid;

    IF super_admin_uuid IS NOT NULL THEN
        INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
        VALUES (
            super_admin_uuid::text,
            super_admin_uuid,
            jsonb_build_object('sub', super_admin_uuid::text, 'email', 'lebest2london@gmail.com', 'email_verified', true),
            'email',
            now(),
            now(),
            now()
        )
        ON CONFLICT (provider_id, provider) DO NOTHING;
    END IF;
END $$;

-- >>>>>>>>>> 20261027000001_media_series_admin_policy.sql
-- 1. Ajout de colonnes de diffusion avancée pour les directs
ALTER TABLE public.live_streams
    ADD COLUMN IF NOT EXISTS stream_key TEXT,
    ADD COLUMN IF NOT EXISTS viewer_count INTEGER DEFAULT 0;

-- 2. Politique d'administration complète sur les séries d'enseignements (media_series)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'media_series' AND policyname = 'media_series_admin'
    ) THEN
DROP POLICY IF EXISTS "media_series_admin" ON public.media_series;
        CREATE POLICY "media_series_admin" ON public.media_series
            FOR ALL USING (
                church_id IN (
                    SELECT church_id FROM public.church_members
                    WHERE user_id = auth.uid() AND role IN ('admin', 'super_admin') AND status = 'active'
                )
            );
    END IF;
END $$;

-- 3. Modération et suppression de messages par l'auteur lui-même
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'live_chat_messages' AND policyname = 'live_chat_author_update'
    ) THEN
DROP POLICY IF EXISTS "live_chat_author_update" ON public.live_chat_messages;
        CREATE POLICY "live_chat_author_update" ON public.live_chat_messages
            FOR UPDATE USING (
                user_id = auth.uid()
            );
    END IF;
END $$;

-- >>>>>>>>>> 20261027000002_consolidation_backend_socle.sql
-- 1. Tables de formation et croissance spirituelle
CREATE TABLE IF NOT EXISTS public.growth_courses (
    id VARCHAR(60) PRIMARY KEY,
    church_id UUID REFERENCES public.churches(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    subtitle TEXT,
    level VARCHAR(50) NOT NULL DEFAULT 'Découverte' CHECK (level IN ('Découverte', 'Fondements', 'Approfondissement', 'Spécialisé')),
    palette JSONB NOT NULL DEFAULT '["#2563EB", "#14213D"]'::jsonb,
    sort_order INT NOT NULL DEFAULT 0,
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.growth_steps (
    id VARCHAR(60) PRIMARY KEY,
    course_id VARCHAR(60) NOT NULL REFERENCES public.growth_courses(id) ON DELETE CASCADE,
    step_order INT NOT NULL DEFAULT 1,
    title VARCHAR(200) NOT NULL,
    readings JSONB NOT NULL DEFAULT '[]'::jsonb,
    teaching TEXT NOT NULL,
    key_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    questions JSONB NOT NULL DEFAULT '[]'::jsonb,
    memory_verse VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_course_step_order UNIQUE (course_id, step_order)
);

CREATE TABLE IF NOT EXISTS public.user_course_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id VARCHAR(60) NOT NULL,
    step_id VARCHAR(60) NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_user_course_progress UNIQUE (user_id, course_id, step_id)
);

CREATE OR REPLACE FUNCTION public.sync_user_course_progress()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.bible_course_progress (user_id, course_id, lesson_id, completed_at)
        VALUES (NEW.user_id, NEW.course_id, NEW.step_id, NEW.completed_at)
        ON CONFLICT (user_id, course_id, lesson_id) DO NOTHING;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        DELETE FROM public.bible_course_progress
        WHERE user_id = OLD.user_id AND course_id = OLD.course_id AND lesson_id = OLD.step_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_to_bible_course_progress ON public.user_course_progress;
CREATE TRIGGER trg_sync_to_bible_course_progress
    AFTER INSERT OR DELETE ON public.user_course_progress
    FOR EACH ROW EXECUTE FUNCTION public.sync_user_course_progress();

CREATE OR REPLACE FUNCTION public.sync_from_bible_course_progress()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.user_course_progress (user_id, course_id, step_id, completed_at)
        VALUES (NEW.user_id, NEW.course_id, NEW.lesson_id, NEW.completed_at)
        ON CONFLICT (user_id, course_id, step_id) DO NOTHING;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        DELETE FROM public.user_course_progress
        WHERE user_id = OLD.user_id AND course_id = OLD.course_id AND step_id = OLD.lesson_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_from_bible_course_progress ON public.bible_course_progress;
CREATE TRIGGER trg_sync_from_bible_course_progress
    AFTER INSERT OR DELETE ON public.bible_course_progress
    FOR EACH ROW EXECUTE FUNCTION public.sync_from_bible_course_progress();

-- 2. Vue et passerelle user_verse_favorites
CREATE OR REPLACE VIEW public.user_verse_favorites
WITH (security_invoker = true)
AS
SELECT
    id,
    user_id,
    translation,
    book,
    chapter,
    verse,
    verse_text,
    created_at
FROM public.bible_favorites;

CREATE OR REPLACE FUNCTION public.handle_user_verse_favorites_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.bible_favorites (
        id,
        user_id,
        translation,
        book,
        chapter,
        verse,
        verse_text,
        created_at
    )
    VALUES (
        COALESCE(NEW.id, gen_random_uuid()),
        COALESCE(NEW.user_id, auth.uid()),
        COALESCE(NEW.translation, 'LSG'),
        NEW.book,
        NEW.chapter,
        NEW.verse,
        NEW.verse_text,
        COALESCE(NEW.created_at, timezone('utc'::text, now()))
    )
    ON CONFLICT (user_id, translation, book, chapter, verse) DO NOTHING
    RETURNING * INTO NEW;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_verse_favorites_insert ON public.user_verse_favorites;
CREATE TRIGGER trg_user_verse_favorites_insert
    INSTEAD OF INSERT ON public.user_verse_favorites
    FOR EACH ROW EXECUTE FUNCTION public.handle_user_verse_favorites_insert();

CREATE OR REPLACE FUNCTION public.handle_user_verse_favorites_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
    DELETE FROM public.bible_favorites
    WHERE id = OLD.id AND user_id = auth.uid();
    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_verse_favorites_delete ON public.user_verse_favorites;
CREATE TRIGGER trg_user_verse_favorites_delete
    INSTEAD OF DELETE ON public.user_verse_favorites
    FOR EACH ROW EXECUTE FUNCTION public.handle_user_verse_favorites_delete();

GRANT SELECT, INSERT, DELETE ON public.user_verse_favorites TO authenticated;

-- 3. Index de performance
CREATE INDEX IF NOT EXISTS idx_campaign_participants_church ON public.campaign_participants(church_id);
CREATE INDEX IF NOT EXISTS idx_live_chat_messages_church ON public.live_chat_messages(church_id);
CREATE INDEX IF NOT EXISTS idx_media_categories_church ON public.media_categories(church_id);
CREATE INDEX IF NOT EXISTS idx_user_media_progress_user ON public.user_media_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_user_media_favorites_user ON public.user_media_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_spiritual_journal_created ON public.spiritual_journal_entries(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_growth_courses_church ON public.growth_courses(church_id);
CREATE INDEX IF NOT EXISTS idx_growth_steps_course ON public.growth_steps(course_id, step_order);
CREATE INDEX IF NOT EXISTS idx_user_course_progress_user ON public.user_course_progress(user_id, course_id);

-- 4. Politiques RLS
ALTER TABLE public.growth_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.growth_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_course_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "growth_courses_select" ON public.growth_courses;
CREATE POLICY "growth_courses_select" ON public.growth_courses
    FOR SELECT TO authenticated, anon
    USING (
        (is_published = true AND church_id IS NULL)
        OR (church_id IS NOT NULL AND church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active'
        ))
        OR public.is_super_admin(auth.uid())
    );

DROP POLICY IF EXISTS "growth_courses_admin" ON public.growth_courses;
CREATE POLICY "growth_courses_admin" ON public.growth_courses
    FOR ALL TO authenticated
    USING (
        (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
        OR public.is_super_admin(auth.uid())
    )
    WITH CHECK (
        (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
        OR public.is_super_admin(auth.uid())
    );

DROP POLICY IF EXISTS "growth_steps_select" ON public.growth_steps;
CREATE POLICY "growth_steps_select" ON public.growth_steps
    FOR SELECT TO authenticated, anon
    USING (
        EXISTS (
            SELECT 1 FROM public.growth_courses gc
            WHERE gc.id = growth_steps.course_id
              AND (
                  (gc.is_published = true AND gc.church_id IS NULL)
                  OR (gc.church_id IS NOT NULL AND gc.church_id IN (
                      SELECT cm.church_id FROM public.church_members cm
                      WHERE cm.user_id = auth.uid() AND cm.status = 'active'
                  ))
                  OR public.is_super_admin(auth.uid())
              )
        )
    );

DROP POLICY IF EXISTS "growth_steps_admin" ON public.growth_steps;
CREATE POLICY "growth_steps_admin" ON public.growth_steps
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.growth_courses gc
            WHERE gc.id = growth_steps.course_id
              AND (
                  (gc.church_id IS NOT NULL AND public.has_church_role(gc.church_id, ARRAY['admin', 'super_admin']))
                  OR public.is_super_admin(auth.uid())
              )
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.growth_courses gc
            WHERE gc.id = growth_steps.course_id
              AND (
                  (gc.church_id IS NOT NULL AND public.has_church_role(gc.church_id, ARRAY['admin', 'super_admin']))
                  OR public.is_super_admin(auth.uid())
              )
        )
    );

DROP POLICY IF EXISTS "user_course_progress_own" ON public.user_course_progress;
CREATE POLICY "user_course_progress_own" ON public.user_course_progress
    FOR ALL TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_courses TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_steps TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_course_progress TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'media_categories' AND policyname = 'media_categories_admin'
    ) THEN
DROP POLICY IF EXISTS "media_categories_admin" ON public.media_categories;
        CREATE POLICY "media_categories_admin" ON public.media_categories
            FOR ALL TO authenticated
            USING (
                (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
                OR public.is_super_admin(auth.uid())
            )
            WITH CHECK (
                (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
                OR public.is_super_admin(auth.uid())
            );
    END IF;
END $$;

DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.growth_courses;
CREATE TRIGGER trg_00_tenant_integrity BEFORE UPDATE ON public.growth_courses
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity();

-- 5. Seed des cours
INSERT INTO public.growth_courses (id, church_id, title, subtitle, level, palette, sort_order, is_published)
VALUES 
(
    'decouvrir-jesus',
    NULL,
    'Découvrir Jésus',
    'Qui est Jésus et pourquoi est-il venu ?',
    'Découverte',
    '["#2563EB", "#14213D"]'::jsonb,
    1,
    true
),
(
    'fondements-de-la-foi',
    NULL,
    'Fondements de la Foi',
    'Les bases de la vie chrétienne pour grandir enraciné.',
    'Fondements',
    '["#059669", "#064E3B"]'::jsonb,
    2,
    true
),
(
    'vie-chretienne-au-quotidien',
    NULL,
    'Vie Chrétienne au Quotidien',
    'Vivre sa foi dans le travail, la famille et les épreuves.',
    'Approfondissement',
    '["#D97706", "#78350F"]'::jsonb,
    3,
    true
)
ON CONFLICT (id) DO UPDATE
SET title = EXCLUDED.title,
    subtitle = EXCLUDED.subtitle,
    level = EXCLUDED.level,
    palette = EXCLUDED.palette,
    sort_order = EXCLUDED.sort_order,
    is_published = EXCLUDED.is_published;

INSERT INTO public.growth_steps (id, course_id, step_order, title, readings, teaching, key_points, questions, memory_verse)
VALUES
(
    'amour-de-dieu',
    'decouvrir-jesus',
    1,
    'L''amour de Dieu pour toi',
    '["Jean 3:16-17", "Romains 5:8", "1 Jean 4:9-10"]'::jsonb,
    'Le message de l''Évangile commence par l''amour de Dieu. Ce n''est pas l''homme qui a cherché Dieu le premier : c''est Dieu qui a aimé le monde et qui a donné son Fils. Cet amour n''est pas une récompense pour ceux qui le méritent ; il nous est offert alors que nous étions encore pécheurs.',
    '["Dieu aime chaque personne, sans exception.", "Son amour se manifeste concrètement par le don de Jésus.", "Cet amour précède nos efforts : il est une grâce."]'::jsonb,
    '["Qu''est-ce qui te touche le plus dans Jean 3:16 ?", "Comment l''amour de Dieu change-t-il le regard que tu portes sur toi-même ?"]'::jsonb,
    'Jean 3:16'
),
(
    'qui-est-jesus',
    'decouvrir-jesus',
    2,
    'Qui est Jésus ?',
    '["Jean 1:1-14", "Colossiens 1:15-20", "Hébreux 1:1-3"]'::jsonb,
    'Jésus n''est pas simplement un grand prophète ou un maître de morale. La Bible révèle qu''Il est la Parole faite chair, l''image du Dieu invisible. En Le regardant, nous découvrons exactement qui est Dieu : sa compassion, sa vérité, sa sainteté et sa justice.',
    '["Jésus est pleinement Dieu et pleinement homme.", "Il a révélé le Père par sa vie, ses paroles et ses miracles.", "Il est venu réconcilier toute la création avec Dieu."]'::jsonb,
    '["Quelle image avais-tu de Jésus avant de lire ces textes ?", "Pourquoi est-il capital que Jésus soit à la fois Dieu et homme ?"]'::jsonb,
    'Jean 1:14'
),
(
    'la-croix-et-la-grace',
    'decouvrir-jesus',
    3,
    'La Croix et la Grâce',
    '["Ésaïe 53:4-6", "Romains 3:23-26", "2 Corinthiens 5:21"]'::jsonb,
    'À la croix, Jésus a porté nos fautes et nos peines. La justice de Dieu s''est exprimée en jugeant le péché, et sa miséricorde infinie s''est déployée en offrant un pardon total à quiconque croit. Le salut est un don immérité reçu par la foi seule.',
    '["Tous ont péché et sont privés de la gloire de Dieu.", "À la croix, un échange parfait a eu lieu : notre péché contre sa justice.", "La grâce s''accueille par la foi, non par nos œuvres."]'::jsonb,
    '["Comment comprends-tu le mot ''grâce'' ?", "As-tu déjà placé ta confiance totale dans le sacrifice de Jésus ?"]'::jsonb,
    'Éphésiens 2:8-9'
),
(
    'la-resurrection',
    'decouvrir-jesus',
    4,
    'La Résurrection et la Vie Nouvelle',
    '["1 Corinthiens 15:3-8", "Romains 6:4-11", "Jean 11:25-26"]'::jsonb,
    'La résurrection de Jésus est le sceau de sa victoire sur le péché et la mort. Parce qu''Il vit, nous avons l''assurance du pardon, la puissance du Saint-Esprit pour marcher chaque jour dans une vie nouvelle, et l''espérance vivante de l''éternité.',
    '["La résurrection est un fait historique et le fondement de la foi chrétienne.", "Elle nous assure de notre propre résurrection et de la vie éternelle.", "Elle nous donne la force de triompher du péché dès aujourd''hui."]'::jsonb,
    '["Quelle différence fait pour toi le fait que Jésus soit réellement ressuscité ?", "Dans quel domaine de ta vie as-tu besoin de voir sa puissance de résurrection agir ?"]'::jsonb,
    '1 Corinthiens 15:20'
)
ON CONFLICT (id) DO UPDATE
SET title = EXCLUDED.title,
    readings = EXCLUDED.readings,
    teaching = EXCLUDED.teaching,
    key_points = EXCLUDED.key_points,
    questions = EXCLUDED.questions,
    memory_verse = EXCLUDED.memory_verse;


-- >>>>>>>>>> 20261028000001_community_pastoral_attendance.sql
-- ====================================================================
-- 1. ACCOMPAGNEMENT PASTORAL & VISITEURS (pastoral_requests)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.pastoral_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    requester_name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL CHECK (category IN ('prayer', 'counseling', 'visitor')),
    subject VARCHAR(200) NOT NULL,
    details TEXT NOT NULL,
    preferred_channel VARCHAR(30) NOT NULL DEFAULT 'call' CHECK (preferred_channel IN ('call', 'whatsapp', 'visit', 'in_app')),
    confidentiality VARCHAR(30) NOT NULL DEFAULT 'pastoral_only' CHECK (confidentiality IN ('pastoral_only', 'prayer_team')),
    consent_given BOOLEAN NOT NULL DEFAULT true,
    status VARCHAR(30) NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'in_prayer', 'scheduled', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_pastoral_requests_church ON public.pastoral_requests(church_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pastoral_requests_user ON public.pastoral_requests(user_id);

ALTER TABLE public.pastoral_requests ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'pastoral_requests_select' AND tablename = 'pastoral_requests') THEN
DROP POLICY IF EXISTS "pastoral_requests_select" ON public.pastoral_requests;
        CREATE POLICY "pastoral_requests_select" ON public.pastoral_requests FOR SELECT TO authenticated
            USING (church_id IN (SELECT cm.church_id FROM public.church_members cm WHERE cm.user_id = auth.uid() AND cm.status = 'active'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'pastoral_requests_insert' AND tablename = 'pastoral_requests') THEN
DROP POLICY IF EXISTS "pastoral_requests_insert" ON public.pastoral_requests;
        CREATE POLICY "pastoral_requests_insert" ON public.pastoral_requests FOR INSERT TO authenticated
            WITH CHECK (church_id IN (SELECT cm.church_id FROM public.church_members cm WHERE cm.user_id = auth.uid() AND cm.status = 'active'));
    END IF;
END $$;

-- ====================================================================
-- 2. FEUILLES DE PRÉSENCE & ÉMARGEMENT (attendance_records)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    campaign_id UUID REFERENCES public.campaigns(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'excused')),
    recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_attendance UNIQUE (campaign_id, user_id, recorded_at)
);

CREATE INDEX IF NOT EXISTS idx_attendance_church ON public.attendance_records(church_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_campaign ON public.attendance_records(campaign_id);

ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'attendance_records_select' AND tablename = 'attendance_records') THEN
DROP POLICY IF EXISTS "attendance_records_select" ON public.attendance_records;
        CREATE POLICY "attendance_records_select" ON public.attendance_records FOR SELECT TO authenticated
            USING (church_id IN (SELECT cm.church_id FROM public.church_members cm WHERE cm.user_id = auth.uid() AND cm.status = 'active'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'attendance_records_insert' AND tablename = 'attendance_records') THEN
DROP POLICY IF EXISTS "attendance_records_insert" ON public.attendance_records;
        CREATE POLICY "attendance_records_insert" ON public.attendance_records FOR INSERT TO authenticated
            WITH CHECK (church_id IN (SELECT cm.church_id FROM public.church_members cm WHERE cm.user_id = auth.uid() AND cm.status = 'active'));
    END IF;
END $$;

-- ====================================================================
-- 3. DÉPARTEMENTS DE SERVICE & BÉNÉVOLAT (service_departments)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.service_departments (
    id VARCHAR(60) PRIMARY KEY,
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    leader_name VARCHAR(150),
    needs_volunteers BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_service_dept_church ON public.service_departments(church_id);
ALTER TABLE public.service_departments ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'service_departments_select' AND tablename = 'service_departments') THEN
DROP POLICY IF EXISTS "service_departments_select" ON public.service_departments;
        CREATE POLICY "service_departments_select" ON public.service_departments FOR SELECT TO authenticated
            USING (church_id IN (SELECT cm.church_id FROM public.church_members cm WHERE cm.user_id = auth.uid() AND cm.status = 'active'));
    END IF;
END $$;

-- ====================================================================
-- 4. INSCRIPTIONS DES BÉNÉVOLES (volunteer_signups)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.volunteer_signups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    department_id VARCHAR(60) NOT NULL REFERENCES public.service_departments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role_preference VARCHAR(100),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_volunteer_signup UNIQUE (church_id, department_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_volunteer_signups_church ON public.volunteer_signups(church_id);
ALTER TABLE public.volunteer_signups ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'volunteer_signups_select' AND tablename = 'volunteer_signups') THEN
DROP POLICY IF EXISTS "volunteer_signups_select" ON public.volunteer_signups;
        CREATE POLICY "volunteer_signups_select" ON public.volunteer_signups FOR SELECT TO authenticated
            USING (user_id = auth.uid() OR church_id IN (SELECT cm.church_id FROM public.church_members cm WHERE cm.user_id = auth.uid() AND cm.status = 'active' AND cm.role IN ('admin', 'pastor', 'leader')));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'volunteer_signups_insert' AND tablename = 'volunteer_signups') THEN
DROP POLICY IF EXISTS "volunteer_signups_insert" ON public.volunteer_signups;
        CREATE POLICY "volunteer_signups_insert" ON public.volunteer_signups FOR INSERT TO authenticated
            WITH CHECK (user_id = auth.uid() AND church_id IN (SELECT cm.church_id FROM public.church_members cm WHERE cm.user_id = auth.uid() AND cm.status = 'active'));
    END IF;
END $$;

-- ====================================================================
-- 5. TICKETS DE SUPPORT & ASSISTANCE (support_tickets)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID REFERENCES public.churches(id) ON DELETE SET NULL,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reference VARCHAR(30) NOT NULL UNIQUE,
    category VARCHAR(50) NOT NULL CHECK (category IN ('technique', 'compte', 'eglise', 'donnees_personnelles')),
    subject VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON public.support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_ref ON public.support_tickets(reference);
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'support_tickets_select' AND tablename = 'support_tickets') THEN
        DROP POLICY IF EXISTS "support_tickets_select" ON public.support_tickets;
        CREATE POLICY "support_tickets_select" ON public.support_tickets FOR SELECT TO authenticated
            USING (user_id = auth.uid() OR public.is_super_admin(auth.uid()));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'support_tickets_insert' AND tablename = 'support_tickets') THEN
        DROP POLICY IF EXISTS "support_tickets_insert" ON public.support_tickets;
        CREATE POLICY "support_tickets_insert" ON public.support_tickets FOR INSERT TO authenticated
            WITH CHECK (user_id = auth.uid());
    END IF;
END $$;

-- ====================================================================
-- 6. RESSOURCES ET ÉTUDES DE PAROISSE (church_resources)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.church_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(50) NOT NULL CHECK (category IN ('etude_biblique', 'formation', 'liturgie', 'guide')),
    description TEXT NOT NULL,
    scripture_ref VARCHAR(100),
    file_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_church_resources_church ON public.church_resources(church_id, created_at DESC);
ALTER TABLE public.church_resources ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'church_resources_select' AND tablename = 'church_resources') THEN
DROP POLICY IF EXISTS "church_resources_select" ON public.church_resources;
        CREATE POLICY "church_resources_select" ON public.church_resources FOR SELECT TO authenticated
            USING (church_id IN (SELECT cm.church_id FROM public.church_members cm WHERE cm.user_id = auth.uid() AND cm.status = 'active'));
    END IF;
END $$;

-- >>>>>>>>>> 20261031000001_role_policies_alignment.sql
-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 016 : ALIGNEMENT DES POLITIQUES SUR LES RÔLES RÉELS
-- Fichier : 20261031000001_role_policies_alignment.sql
--
-- Migration ADDITIVE (aucune migration existante n'est modifiée).
--
-- Constats de l'audit des rôles (church_members.role ∈
-- 'super_admin' | 'admin' | 'group_leader' | 'member') :
--
--  1. pastoral_requests_select (20261028000001) laissait TOUT membre actif
--     lire TOUTES les requêtes pastorales de l'église (prière, conseil,
--     visiteurs) — fuite de données confidentielles. Désormais :
--       • l'auteur voit ses propres requêtes ;
--       • administrateurs / pasteurs (admin, super_admin) voient tout ;
--       • les responsables d'équipe (group_leader) ne voient que les
--         requêtes marquées « prayer_team » (équipe d'intercession).
--  2. pastoral_requests_update / volunteer_signups_select utilisaient les
--     rôles inexistants 'pastor' et 'leader' (contrainte CHECK de
--     church_members) : super_admin et group_leader en étaient exclus.
--  3. attendance_records_insert (20261028000001) autorisait n'importe quel
--     membre à émarger, contournant ec_attendance_insert (20261022000002,
--     réservé admin / super_admin / group_leader / responsable de campagne).
--     Les politiques permissives s'additionnant (OR), on la supprime.
--  4. pastoral_requests_insert : l'auteur ne peut plus déposer une requête
--     au nom d'un autre compte (user_id NULL ou = auth.uid()).
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. REQUÊTES PASTORALES : confidentialité par rôle
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.pastoral_requests') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS "pastoral_requests_select" ON public.pastoral_requests';
        EXECUTE $p$
            CREATE POLICY "pastoral_requests_select" ON public.pastoral_requests
                FOR SELECT TO authenticated
                USING (
                    public.is_church_member(church_id)
                    AND (
                        user_id = auth.uid()
                        OR public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
                        OR (
                            confidentiality = 'prayer_team'
                            AND public.has_church_role(church_id, ARRAY['group_leader'])
                        )
                    )
                )
        $p$;

        EXECUTE 'DROP POLICY IF EXISTS "pastoral_requests_insert" ON public.pastoral_requests';
        EXECUTE $p$
            CREATE POLICY "pastoral_requests_insert" ON public.pastoral_requests
                FOR INSERT TO authenticated
                WITH CHECK (
                    public.is_church_member(church_id)
                    AND (user_id IS NULL OR user_id = auth.uid())
                )
        $p$;

        EXECUTE 'DROP POLICY IF EXISTS "pastoral_requests_update" ON public.pastoral_requests';
        EXECUTE $p$
            CREATE POLICY "pastoral_requests_update" ON public.pastoral_requests
                FOR UPDATE TO authenticated
                USING (
                    public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
                    OR (
                        confidentiality = 'prayer_team'
                        AND public.has_church_role(church_id, ARRAY['group_leader'])
                    )
                )
                WITH CHECK (
                    public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
                    OR (
                        confidentiality = 'prayer_team'
                        AND public.has_church_role(church_id, ARRAY['group_leader'])
                    )
                )
        $p$;
    END IF;
END $$;

-- --------------------------------------------------------------------
-- 2. BÉNÉVOLAT : lecture des inscriptions par l'encadrement réel
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.volunteer_signups') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS "volunteer_signups_select" ON public.volunteer_signups';
        EXECUTE $p$
            CREATE POLICY "volunteer_signups_select" ON public.volunteer_signups
                FOR SELECT TO authenticated
                USING (
                    user_id = auth.uid()
                    OR public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
                )
        $p$;
    END IF;
END $$;

-- --------------------------------------------------------------------
-- 3. ÉMARGEMENT : suppression de la politique trop permissive
--    (ec_attendance_insert reste l'unique règle d'insertion)
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.attendance_records') IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM pg_policies
           WHERE schemaname = 'public'
             AND tablename = 'attendance_records'
             AND policyname = 'ec_attendance_insert'
       ) THEN
        EXECUTE 'DROP POLICY IF EXISTS "attendance_records_insert" ON public.attendance_records';
    END IF;
END $$;

-- Rechargement du cache de schéma de l'API (PostgREST)
NOTIFY pgrst, 'reload schema';
COMMIT;
