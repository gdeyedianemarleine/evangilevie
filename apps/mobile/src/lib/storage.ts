// ====================================================================
// ÉVANGILE CONNECT — STOCKAGE LOCAL SÉCURISÉ
// Natif : expo-secure-store (chiffré). Web : localStorage.
// Repli mémoire si le stockage est indisponible (navigation privée…).
// ====================================================================

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const memoryStore: Record<string, string> = {};

/** SecureStore n'accepte que [A-Za-z0-9._-] dans les clés. */
function safeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

export async function readStoredValue(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
    } catch {}
    return memoryStore[key] ?? null;
  }
  try {
    return await SecureStore.getItemAsync(safeKey(key));
  } catch {
    return memoryStore[key] ?? null;
  }
}

export async function writeStoredValue(key: string, value: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof localStorage !== 'undefined') {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
        return;
      }
    } catch {}
    if (value === null) delete memoryStore[key];
    else memoryStore[key] = value;
    return;
  }
  try {
    if (value === null) await SecureStore.deleteItemAsync(safeKey(key));
    else await SecureStore.setItemAsync(safeKey(key), value);
  } catch {
    if (value === null) delete memoryStore[key];
    else memoryStore[key] = value;
  }
}

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await readStoredValue(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  await writeStoredValue(key, value === null || value === undefined ? null : JSON.stringify(value));
}

export const storageKeys = {
  session: 'evangile_supabase_session',
  legacyToken: 'evangile_auth_token',
  activeChurch: 'evangile_active_church_id',
  bibleHistory: 'evangile_bible_history',
  bibleLastRead: 'evangile_bible_last_read',
  bibleFontSize: 'evangile_bible_font_size',
  reminderPreference: 'evangile_in_app_reminders',
} as const;
