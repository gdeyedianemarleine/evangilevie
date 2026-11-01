// ====================================================================
// ÉVANGILE CONNECT — UTILITAIRES D'ACCÈS AUX DONNÉES (PostgREST)
// Gestion homogène des erreurs, pagination et filtres de recherche.
// ====================================================================

export interface PgError {
  message: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

export class DataError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'DataError';
    this.code = code;
  }
}

export const PAGE_SIZE = 20;

/** Vrai si l'erreur indique une table / relation / fonction inexistante. */
export function isMissingRelation(err: unknown): boolean {
  if (!err) return false;
  const e = err as PgError;
  const msg = (e.message ?? '').toLowerCase();
  return (
    e.code === '42P01' ||
    e.code === 'PGRST205' ||
    e.code === 'PGRST202' ||
    e.code === '42883' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache')
  );
}

/** Vrai si l'erreur relève d'une session expirée / jeton invalide. */
export function isAuthError(err: unknown): boolean {
  if (!err) return false;
  const e = err as PgError;
  const msg = (e.message ?? '').toLowerCase();
  return e.code === 'PGRST301' || e.code === 'PGRST303' || msg.includes('jwt expired') || msg.includes('invalid jwt');
}

/** Traduit une erreur technique en message compréhensible (FR). */
export function errorMessage(err: unknown): string {
  if (!err) return 'Une erreur inconnue est survenue.';
  const e = err as PgError & { name?: string };
  const msg = e.message ?? String(err);
  if (isAuthError(e)) return 'Votre session a expiré. Veuillez vous reconnecter.';
  if (isMissingRelation(e)) return 'Cette fonctionnalité nécessite une migration de base de données non encore appliquée.';
  if (e.code === '42501' || msg.toLowerCase().includes('row-level security'))
    return "Action refusée par les règles de sécurité (droits insuffisants pour cette église).";
  if (e.code === '23505') return 'Cet élément existe déjà (doublon).';
  if (e.code === '23503') return 'Action impossible : cet élément est lié à d’autres données.';
  if (e.code === '23514') return 'Valeur refusée par les contraintes de la base de données.';
  if (msg === 'Failed to fetch' || msg.toLowerCase().includes('network'))
    return 'Connexion au serveur impossible. Vérifiez votre réseau puis réessayez.';
  return msg;
}

/** Lève une DataError si la réponse Supabase contient une erreur. */
export function unwrap<T>(res: { data: T | null; error: PgError | null }): T {
  if (res.error) throw new DataError(res.error.message, res.error.code);
  return res.data as T;
}

/** Bornes pour `.range()` (0-indexé). */
export function rangeFor(page: number, size = PAGE_SIZE): [number, number] {
  const from = Math.max(0, (page - 1) * size);
  return [from, from + size - 1];
}

/**
 * Nettoie une saisie de recherche avant de l'insérer dans un filtre
 * PostgREST `.or()` (les caractères réservés cassent ou détournent le filtre).
 */
export function sanitizeSearch(input: string): string {
  return input
    .replace(/[,()"'\\*%_:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/** Construit un filtre `.or()` ilike sur plusieurs colonnes. */
export function ilikeOr(columns: string[], term: string): string | null {
  const clean = sanitizeSearch(term);
  if (!clean) return null;
  return columns.map((c) => `${c}.ilike.*${clean}*`).join(',');
}
