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
