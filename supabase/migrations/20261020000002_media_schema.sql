-- ====================================================================
-- ÉVANGILE CONNECT — MODULE MÉDIA CHRÉTIEN (CULTES DIRECTS, AUDIOS, VIDÉOS)
-- Migration 20261020000002_media_schema.sql
-- ====================================================================

-- 1. Catégories Média (Foi, Prière, Famille, Jeunesse, Évangélisation, etc.)
CREATE TABLE IF NOT EXISTS public.media_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID REFERENCES public.churches(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    icon TEXT,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Séries d'enseignements & Cours Bibliques
CREATE TABLE IF NOT EXISTS public.media_series (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    category_id UUID REFERENCES public.media_categories(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT,
    cover_url TEXT,
    speaker_name TEXT,
    episodes_count INTEGER DEFAULT 0,
    is_published BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Éléments Média (Prédications Audio, Enseignements Vidéo)
CREATE TABLE IF NOT EXISTS public.media_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    series_id UUID REFERENCES public.media_series(id) ON DELETE SET NULL,
    category_id UUID REFERENCES public.media_categories(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT,
    type TEXT NOT NULL CHECK (type IN ('audio', 'video')),
    media_url TEXT NOT NULL,
    thumbnail_url TEXT,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    speaker_name TEXT,
    is_download_allowed BOOLEAN DEFAULT true,
    view_count INTEGER DEFAULT 0,
    is_published BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Cultes et Événements en Direct (Live Streaming)
CREATE TABLE IF NOT EXISTS public.live_streams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    stream_url TEXT, -- Flux HLS (.m3u8), RTMPS ou embed légitime
    preview_image_url TEXT,
    scheduled_start TIMESTAMPTZ NOT NULL,
    scheduled_end TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'live', 'ended')),
    is_chat_enabled BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Chat en Direct avec Modération
CREATE TABLE IF NOT EXISTS public.live_chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    church_id UUID NOT NULL REFERENCES public.churches(id) ON DELETE CASCADE,
    stream_id UUID NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_name TEXT NOT NULL,
    message TEXT NOT NULL,
    is_moderated BOOLEAN DEFAULT false,
    is_hidden BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 6. Progression de lecture de l'utilisateur (Reprise)
CREATE TABLE IF NOT EXISTS public.user_media_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    media_id UUID NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
    position_seconds INTEGER NOT NULL DEFAULT 0,
    completed BOOLEAN DEFAULT false,
    last_played_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(user_id, media_id)
);

-- 7. Favoris Utilisateur
CREATE TABLE IF NOT EXISTS public.user_media_favorites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    media_id UUID NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(user_id, media_id)
);

-- ====================================================================
-- SÉCURITÉ & POLITIQUES RLS MULTI-TENANT (LOI DU PROJET N°3)
-- ====================================================================

ALTER TABLE public.media_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_streams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_media_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_media_favorites ENABLE ROW LEVEL SECURITY;

-- Catégories : consultation par tous les membres de l'église (ou catégories globales sans church_id)
DROP POLICY IF EXISTS "media_categories_select" ON public.media_categories;
CREATE POLICY "media_categories_select" ON public.media_categories
    FOR SELECT USING (
        church_id IS NULL OR
        church_id IN (
            SELECT church_id FROM public.church_members
            WHERE user_id = auth.uid() AND status = 'active'
        )
    );

-- Séries & Médias : visibilité par les membres de l'église
DROP POLICY IF EXISTS "media_series_select" ON public.media_series;
CREATE POLICY "media_series_select" ON public.media_series
    FOR SELECT USING (
        church_id IN (
            SELECT church_id FROM public.church_members
            WHERE user_id = auth.uid() AND status = 'active'
        )
    );

DROP POLICY IF EXISTS "media_items_select" ON public.media_items;
CREATE POLICY "media_items_select" ON public.media_items
    FOR SELECT USING (
        church_id IN (
            SELECT church_id FROM public.church_members
            WHERE user_id = auth.uid() AND status = 'active'
        )
    );

-- Gestion par les responsables (admin et super_admin)
DROP POLICY IF EXISTS "media_items_admin" ON public.media_items;
CREATE POLICY "media_items_admin" ON public.media_items
    FOR ALL USING (
        church_id IN (
            SELECT church_id FROM public.church_members
            WHERE user_id = auth.uid() AND role IN ('admin', 'super_admin') AND status = 'active'
        )
    );

-- Cultes en direct
DROP POLICY IF EXISTS "live_streams_select" ON public.live_streams;
CREATE POLICY "live_streams_select" ON public.live_streams
    FOR SELECT USING (
        church_id IN (
            SELECT church_id FROM public.church_members
            WHERE user_id = auth.uid() AND status = 'active'
        )
    );

DROP POLICY IF EXISTS "live_streams_admin" ON public.live_streams;
CREATE POLICY "live_streams_admin" ON public.live_streams
    FOR ALL USING (
        church_id IN (
            SELECT church_id FROM public.church_members
            WHERE user_id = auth.uid() AND role IN ('admin', 'super_admin') AND status = 'active'
        )
    );

-- Messages de Chat en Direct
DROP POLICY IF EXISTS "live_chat_select" ON public.live_chat_messages;
CREATE POLICY "live_chat_select" ON public.live_chat_messages
    FOR SELECT USING (
        NOT is_hidden AND
        church_id IN (
            SELECT church_id FROM public.church_members
            WHERE user_id = auth.uid() AND status = 'active'
        )
    );

DROP POLICY IF EXISTS "live_chat_insert" ON public.live_chat_messages;
CREATE POLICY "live_chat_insert" ON public.live_chat_messages
    FOR INSERT WITH CHECK (
        church_id IN (
            SELECT church_id FROM public.church_members
            WHERE user_id = auth.uid() AND status = 'active'
        )
    );

DROP POLICY IF EXISTS "live_chat_moderation" ON public.live_chat_messages;
CREATE POLICY "live_chat_moderation" ON public.live_chat_messages
    FOR UPDATE USING (
        church_id IN (
            SELECT church_id FROM public.church_members
            WHERE user_id = auth.uid() AND role IN ('admin', 'super_admin') AND status = 'active'
        )
    );

-- Progression & Favoris : isolation stricte par utilisateur
DROP POLICY IF EXISTS "user_media_progress_policy" ON public.user_media_progress;
CREATE POLICY "user_media_progress_policy" ON public.user_media_progress
    FOR ALL USING (user_id = auth.uid());

DROP POLICY IF EXISTS "user_media_favorites_policy" ON public.user_media_favorites;
CREATE POLICY "user_media_favorites_policy" ON public.user_media_favorites
    FOR ALL USING (user_id = auth.uid());

-- Index de performances
CREATE INDEX IF NOT EXISTS idx_media_items_church ON public.media_items(church_id);
CREATE INDEX IF NOT EXISTS idx_media_series_church ON public.media_series(church_id);
CREATE INDEX IF NOT EXISTS idx_live_streams_church ON public.live_streams(church_id);
CREATE INDEX IF NOT EXISTS idx_live_chat_stream ON public.live_chat_messages(stream_id, created_at);
