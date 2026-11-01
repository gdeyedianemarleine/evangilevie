-- ====================================================================
-- ÉVANGILE CONNECT — POLITIQUES RLS ADMIN MÉDIA & GESTION DES DIRECTS
-- Migration : 20261027000001_media_series_admin_policy.sql
-- ====================================================================

-- 1. Ajout de colonnes de diffusion avancée pour les directs
ALTER TABLE public.live_streams
    ADD COLUMN IF NOT EXISTS stream_key TEXT,
    ADD COLUMN IF NOT EXISTS viewer_count INTEGER DEFAULT 0;

-- 2. Politique d'administration complète sur les séries d'enseignements (media_series)
-- Permet aux administrateurs de l'église de créer, modifier et supprimer les séries.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'media_series' AND policyname = 'media_series_admin'
    ) THEN
DROP POLICY IF EXISTS "media_series_admin" ON public.media_series;
        CREATE POLICY "media_series_admin" ON public.media_series
            FOR ALL USING (
                church_id IN (
                    SELECT church_id FROM public.church_members
                    WHERE user_id = auth.uid() AND role IN ('admin', 'super_admin') AND status = 'active'
                )
            );
    END IF;
END $$;

-- 3. Modération et suppression de messages par l'auteur lui-même
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'live_chat_messages' AND policyname = 'live_chat_author_update'
    ) THEN
DROP POLICY IF EXISTS "live_chat_author_update" ON public.live_chat_messages;
        CREATE POLICY "live_chat_author_update" ON public.live_chat_messages
            FOR UPDATE USING (
                user_id = auth.uid()
            );
    END IF;
END $$;
