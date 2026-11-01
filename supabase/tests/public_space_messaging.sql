-- ====================================================================
-- ÉVANGILE CONNECT — TESTS : CONTENUS PUBLICS & ESPACE DES PERSONNES
-- RENCONTRÉES (migration 20261023000001) — pgTAP
-- Exécution : `supabase test db` — transaction annulée (ROLLBACK).
--
--  * un utilisateur SANS église lit les contenus publics, jamais les
--    contenus réservés aux membres ;
--  * une personne rencontrée (identifiant vérifié + consentement) est
--    reliée automatiquement à sa fiche, lit et répond aux messages de
--    SON église uniquement ;
--  * le retrait du consentement bloque immédiatement tout nouveau message ;
--  * aucune liaison ni messagerie croisée entre églises.
-- ====================================================================
BEGIN;
create extension if not exists pgtap with schema extensions;
SET search_path = public, extensions;

SELECT plan(20);

-- --------------------------------------------------------------------
-- FIXTURES (propriétaire : RLS non appliquée)
-- --------------------------------------------------------------------
INSERT INTO auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data) VALUES
    ('a1000000-0000-4000-8000-0000000000a1', 'admin.sp.a@test.local',  'authenticated', 'authenticated', now(), '{"full_name":"Admin A"}'),
    ('a1000000-0000-4000-8000-0000000000a2', 'membre.sp.a@test.local', 'authenticated', 'authenticated', now(), '{"full_name":"Membre A"}'),
    ('b1000000-0000-4000-8000-0000000000b1', 'admin.sp.b@test.local',  'authenticated', 'authenticated', now(), '{"full_name":"Admin B"}'),
    ('f1000000-0000-4000-8000-0000000000f1', 'grace@test.local',       'authenticated', 'authenticated', now(), '{"full_name":"Grâce"}'),
    ('f1000000-0000-4000-8000-0000000000f2', 'libre@test.local',       'authenticated', 'authenticated', now(), '{"full_name":"Sans église"}'),
    ('f1000000-0000-4000-8000-0000000000f3', 'nonverifie@test.local',  'authenticated', 'authenticated', NULL,  '{"full_name":"Non vérifié"}');

INSERT INTO public.churches (id, name, slug, plan) VALUES
    ('c1000000-0000-4000-8000-00000000000a', 'SP Église A', 'sp-eglise-a', 'decouverte'),
    ('c1000000-0000-4000-8000-00000000000b', 'SP Église B', 'sp-eglise-b', 'decouverte');

INSERT INTO public.church_members (church_id, user_id, role, status) VALUES
    ('c1000000-0000-4000-8000-00000000000a', 'a1000000-0000-4000-8000-0000000000a1', 'admin',  'active'),
    ('c1000000-0000-4000-8000-00000000000a', 'a1000000-0000-4000-8000-0000000000a2', 'member', 'active'),
    ('c1000000-0000-4000-8000-00000000000b', 'b1000000-0000-4000-8000-0000000000b1', 'admin',  'active');

INSERT INTO public.announcements (church_id, title, body, audience, visibility, kind, created_by) VALUES
    ('c1000000-0000-4000-8000-00000000000a', 'Annonce publique A', 'Ouvert à tous', 'church', 'public', 'teaching', 'a1000000-0000-4000-8000-0000000000a1'),
    ('c1000000-0000-4000-8000-00000000000a', 'Annonce interne A', 'Membres uniquement', 'church', 'church', 'message', 'a1000000-0000-4000-8000-0000000000a1');

INSERT INTO public.media_items (church_id, title, type, media_url, visibility, is_published) VALUES
    ('c1000000-0000-4000-8000-00000000000b', 'Prédication publique B', 'audio', 'https://cdn.test/b.mp3', 'public', true),
    ('c1000000-0000-4000-8000-00000000000b', 'Brouillon public B', 'audio', 'https://cdn.test/b2.mp3', 'public', false),
    ('c1000000-0000-4000-8000-00000000000b', 'Prédication interne B', 'audio', 'https://cdn.test/b3.mp3', 'church', true);

-- Grâce a été rencontrée par l'Église A (consentement) ET par l'Église B (sans consentement)
INSERT INTO public.evangelized_people (id, church_id, first_name, email, recorded_by, follow_up_status) VALUES
    ('e1000000-0000-4000-8000-0000000000a1', 'c1000000-0000-4000-8000-00000000000a', 'Grâce', 'Grace@Test.local', 'a1000000-0000-4000-8000-0000000000a2', 'accepted'),
    ('e1000000-0000-4000-8000-0000000000b1', 'c1000000-0000-4000-8000-00000000000b', 'Grâce', 'grace@test.local', 'b1000000-0000-4000-8000-0000000000b1', 'none'),
    ('e1000000-0000-4000-8000-0000000000a3', 'c1000000-0000-4000-8000-00000000000a', 'Paul',  'nonverifie@test.local', 'a1000000-0000-4000-8000-0000000000a2', 'accepted');

INSERT INTO public.contact_consents (church_id, person_id, consent_given, channels_authorized, recorded_by) VALUES
    ('c1000000-0000-4000-8000-00000000000a', 'e1000000-0000-4000-8000-0000000000a1', true, ARRAY['email'], 'a1000000-0000-4000-8000-0000000000a2'),
    ('c1000000-0000-4000-8000-00000000000a', 'e1000000-0000-4000-8000-0000000000a3', true, ARRAY['email'], 'a1000000-0000-4000-8000-0000000000a2');

-- ====================================================================
-- A. UTILISATEUR SANS ÉGLISE
-- ====================================================================
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-0000000000f2', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;

SELECT is((SELECT count(*)::int FROM public.announcements WHERE church_id = 'c1000000-0000-4000-8000-00000000000a'), 1, 'Sans église : seule l''annonce publique est lisible');
SELECT is((SELECT count(*)::int FROM public.media_items WHERE church_id = 'c1000000-0000-4000-8000-00000000000b'), 1, 'Sans église : seul le média public ET publié est lisible');
SELECT is((SELECT count(*)::int FROM public.get_public_feed(50, NULL) WHERE church_id IN ('c1000000-0000-4000-8000-00000000000a', 'c1000000-0000-4000-8000-00000000000b')), 2, 'Le fil public agrège les contenus publics de toutes les églises');
SELECT is((SELECT count(*)::int FROM public.evangelized_people), 0, 'Sans église : aucune fiche de personne rencontrée lisible');
SELECT is(public.claim_my_evangelized_records(), 0, 'Aucune liaison sans fiche correspondante');
SELECT throws_ok(
    $$INSERT INTO public.church_person_messages (church_id, person_id, direction, body) VALUES ('c1000000-0000-4000-8000-00000000000a', 'e1000000-0000-4000-8000-0000000000a1', 'person', 'Bonjour')$$,
    '42501', NULL, 'Un tiers ne peut pas écrire dans le fil d''une personne rencontrée');

RESET ROLE;

-- ====================================================================
-- B. PERSONNE RENCONTRÉE (Grâce) : liaison automatique
-- ====================================================================
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-0000000000f1', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;

SELECT is(public.claim_my_evangelized_records(), 1, 'Liaison automatique : uniquement la fiche avec consentement actif (Église A)');
SELECT is((SELECT count(*)::int FROM public.get_my_church_follow_ups()), 1, 'Grâce voit une seule église qui l''accompagne');
SELECT is((SELECT church_id FROM public.get_my_church_follow_ups() LIMIT 1), 'c1000000-0000-4000-8000-00000000000a'::uuid, 'L''église accompagnante est l''Église A');
SELECT lives_ok(
    $$INSERT INTO public.church_person_messages (church_id, person_id, direction, body) VALUES ('c1000000-0000-4000-8000-00000000000a', 'e1000000-0000-4000-8000-0000000000a1', 'person', 'Merci pour la visite')$$,
    'La personne reliée peut écrire à son église');
SELECT throws_ok(
    $$INSERT INTO public.church_person_messages (church_id, person_id, direction, body) VALUES ('c1000000-0000-4000-8000-00000000000b', 'e1000000-0000-4000-8000-0000000000b1', 'person', 'Bonjour B')$$,
    '42501', NULL, 'Aucun message vers une église dont la fiche n''est pas reliée');

RESET ROLE;

-- Le compte non vérifié n'est jamais relié
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-0000000000f3', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000f3","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;
SELECT is(public.claim_my_evangelized_records(), 0, 'Identifiant non vérifié : aucune liaison');
RESET ROLE;

-- ====================================================================
-- C. ÉQUIPE DE L'ÉGLISE A (Membre A, auteur de la fiche)
-- ====================================================================
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-0000000000a2', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;

SELECT is((SELECT count(*)::int FROM public.church_person_messages WHERE person_id = 'e1000000-0000-4000-8000-0000000000a1'), 1, 'L''équipe lit la réponse de la personne');
SELECT throws_ok(
    $$UPDATE public.evangelized_people SET linked_user_id = 'a1000000-0000-4000-8000-0000000000a2' WHERE id = 'e1000000-0000-4000-8000-0000000000a1'$$,
    '42501', NULL, 'L''équipe ne peut pas relier une fiche à un autre compte');
SELECT lives_ok(
    $$INSERT INTO public.church_person_messages (church_id, person_id, direction, kind, body, verse_reference) VALUES ('c1000000-0000-4000-8000-00000000000a', 'e1000000-0000-4000-8000-0000000000a1', 'church', 'verse', 'Car Dieu a tant aimé le monde…', 'Jean 3:16')$$,
    'L''équipe envoie un verset à la personne (consentement actif)');
SELECT throws_ok(
    $$INSERT INTO public.church_person_messages (church_id, person_id, direction, body) VALUES ('c1000000-0000-4000-8000-00000000000a', NULL, 'church', 'Diffusion')$$,
    '42501', NULL, 'Un simple membre ne peut pas diffuser à toutes les personnes');

RESET ROLE;

-- ====================================================================
-- D. RETRAIT DU CONSENTEMENT PAR LA PERSONNE
-- ====================================================================
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-0000000000f1', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;
SELECT is(public.revoke_my_consent('e1000000-0000-4000-8000-0000000000a1', 'Je ne souhaite plus être contactée'), 1, 'La personne retire elle-même son consentement');
RESET ROLE;

DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-0000000000a1', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;
SELECT throws_ok(
    $$INSERT INTO public.church_person_messages (church_id, person_id, direction, body) VALUES ('c1000000-0000-4000-8000-00000000000a', 'e1000000-0000-4000-8000-0000000000a1', 'church', 'Relance')$$,
    '42501', NULL, 'Après retrait : même un administrateur ne peut plus écrire à la personne');
SELECT lives_ok(
    $$INSERT INTO public.church_person_messages (church_id, person_id, direction, kind, body) VALUES ('c1000000-0000-4000-8000-00000000000a', NULL, 'church', 'exhortation', 'Persévérez dans la prière')$$,
    'L''administrateur diffuse une exhortation');
RESET ROLE;

DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-0000000000f1', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::int FROM public.church_person_messages WHERE person_id IS NULL), 0, 'Après retrait : la personne ne reçoit plus les diffusions');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
