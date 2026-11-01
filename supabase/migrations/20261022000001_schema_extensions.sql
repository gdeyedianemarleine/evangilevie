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
