import { useState, useEffect, useCallback, createContext, useContext, useRef } from 'react';
import { AppState } from 'react-native';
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
  refreshChurches: async () => [],
  createChurch: async () => ({ church: null, error: null }),
});

export const useChurch = () => useContext(ChurchContext);

/** Choix de l'église active : préférence enregistrée, sinon première adhésion active. */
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

  const requestId = useRef(0);
  const fetchChurches = useCallback(async (background = false): Promise<ChurchMember[]> => {
    const request = ++requestId.current;
    if (!user) {
      setMemberships([]);
      setActiveChurch(null);
      setLoading(authLoading);
      return [];
    }

    try {
      if (!background) setLoading(true);
      setError(null);

      const { data: memberRows, error: memberError } = await db
        .from<any[]>('church_members')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });
      if (memberError) throw memberError;

      const rows = memberRows || [];
      const churchIds = rows.map((r) => r.church_id).filter(Boolean);
      let churchesById = new Map<string, Church>();
      if (churchIds.length) {
        // Les églises « en attente » ne sont pas lisibles (RLS) : seules les actives reviennent.
        const { data: churchRows, error: churchError } = await db.from<Church[]>('churches').select('*').in('id', churchIds);
        if (churchError) throw churchError;
        churchesById = new Map((churchRows || []).map((c) => [c.id, c]));
      }

      const typed: ChurchMember[] = rows.map((row) => ({
        id: row.id,
        church_id: row.church_id,
        user_id: row.user_id,
        role: normalizeRole(row.role),
        denied_permissions: row.denied_permissions ?? [],
        status: row.status,
        created_at: row.created_at,
        church: churchesById.get(row.church_id),
      }));

      if (request !== requestId.current) return [];
      setMemberships(typed);
      writeJson(membershipsCacheKey(user.id), typed).catch(() => undefined);
      const storedId = activeIdRef.current ?? (await readStoredValue(storageKeys.activeChurch));
      if (request !== requestId.current) return [];
      const next = pickActiveChurch(typed, storedId);
      activeIdRef.current = next?.id ?? null;
      setActiveChurch(next);
      return typed;
    } catch (e) {
      if (request !== requestId.current) return [];
      // Hors ligne : on reprend les dernières adhésions connues au lieu de bloquer l'accès.
      if (isNetworkError(e)) {
        const stored = await readJson<ChurchMember[] | null>(membershipsCacheKey(user.id), null);
        if (request !== requestId.current) return [];
        const cached = stored?.filter((m) => m.user_id === user.id && !m.id.startsWith('mem-'));
        if (cached) {
          setMemberships(cached);
          const storedId = activeIdRef.current ?? (await readStoredValue(storageKeys.activeChurch));
          if (request !== requestId.current) return [];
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
      setMemberships([]);
      setActiveChurch(null);
      setError(toUserMessage(e));
      return [];
    } finally {
      if (request === requestId.current) {
        setLoadedFor(user.id);
        setLoading(false);
      }
    }
  }, [user, authLoading]);

  useEffect(() => {
    activeIdRef.current = null;
    setMemberships([]);
    setActiveChurch(null);
    void fetchChurches();
    return () => { requestId.current++; };
  }, [fetchChurches]);

  useEffect(() => {
    if (!user || !AppState?.addEventListener) return;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void fetchChurches(true);
    });
    return () => subscription.remove();
  }, [fetchChurches, user]);

  const switchChurch = useCallback((church: Church) => {
    const membership = memberships.find((m) => m.church_id === church.id && m.status === 'active');
    if (!membership?.church || membership.church.is_active === false) return;
    activeIdRef.current = church.id;
    setActiveChurch(membership.church);
    writeStoredValue(storageKeys.activeChurch, church.id).catch(() => undefined);
  }, [memberships]);

  const activeMembership =
    memberships.find((m) => m.church_id === activeChurch?.id && m.status === 'active') ?? null;
  const activeRole: ChurchRole = normalizeRole(activeMembership?.role ?? DEFAULT_CHURCH_ROLE);
  const isLambdaUser = !activeChurch;

  const createChurch = useCallback(
    async (params: CreateChurchParams) => {
      if (!user) return { church: null, error: new Error('Utilisateur non connecté') };
      try {
        const church = await createChurchSpace(user.id, user.email, params);
        activeIdRef.current = church.id;
        await writeStoredValue(storageKeys.activeChurch, church.id);
        await fetchChurches();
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
    refreshChurches: fetchChurches,
    createChurch,
  };
}
