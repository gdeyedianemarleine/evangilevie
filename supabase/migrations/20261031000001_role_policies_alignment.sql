-- ====================================================================
-- ÉVANGILE CONNECT — MIGRATION 016 : ALIGNEMENT DES POLITIQUES SUR LES RÔLES RÉELS
-- Fichier : 20261031000001_role_policies_alignment.sql
--
-- Migration ADDITIVE (aucune migration existante n'est modifiée).
--
-- Constats de l'audit des rôles (church_members.role ∈
-- 'super_admin' | 'admin' | 'group_leader' | 'member') :
--
--  1. pastoral_requests_select (20261028000001) laissait TOUT membre actif
--     lire TOUTES les requêtes pastorales de l'église (prière, conseil,
--     visiteurs) — fuite de données confidentielles. Désormais :
--       • l'auteur voit ses propres requêtes ;
--       • administrateurs / pasteurs (admin, super_admin) voient tout ;
--       • les responsables d'équipe (group_leader) ne voient que les
--         requêtes marquées « prayer_team » (équipe d'intercession).
--  2. pastoral_requests_update / volunteer_signups_select utilisaient les
--     rôles inexistants 'pastor' et 'leader' (contrainte CHECK de
--     church_members) : super_admin et group_leader en étaient exclus.
--  3. attendance_records_insert (20261028000001) autorisait n'importe quel
--     membre à émarger, contournant ec_attendance_insert (20261022000002,
--     réservé admin / super_admin / group_leader / responsable de campagne).
--     Les politiques permissives s'additionnant (OR), on la supprime.
--  4. pastoral_requests_insert : l'auteur ne peut plus déposer une requête
--     au nom d'un autre compte (user_id NULL ou = auth.uid()).
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. REQUÊTES PASTORALES : confidentialité par rôle
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.pastoral_requests') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS "pastoral_requests_select" ON public.pastoral_requests';
        EXECUTE $p$
            CREATE POLICY "pastoral_requests_select" ON public.pastoral_requests
                FOR SELECT TO authenticated
                USING (
                    public.is_church_member(church_id)
                    AND (
                        user_id = auth.uid()
                        OR public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
                        OR (
                            confidentiality = 'prayer_team'
                            AND public.has_church_role(church_id, ARRAY['group_leader'])
                        )
                    )
                )
        $p$;

        EXECUTE 'DROP POLICY IF EXISTS "pastoral_requests_insert" ON public.pastoral_requests';
        EXECUTE $p$
            CREATE POLICY "pastoral_requests_insert" ON public.pastoral_requests
                FOR INSERT TO authenticated
                WITH CHECK (
                    public.is_church_member(church_id)
                    AND (user_id IS NULL OR user_id = auth.uid())
                )
        $p$;

        EXECUTE 'DROP POLICY IF EXISTS "pastoral_requests_update" ON public.pastoral_requests';
        EXECUTE $p$
            CREATE POLICY "pastoral_requests_update" ON public.pastoral_requests
                FOR UPDATE TO authenticated
                USING (
                    public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
                    OR (
                        confidentiality = 'prayer_team'
                        AND public.has_church_role(church_id, ARRAY['group_leader'])
                    )
                )
                WITH CHECK (
                    public.has_church_role(church_id, ARRAY['admin', 'super_admin'])
                    OR (
                        confidentiality = 'prayer_team'
                        AND public.has_church_role(church_id, ARRAY['group_leader'])
                    )
                )
        $p$;
    END IF;
END $$;

-- --------------------------------------------------------------------
-- 2. BÉNÉVOLAT : lecture des inscriptions par l'encadrement réel
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.volunteer_signups') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS "volunteer_signups_select" ON public.volunteer_signups';
        EXECUTE $p$
            CREATE POLICY "volunteer_signups_select" ON public.volunteer_signups
                FOR SELECT TO authenticated
                USING (
                    user_id = auth.uid()
                    OR public.has_church_role(church_id, ARRAY['admin', 'super_admin', 'group_leader'])
                )
        $p$;
    END IF;
END $$;

-- --------------------------------------------------------------------
-- 3. ÉMARGEMENT : suppression de la politique trop permissive
--    (ec_attendance_insert reste l'unique règle d'insertion)
-- --------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.attendance_records') IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM pg_policies
           WHERE schemaname = 'public'
             AND tablename = 'attendance_records'
             AND policyname = 'ec_attendance_insert'
       ) THEN
        EXECUTE 'DROP POLICY IF EXISTS "attendance_records_insert" ON public.attendance_records';
    END IF;
END $$;

-- Rechargement du cache de schéma de l'API (PostgREST)
NOTIFY pgrst, 'reload schema';
