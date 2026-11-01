-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 014 : CONSOLIDATION DU SOCLE BACKEND
-- Fichier : 20261027000002_consolidation_backend_socle.sql
--
-- Objectifs :
--  1. Tables de formation et croissance spirituelle (growth_courses, growth_steps, user_course_progress)
--     avec alignement et synchronisation avec bible_course_progress.
--  2. Alias et passerelle de compatibilité user_verse_favorites <-> bible_favorites.
--  3. Ajout des index de performance manquants pour l'étanchéité multi-tenant.
--  4. Politiques RLS consolidées (gestion des catégories média par les admins d'église, RLS des cours).
--  5. Triggers d'intégrité tenant sur toutes les nouvelles entités.
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ====================================================================
-- 1. TABLES DE FORMATION & CROISSANCE SPIRITUELLE
-- ====================================================================

-- 1.1 Cours de croissance spirituelle
-- church_id NULL = cours universel délivré par la plateforme Évangile Connect
-- church_id NOT NULL = cours personnalisé développé par une église spécifique
CREATE TABLE IF NOT EXISTS public.growth_courses (
    id VARCHAR(60) PRIMARY KEY,
    church_id UUID REFERENCES public.churches(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    subtitle TEXT,
    level VARCHAR(50) NOT NULL DEFAULT 'Découverte' CHECK (level IN ('Découverte', 'Fondements', 'Approfondissement', 'Spécialisé')),
    palette JSONB NOT NULL DEFAULT '["#2563EB", "#14213D"]'::jsonb,
    sort_order INT NOT NULL DEFAULT 0,
    is_published BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 1.2 Étapes / Leçons du parcours de croissance
CREATE TABLE IF NOT EXISTS public.growth_steps (
    id VARCHAR(60) PRIMARY KEY,
    course_id VARCHAR(60) NOT NULL REFERENCES public.growth_courses(id) ON DELETE CASCADE,
    step_order INT NOT NULL DEFAULT 1,
    title VARCHAR(200) NOT NULL,
    readings JSONB NOT NULL DEFAULT '[]'::jsonb,
    teaching TEXT NOT NULL,
    key_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    questions JSONB NOT NULL DEFAULT '[]'::jsonb,
    memory_verse VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_course_step_order UNIQUE (course_id, step_order)
);

-- 1.3 Progression des utilisateurs dans les cours
CREATE TABLE IF NOT EXISTS public.user_course_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    course_id VARCHAR(60) NOT NULL,
    step_id VARCHAR(60) NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_user_course_progress UNIQUE (user_id, course_id, step_id)
);

-- Synchronisation automatique avec bible_course_progress (rétrocompatibilité mobile)
CREATE OR REPLACE FUNCTION public.sync_user_course_progress()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.bible_course_progress (user_id, course_id, lesson_id, completed_at)
        VALUES (NEW.user_id, NEW.course_id, NEW.step_id, NEW.completed_at)
        ON CONFLICT (user_id, course_id, lesson_id) DO NOTHING;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        DELETE FROM public.bible_course_progress
        WHERE user_id = OLD.user_id AND course_id = OLD.course_id AND lesson_id = OLD.step_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_to_bible_course_progress ON public.user_course_progress;
CREATE TRIGGER trg_sync_to_bible_course_progress
    AFTER INSERT OR DELETE ON public.user_course_progress
    FOR EACH ROW EXECUTE FUNCTION public.sync_user_course_progress();

-- Synchronisation inverse : modifications dans bible_course_progress répercutées dans user_course_progress
CREATE OR REPLACE FUNCTION public.sync_from_bible_course_progress()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.user_course_progress (user_id, course_id, step_id, completed_at)
        VALUES (NEW.user_id, NEW.course_id, NEW.lesson_id, NEW.completed_at)
        ON CONFLICT (user_id, course_id, step_id) DO NOTHING;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        DELETE FROM public.user_course_progress
        WHERE user_id = OLD.user_id AND course_id = OLD.course_id AND step_id = OLD.lesson_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_from_bible_course_progress ON public.bible_course_progress;
CREATE TRIGGER trg_sync_from_bible_course_progress
    AFTER INSERT OR DELETE ON public.bible_course_progress
    FOR EACH ROW EXECUTE FUNCTION public.sync_from_bible_course_progress();

-- ====================================================================
-- 2. VUE & PASSERELLE DE COMPATIBILITÉ USER_VERSE_FAVORITES
-- ====================================================================

-- Vue permettant d'accéder aux favoris sous la dénomination standard user_verse_favorites
CREATE OR REPLACE VIEW public.user_verse_favorites
WITH (security_invoker = true)
AS
SELECT
    id,
    user_id,
    translation,
    book,
    chapter,
    verse,
    verse_text,
    created_at
FROM public.bible_favorites;

-- Déclencheur INSTEAD OF INSERT pour la compatibilité d'écriture
CREATE OR REPLACE FUNCTION public.handle_user_verse_favorites_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.bible_favorites (
        id,
        user_id,
        translation,
        book,
        chapter,
        verse,
        verse_text,
        created_at
    )
    VALUES (
        COALESCE(NEW.id, gen_random_uuid()),
        COALESCE(NEW.user_id, auth.uid()),
        COALESCE(NEW.translation, 'LSG'),
        NEW.book,
        NEW.chapter,
        NEW.verse,
        NEW.verse_text,
        COALESCE(NEW.created_at, timezone('utc'::text, now()))
    )
    ON CONFLICT (user_id, translation, book, chapter, verse) DO NOTHING
    RETURNING * INTO NEW;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_verse_favorites_insert ON public.user_verse_favorites;
CREATE TRIGGER trg_user_verse_favorites_insert
    INSTEAD OF INSERT ON public.user_verse_favorites
    FOR EACH ROW EXECUTE FUNCTION public.handle_user_verse_favorites_insert();

-- Déclencheur INSTEAD OF DELETE
CREATE OR REPLACE FUNCTION public.handle_user_verse_favorites_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
    DELETE FROM public.bible_favorites
    WHERE id = OLD.id AND user_id = auth.uid();
    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_verse_favorites_delete ON public.user_verse_favorites;
CREATE TRIGGER trg_user_verse_favorites_delete
    INSTEAD OF DELETE ON public.user_verse_favorites
    FOR EACH ROW EXECUTE FUNCTION public.handle_user_verse_favorites_delete();

GRANT SELECT, INSERT, DELETE ON public.user_verse_favorites TO authenticated;

-- ====================================================================
-- 3. INDEX DE PERFORMANCE MULTI-TENANT CONSOLIDÉS
-- ====================================================================

CREATE INDEX IF NOT EXISTS idx_campaign_participants_church ON public.campaign_participants(church_id);
CREATE INDEX IF NOT EXISTS idx_live_chat_messages_church ON public.live_chat_messages(church_id);
CREATE INDEX IF NOT EXISTS idx_media_categories_church ON public.media_categories(church_id);
CREATE INDEX IF NOT EXISTS idx_user_media_progress_user ON public.user_media_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_user_media_favorites_user ON public.user_media_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_spiritual_journal_created ON public.spiritual_journal_entries(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_growth_courses_church ON public.growth_courses(church_id);
CREATE INDEX IF NOT EXISTS idx_growth_steps_course ON public.growth_steps(course_id, step_order);
CREATE INDEX IF NOT EXISTS idx_user_course_progress_user ON public.user_course_progress(user_id, course_id);

-- ====================================================================
-- 4. POLITIQUES ROW LEVEL SECURITY (RLS) CONSOLIDÉES
-- ====================================================================

-- 4.1 Activation RLS sur les tables de formation
ALTER TABLE public.growth_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.growth_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_course_progress ENABLE ROW LEVEL SECURITY;

-- 4.2 Politiques growth_courses
-- Lecture : cours universels (church_id NULL) ou de son église active, ou par le Super-Admin
DROP POLICY IF EXISTS "growth_courses_select" ON public.growth_courses;
CREATE POLICY "growth_courses_select" ON public.growth_courses
    FOR SELECT TO authenticated, anon
    USING (
        (is_published = true AND church_id IS NULL)
        OR (church_id IS NOT NULL AND church_id IN (
            SELECT cm.church_id FROM public.church_members cm
            WHERE cm.user_id = auth.uid() AND cm.status = 'active'
        ))
        OR public.is_super_admin(auth.uid())
    );

-- Administration des cours par les responsables d'église (pour leur église) ou par le Super-Admin
DROP POLICY IF EXISTS "growth_courses_admin" ON public.growth_courses;
CREATE POLICY "growth_courses_admin" ON public.growth_courses
    FOR ALL TO authenticated
    USING (
        (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
        OR public.is_super_admin(auth.uid())
    )
    WITH CHECK (
        (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
        OR public.is_super_admin(auth.uid())
    );

-- 4.3 Politiques growth_steps
DROP POLICY IF EXISTS "growth_steps_select" ON public.growth_steps;
CREATE POLICY "growth_steps_select" ON public.growth_steps
    FOR SELECT TO authenticated, anon
    USING (
        EXISTS (
            SELECT 1 FROM public.growth_courses gc
            WHERE gc.id = growth_steps.course_id
              AND (
                  (gc.is_published = true AND gc.church_id IS NULL)
                  OR (gc.church_id IS NOT NULL AND gc.church_id IN (
                      SELECT cm.church_id FROM public.church_members cm
                      WHERE cm.user_id = auth.uid() AND cm.status = 'active'
                  ))
                  OR public.is_super_admin(auth.uid())
              )
        )
    );

DROP POLICY IF EXISTS "growth_steps_admin" ON public.growth_steps;
CREATE POLICY "growth_steps_admin" ON public.growth_steps
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.growth_courses gc
            WHERE gc.id = growth_steps.course_id
              AND (
                  (gc.church_id IS NOT NULL AND public.has_church_role(gc.church_id, ARRAY['admin', 'super_admin']))
                  OR public.is_super_admin(auth.uid())
              )
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.growth_courses gc
            WHERE gc.id = growth_steps.course_id
              AND (
                  (gc.church_id IS NOT NULL AND public.has_church_role(gc.church_id, ARRAY['admin', 'super_admin']))
                  OR public.is_super_admin(auth.uid())
              )
        )
    );

-- 4.4 Politiques user_course_progress : isolation personnelle absolue
DROP POLICY IF EXISTS "user_course_progress_own" ON public.user_course_progress;
CREATE POLICY "user_course_progress_own" ON public.user_course_progress
    FOR ALL TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_courses TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.growth_steps TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_course_progress TO authenticated;

-- 4.5 Complément RLS sur media_categories pour l'administration locale
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'media_categories' AND policyname = 'media_categories_admin'
    ) THEN
DROP POLICY IF EXISTS "media_categories_admin" ON public.media_categories;
        CREATE POLICY "media_categories_admin" ON public.media_categories
            FOR ALL TO authenticated
            USING (
                (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
                OR public.is_super_admin(auth.uid())
            )
            WITH CHECK (
                (church_id IS NOT NULL AND public.has_church_role(church_id, ARRAY['admin', 'super_admin']))
                OR public.is_super_admin(auth.uid())
            );
    END IF;
END $$;

-- ====================================================================
-- 5. TRIGGER D'INTÉGRITÉ TENANT SUR GROWTH_COURSES
-- ====================================================================

-- Vérifie l'immutabilité du church_id sur growth_courses si applicable
DROP TRIGGER IF EXISTS trg_00_tenant_integrity ON public.growth_courses;
CREATE TRIGGER trg_00_tenant_integrity BEFORE UPDATE ON public.growth_courses
    FOR EACH ROW EXECUTE FUNCTION public.enforce_tenant_integrity();

-- ====================================================================
-- 6. AMORÇAGE (SEED) DES COURS ET ÉTAPES MAJEURS
-- ====================================================================

INSERT INTO public.growth_courses (id, church_id, title, subtitle, level, palette, sort_order, is_published)
VALUES 
(
    'decouvrir-jesus',
    NULL,
    'Découvrir Jésus',
    'Qui est Jésus et pourquoi est-il venu ?',
    'Découverte',
    '["#2563EB", "#14213D"]'::jsonb,
    1,
    true
),
(
    'fondements-de-la-foi',
    NULL,
    'Fondements de la Foi',
    'Les bases de la vie chrétienne pour grandir enraciné.',
    'Fondements',
    '["#059669", "#064E3B"]'::jsonb,
    2,
    true
),
(
    'vie-chretienne-au-quotidien',
    NULL,
    'Vie Chrétienne au Quotidien',
    'Vivre sa foi dans le travail, la famille et les épreuves.',
    'Approfondissement',
    '["#D97706", "#78350F"]'::jsonb,
    3,
    true
)
ON CONFLICT (id) DO UPDATE
SET title = EXCLUDED.title,
    subtitle = EXCLUDED.subtitle,
    level = EXCLUDED.level,
    palette = EXCLUDED.palette,
    sort_order = EXCLUDED.sort_order,
    is_published = EXCLUDED.is_published;

-- Leçons / Étapes pour le cours 'decouvrir-jesus'
INSERT INTO public.growth_steps (id, course_id, step_order, title, readings, teaching, key_points, questions, memory_verse)
VALUES
(
    'amour-de-dieu',
    'decouvrir-jesus',
    1,
    'L''amour de Dieu pour toi',
    '["Jean 3:16-17", "Romains 5:8", "1 Jean 4:9-10"]'::jsonb,
    'Le message de l''Évangile commence par l''amour de Dieu. Ce n''est pas l''homme qui a cherché Dieu le premier : c''est Dieu qui a aimé le monde et qui a donné son Fils. Cet amour n''est pas une récompense pour ceux qui le méritent ; il nous est offert alors que nous étions encore pécheurs.',
    '["Dieu aime chaque personne, sans exception.", "Son amour se manifeste concrètement par le don de Jésus.", "Cet amour précède nos efforts : il est une grâce."]'::jsonb,
    '["Qu''est-ce qui te touche le plus dans Jean 3:16 ?", "Comment l''amour de Dieu change-t-il le regard que tu portes sur toi-même ?"]'::jsonb,
    'Jean 3:16'
),
(
    'qui-est-jesus',
    'decouvrir-jesus',
    2,
    'Qui est Jésus ?',
    '["Jean 1:1-14", "Colossiens 1:15-20", "Hébreux 1:1-3"]'::jsonb,
    'Jésus n''est pas simplement un grand prophète ou un maître de morale. La Bible révèle qu''Il est la Parole faite chair, l''image du Dieu invisible. En Le regardant, nous découvrons exactement qui est Dieu : sa compassion, sa vérité, sa sainteté et sa justice.',
    '["Jésus est pleinement Dieu et pleinement homme.", "Il a révélé le Père par sa vie, ses paroles et ses miracles.", "Il est venu réconcilier toute la création avec Dieu."]'::jsonb,
    '["Quelle image avais-tu de Jésus avant de lire ces textes ?", "Pourquoi est-il capital que Jésus soit à la fois Dieu et homme ?"]'::jsonb,
    'Jean 1:14'
),
(
    'la-croix-et-la-grace',
    'decouvrir-jesus',
    3,
    'La Croix et la Grâce',
    '["Ésaïe 53:4-6", "Romains 3:23-26", "2 Corinthiens 5:21"]'::jsonb,
    'À la croix, Jésus a porté nos fautes et nos peines. La justice de Dieu s''est exprimée en jugeant le péché, et sa miséricorde infinie s''est déployée en offrant un pardon total à quiconque croit. Le salut est un don immérité reçu par la foi seule.',
    '["Tous ont péché et sont privés de la gloire de Dieu.", "À la croix, un échange parfait a eu lieu : notre péché contre sa justice.", "La grâce s''accueille par la foi, non par nos œuvres."]'::jsonb,
    '["Comment comprends-tu le mot ''grâce'' ?", "As-tu déjà placé ta confiance totale dans le sacrifice de Jésus ?"]'::jsonb,
    'Éphésiens 2:8-9'
),
(
    'la-resurrection',
    'decouvrir-jesus',
    4,
    'La Résurrection et la Vie Nouvelle',
    '["1 Corinthiens 15:3-8", "Romains 6:4-11", "Jean 11:25-26"]'::jsonb,
    'La résurrection de Jésus est le sceau de sa victoire sur le péché et la mort. Parce qu''Il vit, nous avons l''assurance du pardon, la puissance du Saint-Esprit pour marcher chaque jour dans une vie nouvelle, et l''espérance vivante de l''éternité.',
    '["La résurrection est un fait historique et le fondement de la foi chrétienne.", "Elle nous assure de notre propre résurrection et de la vie éternelle.", "Elle nous donne la force de triompher du péché dès aujourd''hui."]'::jsonb,
    '["Quelle différence fait pour toi le fait que Jésus soit réellement ressuscité ?", "Dans quel domaine de ta vie as-tu besoin de voir sa puissance de résurrection agir ?"]'::jsonb,
    '1 Corinthiens 15:20'
)
ON CONFLICT (id) DO UPDATE
SET title = EXCLUDED.title,
    readings = EXCLUDED.readings,
    teaching = EXCLUDED.teaching,
    key_points = EXCLUDED.key_points,
    questions = EXCLUDED.questions,
    memory_verse = EXCLUDED.memory_verse;
