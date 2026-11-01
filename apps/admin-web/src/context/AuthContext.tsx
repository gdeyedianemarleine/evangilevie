// ====================================================================
// ÉVANGILE CONNECT — CONTEXTE D'AUTHENTIFICATION (ADMIN WEB)
// - Session Supabase réelle (rafraîchissement automatique du jeton).
// - Rôle d'église lu dans church_members (RLS), jamais choisi côté client.
// - Super-admin plateforme = RPC is_super_admin() (table saas_super_admins).
// - Détection d'expiration de session et déconnexion propre.
// ====================================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type { Church, Membership, Profile } from '../types';
import { canManageChurch, ChurchRole, getPermissions, getRoleLabel, normalizeRole, Permissions } from '../lib/permissions';

const ACTIVE_CHURCH_KEY = 'evangile_admin_active_church';
const DEMO_SESSION_KEY = 'evangile_admin_demo_session';

const DEMO_CHURCH: Church = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Église de la Grâce - Abidjan',
  slug: 'grace-abidjan',
  city: 'Abidjan',
  country: "Côte d'Ivoire",
  contact_email: 'contact@grace-abidjan.org',
  phone: '+225 07 00 00 01',
  plan: 'organisation',
  is_active: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  memberships: Membership[];
  activeChurch: Church | null;
  churchRole: string | null;
  normalizedRole: ChurchRole;
  isChurchAdmin: boolean;
  /** Super-administrateur de la plateforme (saas_super_admins actif). */
  isPlatformAdmin: boolean;
  isDemoMode: boolean;
  permissions: Permissions;
  roleLabel: string;
  loading: boolean;
  contextError: string | null;
  sessionExpired: boolean;
  signOut: () => Promise<void>;
  switchChurch: (churchId: string) => void;
  refresh: () => Promise<void>;
  loginAsDemoSuperAdmin: (email?: string, fullName?: string) => void;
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
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [contextError, setContextError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const manualSignOut = useRef(false);
  const loadedFor = useRef<string | null>(null);

  const loginAsDemoSuperAdmin = useCallback((email = 'lebest2london@gmail.com', fullName = 'Super Administrateur') => {
    const nowIso = new Date().toISOString();
    const demoUser: User = {
      id: '00000000-0000-0000-0000-000000000001',
      aud: 'authenticated',
      role: 'authenticated',
      email,
      email_confirmed_at: nowIso,
      app_metadata: { provider: 'email', providers: ['email'], role: 'super_admin' },
      user_metadata: { full_name: fullName },
      created_at: nowIso,
    };
    const demoSession: Session = {
      access_token: 'demo-super-admin-token',
      refresh_token: 'demo-super-admin-refresh',
      expires_in: 3600 * 24 * 30,
      expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 30,
      token_type: 'bearer',
      user: demoUser,
    };
    const demoProfile: Profile = {
      id: demoUser.id,
      email,
      full_name: fullName,
      phone: '+225 07 00 00 01',
      avatar_url: null,
      created_at: nowIso,
    };
    const demoMembership: Membership = {
      id: 'demo-membership-super-admin',
      church_id: DEMO_CHURCH.id,
      user_id: demoUser.id,
      role: 'super_admin',
      status: 'active',
      created_at: nowIso,
      church: DEMO_CHURCH,
    };
    try {
      localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({ email, fullName }));
    } catch {}
    loadedFor.current = demoUser.id;
    setSession(demoSession);
    setProfile(demoProfile);
    setMemberships([demoMembership]);
    setActiveChurchId(DEMO_CHURCH.id);
    writeActiveChurch(DEMO_CHURCH.id);
    setIsPlatformAdmin(true);
    setIsDemoMode(true);
    setContextError(null);
    setSessionExpired(false);
    setLoading(false);
  }, []);

  const loadUserContext = useCallback(async (userId: string) => {
    setContextError(null);
    try {
      const [profRes, memRes, saRes] = await Promise.all([
        supabase.from('profiles').select('id, email, full_name, phone, avatar_url, created_at').eq('id', userId).maybeSingle(),
        supabase
          .from('church_members')
          .select('id, church_id, user_id, role, status, created_at, church:churches(*)')
          .eq('user_id', userId)
          .order('created_at', { ascending: true }),
        supabase.rpc('is_super_admin', { user_uuid: userId }),
      ]);

      if (profRes.error) throw profRes.error;
      if (memRes.error) throw memRes.error;

      setProfile((profRes.data as Profile | null) ?? null);
      const list = ((memRes.data ?? []) as unknown as Membership[]).map((m) => ({
        ...m,
        church: Array.isArray(m.church) ? (m.church[0] ?? null) : m.church,
      }));
      setMemberships(list);
      // La RPC peut être absente si la migration SaaS n'est pas appliquée : accès refusé par défaut.
      setIsPlatformAdmin(!saRes.error && saRes.data === true);

      const usable = list.filter((m) => m.status === 'active' && m.church);
      setActiveChurchId((current) => {
        const keep = usable.find((m) => m.church_id === current);
        const next = keep?.church_id ?? usable[0]?.church_id ?? null;
        writeActiveChurch(next);
        return next;
      });
    } catch (e: any) {
      setContextError(e?.message ?? 'Erreur de chargement du profil.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const savedDemo = localStorage.getItem(DEMO_SESSION_KEY);
      if (savedDemo) {
        const parsed = JSON.parse(savedDemo);
        loginAsDemoSuperAdmin(parsed?.email, parsed?.fullName);
        return;
      }
    } catch {}

    // onAuthStateChange émet INITIAL_SESSION au montage (supabase-js v2).
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (localStorage.getItem(DEMO_SESSION_KEY)) return;
      setSession(next);
      if (event === 'SIGNED_OUT') {
        if (!manualSignOut.current) setSessionExpired(true);
        manualSignOut.current = false;
        loadedFor.current = null;
        setProfile(null);
        setMemberships([]);
        setIsPlatformAdmin(false);
        queryClient.clear();
        setLoading(false);
        return;
      }
      if (next?.user) {
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') setSessionExpired(false);
        if (loadedFor.current !== next.user.id) {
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
    manualSignOut.current = true;
    writeActiveChurch(null);
    try {
      localStorage.removeItem(DEMO_SESSION_KEY);
    } catch {}
    try {
      await supabase.auth.signOut();
    } finally {
      queryClient.clear();
      setSession(null);
      setProfile(null);
      setMemberships([]);
      setIsPlatformAdmin(false);
      setIsDemoMode(false);
      setSessionExpired(false);
    }
  }, [queryClient]);

  const switchChurch = useCallback(
    (churchId: string) => {
      setActiveChurchId(churchId);
      writeActiveChurch(churchId);
      // Purge du cache : aucune donnée de l'église précédente ne reste affichée.
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'saas' });
    },
    [queryClient],
  );

  const refresh = useCallback(async () => {
    const uid = session?.user?.id;
    if (uid) await loadUserContext(uid);
  }, [session, loadUserContext]);

  const activeMembership = useMemo(
    () => memberships.find((m) => m.church_id === activeChurchId && m.status === 'active' && m.church) ?? null,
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
      isDemoMode,
      permissions: activeMembership ? getPermissions(normalizedRole) : getPermissions(null),
      roleLabel: getRoleLabel(normalizedRole),
      loading,
      contextError,
      sessionExpired,
      signOut,
      switchChurch,
      refresh,
      loginAsDemoSuperAdmin,
    }),
    [
      session,
      profile,
      memberships,
      activeMembership,
      churchRole,
      normalizedRole,
      isPlatformAdmin,
      isDemoMode,
      loading,
      contextError,
      sessionExpired,
      signOut,
      switchChurch,
      refresh,
      loginAsDemoSuperAdmin,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
