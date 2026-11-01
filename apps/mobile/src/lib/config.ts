// ====================================================================
// ÉVANGILE CONNECT — CONFIGURATION PUBLIQUE
// Seules l'URL du projet et la clé publique « anon » sont exposées.
// La clé `service_role` ne doit JAMAIS figurer dans l'application.
// ====================================================================

export const supabaseUrl: string = (
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://olsickdlwlsnbvlysuan.supabase.co'
).replace(/\/+$/, '');

export const supabaseAnonKey: string =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9sc2lja2Rsd2xzbmJ2bHlzdWFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0NzE1NjMsImV4cCI6MjEwODA0NzU2M30.eq1F_LcViizlNSbm0ayX81ODfx8PLsgNkwiM14Ioyy8';

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabaseAnonKey && !supabaseAnonKey.startsWith('placeholder'),
);

/** API biblique libre (getBible.net) — traduction Louis Segond 1910, domaine public. */
export const BIBLE_API_BASE = 'https://api.getbible.net/v2';
export const BIBLE_TRANSLATION = 'ls1910';
export const BIBLE_TRANSLATION_LABEL = 'Louis Segond 1910';
