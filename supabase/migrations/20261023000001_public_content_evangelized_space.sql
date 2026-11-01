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
