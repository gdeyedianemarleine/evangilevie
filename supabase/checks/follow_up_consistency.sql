-- Sur une base de développement migrée, avec les droits de création des données de test.
BEGIN;
DO $$
DECLARE
    tenant uuid := gen_random_uuid();
    author_id uuid := gen_random_uuid();
    person uuid := gen_random_uuid();
    first_call uuid := gen_random_uuid();
    second_call uuid := gen_random_uuid();
    message_id uuid := gen_random_uuid();
    response jsonb;
BEGIN
    INSERT INTO auth.users (id,email,aud,role,raw_user_meta_data)
    VALUES (author_id, author_id::text || '@example.org','authenticated','authenticated','{"full_name":"Test Suivi"}');
    INSERT INTO public.churches (id,name) VALUES (tenant,'Assemblée de test');
    INSERT INTO public.church_members (church_id,user_id,role,status) VALUES (tenant,author_id,'admin','active');
    INSERT INTO public.evangelized_people (id,church_id,first_name,recorded_by,phone,email)
    VALUES (person,tenant,'Test',author_id,'00000000','test@example.org');
    INSERT INTO public.contact_consents (church_id,person_id,consent_given,channels_authorized,recorded_by,created_at)
    VALUES (tenant,person,true,ARRAY['call','email'],author_id,now()-interval '1 day');
    INSERT INTO public.follow_ups (id,church_id,person_id,assigned_to,scheduled_date,action_type)
    VALUES (first_call,tenant,person,author_id,now()+interval '1 day','call'),
           (second_call,tenant,person,author_id,now()+interval '2 days','call');
    UPDATE public.follow_ups SET status='completed' WHERE id=first_call;
    IF (SELECT follow_up_status FROM public.evangelized_people WHERE id=person) IS DISTINCT FROM 'planned' THEN
        RAISE EXCEPTION 'Un suivi reste à faire';
    END IF;
    INSERT INTO public.contact_consents (church_id,person_id,consent_given,channels_authorized,recorded_by)
    VALUES (tenant,person,true,ARRAY['email'],author_id);
    IF public.consent_allows_action(person,'call') OR NOT public.consent_allows_action(person,'message')
        OR (SELECT status FROM public.follow_ups WHERE id=second_call) IS DISTINCT FROM 'cancelled'
        OR (SELECT follow_up_status FROM public.evangelized_people WHERE id=person) IS DISTINCT FROM 'done' THEN
        RAISE EXCEPTION 'Remplacement des canaux ou clôture incorrecte';
    END IF;
    IF NOT EXISTS (SELECT FROM public.people_directory WHERE id=person AND phone IS NULL
        AND email='test@example.org' AND channels_authorized=ARRAY['email']) THEN
        RAISE EXCEPTION 'Coordonnées affichées hors périmètre';
    END IF;
    INSERT INTO public.follow_ups (id,church_id,person_id,assigned_to,scheduled_date,action_type)
    VALUES (message_id,tenant,person,author_id,now()+interval '1 day','message');
    UPDATE public.contact_consents SET consent_given=false
    WHERE person_id=person AND channels_authorized=ARRAY['email'];
    IF (SELECT follow_up_status FROM public.evangelized_people WHERE id=person) IS DISTINCT FROM 'stopped_by_person'
        OR (SELECT status FROM public.follow_ups WHERE id=message_id) IS DISTINCT FROM 'cancelled'
        OR public.consent_allows_action(person,'message') THEN
        RAISE EXCEPTION 'Le retrait doit rester prioritaire';
    END IF;
    INSERT INTO public.contact_consents (church_id,person_id,consent_given,channels_authorized,recorded_by)
    VALUES (tenant,person,true,ARRAY['visit'],author_id);
    IF (SELECT follow_up_status FROM public.evangelized_people WHERE id=person) IS DISTINCT FROM 'accepted'
        OR NOT public.consent_allows_action(person,'visit') OR public.consent_allows_action(person,'call') THEN
        RAISE EXCEPTION 'Nouvel accord explicite non respecté';
    END IF;
    -- Vérifier le contrat des réponses lues par le portail et le mobile.
    PERFORM set_config('request.jwt.claim.sub', author_id::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', author_id, 'role', 'authenticated')::text, true);
    response := public.create_person_with_consent(tenant, '{"first_name":"Test"}', '{"given":true,"channels":["visit"]}');
    person := (response->'person'->>'id')::uuid;
    IF person IS NULL OR response->>'consent_id' IS NULL
       OR (response->'person'->>'church_id')::uuid IS DISTINCT FROM tenant THEN
        RAISE EXCEPTION 'Création non confirmée';
    END IF;
    response := public.grant_person_consent(person, ARRAY['email']);
    IF response->>'person_id' IS DISTINCT FROM person::text OR response->>'id' IS NULL
       OR response->>'consent_given' IS DISTINCT FROM 'true' THEN
        RAISE EXCEPTION 'Nouvel accord non confirmé';
    END IF;
    response := public.revoke_person_consent(person);
    IF response->>'follow_up_status' IS DISTINCT FROM 'stopped_by_person' THEN
        RAISE EXCEPTION 'Retrait non confirmé';
    END IF;
    response := public.anonymize_person(person);
    IF response->>'anonymized_at' IS NULL OR NOT EXISTS (
        SELECT FROM public.people_directory WHERE id=person AND first_name IS NULL
            AND NOT consent_active AND NOT account_linked
    ) THEN
        RAISE EXCEPTION 'Anonymisation incomplète';
    END IF;
END $$;
ROLLBACK;
