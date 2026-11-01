// ====================================================================
// ÉVANGILE CONNECT — Utilitaires partagés des Edge Functions (Deno)
//
// Règles de sécurité appliquées par toutes les fonctions :
//  * Le JWT de l'utilisateur est vérifié auprès de Supabase Auth.
//  * Les lectures/écritures métier passent par un client « utilisateur »
//    (clé anon + JWT) : la RLS PostgreSQL s'applique (défense en profondeur).
//  * Le client service_role n'est utilisé que pour les opérations serveur
//    strictement nécessaires ; la clé n'est JAMAIS renvoyée au client.
//  * Les messages d'erreur internes (SQL) ne sont pas exposés tels quels.
// ====================================================================
import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
// Liste d'origines autorisées séparées par des virgules ; '*' par défaut
// (authentification par en-tête Bearer, pas de cookie).
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '*')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CHURCH_ROLES = ['super_admin', 'admin', 'group_leader', 'member'] as const;
export const ADMIN_ROLES = ['admin', 'super_admin'];
export const STAFF_ROLES = ['admin', 'super_admin', 'group_leader'];

export function createServiceClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** Client anonyme (connexion, inscription, réinitialisation). */
export function createAnonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** Client agissant AU NOM de l'utilisateur : la RLS s'applique. */
export function createUserClient(accessToken: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function allowedOrigin(origin: string | null): string {
  if (ALLOWED_ORIGINS.includes('*')) return '*';
  return origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] ?? 'null';
}

export function corsHeaders(origin: string | null = null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': allowedOrigin(origin),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(), 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function errorResponse(message: string, status = 400, code?: string): Response {
  return jsonResponse(code ? { error: message, code } : { error: message }, status);
}

export function getBearerToken(req: Request): string | null {
  const header = req.headers.get('authorization') ?? req.headers.get('Authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/** Vérifie le JWT auprès de Supabase Auth (signature, expiration, révocation). */
export async function getAuthUser(req: Request): Promise<{ user: User | null; error: string | null }> {
  const token = getBearerToken(req);
  if (!token) return { user: null, error: 'Authentification requise' };
  const { data, error } = await createServiceClient().auth.getUser(token);
  if (error || !data?.user) return { user: null, error: 'Session invalide ou expirée' };
  return { user: data.user, error: null };
}

export type AuthContext = { user: User; token: string; db: SupabaseClient };

/** Authentifie la requête ; renvoie un contexte ou une réponse 401. */
export async function requireAuth(req: Request): Promise<AuthContext | Response> {
  const token = getBearerToken(req);
  if (!token) return errorResponse('Authentification requise', 401, 'AUTH_REQUIRED');
  const { user, error } = await getAuthUser(req);
  if (error || !user) return errorResponse('Session invalide ou expirée', 401, 'AUTH_INVALID');
  return { user, token, db: createUserClient(token) };
}

export type Membership = { id: string; church_id: string; user_id: string; role: string; status: string };

export async function getMembership(userId: string, churchId: string): Promise<Membership | null> {
  const { data } = await createServiceClient()
    .from('church_members')
    .select('id, church_id, user_id, role, status')
    .eq('church_id', churchId)
    .eq('user_id', userId)
    .maybeSingle();
  return (data as Membership | null) ?? null;
}

/**
 * Vérifie l'appartenance ACTIVE à l'église (et éventuellement le rôle).
 * Renvoie l'adhésion ou une réponse 403.
 */
export async function requireMembership(
  userId: string,
  churchId: unknown,
  roles?: string[],
): Promise<Membership | Response> {
  if (!isUuid(churchId)) return errorResponse('church_id invalide', 400, 'INVALID_INPUT');
  const membership = await getMembership(userId, churchId);
  if (!membership || membership.status !== 'active') {
    return errorResponse('Accès refusé à cette église', 403, 'FORBIDDEN');
  }
  if (roles && !roles.includes(membership.role)) {
    return errorResponse('Permissions insuffisantes', 403, 'FORBIDDEN');
  }
  return membership;
}

export async function isPlatformSuperAdmin(userId: string): Promise<boolean> {
  const { data } = await createServiceClient().rpc('is_super_admin', { user_uuid: userId });
  return data === true;
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Chaîne nettoyée (trim) et bornée ; null si vide. */
export function cleanString(value: unknown, max = 255): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

export function isEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) && value.length <= 255;
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/** Lecture JSON sûre (corps vide ou invalide → objet vide / erreur 400). */
export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T | Response> {
  try {
    const text = await req.text();
    if (!text) return {} as T;
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return errorResponse('Corps JSON invalide (objet attendu)', 400, 'INVALID_INPUT');
    }
    return parsed as T;
  } catch {
    return errorResponse('Corps JSON invalide', 400, 'INVALID_INPUT');
  }
}

/** Conservé pour compatibilité. Préférer readJson(). */
export function requireBody<T>(req: Request): Promise<T> {
  return req.json() as Promise<T>;
}

/** Copie uniquement les clés autorisées présentes dans le corps. */
export function pick<T extends Record<string, unknown>>(body: T, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) if (Object.prototype.hasOwnProperty.call(body, key)) out[key] = body[key];
  return out;
}

/**
 * Traduit une erreur PostgREST / PostgreSQL en réponse HTTP sans exposer
 * de détail interne. Les codes métier (CONSENT_REQUIRED, CROSS_TENANT_REFERENCE…)
 * levés par les triggers sont transmis car ils sont destinés à l'utilisateur.
 */
export function dbErrorResponse(error: { code?: string; message?: string } | null, fallback = 'Opération impossible'): Response {
  const message = error?.message ?? '';
  const business = message.match(/^([A-Z_]{4,}):\s*(.+)$/);
  switch (error?.code) {
    case '42501':
      return errorResponse(business ? business[2] : 'Action non autorisée', 403, business?.[1] ?? 'FORBIDDEN');
    case 'P0001':
      return errorResponse(business ? business[2] : fallback, 422, business?.[1] ?? 'BUSINESS_RULE');
    case 'P0002':
    case 'PGRST116':
      return errorResponse('Ressource introuvable', 404, 'NOT_FOUND');
    case '22023':
    case '22P02':
    case '23514':
      return errorResponse(business ? business[2] : 'Données invalides', 400, business?.[1] ?? 'INVALID_INPUT');
    case '23505':
      return errorResponse('Cet élément existe déjà', 409, 'DUPLICATE');
    case '23503':
      return errorResponse('Référence invalide', 400, 'INVALID_REFERENCE');
    default:
      console.error('[db-error]', error?.code, message);
      return errorResponse(fallback, 500, 'INTERNAL');
  }
}

type Handler = (req: Request) => Promise<Response> | Response;

/**
 * Enveloppe standard : CORS (pré-vol OPTIONS), méthodes autorisées,
 * capture des exceptions (sans fuite d'information interne).
 */
export function handle(methods: string[], handler: Handler): Handler {
  return async (req: Request) => {
    const origin = req.headers.get('origin');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    let res: Response;
    if (!methods.includes(req.method)) {
      res = errorResponse('Méthode non autorisée', 405, 'METHOD_NOT_ALLOWED');
    } else {
      try {
        res = await handler(req);
      } catch (err) {
        console.error('[edge-function]', err);
        res = errorResponse('Erreur interne', 500, 'INTERNAL');
      }
    }
    // Origine CORS calculée pour CETTE requête (pas d'état partagé entre requêtes)
    res.headers.set('Access-Control-Allow-Origin', allowedOrigin(origin));
    return res;
  };
}
