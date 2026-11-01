import { useState, useEffect, useCallback, createContext, useContext } from 'react';
import * as auth from '../lib/auth';
import { db } from '../lib/postgrest';
import { clearOfflineCache } from '../lib/queryClient';
import { Profile } from '../types/database.types';

export type AuthUser = auth.AuthUser;
export type Session = auth.AuthSession;

interface AuthContextType {
  session: Session | null;
  user: AuthUser | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  /** Recharge la session locale et le profil. */
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  signOut: async () => {},
  refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function useAuthProvider(): AuthContextType {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (userId: string) => {
    try {
      const { data, error } = await db.from<Profile>('profiles').select('*').eq('id', userId).maybeSingle();
      if (!error && data) setProfile(data);
    } catch {}
  }, []);

  useEffect(() => {
    let active = true;

    auth.initAuth().then((initial) => {
      if (!active) return;
      setSession(initial);
      setLoading(false);
      if (initial?.user?.id) {
        fetchProfile(initial.user.id);
        // Validation silencieuse côté serveur (purge la session si révoquée).
        auth.fetchCurrentUser().catch(() => undefined);
      }
    });

    const unsubscribe = auth.onAuthChange((next) => {
      if (!active) return;
      setSession((prev) => {
        if (next?.user?.id && next.user.id !== prev?.user?.id) fetchProfile(next.user.id);
        if (!next) setProfile(null);
        return next;
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [fetchProfile]);

  const signOut = useCallback(async () => {
    await auth.signOut();
    // Les données hors ligne d'un compte ne doivent jamais être visibles par un autre.
    await clearOfflineCache();
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const current = await auth.initAuth();
    setSession(auth.getCurrentSession() ?? current);
    const id = auth.getCurrentSession()?.user?.id;
    if (id) await fetchProfile(id);
  }, [fetchProfile]);

  return {
    session,
    user: session?.user ?? null,
    profile,
    loading,
    signOut,
    refreshProfile,
  };
}
