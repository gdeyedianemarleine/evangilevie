-- ====================================================================
-- ÉVANGILE CONNECT — TESTS DES FLUX MÉTIER & RPC (pgTAP)
-- Exécution : `supabase test db`. Script autonome, annulé par ROLLBACK.
-- ====================================================================
BEGIN;
create extension if not exists pgtap with schema extensions;
SET search_path = public, extensions;

SELECT plan(30);

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data) VALUES
    ('a1000000-0000-4000-8000-000000000001', 'fondateur@test.local', 'authenticated', 'authenticated', '{"full_name":"Fondateur"}'),
    ('a1000000-0000-4000-8000-000000000002', 'invite@test.local',    'authenticated', 'authenticated', '{"full_name":"Invité"}'),
    ('a1000000-0000-4000-8000-000000000003', 'leader@test.local',    'authenticated', 'authenticated', '{"full_name":"Responsable"}');

-- ====================================================================
-- 1. ONBOARDING : création d'église par le client (flux mobile useChurch)
-- ====================================================================
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;

SELECT lives_ok(
    $$INSERT INTO public.churches (id, name, slug, created_by, plan, is_active)
      VALUES ('c1000000-0000-4000-8000-000000000001', 'Église Test Flux', 'eglise-test-flux',
              'a1000000-0000-4000-8000-000000000001', 'organisation', true)
      RETURNING id$$,
    'Le créateur insère son église et la relit (RETURNING)');
SELECT is((SELECT plan::text FROM public.churches WHERE id = 'c1000000-0000-4000-8000-000000000001'),
    'decouverte', 'La formule demandée par le client est forcée à « decouverte »');
SELECT lives_ok(
    $$INSERT INTO public.church_members (church_id, user_id, role, status)
      VALUES ('c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'admin', 'active')$$,
    'Le créateur devient administrateur de son église');
SELECT lives_ok(
    $$INSERT INTO public.evangelism_groups (id, church_id, name, leader_id)
      VALUES ('91000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'Équipe Test',
              'a1000000-0000-4000-8000-000000000001')$$,
    'L''administrateur crée un groupe');
SELECT lives_ok(
    $$INSERT INTO public.church_invitations (church_id, email, role, token, created_by, expires_at)
      VALUES ('c1000000-0000-4000-8000-000000000001', 'invite@test.local', 'member', 'INVTEST01',
              'a1000000-0000-4000-8000-000000000001', now() + interval '7 days'),
             ('c1000000-0000-4000-8000-000000000001', 'leader@test.local', 'group_leader', 'INVTEST02',
              'a1000000-0000-4000-8000-000000000001', now() + interval '7 days')$$,
    'L''administrateur crée des invitations');
SELECT lives_ok(
    $$INSERT INTO public.campaigns (id, church_id, title, start_date, status, target_goals, leader_id)
      VALUES ('d1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'Sortie Test',
              now() - interval '1 day', 'scheduled', '{"encounters": 10}', 'a1000000-0000-4000-8000-000000000001')$$,
    'L''administrateur planifie une campagne');

-- ====================================================================
-- 2. INVITATIONS
-- ====================================================================
RESET ROLE;
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000002', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;

SELECT is((SELECT count(*)::int FROM public.campaigns WHERE church_id = 'c1000000-0000-4000-8000-000000000001'),
    0, 'Avant acceptation, l''invité ne voit rien');
SELECT is((public.accept_church_invitation('invtest01') ->> 'role'), 'member', 'Acceptation d''invitation : rôle défini par l''admin');
SELECT throws_ok($$SELECT public.accept_church_invitation('INVTEST01')$$, 'P0001', NULL, 'Une invitation consommée ne peut pas être réutilisée');
SELECT is((SELECT count(*)::int FROM public.campaigns WHERE church_id = 'c1000000-0000-4000-8000-000000000001'),
    1, 'Après acceptation, le membre voit les campagnes');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE type = 'new_activity'), 0,
    'Pas de notification rétroactive pour une activité antérieure à l''adhésion');

-- 3. Personne rencontrée via la RPC atomique
SELECT is(
    (SELECT (public.create_person_with_consent(
        'c1000000-0000-4000-8000-000000000001',
        '{"first_name":"Awa","general_area":"Yopougon","campaign_id":"d1000000-0000-4000-8000-000000000001"}',
        '{"given":true,"channels":["call","sms"]}') -> 'person' ->> 'follow_up_status')),
    'accepted', 'create_person_with_consent : fiche + consentement créés atomiquement');
SELECT ok((SELECT (public.create_person_with_consent('c1000000-0000-4000-8000-000000000001', '{}', NULL) -> 'person' ->> 'id') IS NOT NULL),
    'Une rencontre peut être enregistrée sans identité ni téléphone (minimisation)');
SELECT throws_ok(
    $$SELECT public.create_person_with_consent('c1000000-0000-4000-8000-000000000001', '{"first_name":"X"}', '{"given":true,"channels":["telepathie"]}')$$,
    '22023', NULL, 'Canal de consentement inconnu refusé');
SELECT is((SELECT phone FROM public.people_directory WHERE first_name = 'Awa'), NULL, 'Vue people_directory : coordonnées absentes si non fournies');
SELECT is(
    (SELECT count(*)::int FROM public.get_follow_ups_todo('c1000000-0000-4000-8000-000000000001', 'mine', NULL)),
    0, 'Liste des suivis à faire (vide)');
SELECT lives_ok(
    $$INSERT INTO public.campaign_reports (church_id, campaign_id, submitted_by, summary, encounters_count, participants_count)
      VALUES ('c1000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001',
              'a1000000-0000-4000-8000-000000000002', 'Belle sortie', 4, 3)$$,
    'Un membre soumet un compte rendu');
SELECT throws_ok(
    $$UPDATE public.campaign_reports SET status = 'approved' WHERE submitted_by = 'a1000000-0000-4000-8000-000000000002'$$,
    '42501', NULL, 'Un membre ne peut pas approuver son propre compte rendu');
SELECT lives_ok(
    $$INSERT INTO public.church_members (church_id, user_id, role, status)
      VALUES ('c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'member', 'pending')
      ON CONFLICT DO NOTHING$$,
    'Une demande d''adhésion « pending » reste possible (sans effet si déjà membre)');

-- ====================================================================
-- 4. ADMINISTRATEUR : revue, statistiques, duplication
-- ====================================================================
RESET ROLE;
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-000000000001', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;

SELECT throws_ok(
    $$SELECT public.review_campaign_report((SELECT id FROM public.campaign_reports WHERE summary = 'Belle sortie'), 'returned', '')$$,
    '22023', NULL, 'Renvoi en correction : commentaire obligatoire');
SELECT is(
    (SELECT public.review_campaign_report((SELECT id FROM public.campaign_reports WHERE summary = 'Belle sortie'), 'approved', 'Merci') ->> 'status'),
    'approved', 'L''administrateur approuve le compte rendu');
SELECT is((SELECT count(*)::int FROM public.report_reviews), 1, 'La revue est historisée (report_reviews)');
SELECT is((public.get_dashboard_stats('c1000000-0000-4000-8000-000000000001') ->> 'scope'), 'church', 'Dashboard admin : périmètre église');
SELECT is((public.get_dashboard_stats('c1000000-0000-4000-8000-000000000001') ->> 'encounters')::int, 2, 'Dashboard : 2 rencontres');
SELECT is((public.get_dashboard_stats('c1000000-0000-4000-8000-000000000001') ->> 'goal_completion_rate')::numeric, 0.4, 'Dashboard : taux d''objectif 4/10');
SELECT ok((SELECT count(*) FROM public.get_activity_timeseries('c1000000-0000-4000-8000-000000000001', 'week', NULL, NULL)) >= 12,
    'Série temporelle hebdomadaire');
SELECT is((public.get_campaign_stats('d1000000-0000-4000-8000-000000000001') ->> 'reported_encounters')::int, 4, 'Stats campagne : rencontres déclarées');
SELECT ok((SELECT public.duplicate_campaign('d1000000-0000-4000-8000-000000000001', now() + interval '7 days')) IS NOT NULL,
    'Duplication d''une campagne récurrente');
SELECT ok((SELECT count(*) FROM public.audit_logs WHERE church_id = 'c1000000-0000-4000-8000-000000000001' AND action = 'campaign_reports.update') = 1,
    'La revue du rapport est journalisée');

-- ====================================================================
-- 5. SUPPRESSION D'UNE ÉGLISE (régression : le trigger d'audit des
--    membres bloquait la suppression en cascade)
-- ====================================================================
RESET ROLE;
SELECT lives_ok($$DELETE FROM public.churches WHERE id = 'c1000000-0000-4000-8000-000000000001'$$,
    'Suppression d''une église avec membres, fiches et journaux');

SELECT * FROM finish();
ROLLBACK;
