// ====================================================================
// ÉVANGILE CONNECT — ACCÈS AUX DONNÉES ÉGLISE (ADMIN WEB)
// Toutes les requêtes passent par le client Supabase authentifié :
// l'isolation multi-tenant est garantie par les politiques RLS, et
// chaque requête est en plus explicitement filtrée par church_id.
// ====================================================================

import { supabase } from './supabase';
import { DataError, isMissingRelation, unwrap } from './postgrest';
import type { ChurchMember, Profile } from '../types';

/** Clés de cache TanStack Query (invalidation ciblée). */
export const qk = {
  dashboard: (churchId: string, days: number) => ['dashboard', churchId, days] as const,
  members: (churchId: string) => ['members', churchId] as const,
  memberOptions: (churchId: string) => ['member-options', churchId] as const,
  invitations: (churchId: string) => ['invitations', churchId] as const,
  people: (churchId: string) => ['people', churchId] as const,
  person: (churchId: string, personId: string) => ['person', churchId, personId] as const,
  followUps: (churchId: string) => ['follow-ups', churchId] as const,
  campaigns: (churchId: string) => ['campaigns', churchId] as const,
  campaignOptions: (churchId: string) => ['campaign-options', churchId] as const,
  groups: (churchId: string) => ['groups', churchId] as const,
  reports: (churchId: string) => ['reports', churchId] as const,
  media: (churchId: string) => ['media', churchId] as const,
  church: (churchId: string) => ['church', churchId] as const,
  audit: (churchId: string) => ['church-audit', churchId] as const,
};

export async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new DataError('Session expirée. Veuillez vous reconnecter.', 'PGRST301');
  return data.user.id;
}

/** Journalise une action sensible dans audit_logs (best effort, RLS église). */
export async function logChurchAudit(
  churchId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  try {
    const userId = await currentUserId();
    await supabase.from('audit_logs').insert({
      church_id: churchId,
      user_id: userId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata,
    });
  } catch {
    // La journalisation ne doit jamais bloquer l'action principale.
  }
}

/** Code d'invitation lisible (sans caractères ambigus), cryptographiquement aléatoire. */
export function generateInviteToken(length = 10): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export interface MemberOption {
  user_id: string;
  label: string;
  role: string;
}

/** Liste légère des membres actifs (pour les sélecteurs responsable / assigné). */
export async function fetchMemberOptions(churchId: string): Promise<MemberOption[]> {
  const rows = unwrap(
    await supabase
      .from('church_members')
      .select('user_id, role, profile:profiles(id, full_name, email)')
      .eq('church_id', churchId)
      .eq('status', 'active')
      .limit(500),
  ) as unknown as Array<ChurchMember & { profile: Profile | null }>;
  return rows
    .map((r) => ({
      user_id: r.user_id,
      role: r.role,
      label: r.profile?.full_name || r.profile?.email || 'Membre',
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}

export interface CampaignOption {
  id: string;
  title: string;
}

export async function fetchCampaignOptions(churchId: string): Promise<CampaignOption[]> {
  return unwrap(
    await supabase
      .from('campaigns')
      .select('id, title')
      .eq('church_id', churchId)
      .order('start_date', { ascending: false })
      .limit(300),
  ) as CampaignOption[];
}

/** Compte exact via HEAD (aucune ligne transférée). Retourne null si table absente. */
export async function countRows(
  table: string,
  apply: (q: any) => any = (q) => q,
): Promise<number | null> {
  const res = await apply(supabase.from(table).select('id', { count: 'exact', head: true }));
  if (res.error) {
    if (isMissingRelation(res.error)) return null;
    throw new DataError(res.error.message, res.error.code);
  }
  return res.count ?? 0;
}
