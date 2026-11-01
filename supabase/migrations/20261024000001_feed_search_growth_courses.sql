-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 011 : FIL D'ACTUALITÉ AVEC RECHERCHE,
-- CROISSANCE SPIRITUELLE & COURS BIBLIQUES
-- Fichier : 20261024000001_feed_search_growth_courses.sql
--
--  * get_public_feed : recherche plein texte (titre, contenu, église,
--    orateur) et filtre par source (annonces / médias) ;
--  * journal de croissance spirituelle (émotions, besoins, réponses du
--    compagnon IA) : données PERSONNELLES, visibles du seul auteur ;
--  * progression des cours bibliques : visible du seul utilisateur.
-- Ces deux tables ne contiennent aucune donnée d'église (pas de church_id).
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. FIL D'ACTUALITÉ : recherche et filtre
-- --------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_public_feed(integer, timestamptz);

CREATE OR REPLACE FUNCTION public.get_public_feed(
    p_limit INTEGER DEFAULT 30,
    p_before TIMESTAMPTZ DEFAULT NULL,
    p_search TEXT DEFAULT NULL,
    p_source TEXT DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    source TEXT,
    kind TEXT,
    title TEXT,
    body TEXT,
    media_type TEXT,
    media_url TEXT,
    thumbnail_url TEXT,
    duration_seconds INTEGER,
    speaker_name TEXT,
    church_id UUID,
    church_name TEXT,
    church_city TEXT,
    published_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    WITH params AS (
        SELECT NULLIF('%' || replace(replace(replace(trim(COALESCE(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%', '%%') AS pattern
    )
    SELECT feed.* FROM (
        SELECT a.id, 'announcement'::TEXT AS source, a.kind::TEXT AS kind, a.title::TEXT AS title, a.body,
               NULL::TEXT AS media_type, NULL::TEXT AS media_url, NULL::TEXT AS thumbnail_url,
               NULL::INTEGER AS duration_seconds, NULL::TEXT AS speaker_name,
               c.id AS church_id, c.name::TEXT AS church_name, c.city::TEXT AS church_city, a.published_at
        FROM public.announcements a
        JOIN public.churches c ON c.id = a.church_id AND c.is_active = true
        WHERE a.visibility = 'public'
          AND a.audience = 'church'
          AND a.published_at <= timezone('utc'::text, now())
          AND (a.expires_at IS NULL OR a.expires_at > timezone('utc'::text, now()))
        UNION ALL
        SELECT m.id, 'media'::TEXT,
               CASE WHEN m.type = 'audio' THEN 'preaching' ELSE 'teaching' END,
               m.title, m.description,
               m.type, m.media_url, m.thumbnail_url, m.duration_seconds, m.speaker_name,
               c.id, c.name::TEXT, c.city::TEXT, m.created_at
        FROM public.media_items m
        JOIN public.churches c ON c.id = m.church_id AND c.is_active = true
        WHERE m.visibility = 'public' AND m.is_published = true
    ) feed, params
    WHERE (p_before IS NULL OR feed.published_at < p_before)
      AND (p_source IS NULL OR feed.source = p_source)
      AND (
          params.pattern IS NULL
          OR feed.title ILIKE params.pattern
          OR feed.body ILIKE params.pattern
          OR feed.church_name ILIKE params.pattern
          OR feed.speaker_name ILIKE params.pattern
      )
    ORDER BY feed.published_at DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 30), 1), 100);
$$;

REVOKE ALL ON FUNCTION public.get_public_feed(integer, timestamptz, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_feed(integer, timestamptz, text, text) TO anon, authenticated, service_role;

-- --------------------------------------------------------------------
-- 2. JOURNAL DE CROISSANCE SPIRITUELLE (personnel)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.spiritual_journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    emotion VARCHAR(30),
    need TEXT CHECK (need IS NULL OR char_length(need) <= 600),
    title VARCHAR(200),
    content JSONB NOT NULL DEFAULT '{}'::jsonb,
    note TEXT CHECK (note IS NULL OR char_length(note) <= 2000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_spiritual_journal_user ON public.spiritual_journal_entries (user_id, created_at DESC);

ALTER TABLE public.spiritual_journal_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ec_journal_own" ON public.spiritual_journal_entries;
CREATE POLICY "ec_journal_own" ON public.spiritual_journal_entries FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.spiritual_journal_entries TO authenticated;

-- --------------------------------------------------------------------
-- 3. PROGRESSION DES COURS BIBLIQUES (personnelle)
--    Le contenu des cours est livré avec l'application (références
--    Louis Segond 1910) : seule la progression est stockée ici.
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bible_course_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id VARCHAR(60) NOT NULL,
    lesson_id VARCHAR(60) NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_course_progress UNIQUE (user_id, course_id, lesson_id)
);

ALTER TABLE public.bible_course_progress ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ec_course_progress_own" ON public.bible_course_progress;
CREATE POLICY "ec_course_progress_own" ON public.bible_course_progress FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bible_course_progress TO authenticated;
