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
