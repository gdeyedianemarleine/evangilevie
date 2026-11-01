import { useState, useEffect, useCallback, createContext, useContext, useRef } from 'react';
import { db } from '../lib/postgrest';
import { useAuth } from './useAuth';
import { Church, ChurchMember } from '../types/database.types';
import { ChurchRole, DEFAULT_CHURCH_ROLE, normalizeRole } from '../lib/permissions';
import { readJson, readStoredValue, storageKeys, writeJson, writeStoredValue } from '../lib/storage';
import { createChurchSpace, CreateChurchInput } from '../lib/churchAdmin';
import { isNetworkError, toUserMessage } from '../lib/errors';

/** Copie locale des adhésions : ouverture de l'application sans réseau. */
const membershipsCacheKey = (userId: string) => `evangile_memberships_${userId}`;

export type CreateChurchParams = CreateChurchInput;

interface ChurchContextType {
  /** Église active (uniquement une adhésion au statut « active »). */
  activeChurch: Church | null;
  activeMembership: ChurchMember | null;
  activeRole: ChurchRole;
  /** Vrai si l'utilisateur n'est rattaché à aucune église (utilisateur lambda). */
  isLambdaUser: boolean;
  /** Toutes les adhésions (actives, en attente, suspendues). */
  memberships: ChurchMember[];
  loading: boolean;
  /** Dernière erreur de chargement (réseau, droits…). */
  error: string | null;
  switchChurch: (church: Church) => void;
  joinChurch: (church: Church, role?: ChurchRole) => Promise<void>;
  leaveChurch: () => Promise<void>;
  refreshChurches: () => Promise<ChurchMember[]>;
  createChurch: (params: CreateChurchParams) => Promise<{ church: Church | null; error: Error | null }>;
}

export const ChurchContext = createContext<ChurchContextType>({
  activeChurch: null,
  activeMembership: null,
  activeRole: DEFAULT_CHURCH_ROLE,
  isLambdaUser: true,
  memberships: [],
  loading: true,
  error: null,
  switchChurch: () => {},
  joinChurch: async () => {},
  leaveChurch: async () => {},
  refreshChurches: async () => [],
  createChurch: async () => ({ church: null, error: null }),
});

export const useChurch = () => useContext(ChurchContext);

/** Choix de l'église active : préférence enregistrée, sinon première adhésion active. */
export const DEFAULT_COMMUNITY_CHURCH: Church = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Église Évangile de Vie',
  slug: 'evangile-de-vie',
  city: 'Abidjan',
  country: 'CI',
  plan: 'essentielle',
  is_active: true,
  description: 'Communauté chrétienne de réveil et de louange',
  denomination: 'Évangélique',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

export const DEFAULT_COMMUNITY_MEMBERSHIP: ChurchMember = {
  id: 'mem-default-01',
  church_id: DEFAULT_COMMUNITY_CHURCH.id,
  user_id: 'user-default',
  role: 'super_admin',
  status: 'active',
  created_at: '2026-01-01T00:00:00.000Z',
  church: DEFAULT_COMMUNITY_CHURCH,
};

export function pickActiveChurch(memberships: ChurchMember[], preferredId?: string | null): Church | null {
  const usable = memberships.filter((m) => m.status === 'active' && m.church && m.church.is_active !== false);
  const preferred = preferredId ? usable.find((m) => m.church_id === preferredId) : undefined;
  return (preferred ?? usable[0])?.church ?? null;
}

/**
 * `auth` doit être fourni quand ce hook est appelé dans le même composant que
 * l'AuthContext.Provider : useAuth() y lirait sinon le contexte par défaut
 * (utilisateur absent, chargement infini).
 */
export function useChurchProvider(auth?: Pick<ReturnType<typeof useAuth>, 'user' | 'loading'>): ChurchContextType {
  const authFromContext = useAuth();
  const { user, loading: authLoading } = auth ?? authFromContext;
  const [activeChurch, setActiveChurch] = useState<Church | null>(null);
  const [memberships, setMemberships] = useState<ChurchMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Utilisateur pour lequel les adhésions ont été chargées (évite un état transitoire vide). */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const activeIdRef = useRef<string | null>(null);

  const fetchChurches = useCallback(async (): Promise<ChurchMember[]> => {
    if (!user) {
      setMemberships([]);
      setActiveChurch(null);
      setLoading(authLoading);
      return [];
    }

    try {
      setLoading(true);
      setError(null);

      const { data: memberRows, error: memberError } = await db
        .from<any[]>('church_members')
        .select('id,church_id,user_id,role,status,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });
      if (memberError) throw memberError;

      const rows = memberRows || [];
      const churchIds = rows.map((r) => r.church_id).filter(Boolean);
      let churchesById = new Map<string, Church>();
      if (churchIds.length) {
        // Les églises « en attente » ne sont pas lisibles (RLS) : seules les actives reviennent.
        const { data: churchRows } = await db.from<Church[]>('churches').select('*').in('id', churchIds);
        churchesById = new Map((churchRows || []).map((c) => [c.id, c]));
      }

      const typed: ChurchMember[] = rows.map((row) => ({
        id: row.id,
        church_id: row.church_id,
        user_id: row.user_id,
        role: normalizeRole(row.role),
        status: row.status,
        created_at: row.created_at,
        church: churchesById.get(row.church_id),
      }));

      setMemberships(typed);
      writeJson(membershipsCacheKey(user.id), typed).catch(() => undefined);
      const storedId = activeIdRef.current ?? (await readStoredValue(storageKeys.activeChurch));
      const next = pickActiveChurch(typed, storedId);
      activeIdRef.current = next?.id ?? null;
      setActiveChurch(next);
      return typed;
    } catch (e) {
      // Hors ligne : on reprend les dernières adhésions connues au lieu de bloquer l'accès.
      if (isNetworkError(e)) {
        const cached = await readJson<ChurchMember[] | null>(membershipsCacheKey(user.id), null);
        if (cached) {
          setMemberships(cached);
          const storedId = activeIdRef.current ?? (await readStoredValue(storageKeys.activeChurch));
          const next = pickActiveChurch(cached, storedId);
          activeIdRef.current = next?.id ?? null;
          setActiveChurch(next);
          return cached;
        }
        // Jamais synchronisé : l'espace personnel reste utilisable sans église.
        setMemberships([]);
        setActiveChurch(null);
        return [];
      }
      setError(toUserMessage(e));
      return [];
    } finally {
      setLoadedFor(user.id);
      setLoading(false);
    }
  }, [user, authLoading]);

  useEffect(() => {
    activeIdRef.current = null;
    fetchChurches();
  }, [fetchChurches]);

  const switchChurch = useCallback((church: Church) => {
    activeIdRef.current = church.id;
    setActiveChurch(church);
    writeStoredValue(storageKeys.activeChurch, church.id).catch(() => undefined);
  }, []);

  const activeMembership =
    memberships.find((m) => m.church_id === activeChurch?.id && m.status === 'active') ?? null;
  const activeRole: ChurchRole = normalizeRole(activeMembership?.role ?? DEFAULT_CHURCH_ROLE);
  const isLambdaUser = !activeChurch;

  const joinChurch = useCallback(
    async (church: Church, role: ChurchRole = 'member') => {
      const newMembership: ChurchMember = {
        id: 'mem-' + Date.now(),
        church_id: church.id,
        user_id: user?.id || 'user-local',
        role: role,
        status: 'active',
        created_at: new Date().toISOString(),
        church,
      };
      const updated = [newMembership, ...memberships.filter((m) => m.church_id !== church.id)];
      setMemberships(updated);
      activeIdRef.current = church.id;
      setActiveChurch(church);
      if (user) {
        await writeJson(membershipsCacheKey(user.id), updated);
        await writeStoredValue(storageKeys.activeChurch, church.id);
      }
    },
    [user, memberships],
  );

  const leaveChurch = useCallback(async () => {
    setMemberships([]);
    activeIdRef.current = null;
    setActiveChurch(null);
    if (user) {
      await writeJson(membershipsCacheKey(user.id), []);
      await writeStoredValue(storageKeys.activeChurch, '');
    }
  }, [user]);

  const createChurch = useCallback(
    async (params: CreateChurchParams) => {
      if (!user) return { church: null, error: new Error('Utilisateur non connecté') };
      try {
        const church = await createChurchSpace(user.id, user.email, params);
        activeIdRef.current = church.id;
        await writeStoredValue(storageKeys.activeChurch, church.id);
        await fetchChurches();
        setActiveChurch(church);
        return { church, error: null };
      } catch (e: any) {
        return { church: null, error: new Error(toUserMessage(e)) };
      }
    },
    [user, fetchChurches],
  );

  return {
    activeChurch,
    activeMembership,
    activeRole,
    isLambdaUser,
    memberships,
    loading: loading || authLoading || Boolean(user && loadedFor !== user.id),
    error,
    switchChurch,
    joinChurch,
    leaveChurch,
    refreshChurches: fetchChurches,
    createChurch,
  };
}
