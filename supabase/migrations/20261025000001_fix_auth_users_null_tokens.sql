-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 012
-- Réparation des colonnes token NULL dans auth.users (GoTrue scan)
-- et garantie de l'identité du compte super_admin lebest2london@gmail.com
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$
DECLARE
    super_admin_uuid UUID;
BEGIN
    -- 1. GoTrue (Go) scanne ces colonnes dans des `string` non-nullables :
    --    toute valeur NULL provoque "Database error querying schema" / "Database error finding user".
    UPDATE auth.users
    SET confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change = COALESCE(email_change, ''),
        phone_change = COALESCE(phone_change, ''),
        phone_change_token = COALESCE(phone_change_token, ''),
        email_change_token_current = COALESCE(email_change_token_current, ''),
        reauthentication_token = COALESCE(reauthentication_token, '')
    WHERE confirmation_token IS NULL
       OR recovery_token IS NULL
       OR email_change_token_new IS NULL
       OR email_change IS NULL
       OR phone_change IS NULL
       OR phone_change_token IS NULL
       OR email_change_token_current IS NULL
       OR reauthentication_token IS NULL;

    -- 2. Assure que le compte super_admin possède un mot de passe hashé valide et une identité email
    UPDATE auth.users
    SET encrypted_password = CASE
            WHEN encrypted_password IS NULL OR encrypted_password = ''
            THEN crypt('Lebest2026@', gen_salt('bf'))
            ELSE encrypted_password
        END,
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        raw_app_meta_data = '{"provider":"email","providers":["email"],"role":"super_admin"}'::jsonb,
        updated_at = now()
    WHERE email = 'lebest2london@gmail.com'
    RETURNING id INTO super_admin_uuid;

    IF super_admin_uuid IS NOT NULL THEN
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
    END IF;
END $$;
