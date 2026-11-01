// ====================================================================
// ÉVANGILE CONNECT — FAÇADE SUPABASE (MOBILE)
// Authentification via l'API GoTrue (clé publique « anon ») avec
// session persistée et rafraîchissement automatique (lib/auth.ts).
// Les données passent par PostgREST + RLS (lib/postgrest.ts).
// ====================================================================

import * as auth from './auth';
import { api } from './api';
import { db } from './postgrest';
import { supabaseUrl, isSupabaseConfigured } from './config';

export { supabaseUrl, isSupabaseConfigured };

export const supabase = {
  auth: {
    signInWithPassword: async (params: { email?: string; phone?: string; password: string }) => {
      try {
        const session = await auth.signInWithPassword(params);
        return { data: { session, user: session.user }, error: null };
      } catch (error: any) {
        return { data: null, error };
      }
    },
    signUp: async (params: {
      email?: string;
      phone?: string;
      password: string;
      options?: { data?: { full_name?: string } };
    }) => {
      try {
        const result = await auth.signUp({ ...params, fullName: params.options?.data?.full_name });
        return { data: result, error: null };
      } catch (error: any) {
        return { data: null, error };
      }
    },
    signOut: async () => {
      await auth.signOut();
      return { error: null };
    },
    resetPassword: async (params: { email: string }) => {
      try {
        await auth.requestPasswordReset(params.email);
        return { data: { success: true }, error: null };
      } catch (error: any) {
        return { data: null, error };
      }
    },
    getSession: async () => {
      const session = await auth.initAuth();
      return { data: { session }, error: null };
    },
    onAuthStateChange: (callback: (event: string, session: auth.AuthSession | null) => void) => {
      const unsubscribe = auth.onAuthChange((session) =>
        callback(session ? 'SIGNED_IN' : 'SIGNED_OUT', session),
      );
      return { data: { subscription: { unsubscribe } } };
    },
  },
  from: db.from,
  rpc: db.rpc,
};

export { api };
