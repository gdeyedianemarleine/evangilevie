// ====================================================================
// ÉVANGILE CONNECT — CLIENT SUPABASE (ADMIN WEB)
// - Utilise exclusivement la clé publique « anon » (RLS côté serveur).
// - Aucune valeur par défaut codée en dur : la configuration provient
//   de VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (.env, non versionné).
// - Une clé `service_role` est détectée et refusée.
// ====================================================================

import { createClient } from '@supabase/supabase-js';

function readEnv(name: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'): string {
  const value = (import.meta.env?.[name] as string | undefined) ?? '';
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return '';
  return trimmed;
}

export function sanitizeAndValidateUrl(url: unknown): string | null {
  if (!url || typeof url !== 'string') return null;
  let cleaned = url.trim();
  if (!cleaned) return null;
  if (!/^https?:\/\//i.test(cleaned)) cleaned = `https://${cleaned}`;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/** Décode (sans vérifier) la charge utile d'un JWT pour en lire le rôle. */
function jwtRole(token: string): string | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return (JSON.parse(json) as { role?: string }).role ?? null;
  } catch {
    return null;
  }
}

const envUrl = sanitizeAndValidateUrl(readEnv('VITE_SUPABASE_URL'));
const envKey = readEnv('VITE_SUPABASE_ANON_KEY');

/** Vrai si la clé fournie est une clé service_role (interdite côté client). */
export const isServiceRoleKeyDetected =
  envKey.startsWith('sb_secret_') || jwtRole(envKey) === 'service_role';

if (isServiceRoleKeyDetected) {
  // eslint-disable-next-line no-console
  console.error(
    '[Sécurité] Une clé service_role a été fournie à l’application web. Elle est refusée : utilisez la clé publique « anon ».',
  );
}

export const supabaseUrl = envUrl ?? '';

export const isSupabaseConfigured: boolean = Boolean(
  envUrl &&
    envKey &&
    !envUrl.includes('placeholder') &&
    !envKey.includes('placeholder') &&
    !isServiceRoleKeyDetected,
);

/** Lien de réinitialisation de mot de passe (lu avant que le client ne nettoie l'URL). */
export const isRecoveryLink =
  typeof window !== 'undefined' && /type=recovery/.test(window.location.hash + window.location.search);

export const supabase = createClient(
  isSupabaseConfigured ? (envUrl as string) : 'http://localhost:54321',
  isSupabaseConfigured ? envKey : 'public-anon-key-missing',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'evangile-admin-auth',
    },
  },
);
