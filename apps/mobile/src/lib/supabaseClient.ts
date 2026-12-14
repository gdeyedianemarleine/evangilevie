// ====================================================================
// ÉVANGILE CONNECT — CLIENT SUPABASE (MOBILE)
// Seule la clé publique « anon » est utilisée côté application.
// La clé `service_role` reste exclusivement dans les Edge Functions.
// L'isolation multi-tenant est garantie par les politiques RLS.
// ====================================================================

import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { supabaseUrl, supabaseAnonKey, isSupabaseConfigured } from './config';
export { supabaseUrl, supabaseAnonKey, isSupabaseConfigured };

const SESSION_STORAGE_KEY = 'evangile_supabase_session';

const secureStorage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      if (Platform.OS === 'web') {
        return globalThis.localStorage?.getItem(key) ?? null;
      }
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      if (Platform.OS === 'web') {
        globalThis.localStorage?.setItem(key, value);
        return;
      }
      await SecureStore.setItemAsync(key, value);
    } catch {}
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      if (Platform.OS === 'web') {
        globalThis.localStorage?.removeItem(key);
        return;
      }
      await SecureStore.deleteItemAsync(key);
    } catch {}
  },
};

export const supabase = createClient(supabaseUrl || 'http://localhost:54321', supabaseAnonKey || 'missing-public-key', {
  auth: {
    storage: secureStorage,
    storageKey: SESSION_STORAGE_KEY,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: {
    headers: { 'X-Client-Info': 'evangile-connect-mobile' },
  },
});
