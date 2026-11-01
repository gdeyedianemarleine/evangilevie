// ====================================================================
// ÉVANGILE CONNECT — DONNÉES SaaS SUPER-ADMIN (tables saas_*)
// Remplace l'ancien magasin de données fictives : toutes les valeurs
// proviennent des tables réelles protégées par `is_super_admin()`.
// ====================================================================

import { supabase } from './supabase';
import { DataError, isMissingRelation } from './postgrest';
import type { SaasPlatformMetrics } from '../types';

export const sqk = {
  metrics: ['saas', 'metrics'] as const,
  overview: ['saas', 'overview'] as const,
  churches: ['saas', 'churches'] as const,
  churchOptions: ['saas', 'church-options'] as const,
  users: ['saas', 'users'] as const,
  superAdmins: ['saas', 'super-admins'] as const,
  plans: ['saas', 'plans'] as const,
  subscriptions: ['saas', 'subscriptions'] as const,
  transactions: ['saas', 'transactions'] as const,
  alerts: ['saas', 'alerts'] as const,
  tickets: ['saas', 'tickets'] as const,
  audit: ['saas', 'audit'] as const,
  streams: ['saas', 'streams'] as const,
  chat: ['saas', 'chat'] as const,
  health: ['saas', 'health'] as const,
  probe: (table: string) => ['saas', 'probe', table] as const,
};

/** Résultat d'une requête pouvant porter sur une table non encore migrée. */
export interface Maybe<T> {
  available: boolean;
  data: T;
  count?: number | null;
}

/** Exécute une requête et convertit « table absente » en état indisponible honnête. */
export async function maybeQuery<T>(query: PromiseLike<any>, fallback: T): Promise<Maybe<T>> {
  const res = await query;
  if (res.error) {
    if (isMissingRelation(res.error)) return { available: false, data: fallback, count: 0 };
    throw new DataError(res.error.message, res.error.code);
  }
  return { available: true, data: (res.data ?? fallback) as T, count: res.count ?? null };
}

/** Vérifie si une table est exposée par l'API (pour les modules optionnels). */
export async function probeTable(table: string): Promise<boolean> {
  const res = await supabase.from(table).select('*', { count: 'exact', head: true });
  if (res.error) return !isMissingRelation(res.error);
  return true;
}

/**
 * Journal d'audit SaaS (append-only côté base : règles no_update/no_delete).
 * Best effort : n'empêche jamais l'action, mais trace l'acteur.
 */
export async function logSaasAudit(
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {},
  severity: 'info' | 'warning' | 'critical' | 'danger' = 'info',
): Promise<void> {
  try {
    const { data } = await supabase.auth.getUser();
    await supabase.from('saas_audit_logs').insert({
      actor_id: data.user?.id ?? null,
      actor_email: data.user?.email ?? null,
      action,
      target_type: targetType,
      target_id: targetId,
      details,
      severity,
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 250) : null,
    });
  } catch {
    // Ne bloque pas l'opération principale.
  }
}

export async function fetchPlatformMetrics(): Promise<Maybe<SaasPlatformMetrics | null>> {
  return maybeQuery(supabase.from('saas_platform_metrics').select('*').maybeSingle(), null);
}

export interface ChurchOption {
  id: string;
  name: string;
}

export async function fetchChurchOptions(): Promise<ChurchOption[]> {
  const res = await supabase.from('churches').select('id, name').order('name').limit(1000);
  if (res.error) throw new DataError(res.error.message, res.error.code);
  return (res.data ?? []) as ChurchOption[];
}

/** Regroupe des dates ISO par mois (12 derniers mois par défaut). */
export function bucketByMonth<T>(
  rows: T[],
  getDate: (r: T) => string | null | undefined,
  getValue: (r: T) => number = () => 1,
  months = 12,
): { label: string; value: number; key: string }[] {
  const now = new Date();
  const buckets: { label: string; value: number; key: string }[] = [];
  const fmt = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: fmt.format(d).replace('.', ''), value: 0 });
  }
  const index = new Map(buckets.map((b, i) => [b.key, i]));
  for (const r of rows) {
    const iso = getDate(r);
    if (!iso) continue;
    const d = new Date(iso);
    const i = index.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (i !== undefined) buckets[i].value += getValue(r);
  }
  return buckets;
}

/** Regroupe par semaine (lundi) sur N jours. */
export function bucketByWeek<T>(
  rows: T[],
  getDate: (r: T) => string | null | undefined,
  days: number,
): { label: string; value: number }[] {
  const weeks = Math.max(1, Math.ceil(days / 7));
  const now = new Date();
  const startOfWeek = (d: Date) => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = (x.getDay() + 6) % 7;
    x.setDate(x.getDate() - day);
    return x;
  };
  const current = startOfWeek(now);
  const fmt = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' });
  const buckets = Array.from({ length: weeks }, (_, i) => {
    const d = new Date(current);
    d.setDate(d.getDate() - (weeks - 1 - i) * 7);
    return { t: d.getTime(), label: fmt.format(d).replace('.', ''), value: 0 };
  });
  for (const r of rows) {
    const iso = getDate(r);
    if (!iso) continue;
    const t = startOfWeek(new Date(iso)).getTime();
    const b = buckets.find((x) => x.t === t);
    if (b) b.value += 1;
  }
  return buckets.map(({ label, value }) => ({ label, value }));
}

/** Compte par valeur d'une clé. */
export function countBy<T>(rows: T[], key: (r: T) => string | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = key(r) ?? 'inconnu';
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}
