// ====================================================================
// ÉVANGILE CONNECT — CONFIGURATION PUBLIQUE
// Seules l'URL du projet et la clé publique « anon » sont exposées.
// La clé `service_role` ne doit JAMAIS figurer dans l'application.
// ====================================================================

export const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const key = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
export const supabaseAnonKey = key.startsWith('sb_secret_') ? '' : key;
export const isSupabaseConfigured = Boolean(
  /^https?:\/\//.test(supabaseUrl) && supabaseAnonKey && !supabaseAnonKey.startsWith('placeholder'),
);

/** API biblique libre (getBible.net) — traduction Louis Segond 1910, domaine public. */
export const BIBLE_API_BASE = 'https://api.getbible.net/v2';
export const BIBLE_TRANSLATION = 'ls1910';
export const BIBLE_TRANSLATION_LABEL = 'Louis Segond 1910';
