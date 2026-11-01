-- ====================================================================
-- ÉVANGILE CONNECT — DONNÉES DE DÉMONSTRATION (LOCAL / DÉVELOPPEMENT)
-- Deux églises isolées pour vérifier l'étanchéité multi-tenant.
--
-- ⚠ NE JAMAIS EXÉCUTER EN PRODUCTION. Les comptes ci-dessous sont des
--   comptes de démonstration locaux (mot de passe commun : EvangileDemo2026!).
--
-- Exécuté automatiquement par `supabase db reset` APRÈS les migrations.
-- Idempotent (ON CONFLICT DO NOTHING).
--
--   Église A : 11111111-1111-1111-1111-111111111111 (Église de la Grâce)
--     admin.grace@evangileconnect.app   (admin)
--     membre.grace@evangileconnect.app  (member)
--     leader.grace@evangileconnect.app  (group_leader)
--   Église B : 22222222-2222-2222-2222-222222222222 (Assemblée de la Paix)
--     admin.paix@evangileconnect.app    (admin)
--     membre.paix@evangileconnect.app   (member)
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- --------------------------------------------------------------------
-- 1. COMPTES AUTH (le trigger on_auth_user_created crée les profils)
-- --------------------------------------------------------------------
INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
SELECT
    '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
    crypt('EvangileDemo2026!', gen_salt('bf')), now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', u.full_name), now(), now()
FROM (VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'admin.grace@evangileconnect.app',  'Pasteur Samuel Kouassi'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'membre.grace@evangileconnect.app', 'Frère Emmanuel Koffi'),
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid, 'leader.grace@evangileconnect.app', 'Sœur Grâce N''Guessan'),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'admin.paix@evangileconnect.app',   'Pasteur Paul Yao'),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid, 'membre.paix@evangileconnect.app',  'Sœur Marie Bamba')
) AS u(id, email, full_name)
WHERE NOT EXISTS (SELECT 1 FROM auth.users au WHERE au.id = u.id OR au.email = u.email);

INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
SELECT u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
FROM auth.users u
WHERE u.id IN ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
               'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
               'dddddddd-dddd-dddd-dddd-dddddddddddd')
ON CONFLICT (provider_id, provider) DO NOTHING;

-- Profils (garantis même si le trigger n'est pas présent)
INSERT INTO public.profiles (id, email, full_name, phone)
VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin.grace@evangileconnect.app', 'Pasteur Samuel Kouassi', '+22507000001'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'membre.grace@evangileconnect.app', 'Frère Emmanuel Koffi', '+22507000002'),
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'leader.grace@evangileconnect.app', 'Sœur Grâce N''Guessan', '+22507000003'),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'admin.paix@evangileconnect.app', 'Pasteur Paul Yao', '+22505000001'),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'membre.paix@evangileconnect.app', 'Sœur Marie Bamba', '+22505000002')
ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone;

-- --------------------------------------------------------------------
-- 2. ÉGLISES (déjà créées par les migrations SaaS ; complétées ici)
-- --------------------------------------------------------------------
INSERT INTO public.churches (id, name, slug, city, country, plan, is_active)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'Église de la Grâce - Abidjan', 'grace-abidjan', 'Abidjan', 'Côte d''Ivoire', 'premium', true),
    ('22222222-2222-2222-2222-222222222222', 'Assemblée de la Paix - Cocody', 'paix-cocody', 'Cocody', 'Côte d''Ivoire', 'decouverte', true)
ON CONFLICT (id) DO NOTHING;

UPDATE public.churches SET created_by = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
WHERE id = '11111111-1111-1111-1111-111111111111' AND created_by IS NULL;
UPDATE public.churches SET created_by = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
WHERE id = '22222222-2222-2222-2222-222222222222' AND created_by IS NULL;

-- --------------------------------------------------------------------
-- 3. MEMBRES
-- --------------------------------------------------------------------
INSERT INTO public.church_members (church_id, user_id, role, status)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin', 'active'),
    ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'member', 'active'),
    ('11111111-1111-1111-1111-111111111111', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'group_leader', 'active'),
    ('22222222-2222-2222-2222-222222222222', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'admin', 'active'),
    ('22222222-2222-2222-2222-222222222222', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'member', 'active')
ON CONFLICT (church_id, user_id) DO NOTHING;

-- --------------------------------------------------------------------
-- 4. CATÉGORIES D'ACTIVITÉS
-- --------------------------------------------------------------------
INSERT INTO public.activity_categories (church_id, code, label, sort_order)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'evangelisation_rue', 'Évangélisation de rue', 1),
    ('11111111-1111-1111-1111-111111111111', 'visite_proximite', 'Visites de proximité', 2),
    ('11111111-1111-1111-1111-111111111111', 'distribution_traites', 'Distribution de traités', 3),
    ('22222222-2222-2222-2222-222222222222', 'evangelisation_rue', 'Évangélisation de rue', 1),
    ('22222222-2222-2222-2222-222222222222', 'priere_quartier', 'Marche de prière', 2)
ON CONFLICT (church_id, code) DO NOTHING;

-- --------------------------------------------------------------------
-- 5. GROUPES & MEMBRES DE GROUPE
-- --------------------------------------------------------------------
INSERT INTO public.evangelism_groups (id, church_id, name, description, leader_id, target_area, objectives, is_active)
VALUES
    ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'Équipe Espérance - Plateau',
     'Évangélisation hebdomadaire dans le quartier des affaires', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
     'Le Plateau', 'Une sortie par semaine, accueil bienveillant', true),
    ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', 'Équipe Moisson - Angré',
     'Visites de proximité et partage', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Cocody Angré', NULL, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.group_members (group_id, church_id, user_id, role_in_group)
VALUES
    ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'leader'),
    ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'participant'),
    ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'leader'),
    ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'participant')
ON CONFLICT (group_id, user_id) DO NOTHING;

-- --------------------------------------------------------------------
-- 6. CAMPAGNES, GROUPES PARTICIPANTS, PARTICIPANTS & PRÉSENCES
-- --------------------------------------------------------------------
INSERT INTO public.campaigns (id, church_id, title, description, activity_type, start_date, end_date, location,
                              leader_id, status, target_goals, resources_needed)
VALUES
    ('55555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 'Campagne Lumière 2026',
     'Sortie d''évangélisation en plein air', 'evangelisation_rue', now() - interval '1 day', now() + interval '2 days',
     'Gare Centrale', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'in_progress', '{"encounters": 30}',
     'Traités, bouteilles d''eau, gilets'),
    ('55555555-5555-5555-5555-555555555556', '11111111-1111-1111-1111-111111111111', 'Sortie Marché d''Adjamé',
     'Sortie mensuelle', 'evangelisation_rue', now() - interval '30 days', now() - interval '30 days' + interval '4 hours',
     'Marché d''Adjamé', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'completed', '{"encounters": 20}', NULL),
    ('66666666-6666-6666-6666-666666666666', '22222222-2222-2222-2222-222222222222', 'Mission Paix & Réconciliation',
     'Sortie de distribution de traités', 'evangelisation_rue', now() + interval '5 days', now() + interval '6 days',
     'Carrefour Angré', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'scheduled', '{"encounters": 15}', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.campaign_groups (church_id, campaign_id, group_id)
VALUES
    ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555', '33333333-3333-3333-3333-333333333333'),
    ('22222222-2222-2222-2222-222222222222', '66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444')
ON CONFLICT (campaign_id, group_id) DO NOTHING;

INSERT INTO public.campaign_participants (campaign_id, church_id, user_id, attended)
VALUES
    ('55555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', false),
    ('55555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', false),
    ('66666666-6666-6666-6666-666666666666', '22222222-2222-2222-2222-222222222222', 'dddddddd-dddd-dddd-dddd-dddddddddddd', false)
ON CONFLICT (campaign_id, user_id) DO NOTHING;

INSERT INTO public.attendance_records (church_id, campaign_id, user_id, status, recorded_by)
VALUES
    ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555556', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'present', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
    ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555556', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'present', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
ON CONFLICT (campaign_id, user_id) DO NOTHING;

-- --------------------------------------------------------------------
-- 7. PERSONNES RENCONTRÉES & CONSENTEMENTS
-- --------------------------------------------------------------------
INSERT INTO public.evangelized_people (id, church_id, first_name, last_name, phone, general_area, campaign_id, group_id,
                                       recorded_by, assigned_to, follow_up_status, encounter_context, notes)
VALUES
    -- Église A : consentement actif (appel + WhatsApp)
    ('77777777-7777-7777-7777-777777777777', '11111111-1111-1111-1111-111111111111', 'Jean-Marc', 'K.', '+22501020304',
     'Plateau', '55555555-5555-5555-5555-555555555555', '33333333-3333-3333-3333-333333333333',
     'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'accepted',
     'Échange à la sortie de la gare', 'Souhaite un appel de prière'),
    -- Église A : simple rencontre, aucun consentement au suivi
    ('77777777-7777-7777-7777-777777777778', '11111111-1111-1111-1111-111111111111', NULL, NULL, NULL,
     'Adjamé', '55555555-5555-5555-5555-555555555556', NULL,
     'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', NULL, 'none', 'Discussion brève', NULL),
    -- Église A : consentement donné puis retiré (le suivi est annulé automatiquement)
    ('77777777-7777-7777-7777-777777777779', '11111111-1111-1111-1111-111111111111', 'Fatou', NULL, '+22501112233',
     'Treichville', '55555555-5555-5555-5555-555555555556', '33333333-3333-3333-3333-333333333333',
     'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'accepted', 'Rencontre au marché', NULL),
    -- Église B : consentement actif (visite)
    ('88888888-8888-8888-8888-888888888888', '22222222-2222-2222-2222-222222222222', 'Koffi', NULL, '+22505998877',
     'Angré', '66666666-6666-6666-6666-666666666666', '44444444-4444-4444-4444-444444444444',
     'dddddddd-dddd-dddd-dddd-dddddddddddd', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'accepted', 'Porte-à-porte', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.contact_consents (id, church_id, person_id, consent_given, channels_authorized, consented_at, recorded_by, collection_method)
VALUES
    ('99999999-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', '77777777-7777-7777-7777-777777777777',
     true, ARRAY['call', 'whatsapp'], now() - interval '1 day', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'oral'),
    ('99999999-0000-4000-8000-000000000002', '11111111-1111-1111-1111-111111111111', '77777777-7777-7777-7777-777777777779',
     true, ARRAY['call'], now() - interval '30 days', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'oral'),
    ('99999999-0000-4000-8000-000000000003', '22222222-2222-2222-2222-222222222222', '88888888-8888-8888-8888-888888888888',
     true, ARRAY['visit', 'call'], now() - interval '2 days', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'written')
ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------------------------------
-- 8. SUIVIS (créés uniquement avec consentement actif)
-- --------------------------------------------------------------------
INSERT INTO public.follow_ups (id, church_id, person_id, assigned_to, scheduled_date, action_type, status, result_notes)
VALUES
    ('a5a5a5a5-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', '77777777-7777-7777-7777-777777777777',
     'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', now() + interval '2 days', 'call', 'pending', NULL),
    ('a5a5a5a5-0000-4000-8000-000000000002', '11111111-1111-1111-1111-111111111111', '77777777-7777-7777-7777-777777777779',
     'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', now() + interval '1 day', 'call', 'pending', NULL),
    ('a5a5a5a5-0000-4000-8000-000000000003', '22222222-2222-2222-2222-222222222222', '88888888-8888-8888-8888-888888888888',
     'dddddddd-dddd-dddd-dddd-dddddddddddd', now() + interval '3 days', 'visit', 'pending', NULL)
ON CONFLICT (id) DO NOTHING;

-- Retrait du consentement de « Fatou » : le trigger annule son suivi en attente
UPDATE public.contact_consents
SET consent_given = false, revocation_reason = 'Ne souhaite plus être contactée'
WHERE id = '99999999-0000-4000-8000-000000000002' AND consent_given = true;

-- --------------------------------------------------------------------
-- 9. COMPTES RENDUS
-- --------------------------------------------------------------------
INSERT INTO public.campaign_reports (id, church_id, campaign_id, group_id, submitted_by, participants_count,
                                     encounters_count, summary, challenges, needs_for_next, status)
VALUES
    ('abababab-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555556',
     '33333333-3333-3333-3333-333333333333', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 2, 12,
     'Bon accueil au marché, échanges paisibles.', 'Chaleur importante', 'Prévoir plus d''eau', 'submitted'),
    ('abababab-0000-4000-8000-000000000002', '22222222-2222-2222-2222-222222222222', '66666666-6666-6666-6666-666666666666',
     '44444444-4444-4444-4444-444444444444', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 0, 0,
     'Préparation de la mission.', NULL, NULL, 'draft')
ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------------------------------
-- 10. BIBLE : versets partagés (Louis Segond 1910 — domaine public), collections
-- --------------------------------------------------------------------
INSERT INTO public.shared_verses (church_id, user_id, book, chapter, verse, verse_text, theme, translation)
SELECT v.* FROM (VALUES
    ('11111111-1111-1111-1111-111111111111'::uuid, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'Jean', 3, 16,
     'Car Dieu a tant aimé le monde qu''il a donné son Fils unique, afin que quiconque croit en lui ne périsse point, mais qu''il ait la vie éternelle.',
     'Amour', 'LSG1910'),
    ('22222222-2222-2222-2222-222222222222'::uuid, 'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid, 'Psaumes', 23, 1,
     'L''Éternel est mon berger: je ne manquerai de rien.', 'Paix', 'LSG1910')
) AS v(church_id, user_id, book, chapter, verse, verse_text, theme, translation)
WHERE NOT EXISTS (
    SELECT 1 FROM public.shared_verses s
    WHERE s.church_id = v.church_id AND s.book = v.book AND s.chapter = v.chapter AND s.verse = v.verse
);

INSERT INTO public.verse_collections (id, church_id, owner_id, title, category, visibility)
VALUES
    ('c0c0c0c0-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
     'Espérance', 'Espérance', 'church'),
    ('c0c0c0c0-0000-4000-8000-000000000002', '22222222-2222-2222-2222-222222222222', 'dddddddd-dddd-dddd-dddd-dddddddddddd',
     'Mes versets de paix', 'Paix', 'private')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.verse_collection_items (church_id, collection_id, book, chapter, verse_start, verse_text, position)
SELECT v.* FROM (VALUES
    ('11111111-1111-1111-1111-111111111111'::uuid, 'c0c0c0c0-0000-4000-8000-000000000001'::uuid, 'Romains', 15, 13,
     'Que le Dieu de l''espérance vous remplisse de toute joie et de toute paix dans la foi, pour que vous abondiez en espérance, par la puissance du Saint-Esprit!', 1),
    ('22222222-2222-2222-2222-222222222222'::uuid, 'c0c0c0c0-0000-4000-8000-000000000002'::uuid, 'Jean', 14, 27,
     'Je vous laisse la paix, je vous donne ma paix. Je ne vous donne pas comme le monde donne. Que votre coeur ne se trouble point, et ne s''alarme point.', 1)
) AS v(church_id, collection_id, book, chapter, verse_start, verse_text, position)
WHERE NOT EXISTS (
    SELECT 1 FROM public.verse_collection_items i
    WHERE i.collection_id = v.collection_id AND i.book = v.book AND i.chapter = v.chapter AND i.verse_start = v.verse_start
);

-- --------------------------------------------------------------------
-- 11. ANNONCES (génèrent les notifications côté serveur)
-- --------------------------------------------------------------------
INSERT INTO public.announcements (id, church_id, title, body, audience, created_by)
VALUES
    ('a0a0a0a0-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'Réunion de préparation',
     'Réunion de préparation de la Campagne Lumière samedi à 9h.', 'church', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
    ('a0a0a0a0-0000-4000-8000-000000000002', '22222222-2222-2222-2222-222222222222', 'Temps de prière',
     'Temps de prière pour la mission mercredi soir.', 'church', 'cccccccc-cccc-cccc-cccc-cccccccccccc')
ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------------------------------
-- 12. PRÉFÉRENCES DE NOTIFICATION
-- --------------------------------------------------------------------
INSERT INTO public.notification_preferences (church_id, user_id, push_enabled, announcements)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true, true),
    ('22222222-2222-2222-2222-222222222222', 'dddddddd-dddd-dddd-dddd-dddddddddddd', false, true)
ON CONFLICT (user_id, church_id) DO NOTHING;
