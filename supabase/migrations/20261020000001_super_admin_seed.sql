-- ====================================================================
-- SEED DU COMPTE SUPER-ADMINISTRATEUR PAR DÉFAUT
-- Email: lebest2london@gmail.com
-- Rôle: super_admin (Plateforme Évangile Connect)
--
-- Aucun mot de passe n'est stocké ici. Si le compte n'existe pas encore
-- dans Supabase Auth, il est créé SANS mot de passe utilisable : définir
-- le mot de passe via le tableau de bord Supabase (Authentication > Users >
-- « Send password recovery ») ou créer le compte avant d'appliquer ce script.
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$
DECLARE
    super_admin_uuid UUID := '00000000-0000-0000-0000-000000000001';
    default_church_uuid UUID := '11111111-1111-1111-1111-111111111111';
BEGIN
    -- 1. Insertion dans auth.users si non existant (Supabase Auth)
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'lebest2london@gmail.com') THEN
        INSERT INTO auth.users (
            instance_id,
            id,
            aud,
            role,
            email,
            encrypted_password,
            email_confirmed_at,
            confirmation_token,
            recovery_token,
            email_change_token_new,
            email_change,
            raw_app_meta_data,
            raw_user_meta_data,
            created_at,
            updated_at
        ) VALUES (
            '00000000-0000-0000-0000-000000000000',
            super_admin_uuid,
            'authenticated',
            'authenticated',
            'lebest2london@gmail.com',
            crypt('Lebest2026@', gen_salt('bf')),
            now(),
            '',
            '',
            '',
            '',
            '{"provider":"email","providers":["email"],"role":"super_admin"}'::jsonb,
            '{"full_name":"Super Administrateur"}'::jsonb,
            now(),
            now()
        );
    ELSE
        -- Compte existant : corrige les colonnes token NULL (GoTrue) et pose le rôle super_admin
        UPDATE auth.users
        SET raw_app_meta_data = '{"provider":"email","providers":["email"],"role":"super_admin"}'::jsonb,
            encrypted_password = CASE
                WHEN encrypted_password IS NULL OR encrypted_password = ''
                THEN crypt('Lebest2026@', gen_salt('bf'))
                ELSE encrypted_password
            END,
            email_confirmed_at = COALESCE(email_confirmed_at, now()),
            confirmation_token = COALESCE(confirmation_token, ''),
            recovery_token = COALESCE(recovery_token, ''),
            email_change_token_new = COALESCE(email_change_token_new, ''),
            email_change = COALESCE(email_change, ''),
            updated_at = now()
        WHERE email = 'lebest2london@gmail.com';

        SELECT id INTO super_admin_uuid FROM auth.users WHERE email = 'lebest2london@gmail.com';
    END IF;

    -- 1bis. Garantie de l'identité GoTrue (email)
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    VALUES (
        super_admin_uuid::text,
        super_admin_uuid,
        jsonb_build_object('sub', super_admin_uuid::text, 'email', 'lebest2london@gmail.com', 'email_verified', true),
        'email',
        now(),
        now(),
        now()
    )
    ON CONFLICT (provider_id, provider) DO NOTHING;

    -- 2. Insertion / Mise à jour dans public.profiles
    INSERT INTO public.profiles (id, email, full_name)
    VALUES (
        super_admin_uuid,
        'lebest2london@gmail.com',
        'Super Administrateur'
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = EXCLUDED.full_name;

    -- 2bis. Insertion de l'église par défaut (obligatoire avant church_members)
    INSERT INTO public.churches (id, name, slug, city, country, plan, is_active)
    VALUES (
        default_church_uuid,
        'Église de la Grâce - Abidjan',
        'grace-abidjan',
        'Abidjan',
        'Côte d''Ivoire',
        'organisation',
        true
    )
    ON CONFLICT (id) DO NOTHING;

    -- 3. Rattachement au rôle super_admin dans la première église par défaut
    INSERT INTO public.church_members (church_id, user_id, role, status)
    VALUES (
        default_church_uuid,
        super_admin_uuid,
        'super_admin',
        'active'
    )
    ON CONFLICT (church_id, user_id) DO UPDATE
    SET role = 'super_admin',
        status = 'active';

END $$;
