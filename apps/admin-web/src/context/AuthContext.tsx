// ====================================================================
// ÉVANGILE CONNECT — CONTEXTE D'AUTHENTIFICATION (ADMIN WEB)
// - Session Supabase réelle (rafraîchissement automatique du jeton).
// - Rôle d'église lu dans church_members (RLS), jamais choisi côté client.
// - Rôle plateforme indépendant du rôle local.
// - Détection d'expiration de session et déconnexion propre.
// ====================================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { platformRoleOf } from '../lib/platformAccess';
import type { Church, Membership, Profile, SuperAdminRole } from '../types';
import { canManageChurch, ChurchRole, getPermissions, getRoleLabel, normalizeRole, Permissions } from '../lib/permissions';

const ACTIVE_CHURCH_KEY = 'evangile_admin_active_church';
interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  memberships: Membership[];
  activeChurch: Church | null;
  churchRole: string | null;
  normalizedRole: ChurchRole;
  isChurchAdmin: boolean;
  platformRole: SuperAdminRole | null;
  isPlatformAdmin: boolean;
  permissions: Permissions;
  roleLabel: string;
  loading: boolean;
  contextError: string | null;
  sessionExpired: boolean;
  signOut: () => Promise<void>;
  switchChurch: (churchId: string) => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>.');
  return ctx;
};

/** Variante garantissant une église active (pages de l'espace église). */
export const useChurch = () => {
  const auth = useAuth();
  if (!auth.activeChurch || !auth.user) throw new Error('Aucune église active.');
  return { ...auth, church: auth.activeChurch, churchId: auth.activeChurch.id, userId: auth.user.id };
};

function readActiveChurch(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CHURCH_KEY);
  } catch {
    return null;
  }
}
function writeActiveChurch(id: string | null) {
  try {
    if (id) localStorage.setItem(ACTIVE_CHURCH_KEY, id);
    else localStorage.removeItem(ACTIVE_CHURCH_KEY);
  } catch {
    /* ignore */
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeChurchId, setActiveChurchId] = useState<string | null>(readActiveChurch());
  const [platformRole, setPlatformRole] = useState<SuperAdminRole | null>(null);
  const isPlatformAdmin = platformRole !== null;
  const [loading, setLoading] = useState(true);
  const [contextError, setContextError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const manualSignOut = useRef(false);
  const loadedFor = useRef<string | null>(null);

  const loadUserContext = useCallback(async (userId: string) => {
    setContextError(null);
    try {
      const [profRes, memRes, saRes] = await Promise.all([
        supabase.from('profiles').select('id, email, full_name, phone, avatar_url, created_at').eq('id', userId).maybeSingle(),
        supabase
          .from('church_members')
          .select('*, church:churches(*)')
          .eq('user_id', userId)
          .order('created_at', { ascending: true }),
        supabase.rpc('current_platform_role'),
      ]);

      if (loadedFor.current !== userId) return;
      if (profRes.error) throw profRes.error;
      if (memRes.error) throw memRes.error;

      setProfile((profRes.data as Profile | null) ?? null);
      const list = ((memRes.data ?? []) as unknown as Membership[]).map((m) => ({
        ...m,
        church: Array.isArray(m.church) ? (m.church[0] ?? null) : m.church,
      }));
      setMemberships(list);
      // La RPC peut être absente si la migration SaaS n'est pas appliquée : accès refusé par défaut.
      setPlatformRole(saRes.error ? null : platformRoleOf(saRes.data));

      const usable = list.filter((m) => m.status === 'active' && m.church && m.church.is_active !== false);
      setActiveChurchId((current) => {
        const keep = usable.find((m) => m.church_id === current);
        const next = keep?.church_id ?? usable[0]?.church_id ?? null;
        writeActiveChurch(next);
        return next;
      });
    } catch (e: any) {
      if (loadedFor.current !== userId) return;
      setContextError(e?.message ?? 'Erreur de chargement du profil.');
    } finally {
      if (loadedFor.current === userId) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // onAuthStateChange émet INITIAL_SESSION au montage (supabase-js v2).
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'SIGNED_OUT') {
        if (!manualSignOut.current) setSessionExpired(true);
        manualSignOut.current = false;
        loadedFor.current = null;
        setProfile(null);
        setMemberships([]);
        setPlatformRole(null);
        queryClient.clear();
        setLoading(false);
        return;
      }
      if (next?.user) {
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') setSessionExpired(false);
        if (loadedFor.current !== next.user.id) {
          queryClient.clear();
          setProfile(null);
          setMemberships([]);
          setPlatformRole(null);
          loadedFor.current = next.user.id;
          setLoading(true);
          const uid = next.user.id;
          // Différé : ne jamais appeler Supabase de manière synchrone dans ce callback.
          setTimeout(() => void loadUserContext(uid), 0);
        }
      } else {
        setLoading(false);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [loadUserContext, queryClient]);

  const signOut = useCallback(async () => {
    loadedFor.current = null;
    manualSignOut.current = true;
    writeActiveChurch(null);
    try {
      await supabase.auth.signOut();
    } finally {
      queryClient.clear();
      setSession(null);
      setProfile(null);
      setMemberships([]);
      setPlatformRole(null);
      setSessionExpired(false);
    }
  }, [queryClient]);

  const switchChurch = useCallback(
    (churchId: string) => {
      const target = memberships.find((m) => m.church_id === churchId && m.status === 'active');
      if (!target?.church || target.church.is_active === false) return;
      setActiveChurchId(churchId);
      writeActiveChurch(churchId);
      // Purge du cache : aucune donnée de l'église précédente ne reste affichée.
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'saas' });
    },
    [memberships, queryClient],
  );

  const refresh = useCallback(async () => {
    const uid = session?.user?.id;
    if (uid) await loadUserContext(uid);
  }, [session, loadUserContext]);

  useEffect(() => {
    if (!session?.user) return;
    const sync = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [session, refresh]);

  const activeMembership = useMemo(
    () => memberships.find((m) => m.church_id === activeChurchId && m.status === 'active' && m.church && m.church.is_active !== false) ?? null,
    [memberships, activeChurchId],
  );

  const churchRole = activeMembership?.role ?? null;
  const normalizedRole = normalizeRole(churchRole);

  const value = useMemo<AuthContextType>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      memberships,
      activeChurch: activeMembership?.church ?? null,
      churchRole,
      normalizedRole,
      isChurchAdmin: canManageChurch(normalizedRole) && !!activeMembership,
      isPlatformAdmin,
      platformRole,
      permissions: activeMembership ? getPermissions(activeMembership.role, activeMembership.denied_permissions) : getPermissions(null),
      roleLabel: getRoleLabel(normalizedRole),
      loading,
      contextError,
      sessionExpired,
      signOut,
      switchChurch,
      refresh,
    }),
    [
      session,
      profile,
      memberships,
      activeMembership,
      churchRole,
      normalizedRole,
      isPlatformAdmin,
      platformRole,
      loading,
      contextError,
      sessionExpired,
      signOut,
      switchChurch,
      refresh,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
