-- Un changement de canaux remplace la liste précédente, sans cumul.
ALTER TABLE public.contact_consents ALTER COLUMN created_at SET DEFAULT clock_timestamp();
CREATE INDEX IF NOT EXISTS idx_consent_person_latest
    ON public.contact_consents (person_id, created_at DESC, id DESC);

CREATE OR REPLACE FUNCTION public.consent_allows_action(p_person_id uuid, p_action_type text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT COALESCE((
        SELECT c.consent_given AND c.revoked_at IS NULL AND
            p.anonymized_at IS NULL AND p.follow_up_status NOT IN ('stopped_by_person', 'to_delete') AND
            CASE p_action_type
                WHEN 'call' THEN 'call' = ANY(c.channels_authorized)
                WHEN 'message' THEN c.channels_authorized && ARRAY['sms', 'whatsapp', 'email']
                WHEN 'visit' THEN 'visit' = ANY(c.channels_authorized)
                ELSE p_action_type IN ('prayer', 'bible_study')
            END
        FROM public.contact_consents c
        JOIN public.evangelized_people p ON p.id = c.person_id AND p.church_id = c.church_id
        WHERE c.person_id = p_person_id
        ORDER BY c.created_at DESC, c.id DESC LIMIT 1
    ), false);
$$;

-- Sérialiser les transitions d'une même fiche. La fonction agrège aussi
-- les suivis affectés à d'autres membres, sans les exposer au client.
CREATE OR REPLACE FUNCTION public.sync_person_follow_up_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    target_id uuid;
    tenant_id uuid;
    next_status text;
BEGIN
    IF TG_OP = 'DELETE' THEN
        target_id := OLD.person_id;
        tenant_id := OLD.church_id;
    ELSE
        target_id := NEW.person_id;
        tenant_id := NEW.church_id;
    END IF;
    PERFORM 1 FROM public.evangelized_people
        WHERE id = target_id AND church_id = tenant_id AND anonymized_at IS NULL
          AND follow_up_status NOT IN ('stopped_by_person', 'to_delete')
        FOR NO KEY UPDATE;
    IF NOT FOUND OR NOT public.has_active_consent(target_id) THEN RETURN NULL; END IF;

    SELECT CASE
        WHEN bool_or(f.status = 'pending') THEN 'planned'
        WHEN bool_or(f.status = 'completed') THEN 'done'
        ELSE 'to_plan' END
    INTO next_status FROM public.follow_ups f
    WHERE f.person_id = target_id AND f.church_id = tenant_id;

    UPDATE public.evangelized_people SET follow_up_status = next_status, updated_at = now()
    WHERE id = target_id AND church_id = tenant_id AND follow_up_status IS DISTINCT FROM next_status;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_person_follow_up_status() FROM PUBLIC;
DROP TRIGGER IF EXISTS trg_40_sync_person_status ON public.follow_ups;
CREATE TRIGGER trg_40_sync_person_status
    AFTER INSERT OR UPDATE OF status OR DELETE ON public.follow_ups
    FOR EACH ROW EXECUTE FUNCTION public.sync_person_follow_up_status();

-- Seul un nouvel accord explicite peut relancer une fiche arrêtée.
CREATE OR REPLACE FUNCTION public.apply_contact_channels()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT NEW.consent_given OR NEW.revoked_at IS NOT NULL THEN RETURN NULL; END IF;
    IF TG_OP = 'INSERT' THEN
        IF NOT COALESCE(NEW.channels_authorized && ARRAY['call','sms','whatsapp','email','visit'], false) THEN
            RAISE EXCEPTION 'Sélectionnez au moins un canal de contact.' USING ERRCODE = '22023';
        END IF;
        UPDATE public.evangelized_people SET follow_up_status = 'accepted', updated_at = now()
        WHERE id = NEW.person_id AND church_id = NEW.church_id
          AND anonymized_at IS NULL AND follow_up_status IN ('none', 'stopped_by_person');
    END IF;
    UPDATE public.follow_ups SET status = 'cancelled', updated_at = now()
    WHERE church_id = NEW.church_id AND person_id = NEW.person_id AND status = 'pending'
      AND NOT public.consent_allows_action(NEW.person_id, action_type);
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_contact_channels() FROM PUBLIC;
DROP TRIGGER IF EXISTS trg_40_apply_contact_channels ON public.contact_consents;
CREATE TRIGGER trg_40_apply_contact_channels
    AFTER INSERT OR UPDATE OF channels_authorized ON public.contact_consents
    FOR EACH ROW EXECUTE FUNCTION public.apply_contact_channels();

-- Conserver le contrat de la vue et ses politiques de lecture, en masquant
-- les coordonnées qui ne sont plus autorisées par le dernier accord.
CREATE OR REPLACE VIEW public.people_directory WITH (security_invoker = true) AS
SELECT p.id, p.church_id, p.first_name, p.last_name,
    CASE WHEN a.channels && ARRAY['call','sms','whatsapp'] THEN p.phone END AS phone,
    CASE WHEN 'email' = ANY(a.channels) THEN p.email END AS email,
    p.general_area, p.campaign_id, p.group_id, p.recorded_by, p.assigned_to,
    p.follow_up_status, p.encountered_at, p.encounter_context, p.next_action,
    p.next_action_date, p.anonymized_at, p.created_at, p.updated_at,
    COALESCE(a.active, false) AS consent_active,
    COALESCE(a.channels, ARRAY[]::text[]) AS channels_authorized,
    (SELECT min(f.scheduled_date) FROM public.follow_ups f
      WHERE f.church_id = p.church_id AND f.person_id = p.id AND f.status = 'pending') AS next_follow_up_at,
    p.notes,
    (p.anonymized_at IS NULL AND p.linked_user_id IS NOT NULL) AS account_linked
FROM public.evangelized_people p
LEFT JOIN LATERAL (
    SELECT cc.consent_given AND cc.revoked_at IS NULL AS active, cc.channels_authorized AS channels
    FROM public.contact_consents cc
    WHERE cc.person_id = p.id AND cc.church_id = p.church_id
    ORDER BY cc.created_at DESC, cc.id DESC LIMIT 1
) a ON a.active AND p.anonymized_at IS NULL AND p.follow_up_status NOT IN ('to_delete','stopped_by_person');
REVOKE ALL ON public.people_directory FROM anon;
GRANT SELECT ON public.people_directory TO authenticated;
