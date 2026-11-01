import { supabase, supabaseUrl, isSupabaseConfigured, isServiceRoleKeyDetected } from './supabase';
import { isMissingRelation } from './postgrest';

/** Tables attendues d'après supabase/migrations/*.sql */
export const EXPECTED_TABLES = [
  'churches',
  'profiles',
  'church_members',
  'church_invitations',
  'evangelism_groups',
  'campaigns',
  'evangelized_people',
  'contact_consents',
  'follow_ups',
  'campaign_reports',
  'audit_logs',
  'media_items',
  'live_streams',
  'saas_plans',
  'saas_subscriptions',
  'saas_transactions',
  'saas_alerts',
  'saas_tickets',
  'saas_audit_logs',
  'saas_super_admins',
] as const;

export interface TableHealth {
  table: string;
  status: 'ok' | 'missing' | 'denied' | 'error';
  latencyMs: number;
  message?: string;
}

export interface SupabaseHealthStatus {
  isConfigured: boolean;
  serviceRoleRejected: boolean;
  url: string;
  isConnected: boolean;
  authLatencyMs: number | null;
  tables: TableHealth[];
  errorMessage?: string;
  checkedAt: string;
}

export async function checkSupabaseHealth(): Promise<SupabaseHealthStatus> {
  const result: SupabaseHealthStatus = {
    isConfigured: isSupabaseConfigured,
    serviceRoleRejected: isServiceRoleKeyDetected,
    url: supabaseUrl,
    isConnected: false,
    authLatencyMs: null,
    tables: [],
    checkedAt: new Date().toISOString(),
  };

  if (!isSupabaseConfigured) {
    result.errorMessage = 'Supabase non configuré (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).';
    return result;
  }

  const t0 = performance.now();
  try {
    await supabase.auth.getSession();
    result.authLatencyMs = Math.round(performance.now() - t0);
  } catch (e: any) {
    result.errorMessage = e?.message;
  }

  result.tables = await Promise.all(
    EXPECTED_TABLES.map(async (table): Promise<TableHealth> => {
      const start = performance.now();
      try {
        const { error } = await supabase.from(table).select('*', { count: 'exact', head: true });
        const latencyMs = Math.round(performance.now() - start);
        if (!error) return { table, status: 'ok', latencyMs };
        if (isMissingRelation(error)) return { table, status: 'missing', latencyMs, message: error.message };
        if (error.code === '42501') return { table, status: 'denied', latencyMs, message: error.message };
        return { table, status: 'error', latencyMs, message: error.message };
      } catch (e: any) {
        return { table, status: 'error', latencyMs: Math.round(performance.now() - start), message: e?.message };
      }
    }),
  );
  result.isConnected = result.tables.some((t) => t.status !== 'error');
  if (!result.isConnected && !result.errorMessage) result.errorMessage = 'Serveur Supabase injoignable.';
  return result;
}
