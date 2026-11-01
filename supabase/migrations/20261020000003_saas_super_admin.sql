-- ====================================================================
-- ÉVANGILE CONNECT — MODULE SAAS SUPER-ADMINISTRATEUR
-- Migration : 20261020000003_saas_super_admin.sql
-- Description : Architecture multi-tenant SaaS, gestion des abonnements,
--               plans tarifaires (XOF/EUR), paiements Mobile Money & CB,
--               journalisation d'audit immuable, alertes système et tickets support.
-- ====================================================================

-- Extension UUID & pgcrypto si non encore chargées
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ====================================================================
-- 1. TABLE PUBLIC.SAAS_SUPER_ADMINS & FONCTION IS_SUPER_ADMIN
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.saas_super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'super_admin' CHECK (
        role IN ('super_admin', 'platform_admin', 'platform_moderator', 'billing_manager', 'support_agent', 'auditor')
    ),
    is_active BOOLEAN NOT NULL DEFAULT true,
    permissions JSONB NOT NULL DEFAULT '["all"]'::jsonb,
    last_login_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_saas_super_admins_user_id ON public.saas_super_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_saas_super_admins_active ON public.saas_super_admins(is_active);

-- Fonction de vérification de statut Super-Admin
-- SECURITY DEFINER pour contourner l'accès direct aux tables internes
CREATE OR REPLACE FUNCTION public.is_super_admin(user_uuid UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF user_uuid IS NULL THEN
        RETURN FALSE;
    END IF;

    RETURN EXISTS (
        SELECT 1 
        FROM public.saas_super_admins 
        WHERE user_id = user_uuid 
          AND is_active = true
    );
END;
$$;

COMMENT ON FUNCTION public.is_super_admin(UUID) IS 'Vérifie si l''utilisateur possède des privilèges Super-Administrateur SaaS actifs.';

-- ====================================================================
-- 2. TABLE PUBLIC.SAAS_PLANS (FORMULES DU CAHIER DES CHARGES)
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.saas_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    tagline VARCHAR(255),
    description TEXT,
    price_xof NUMERIC(12, 2) NOT NULL DEFAULT 0,
    price_eur NUMERIC(10, 2) NOT NULL DEFAULT 0,
    billing_interval VARCHAR(20) NOT NULL DEFAULT 'monthly' CHECK (
        billing_interval IN ('month', 'monthly', 'year', 'yearly', 'custom')
    ),
    -- Quotas opérationnels (-1 = illimité)
    max_members INTEGER NOT NULL DEFAULT 50,
    max_groups INTEGER NOT NULL DEFAULT 3,
    max_storage_mb INTEGER NOT NULL DEFAULT 500,
    max_live_stream_hours_per_month INTEGER NOT NULL DEFAULT 0,
    -- Fonctionnalités activées en JSON
    features JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_public BOOLEAN NOT NULL DEFAULT true,
    is_popular BOOLEAN NOT NULL DEFAULT false,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_saas_plans_code ON public.saas_plans(code);
CREATE INDEX IF NOT EXISTS idx_saas_plans_active ON public.saas_plans(is_active);

-- Mise à jour de la contrainte CHECK sur public.churches.plan pour supporter les formules
DO $$
BEGIN
    ALTER TABLE public.churches DROP CONSTRAINT IF EXISTS churches_plan_check;
    ALTER TABLE public.churches ADD CONSTRAINT churches_plan_check 
        CHECK (plan IN ('decouverte', 'essentielle', 'premium', 'media', 'reseau', 'sur_mesure', 'custom', 'eglise', 'organisation'));
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END $$;

-- ====================================================================
-- 3. TABLE PUBLIC.SAAS_SUBSCRIPTIONS (ABONNEMENTS D'ÉGLISES)
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.saas_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES public.saas_plans(id) ON DELETE RESTRICT,
    status VARCHAR(50) NOT NULL DEFAULT 'trialing' CHECK (
        status IN ('trialing', 'active', 'past_due', 'canceled', 'expired', 'paused')
    ),
    billing_interval VARCHAR(20) NOT NULL DEFAULT 'monthly' CHECK (
        billing_interval IN ('month', 'monthly', 'year', 'yearly', 'custom')
    ),
    current_period_start TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    current_period_end TIMESTAMPTZ NOT NULL,
    trial_ends_at TIMESTAMPTZ,
    cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
    canceled_at TIMESTAMPTZ,
    auto_renew BOOLEAN NOT NULL DEFAULT true,
    custom_quotas JSONB DEFAULT '{}'::jsonb,
    metadata JSONB DEFAULT '{}'::jsonb,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_saas_subs_church ON public.saas_subscriptions(church_id);
CREATE INDEX IF NOT EXISTS idx_saas_subs_plan ON public.saas_subscriptions(plan_id);
CREATE INDEX IF NOT EXISTS idx_saas_subs_status ON public.saas_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_saas_subs_period_end ON public.saas_subscriptions(current_period_end);

-- Trigger pour synchroniser automatiquement la colonne churches.plan avec l'abonnement
CREATE OR REPLACE FUNCTION public.sync_church_plan_from_subscription()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_plan_code VARCHAR(50);
BEGIN
    IF NEW.status IN ('active', 'trialing') THEN
        SELECT code INTO v_plan_code FROM public.saas_plans WHERE id = NEW.plan_id;
        IF v_plan_code IS NOT NULL THEN
            UPDATE public.churches
            SET plan = v_plan_code,
                updated_at = timezone('utc'::text, now())
            WHERE id = NEW.church_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_church_plan ON public.saas_subscriptions;
CREATE TRIGGER trg_sync_church_plan
    AFTER INSERT OR UPDATE OF plan_id, status ON public.saas_subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_church_plan_from_subscription();

-- ====================================================================
-- 4. TABLE PUBLIC.SAAS_TRANSACTIONS (PAIEMENTS & MOBILE MONEY CI)
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.saas_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference VARCHAR(100) NOT NULL UNIQUE,
    subscription_id UUID REFERENCES public.saas_subscriptions(id) ON DELETE SET NULL,
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'XOF' CHECK (currency IN ('XOF', 'EUR', 'USD')),
    payment_method VARCHAR(50) NOT NULL CHECK (
        payment_method IN ('wave', 'orange_money', 'mtn_momo', 'moov_money', 'credit_card', 'card', 'bank_transfer', 'cash', 'other')
    ),
    provider VARCHAR(50) NOT NULL DEFAULT 'cinetpay' CHECK (
        provider IN ('cinetpay', 'paystack', 'stripe', 'wave_business', 'manual')
    ),
    provider_tx_id VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'processing', 'successful', 'completed', 'failed', 'refunded', 'cancelled')
    ),
    customer_name VARCHAR(255),
    customer_phone VARCHAR(50),
    customer_email VARCHAR(255),
    error_message TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_saas_tx_church ON public.saas_transactions(church_id);
CREATE INDEX IF NOT EXISTS idx_saas_tx_status ON public.saas_transactions(status);
CREATE INDEX IF NOT EXISTS idx_saas_tx_ref ON public.saas_transactions(reference);
CREATE INDEX IF NOT EXISTS idx_saas_tx_method ON public.saas_transactions(payment_method);
CREATE INDEX IF NOT EXISTS idx_saas_tx_created ON public.saas_transactions(created_at DESC);

-- ====================================================================
-- 5. TABLE PUBLIC.SAAS_AUDIT_LOGS (TRAÇABILITÉ IMMUABLE SAAS)
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.saas_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    actor_email VARCHAR(255),
    action VARCHAR(100) NOT NULL,
    target_type VARCHAR(100) NOT NULL,
    target_id VARCHAR(255),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address VARCHAR(45),
    user_agent TEXT,
    severity VARCHAR(20) NOT NULL DEFAULT 'info' CHECK (
        severity IN ('info', 'warning', 'critical', 'danger')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_saas_audit_actor ON public.saas_audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_saas_audit_action ON public.saas_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_saas_audit_target ON public.saas_audit_logs(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_saas_audit_severity ON public.saas_audit_logs(severity);
CREATE INDEX IF NOT EXISTS idx_saas_audit_created ON public.saas_audit_logs(created_at DESC);

-- Règles d'immutabilité stricte : interdiction des modifications ou suppressions
CREATE OR REPLACE RULE no_update_saas_audit_logs AS ON UPDATE TO public.saas_audit_logs DO INSTEAD NOTHING;
CREATE OR REPLACE RULE no_delete_saas_audit_logs AS ON DELETE TO public.saas_audit_logs DO INSTEAD NOTHING;

-- ====================================================================
-- 6. TABLES PUBLIC.SAAS_ALERTS & PUBLIC.SAAS_TICKETS
-- ====================================================================

-- 6.1 Alertes Système & Monitoring Plateforme
CREATE TABLE IF NOT EXISTS public.saas_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID REFERENCES public.churches(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'system' CHECK (
        type IN ('system', 'quota_warning', 'payment_failed', 'security', 'abuse', 'performance', 'streaming', 'billing', 'database', 'auth', 'backup', 'sms_gateway')
    ),
    severity VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (
        severity IN ('low', 'normal', 'medium', 'high', 'critical', 'warning', 'info')
    ),
    is_resolved BOOLEAN NOT NULL DEFAULT false,
    resolved_at TIMESTAMPTZ,
    resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_saas_alerts_church ON public.saas_alerts(church_id);
CREATE INDEX IF NOT EXISTS idx_saas_alerts_resolved ON public.saas_alerts(is_resolved);
CREATE INDEX IF NOT EXISTS idx_saas_alerts_severity ON public.saas_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_saas_alerts_created ON public.saas_alerts(created_at DESC);

-- 6.2 Tickets d'Assistance & Demandes Églises
CREATE TABLE IF NOT EXISTS public.saas_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number VARCHAR(50) NOT NULL UNIQUE,
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    submitted_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    subject VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'support' CHECK (
        category IN ('support', 'billing', 'streaming', 'access', 'data', 'technical', 'feature_request', 'incident', 'onboarding', 'other')
    ),
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (
        priority IN ('low', 'normal', 'medium', 'high', 'urgent')
    ),
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (
        status IN ('open', 'in_progress', 'waiting_on_church', 'waiting_church', 'resolved', 'closed')
    ),
    internal_notes TEXT,
    resolution_summary TEXT,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_saas_tickets_church ON public.saas_tickets(church_id);
CREATE INDEX IF NOT EXISTS idx_saas_tickets_status ON public.saas_tickets(status);
CREATE INDEX IF NOT EXISTS idx_saas_tickets_priority ON public.saas_tickets(priority);
CREATE INDEX IF NOT EXISTS idx_saas_tickets_assigned ON public.saas_tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_saas_tickets_created ON public.saas_tickets(created_at DESC);

-- ====================================================================
-- 7. ACTIVATION ET CONFIGURATION DES POLITIQUES ROW LEVEL SECURITY (RLS)
-- ====================================================================

ALTER TABLE public.saas_super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_tickets ENABLE ROW LEVEL SECURITY;

-- --------------------------------------------------------------------
-- 7.1 POLITIQUES : SAAS_SUPER_ADMINS
-- --------------------------------------------------------------------
CREATE POLICY "Super-Admins actifs peuvent lire la liste des super admins"
    ON public.saas_super_admins FOR SELECT
    USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Super-Admins actifs peuvent gérer les super admins"
    ON public.saas_super_admins FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

-- --------------------------------------------------------------------
-- 7.2 POLITIQUES : SAAS_PLANS
-- --------------------------------------------------------------------
CREATE POLICY "Les plans actifs sont visibles publiquement"
    ON public.saas_plans FOR SELECT
    USING (is_active = true OR public.is_super_admin(auth.uid()));

CREATE POLICY "Seuls les Super-Admins peuvent créer ou modifier des plans"
    ON public.saas_plans FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

-- --------------------------------------------------------------------
-- 7.3 POLITIQUES : SAAS_SUBSCRIPTIONS
-- --------------------------------------------------------------------
CREATE POLICY "Super-Admins ont accès complet aux abonnements"
    ON public.saas_subscriptions FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

CREATE POLICY "Les admins d'église peuvent consulter leur propre abonnement"
    ON public.saas_subscriptions FOR SELECT
    USING (
        church_id IN (SELECT public.get_user_church_ids()) 
        AND public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

-- --------------------------------------------------------------------
-- 7.4 POLITIQUES : SAAS_TRANSACTIONS
-- --------------------------------------------------------------------
CREATE POLICY "Super-Admins ont accès complet aux transactions"
    ON public.saas_transactions FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

CREATE POLICY "Les admins d'église peuvent voir leurs transactions"
    ON public.saas_transactions FOR SELECT
    USING (
        church_id IN (SELECT public.get_user_church_ids()) 
        AND public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

CREATE POLICY "Les admins d'église peuvent initier des transactions"
    ON public.saas_transactions FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids()) 
        AND public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

-- --------------------------------------------------------------------
-- 7.5 POLITIQUES : SAAS_AUDIT_LOGS
-- --------------------------------------------------------------------
CREATE POLICY "Seuls les Super-Admins peuvent lire les logs d'audit SaaS"
    ON public.saas_audit_logs FOR SELECT
    USING (public.is_super_admin(auth.uid()));

CREATE POLICY "Insertion des logs d'audit SaaS autorisée pour utilisateurs authentifiés"
    ON public.saas_audit_logs FOR INSERT
    WITH CHECK (
        public.is_super_admin(auth.uid()) 
        OR auth.uid() IS NOT NULL
    );

-- --------------------------------------------------------------------
-- 7.6 POLITIQUES : SAAS_ALERTS
-- --------------------------------------------------------------------
CREATE POLICY "Super-Admins SaaS ont accès complet aux alertes"
    ON public.saas_alerts FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

CREATE POLICY "Les administrateurs d'église peuvent consulter leurs alertes"
    ON public.saas_alerts FOR SELECT
    USING (
        church_id IN (SELECT public.get_user_church_ids()) 
        AND public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

CREATE POLICY "Les administrateurs d'église peuvent acquitter leurs alertes"
    ON public.saas_alerts FOR UPDATE
    USING (
        church_id IN (SELECT public.get_user_church_ids()) 
        AND public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
    );

-- --------------------------------------------------------------------
-- 7.7 POLITIQUES : SAAS_TICKETS
-- --------------------------------------------------------------------
CREATE POLICY "Super-Admins SaaS ont accès complet aux tickets de support"
    ON public.saas_tickets FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

CREATE POLICY "Les membres peuvent voir les tickets de leur église"
    ON public.saas_tickets FOR SELECT
    USING (church_id IN (SELECT public.get_user_church_ids()));

CREATE POLICY "Les membres peuvent créer un ticket pour leur église"
    ON public.saas_tickets FOR INSERT
    WITH CHECK (
        church_id IN (SELECT public.get_user_church_ids()) 
        AND submitted_by = auth.uid()
    );

CREATE POLICY "L'auteur du ticket peut le mettre à jour s'il est ouvert"
    ON public.saas_tickets FOR UPDATE
    USING (
        submitted_by = auth.uid() 
        AND status IN ('open', 'waiting_on_church')
    );

-- --------------------------------------------------------------------
-- 7.8 PRIVILÈGES GLOBAUX DU SUPER-ADMIN SUR LES TABLES MÉTIER
-- (Permet au Super-Admin SaaS de visualiser et gérer la plateforme entière)
-- --------------------------------------------------------------------
CREATE POLICY "Super-Admins SaaS peuvent voir et gérer toutes les églises"
    ON public.churches FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

CREATE POLICY "Super-Admins SaaS peuvent voir et gérer tous les membres d'églises"
    ON public.church_members FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

CREATE POLICY "Super-Admins SaaS peuvent voir tous les profils utilisateurs"
    ON public.profiles FOR ALL
    USING (public.is_super_admin(auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()));

-- ====================================================================
-- 8. VUE STATISTIQUE AGRÉGÉE POUR LE DASHBOARD SUPER-ADMIN
-- ====================================================================

CREATE OR REPLACE VIEW public.saas_platform_metrics AS
SELECT
    (SELECT COUNT(*) FROM public.churches WHERE is_active = true) AS total_active_churches,
    (SELECT COUNT(*) FROM public.profiles) AS total_users,
    (SELECT COUNT(*) FROM public.saas_subscriptions WHERE status = 'active') AS active_subscriptions,
    (SELECT COUNT(*) FROM public.saas_subscriptions WHERE status = 'trialing') AS trial_subscriptions,
    (SELECT COALESCE(SUM(amount), 0) FROM public.saas_transactions WHERE status = 'successful' AND currency = 'XOF') AS total_revenue_xof,
    (SELECT COALESCE(SUM(amount), 0) FROM public.saas_transactions WHERE status = 'successful' AND currency = 'EUR') AS total_revenue_eur,
    (SELECT COUNT(*) FROM public.saas_alerts WHERE is_resolved = false) AS pending_alerts_count,
    (SELECT COUNT(*) FROM public.saas_tickets WHERE status IN ('open', 'in_progress')) AS open_tickets_count;

-- ====================================================================
-- 9. SEED INITIAL DE DONNÉES DÉMO RÉALISTES
-- ====================================================================

DO $$
DECLARE
    v_super_admin_id UUID := '00000000-0000-0000-0000-000000000001';
    v_church_grace_id UUID := '11111111-1111-1111-1111-111111111111';
    v_church_paix_id UUID := '22222222-2222-2222-2222-222222222222';
    v_church_reconcil_id UUID := '33333333-1111-1111-1111-111111111111';
    v_church_reveil_id UUID := '44444444-1111-1111-1111-111111111111';

    -- Identifiants des plans
    v_plan_decouverte_id UUID := '10000000-0000-0000-0000-000000000001';
    v_plan_essentielle_id UUID := '10000000-0000-0000-0000-000000000002';
    v_plan_premium_id UUID := '10000000-0000-0000-0000-000000000003';
    v_plan_media_id UUID := '10000000-0000-0000-0000-000000000004';
    v_plan_reseau_id UUID := '10000000-0000-0000-0000-000000000005';
    v_plan_sur_mesure_id UUID := '10000000-0000-0000-0000-000000000006';

    -- Identifiants des souscriptions
    v_sub_grace_id UUID := '20000000-0000-0000-0000-000000000001';
    v_sub_paix_id UUID := '20000000-0000-0000-0000-000000000002';
    v_sub_reconcil_id UUID := '20000000-0000-0000-0000-000000000003';
    v_sub_reveil_id UUID := '20000000-0000-0000-0000-000000000004';
BEGIN

    -- ----------------------------------------------------------------
    -- A. Insertion / Enregistrement du Super-Admin SaaS
    -- ----------------------------------------------------------------
    -- S'assure que le compte existe dans auth.users (réutilise le compte
    -- existant de cet e-mail ; sinon création sans mot de passe utilisable)
    SELECT id INTO v_super_admin_id FROM auth.users
    WHERE email = 'lebest2london@gmail.com';
    v_super_admin_id := COALESCE(v_super_admin_id, '00000000-0000-0000-0000-000000000001');

    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_super_admin_id) THEN
        INSERT INTO auth.users (
            instance_id,
            id,
            aud,
            role,
            email,
            encrypted_password,
            email_confirmed_at,
            raw_app_meta_data,
            raw_user_meta_data,
            created_at,
            updated_at
        ) VALUES (
            '00000000-0000-0000-0000-000000000000',
            v_super_admin_id,
            'authenticated',
            'authenticated',
            'lebest2london@gmail.com',
            '', -- pas de mot de passe : à définir via Supabase Auth
            now(),
            '{"provider":"email","providers":["email"],"role":"super_admin"}'::jsonb,
            '{"full_name":"Super Administrateur"}'::jsonb,
            now(),
            now()
        );
    END IF;

    -- Profil public
    INSERT INTO public.profiles (id, email, full_name, phone)
    VALUES (
        v_super_admin_id,
        'lebest2london@gmail.com',
        'Super Administrateur Plateforme',
        '+22507000000'
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = EXCLUDED.full_name;

    -- Table Super-Admins
    INSERT INTO public.saas_super_admins (user_id, email, full_name, role, is_active, permissions, notes)
    VALUES (
        v_super_admin_id,
        'lebest2london@gmail.com',
        'Super Administrateur Principal',
        'super_admin',
        true,
        '["all"]'::jsonb,
        'Compte Administrateur Système Principal (Setup Initial)'
    )
    ON CONFLICT (user_id) DO UPDATE
    SET is_active = true,
        role = 'super_admin';

    -- ----------------------------------------------------------------
    -- B. Insertion des Formules SaaS (Plans Tarifaires)
    -- ----------------------------------------------------------------
    INSERT INTO public.saas_plans (
        id, code, name, tagline, description, price_xof, price_eur, billing_interval,
        max_members, max_groups, max_storage_mb, max_live_stream_hours_per_month,
        features, is_active, is_public, is_popular, sort_order
    )
    VALUES 
    (
        v_plan_decouverte_id,
        'decouverte',
        'Découverte',
        'Idéal pour tester et démarrer l''évangélisation locale',
        'Formule gratuite pour petites cellules de prière et communautés naissantes souhaitant structurer leurs sorties d''évangélisation.',
        0,
        0.00,
        'monthly',
        50,
        3,
        500, -- 500 Mo
        0,
        '{
            "evangelism_campaigns": true,
            "mobile_app_access": true,
            "offline_bible": true,
            "basic_follow_up": true,
            "media_audio": true,
            "live_stream": false,
            "multi_campus": false,
            "export_csv": false,
            "advanced_stats": false,
            "priority_support": false
        }'::jsonb,
        true,
        true,
        false,
        1
    ),
    (
        v_plan_essentielle_id,
        'essentielle',
        'Essentielle',
        'Pour les églises locales en pleine structuration',
        'Gestion complète des équipes de mission, suivi des âmes converties et prédications audio.',
        15000,
        24.99,
        'monthly',
        250,
        10,
        5120, -- 5 Go
        5,
        '{
            "evangelism_campaigns": true,
            "mobile_app_access": true,
            "offline_bible": true,
            "basic_follow_up": true,
            "advanced_follow_up": true,
            "media_audio": true,
            "media_video": true,
            "live_stream": true,
            "multi_campus": false,
            "export_csv": true,
            "advanced_stats": true,
            "priority_support": false
        }'::jsonb,
        true,
        true,
        false,
        2
    ),
    (
        v_plan_premium_id,
        'premium',
        'Premium',
        'La solution de référence pour les églises dynamiques',
        'Tous les outils d''évangélisation, suivi pastoral avancé, modération du direct et stockage étendu.',
        35000,
        54.99,
        'monthly',
        1000,
        30,
        25600, -- 25 Go
        25,
        '{
            "evangelism_campaigns": true,
            "mobile_app_access": true,
            "offline_bible": true,
            "advanced_follow_up": true,
            "media_audio": true,
            "media_video": true,
            "live_stream": true,
            "live_chat_moderation": true,
            "multi_campus": false,
            "export_csv": true,
            "advanced_stats": true,
            "sms_integration": true,
            "priority_support": true
        }'::jsonb,
        true,
        true,
        true, -- Popular
        3
    ),
    (
        v_plan_media_id,
        'media',
        'Média & Diffusion',
        'Pour les églises à forte audience audiovisuelle et cultes en ligne',
        'Bande passante renforcée, stockage vidéo HD illimité, diffusion direct multi-flux et archivage d''enseignements.',
        65000,
        99.00,
        'monthly',
        3000,
        50,
        102400, -- 100 Go
        80,
        '{
            "evangelism_campaigns": true,
            "mobile_app_access": true,
            "offline_bible": true,
            "advanced_follow_up": true,
            "media_audio": true,
            "media_video": true,
            "live_stream": true,
            "hd_streaming": true,
            "live_chat_moderation": true,
            "series_and_podcasts": true,
            "multi_campus": false,
            "export_csv": true,
            "advanced_stats": true,
            "cdn_acceleration": true,
            "priority_support": true
        }'::jsonb,
        true,
        true,
        false,
        4
    ),
    (
        v_plan_reseau_id,
        'reseau',
        'Réseau & Dénominations',
        'Pour les fédérations d''églises, réseaux apostoliques et campus multiples',
        'Tableau de bord multi-églises, consolidation nationale et inter-églises, gestion des droits pastoraux hiérarchiques.',
        120000,
        189.00,
        'monthly',
        10000,
        200,
        307200, -- 300 Go
        200,
        '{
            "evangelism_campaigns": true,
            "mobile_app_access": true,
            "offline_bible": true,
            "advanced_follow_up": true,
            "media_audio": true,
            "media_video": true,
            "live_stream": true,
            "hd_streaming": true,
            "live_chat_moderation": true,
            "multi_campus": true,
            "network_consolidation": true,
            "hierarchical_roles": true,
            "export_csv": true,
            "advanced_stats": true,
            "sla_guarantee": true,
            "dedicated_account_manager": true
        }'::jsonb,
        true,
        true,
        false,
        5
    ),
    (
        v_plan_sur_mesure_id,
        'sur_mesure',
        'Sur Mesure (Enterprise)',
        'Solutions personnalisées pour grandes organisations internationales',
        'Déploiement dédié, intégrations sur mesure, quotas sur-mesure et support 24/7.',
        250000,
        390.00,
        'monthly',
        -1, -- Illimité
        -1, -- Illimité
        1048576, -- 1 To
        -1, -- Illimité
        '{
            "evangelism_campaigns": true,
            "mobile_app_access": true,
            "offline_bible": true,
            "advanced_follow_up": true,
            "media_audio": true,
            "media_video": true,
            "live_stream": true,
            "hd_streaming": true,
            "live_chat_moderation": true,
            "multi_campus": true,
            "network_consolidation": true,
            "custom_domain": true,
            "custom_branding": true,
            "dedicated_infrastructure": true,
            "sla_guarantee": true,
            "support_24_7": true
        }'::jsonb,
        true,
        true,
        false,
        6
    )
    ON CONFLICT (id) DO UPDATE
    SET name = EXCLUDED.name,
        tagline = EXCLUDED.tagline,
        description = EXCLUDED.description,
        price_xof = EXCLUDED.price_xof,
        price_eur = EXCLUDED.price_eur,
        max_members = EXCLUDED.max_members,
        max_groups = EXCLUDED.max_groups,
        max_storage_mb = EXCLUDED.max_storage_mb,
        max_live_stream_hours_per_month = EXCLUDED.max_live_stream_hours_per_month,
        features = EXCLUDED.features;

    -- ----------------------------------------------------------------
    -- C. Églises de Démonstration Additionnelles
    -- ----------------------------------------------------------------
    INSERT INTO public.churches (id, name, slug, city, country, contact_email, plan, is_active)
    VALUES 
        (
            v_church_grace_id,
            'Église de la Grâce - Abidjan',
            'grace-abidjan',
            'Abidjan - Cocody',
            'Côte d''Ivoire',
            'contact@grace-abidjan.ci',
            'premium',
            true
        ),
        (
            v_church_paix_id,
            'Assemblée de la Paix - Cocody',
            'paix-cocody',
            'Abidjan - Cocody',
            'Côte d''Ivoire',
            'contact@paix-cocody.ci',
            'decouverte',
            true
        ),
        (
            v_church_reconcil_id,
            'Cathédrale de la Réconciliation - Yopougon',
            'reconciliation-yopougon',
            'Abidjan - Yopougon',
            'Côte d''Ivoire',
            'contact@cathedrale-reconciliation.ci',
            'media',
            true
        ),
        (
            v_church_reveil_id,
            'Mission Évangélique Réveil & Vie - Bouaké',
            'reveil-vie-bouake',
            'Bouaké',
            'Côte d''Ivoire',
            'info@reveilvie-bouake.org',
            'essentielle',
            true
        )
    ON CONFLICT (id) DO NOTHING;

    -- ----------------------------------------------------------------
    -- D. Abonnements SaaS Réalistes (Subscriptions)
    -- ----------------------------------------------------------------
    -- 1. Église de la Grâce : Formule Premium active (renouvelée mensuellement)
    INSERT INTO public.saas_subscriptions (
        id, church_id, plan_id, status, billing_interval,
        current_period_start, current_period_end, auto_renew, notes
    )
    VALUES (
        v_sub_grace_id,
        v_church_grace_id,
        v_plan_premium_id,
        'active',
        'monthly',
        now() - interval '12 days',
        now() + interval '18 days',
        true,
        'Abonnement souscrit via Mobile Money Wave CI'
    )
    ON CONFLICT (id) DO NOTHING;

    -- 2. Assemblée de la Paix : Formule Découverte active
    INSERT INTO public.saas_subscriptions (
        id, church_id, plan_id, status, billing_interval,
        current_period_start, current_period_end, auto_renew, notes
    )
    VALUES (
        v_sub_paix_id,
        v_church_paix_id,
        v_plan_decouverte_id,
        'active',
        'monthly',
        now() - interval '45 days',
        now() + interval '320 days',
        true,
        'Formule Découverte gratuite communautaire'
    )
    ON CONFLICT (id) DO NOTHING;

    -- 3. Cathédrale de la Réconciliation : Formule Média & Diffusion active
    INSERT INTO public.saas_subscriptions (
        id, church_id, plan_id, status, billing_interval,
        current_period_start, current_period_end, auto_renew, notes
    )
    VALUES (
        v_sub_reconcil_id,
        v_church_reconcil_id,
        v_plan_media_id,
        'active',
        'monthly',
        now() - interval '5 days',
        now() + interval '25 days',
        true,
        'Abonnement Média avec streaming HD actif'
    )
    ON CONFLICT (id) DO NOTHING;

    -- 4. Mission Évangélique Réveil & Vie : Formule Essentielle en période d'essai (Trial)
    INSERT INTO public.saas_subscriptions (
        id, church_id, plan_id, status, billing_interval,
        current_period_start, current_period_end, trial_ends_at, auto_renew, notes
    )
    VALUES (
        v_sub_reveil_id,
        v_church_reveil_id,
        v_plan_essentielle_id,
        'trialing',
        'monthly',
        now() - interval '7 days',
        now() + interval '7 days',
        now() + interval '7 days',
        true,
        'Période d''essai offerte de 14 jours'
    )
    ON CONFLICT (id) DO NOTHING;

    -- ----------------------------------------------------------------
    -- E. Transactions & Historique de Paiement (Mobile Money & CB)
    -- ----------------------------------------------------------------
    INSERT INTO public.saas_transactions (
        reference, subscription_id, church_id, amount, currency,
        payment_method, provider, provider_tx_id, status,
        customer_name, customer_phone, customer_email, paid_at
    )
    VALUES 
    (
        'TX-202610-001',
        v_sub_grace_id,
        v_church_grace_id,
        35000,
        'XOF',
        'wave',
        'cinetpay',
        'WAVE-CI-994827104',
        'successful',
        'Pasteur Samuel Kouassi',
        '+22507000001',
        'admin.grace@evangileconnect.app',
        now() - interval '12 days'
    ),
    (
        'TX-202610-002',
        v_sub_reconcil_id,
        v_church_reconcil_id,
        65000,
        'XOF',
        'orange_money',
        'cinetpay',
        'OM-CI-847291039',
        'successful',
        'Trésorier Cathédrale Yopougon',
        '+22507889900',
        'tresor@cathedrale-reconciliation.ci',
        now() - interval '5 days'
    ),
    (
        'TX-202610-003',
        v_sub_grace_id,
        v_church_grace_id,
        35000,
        'XOF',
        'mtn_momo',
        'cinetpay',
        'MTN-CI-110294829',
        'successful',
        'Pasteur Samuel Kouassi',
        '+22507000001',
        'admin.grace@evangileconnect.app',
        now() - interval '42 days'
    ),
    (
        'TX-202610-004',
        v_sub_grace_id,
        v_church_grace_id,
        54.99,
        'EUR',
        'credit_card',
        'stripe',
        'ch_3OqwEr2eZvKYlo2C1',
        'successful',
        'Samuel Kouassi (Bureau Diaspora France)',
        '+33612345678',
        'diaspora.grace@evangileconnect.app',
        now() - interval '72 days'
    ),
    (
        'TX-202610-005',
        v_sub_reveil_id,
        v_church_reveil_id,
        15000,
        'XOF',
        'moov_money',
        'cinetpay',
        'MOOV-CI-PENDING-44',
        'pending',
        'Pasteur David Konan',
        '+22501020304',
        'info@reveilvie-bouake.org',
        NULL
    )
    ON CONFLICT (reference) DO NOTHING;

    -- ----------------------------------------------------------------
    -- F. Alertes Plateforme Démo
    -- ----------------------------------------------------------------
    INSERT INTO public.saas_alerts (
        church_id, title, message, type, severity, is_resolved, metadata
    )
    VALUES 
    (
        v_church_grace_id,
        'Stockage Média Proche de la Limite',
        'L''Église de la Grâce a atteint 84% de son quota de stockage autorisé (21.5 Go / 25 Go). Proposez le plan supérieur Média.',
        'quota_warning',
        'medium',
        false,
        '{"current_usage_mb": 22016, "quota_mb": 25600}'::jsonb
    ),
    (
        v_church_reveil_id,
        'Expiration Proche de la Période d''Essai',
        'La période d''essai gratuite de Mission Évangélique Réveil & Vie expire dans 7 jours. Relance commerciale à programmer.',
        'system',
        'low',
        false,
        '{"days_remaining": 7, "recommended_plan": "essentielle"}'::jsonb
    ),
    (
        NULL,
        'Alerte Sécurité : Détection de requêtes API répétées',
        'Une série de 45 tentatives de validation de token avec signature invalide a été interceptée et rejetée.',
        'security',
        'high',
        true,
        '{"blocked_ip": "154.72.16.89", "country": "CI", "action_taken": "ip_temporarily_throttled"}'::jsonb
    )
    ON CONFLICT DO NOTHING;

    -- ----------------------------------------------------------------
    -- G. Tickets Support Démo
    -- ----------------------------------------------------------------
    INSERT INTO public.saas_tickets (
        ticket_number, church_id, submitted_by, assigned_to, subject,
        description, category, priority, status, internal_notes
    )
    VALUES 
    (
        'TICK-2026-1001',
        v_church_grace_id,
        v_super_admin_id, -- Compte authentifié valide
        v_super_admin_id,
        'Demande d''extension temporaire d''heures de Live Streaming pour la Convention 2026',
        'Bonjour l''équipe Évangile Connect, nous organisons notre Convention Annuelle de Pentecôte le mois prochain avec 3 jours de retransmission intensive. Serait-il possible de porter notre quota à 45 heures exceptionnellement ? Merci beaucoup !',
        'feature_request',
        'high',
        'in_progress',
        'Acceptable. Prévoir ajout de 20 heures offertes en tant que geste de fidélisation.'
    ),
    (
        'TICK-2026-1002',
        v_church_reconcil_id,
        v_super_admin_id,
        v_super_admin_id,
        'Configuration du domaine personnalisé cathedrale-reconciliation.ci',
        'Nous souhaiterions activer notre propre nom de domaine pour le portail membres et les partages de cultes directs.',
        'technical',
        'medium',
        'open',
        'En attente de la validation DNS de type CNAME par le registrar de l''église.'
    ),
    (
        'TICK-2026-1003',
        v_church_grace_id,
        v_super_admin_id,
        v_super_admin_id,
        'Question relative aux reçus fiscaux et export CSV des dîmes',
        'Nous souhaitons exporter les rapports au format standard pour la comptabilité.',
        'support',
        'low',
        'resolved',
        'Résolu : guidé le pasteur vers le menu Rapports > Exports CSV.'
    )
    ON CONFLICT (ticket_number) DO NOTHING;

    -- ----------------------------------------------------------------
    -- H. Journal d'Audit SaaS Initial (Immutable Logs)
    -- ----------------------------------------------------------------
    INSERT INTO public.saas_audit_logs (
        actor_id, actor_email, action, target_type, target_id, details, ip_address, severity
    )
    VALUES 
    (
        v_super_admin_id,
        'lebest2london@gmail.com',
        'system.saas_init',
        'system',
        'platform',
        '{"version": "1.0.0", "plans_seeded": 6, "modules": ["subscriptions", "billing", "alerts", "tickets"]}'::jsonb,
        '127.0.0.1',
        'info'
    ),
    (
        v_super_admin_id,
        'lebest2london@gmail.com',
        'subscription.created',
        'saas_subscription',
        v_sub_grace_id::text,
        '{"church": "Église de la Grâce", "plan": "premium", "payment_method": "wave"}'::jsonb,
        '127.0.0.1',
        'info'
    ),
    (
        v_super_admin_id,
        'lebest2london@gmail.com',
        'subscription.created',
        'saas_subscription',
        v_sub_reconcil_id::text,
        '{"church": "Cathédrale de la Réconciliation", "plan": "media", "payment_method": "orange_money"}'::jsonb,
        '127.0.0.1',
        'info'
    );

END $$;
