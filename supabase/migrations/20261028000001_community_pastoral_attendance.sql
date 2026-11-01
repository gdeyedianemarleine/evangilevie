-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 015 : MODULES COMMUNAUTAIRES, PASTORAL,
-- ÉMARGEMENT & VOLONTARIAT MULTI-TENANT
-- Fichier : 20261028000001_community_pastoral_attendance.sql
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- --------------------------------------------------------------------
-- 1. ACCOMPAGNEMENT PASTORAL & VISITEURS (pastoral_requests)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pastoral_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    requester_name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL CHECK (category IN ('prayer', 'counseling', 'visitor')),
    subject VARCHAR(200) NOT NULL,
    details TEXT NOT NULL,
    preferred_channel VARCHAR(30) NOT NULL DEFAULT 'call' CHECK (preferred_channel IN ('call', 'whatsapp', 'visit', 'in_app')),
    confidentiality VARCHAR(30) NOT NULL DEFAULT 'pastoral_only' CHECK (confidentiality IN ('pastoral_only', 'prayer_team')),
    consent_given BOOLEAN NOT NULL DEFAULT true,
    status VARCHAR(30) NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'in_prayer', 'scheduled', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_pastoral_requests_church ON public.pastoral_requests(church_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pastoral_requests_user ON public.pastoral_requests(user_id);

ALTER TABLE public.pastoral_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pastoral_requests_select" ON public.pastoral_requests;
CREATE POLICY "pastoral_requests_select" ON public.pastoral_requests
    FOR SELECT TO authenticated
    USING (
        church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active'
        )
    );

DROP POLICY IF EXISTS "pastoral_requests_insert" ON public.pastoral_requests;
CREATE POLICY "pastoral_requests_insert" ON public.pastoral_requests
    FOR INSERT TO authenticated
    WITH CHECK (
        church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active'
        )
    );

DROP POLICY IF EXISTS "pastoral_requests_update" ON public.pastoral_requests;
CREATE POLICY "pastoral_requests_update" ON public.pastoral_requests
    FOR UPDATE TO authenticated
    USING (
        church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active' AND cm.role IN ('admin', 'pastor', 'leader')
        )
    );

-- --------------------------------------------------------------------
-- 2. FEUILLES DE PRÉSENCE & ÉMARGEMENT (attendance_records)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    campaign_id UUID REFERENCES public.campaigns(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'excused')),
    recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_attendance UNIQUE (campaign_id, user_id, recorded_at)
);

CREATE INDEX IF NOT EXISTS idx_attendance_church ON public.attendance_records(church_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_campaign ON public.attendance_records(campaign_id);

ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "attendance_records_select" ON public.attendance_records;
CREATE POLICY "attendance_records_select" ON public.attendance_records
    FOR SELECT TO authenticated
    USING (
        church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active'
        )
    );

DROP POLICY IF EXISTS "attendance_records_insert" ON public.attendance_records;
CREATE POLICY "attendance_records_insert" ON public.attendance_records
    FOR INSERT TO authenticated
    WITH CHECK (
        church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active'
        )
    );

-- --------------------------------------------------------------------
-- 3. DÉPARTEMENTS DE SERVICE & BÉNÉVOLAT (service_departments)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.service_departments (
    id VARCHAR(60) PRIMARY KEY,
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    leader_name VARCHAR(150),
    needs_volunteers BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_service_dept_church ON public.service_departments(church_id);

ALTER TABLE public.service_departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_departments_select" ON public.service_departments;
CREATE POLICY "service_departments_select" ON public.service_departments
    FOR SELECT TO authenticated
    USING (
        church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active'
        )
    );

-- --------------------------------------------------------------------
-- 4. INSCRIPTIONS DES BÉNÉVOLES (volunteer_signups)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.volunteer_signups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    department_id VARCHAR(60) NOT NULL REFERENCES public.service_departments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role_preference VARCHAR(100),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_volunteer_signup UNIQUE (church_id, department_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_volunteer_signups_church ON public.volunteer_signups(church_id);

ALTER TABLE public.volunteer_signups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "volunteer_signups_select" ON public.volunteer_signups;
CREATE POLICY "volunteer_signups_select" ON public.volunteer_signups
    FOR SELECT TO authenticated
    USING (
        user_id = auth.uid() OR
        church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active' AND cm.role IN ('admin', 'pastor', 'leader')
        )
    );

DROP POLICY IF EXISTS "volunteer_signups_insert" ON public.volunteer_signups;
CREATE POLICY "volunteer_signups_insert" ON public.volunteer_signups
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = auth.uid() AND
        church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active'
        )
    );

-- --------------------------------------------------------------------
-- 5. TICKETS DE SUPPORT & ASSISTANCE (support_tickets)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID REFERENCES public.churches(id) ON DELETE SET NULL,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reference VARCHAR(30) NOT NULL UNIQUE,
    category VARCHAR(50) NOT NULL CHECK (category IN ('technique', 'compte', 'eglise', 'donnees_personnelles')),
    subject VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON public.support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_ref ON public.support_tickets(reference);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "support_tickets_select" ON public.support_tickets;
CREATE POLICY "support_tickets_select" ON public.support_tickets
    FOR SELECT TO authenticated
    USING (
        user_id = auth.uid() OR public.is_super_admin(auth.uid())
    );

DROP POLICY IF EXISTS "support_tickets_insert" ON public.support_tickets;
CREATE POLICY "support_tickets_insert" ON public.support_tickets
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());

-- --------------------------------------------------------------------
-- 6. RESSOURCES ET ÉTUDES DE PAROISSE (church_resources)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.church_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(50) NOT NULL CHECK (category IN ('etude_biblique', 'formation', 'liturgie', 'guide')),
    description TEXT NOT NULL,
    scripture_ref VARCHAR(100),
    file_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_church_resources_church ON public.church_resources(church_id, created_at DESC);

ALTER TABLE public.church_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "church_resources_select" ON public.church_resources;
CREATE POLICY "church_resources_select" ON public.church_resources
    FOR SELECT TO authenticated
    USING (
        church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active'
        )
    );
