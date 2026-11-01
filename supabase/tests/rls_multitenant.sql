-- ====================================================================
-- ÉVANGILE CONNECT — TESTS RLS MULTI-TENANT & CONSENTEMENT (pgTAP)
-- Exécution : `supabase test db` (pgTAP) — script autonome : il crée ses
-- propres données dans une transaction annulée (ROLLBACK) à la fin.
--
-- Couvre EvangileVie.md §32 « Multi-tenant » et « Personnes et suivi » :
--  * un membre de l'Église A ne lit / ne modifie / ne supprime rien de B ;
--  * aucune référence croisée A → B ;
--  * l'auto-adhésion et l'auto-promotion de rôle sont refusées ;
--  * le retrait du consentement annule les suivis et bloque toute relance.
-- ====================================================================
BEGIN;
create extension if not exists pgtap with schema extensions;
SET search_path = public, extensions;

SELECT plan(60);

-- --------------------------------------------------------------------
-- FIXTURES (exécutées en tant que propriétaire : RLS non appliquée)
-- --------------------------------------------------------------------
INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data) VALUES
    ('a0000000-0000-4000-8000-0000000000a1', 'admin.a@test.local',   'authenticated', 'authenticated', '{"full_name":"Admin A"}'),
    ('a0000000-0000-4000-8000-0000000000a2', 'membre.a@test.local',  'authenticated', 'authenticated', '{"full_name":"Membre A"}'),
    ('a0000000-0000-4000-8000-0000000000a3', 'membre2.a@test.local', 'authenticated', 'authenticated', '{"full_name":"Membre A2"}'),
    ('b0000000-0000-4000-8000-0000000000b1', 'admin.b@test.local',   'authenticated', 'authenticated', '{"full_name":"Admin B"}'),
    ('b0000000-0000-4000-8000-0000000000b2', 'membre.b@test.local',  'authenticated', 'authenticated', '{"full_name":"Membre B"}'),
    ('f0000000-0000-4000-8000-0000000000f1', 'externe@test.local',   'authenticated', 'authenticated', '{"full_name":"Externe"}');

INSERT INTO public.churches (id, name, slug, plan) VALUES
    ('c0000000-0000-4000-8000-00000000000a', 'Test Église A', 'test-eglise-a', 'decouverte'),
    ('c0000000-0000-4000-8000-00000000000b', 'Test Église B', 'test-eglise-b', 'decouverte');

INSERT INTO public.church_members (church_id, user_id, role, status) VALUES
    ('c0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-0000000000a1', 'admin',  'active'),
    ('c0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-0000000000a2', 'member', 'active'),
    ('c0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-0000000000a3', 'member', 'active'),
    ('c0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-0000000000b1', 'admin',  'active'),
    ('c0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-0000000000b2', 'member', 'active');

INSERT INTO public.evangelism_groups (id, church_id, name, leader_id) VALUES
    ('90000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-00000000000a', 'Groupe A', 'a0000000-0000-4000-8000-0000000000a1'),
    ('90000000-0000-4000-8000-00000000000b', 'c0000000-0000-4000-8000-00000000000b', 'Groupe B', 'b0000000-0000-4000-8000-0000000000b1');

INSERT INTO public.campaigns (id, church_id, title, start_date, status) VALUES
    ('d0000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-00000000000a', 'Campagne A', now(), 'in_progress'),
    ('d0000000-0000-4000-8000-00000000000b', 'c0000000-0000-4000-8000-00000000000b', 'Campagne B', now(), 'in_progress');

INSERT INTO public.evangelized_people (id, church_id, first_name, recorded_by, follow_up_status) VALUES
    ('e0000000-0000-4000-8000-0000000000a1', 'c0000000-0000-4000-8000-00000000000a', 'Personne A1', 'a0000000-0000-4000-8000-0000000000a2', 'accepted'),
    ('e0000000-0000-4000-8000-0000000000a2', 'c0000000-0000-4000-8000-00000000000a', 'Personne A2', 'a0000000-0000-4000-8000-0000000000a3', 'none'),
    ('e0000000-0000-4000-8000-0000000000b1', 'c0000000-0000-4000-8000-00000000000b', 'Personne B1', 'b0000000-0000-4000-8000-0000000000b2', 'accepted');

INSERT INTO public.contact_consents (church_id, person_id, consent_given, channels_authorized, recorded_by) VALUES
    ('c0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-0000000000a1', true, ARRAY['call', 'whatsapp'], 'a0000000-0000-4000-8000-0000000000a2'),
    ('c0000000-0000-4000-8000-00000000000b', 'e0000000-0000-4000-8000-0000000000b1', true, ARRAY['call'], 'b0000000-0000-4000-8000-0000000000b2');

INSERT INTO public.follow_ups (id, church_id, person_id, assigned_to, scheduled_date, action_type, status) VALUES
    ('f1000000-0000-4000-8000-0000000000a1', 'c0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-0000000000a1', 'a0000000-0000-4000-8000-0000000000a2', now() + interval '2 days', 'call', 'pending'),
    ('f1000000-0000-4000-8000-0000000000b1', 'c0000000-0000-4000-8000-00000000000b', 'e0000000-0000-4000-8000-0000000000b1', 'b0000000-0000-4000-8000-0000000000b2', now() + interval '2 days', 'call', 'pending');

INSERT INTO public.campaign_reports (id, church_id, campaign_id, submitted_by, summary) VALUES
    ('70000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-00000000000a', 'd0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-0000000000a2', 'Rapport A'),
    ('70000000-0000-4000-8000-00000000000b', 'c0000000-0000-4000-8000-00000000000b', 'd0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-0000000000b2', 'Rapport B');

-- ====================================================================
-- A. MEMBRE DE L'ÉGLISE A (Membre A) — LECTURE
-- ====================================================================
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-0000000000a2', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;

SELECT is((SELECT count(*)::int FROM public.churches WHERE id = 'c0000000-0000-4000-8000-00000000000a'), 1, 'A lit son église');
SELECT is((SELECT count(*)::int FROM public.churches WHERE id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'A ne lit pas l''église B');
SELECT is((SELECT count(*)::int FROM public.church_members WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'A ne lit pas les membres de B');
SELECT is((SELECT count(*)::int FROM public.profiles WHERE id = 'b0000000-0000-4000-8000-0000000000b2'), 0, 'A ne lit pas les profils de B');
SELECT is((SELECT count(*)::int FROM public.evangelism_groups WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'A ne lit pas les groupes de B');
SELECT is((SELECT count(*)::int FROM public.campaigns WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'A ne lit pas les campagnes de B');
SELECT is((SELECT count(*)::int FROM public.evangelized_people WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'A ne lit pas les personnes rencontrées de B');
SELECT is((SELECT count(*)::int FROM public.contact_consents WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'A ne lit pas les consentements de B');
SELECT is((SELECT count(*)::int FROM public.follow_ups WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'A ne lit pas les suivis de B');
SELECT is((SELECT count(*)::int FROM public.campaign_reports WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'A ne lit pas les rapports de B');
SELECT is((SELECT count(*)::int FROM public.audit_logs), 0, 'Un simple membre ne lit aucun journal d''audit');
SELECT is((SELECT count(*)::int FROM public.notifications WHERE user_id <> 'a0000000-0000-4000-8000-0000000000a2'), 0, 'Un membre ne lit que ses propres notifications');
SELECT is((SELECT count(*)::int FROM public.evangelism_groups WHERE church_id = 'c0000000-0000-4000-8000-00000000000a'), 1, 'A lit les groupes de son église');
SELECT is((SELECT count(*)::int FROM public.evangelized_people WHERE id = 'e0000000-0000-4000-8000-0000000000a1'), 1, 'A lit la fiche qu''il a enregistrée');
SELECT is((SELECT count(*)::int FROM public.evangelized_people WHERE id = 'e0000000-0000-4000-8000-0000000000a2'), 0, 'Accès limité selon le rôle : A ne lit pas la fiche d''un autre membre');
SELECT is((SELECT count(*)::int FROM public.people_directory WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'La vue people_directory respecte l''isolation');

-- ====================================================================
-- B. MEMBRE DE L'ÉGLISE A — ÉCRITURES VERS B (refusées)
-- ====================================================================
SELECT throws_ok(
    $$INSERT INTO public.evangelized_people (church_id, first_name, recorded_by)
      VALUES ('c0000000-0000-4000-8000-00000000000b', 'Intrus', 'a0000000-0000-4000-8000-0000000000a2')$$,
    '42501', NULL, 'A ne peut pas créer de fiche dans l''église B');
SELECT throws_ok(
    $$INSERT INTO public.contact_consents (church_id, person_id, consent_given)
      VALUES ('c0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-0000000000b1', false)$$,
    '42501', NULL, 'Référence croisée refusée : consentement A → personne de B');
SELECT throws_ok(
    $$INSERT INTO public.campaigns (church_id, title, start_date)
      VALUES ('c0000000-0000-4000-8000-00000000000b', 'Intrusion', now())$$,
    '42501', NULL, 'A ne peut pas créer de campagne dans B');
SELECT throws_ok(
    $$INSERT INTO public.campaign_reports (church_id, campaign_id, submitted_by, summary)
      VALUES ('c0000000-0000-4000-8000-00000000000a', 'd0000000-0000-4000-8000-00000000000b', 'a0000000-0000-4000-8000-0000000000a2', 'x')$$,
    '42501', NULL, 'Référence croisée refusée : rapport A → campagne de B');
SELECT throws_ok(
    $$INSERT INTO public.church_members (church_id, user_id, role, status)
      VALUES ('c0000000-0000-4000-8000-00000000000b', 'a0000000-0000-4000-8000-0000000000a2', 'member', 'active')$$,
    '42501', NULL, 'Auto-adhésion ACTIVE à une autre église refusée');
SELECT throws_ok(
    $$INSERT INTO public.church_members (church_id, user_id, role, status)
      VALUES ('c0000000-0000-4000-8000-00000000000b', 'a0000000-0000-4000-8000-0000000000a2', 'admin', 'pending')$$,
    '42501', NULL, 'Auto-attribution d''un rôle administrateur refusée');
SELECT throws_ok(
    $$INSERT INTO public.audit_logs (church_id, user_id, action, entity_type)
      VALUES ('c0000000-0000-4000-8000-00000000000b', 'a0000000-0000-4000-8000-0000000000a2', 'fake', 'x')$$,
    '42501', NULL, 'Journal d''audit d''une autre église non falsifiable');
SELECT lives_ok(
    $$UPDATE public.evangelized_people SET first_name = 'Piraté' WHERE id = 'e0000000-0000-4000-8000-0000000000b1'$$,
    'UPDATE vers B exécuté sans erreur (0 ligne affectée, vérifié plus bas)');
SELECT lives_ok(
    $$DELETE FROM public.campaigns WHERE id = 'd0000000-0000-4000-8000-00000000000b'$$,
    'DELETE vers B exécuté sans erreur (0 ligne affectée, vérifié plus bas)');
SELECT lives_ok(
    $$UPDATE public.church_members SET role = 'admin'
      WHERE user_id = 'a0000000-0000-4000-8000-0000000000a2'$$,
    'Tentative d''auto-promotion sans effet (vérifiée plus bas)');
SELECT throws_ok(
    $$SELECT public.get_campaign_stats('d0000000-0000-4000-8000-00000000000b')$$,
    'P0002', NULL, 'RPC stats : une campagne de B est introuvable pour A');
SELECT throws_ok(
    $$SELECT public.get_dashboard_stats('c0000000-0000-4000-8000-00000000000b')$$,
    '42501', NULL, 'RPC dashboard : refus pour une église dont on n''est pas membre');
SELECT throws_ok(
    $$SELECT public.anonymize_person('e0000000-0000-4000-8000-0000000000b1')$$,
    '42501', NULL, 'RPC anonymisation : refus sur une fiche de B');
SELECT throws_ok(
    $$SELECT public.revoke_person_consent('e0000000-0000-4000-8000-0000000000b1', 'test')$$,
    '42501', NULL, 'RPC retrait de consentement : refus sur une fiche de B');
SELECT is(
    (SELECT public.get_dashboard_stats('c0000000-0000-4000-8000-00000000000a') ->> 'scope'),
    'personal', 'Dashboard d''un membre : périmètre personnel (statistiques filtrées)');

-- ====================================================================
-- C. CONSENTEMENT : retrait → suivis annulés, relance bloquée
-- ====================================================================
SELECT is(
    (SELECT (public.revoke_person_consent('e0000000-0000-4000-8000-0000000000a1', 'Ne souhaite plus être contactée') ->> 'cancelled_follow_ups')::int),
    1, 'Le retrait du consentement annule immédiatement le suivi en attente');
SELECT is((SELECT status::text FROM public.follow_ups WHERE id = 'f1000000-0000-4000-8000-0000000000a1'),
    'cancelled', 'Le suivi est au statut cancelled');
SELECT is((SELECT follow_up_status::text FROM public.evangelized_people WHERE id = 'e0000000-0000-4000-8000-0000000000a1'),
    'stopped_by_person', 'La fiche passe en « suivi arrêté à la demande de la personne »');
SELECT ok((SELECT revoked_at IS NOT NULL FROM public.contact_consents WHERE person_id = 'e0000000-0000-4000-8000-0000000000a1' ORDER BY created_at LIMIT 1),
    'Le retrait est horodaté');
SELECT throws_ok(
    $$INSERT INTO public.follow_ups (church_id, person_id, assigned_to, scheduled_date, action_type)
      VALUES ('c0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-0000000000a1', 'a0000000-0000-4000-8000-0000000000a2', now() + interval '1 day', 'call')$$,
    'P0001', NULL, 'Refus d''une relance après retrait (création de suivi)');
SELECT throws_ok(
    $$UPDATE public.follow_ups SET status = 'pending' WHERE id = 'f1000000-0000-4000-8000-0000000000a1'$$,
    'P0001', NULL, 'Refus de réactiver un suivi annulé après retrait');
SELECT throws_ok(
    $$UPDATE public.contact_consents SET consent_given = true, revoked_at = NULL
      WHERE person_id = 'e0000000-0000-4000-8000-0000000000a1'$$,
    'P0001', NULL, 'Un consentement retiré ne peut pas être réactivé par UPDATE');
SELECT throws_ok(
    $$UPDATE public.evangelized_people SET follow_up_status = 'planned' WHERE id = 'e0000000-0000-4000-8000-0000000000a1'$$,
    'P0001', NULL, 'Statut « planifié » refusé sans consentement actif');
SELECT lives_ok(
    $$SELECT public.grant_person_consent('e0000000-0000-4000-8000-0000000000a1', ARRAY['call'])$$,
    'Nouveau consentement explicite enregistré (nouvelle ligne horodatée)');
SELECT throws_ok(
    $$INSERT INTO public.follow_ups (church_id, person_id, assigned_to, scheduled_date, action_type)
      VALUES ('c0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-0000000000a1', 'a0000000-0000-4000-8000-0000000000a2', now() + interval '1 day', 'visit')$$,
    'P0001', NULL, 'Canal non autorisé (visite) refusé');
SELECT lives_ok(
    $$INSERT INTO public.follow_ups (church_id, person_id, assigned_to, scheduled_date, action_type)
      VALUES ('c0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-0000000000a1', 'a0000000-0000-4000-8000-0000000000a2', now() + interval '1 day', 'call')$$,
    'Canal autorisé (appel) accepté après nouveau consentement');
SELECT is((SELECT count(*)::int FROM public.follow_up_events WHERE person_id = 'e0000000-0000-4000-8000-0000000000a1' AND event_type = 'consent_revoked'),
    1, 'Le retrait est historisé dans follow_up_events');

-- ====================================================================
-- D. ADMINISTRATEUR DE L'ÉGLISE A
-- ====================================================================
RESET ROLE;
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-0000000000a1', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;

SELECT is((SELECT count(*)::int FROM public.evangelized_people WHERE church_id = 'c0000000-0000-4000-8000-00000000000a'), 2, 'L''admin A lit toutes les fiches de A');
SELECT is((SELECT count(*)::int FROM public.evangelized_people WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'L''admin A ne lit aucune fiche de B');
SELECT ok((SELECT count(*) FROM public.audit_logs WHERE church_id = 'c0000000-0000-4000-8000-00000000000a') > 0, 'L''admin A lit le journal d''audit de A');
SELECT is((SELECT count(*)::int FROM public.audit_logs WHERE church_id = 'c0000000-0000-4000-8000-00000000000b'), 0, 'L''admin A ne lit pas le journal d''audit de B');
SELECT throws_ok(
    $$UPDATE public.church_members SET role = 'super_admin'
      WHERE user_id = 'a0000000-0000-4000-8000-0000000000a1' AND church_id = 'c0000000-0000-4000-8000-00000000000a'$$,
    '42501', NULL, 'L''admin ne peut pas modifier son propre rôle');
SELECT throws_ok(
    $$UPDATE public.churches SET plan = 'premium' WHERE id = 'c0000000-0000-4000-8000-00000000000a'$$,
    '42501', NULL, 'L''admin ne peut pas changer la formule (plan) de son église');
SELECT throws_ok(
    $$UPDATE public.evangelism_groups SET church_id = 'c0000000-0000-4000-8000-00000000000b'
      WHERE id = '90000000-0000-4000-8000-00000000000a'$$,
    '42501', NULL, 'church_id immuable : impossible de déplacer un groupe vers B');
SELECT throws_ok(
    $$INSERT INTO public.group_members (group_id, church_id, user_id)
      VALUES ('90000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-0000000000b2')$$,
    '42501', NULL, 'Refus d''un membre d''une autre église dans un groupe');
SELECT lives_ok(
    $$INSERT INTO public.group_members (group_id, church_id, user_id)
      VALUES ('90000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-0000000000a3')$$,
    'Affectation d''un membre valide au groupe');
SELECT throws_ok(
    $$INSERT INTO public.follow_ups (church_id, person_id, assigned_to, scheduled_date, action_type)
      VALUES ('c0000000-0000-4000-8000-00000000000a', 'e0000000-0000-4000-8000-0000000000a2', 'a0000000-0000-4000-8000-0000000000a1', now() + interval '1 day', 'call')$$,
    'P0001', NULL, 'Aucun suivi possible sans consentement (même pour un admin)');
SELECT throws_ok(
    $$UPDATE public.evangelism_groups SET leader_id = 'b0000000-0000-4000-8000-0000000000b1'
      WHERE id = '90000000-0000-4000-8000-00000000000a'$$,
    '42501', NULL, 'Un responsable de groupe doit être membre de la même église');

-- ====================================================================
-- E. UTILISATEUR SANS ÉGLISE
-- ====================================================================
RESET ROLE;
DO $$ BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-0000000000f1', true);
    PERFORM set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
END $$;
SET LOCAL ROLE authenticated;

SELECT is((SELECT count(*)::int FROM public.evangelized_people), 0, 'Un compte sans église ne lit aucune fiche (règle métier n°1)');
SELECT is((SELECT count(*)::int FROM public.churches WHERE id IN ('c0000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-00000000000b')), 0, 'Un compte sans église ne lit aucune église de test');

-- ====================================================================
-- F. VÉRIFICATIONS FINALES (propriétaire) : B est intact
-- ====================================================================
RESET ROLE;
SELECT is((SELECT first_name::text FROM public.evangelized_people WHERE id = 'e0000000-0000-4000-8000-0000000000b1'), 'Personne B1', 'La fiche de B n''a pas été modifiée par A');
SELECT is((SELECT count(*)::int FROM public.campaigns WHERE id = 'd0000000-0000-4000-8000-00000000000b'), 1, 'La campagne de B n''a pas été supprimée par A');
SELECT is((SELECT role::text FROM public.church_members WHERE user_id = 'a0000000-0000-4000-8000-0000000000a2' AND church_id = 'c0000000-0000-4000-8000-00000000000a'), 'member', 'Le membre A n''a pas pu s''auto-promouvoir');
SELECT is((SELECT status::text FROM public.follow_ups WHERE id = 'f1000000-0000-4000-8000-0000000000b1'), 'pending', 'Le suivi de B est intact');

SELECT * FROM finish();
ROLLBACK;
