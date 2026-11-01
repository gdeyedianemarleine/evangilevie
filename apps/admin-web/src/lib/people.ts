// ====================================================================
// ÉVANGILE CONNECT — PERSONNES RENCONTRÉES, CONSENTEMENT & SUIVIS
// Règle métier : le retrait du consentement bloque immédiatement tout
// contact ou relance. Côté base, le trigger trg_consent_revocation
// annule les suivis en attente et passe la fiche en « stopped_by_person ».
// Côté interface, toute action de contact est désactivée sans
// consentement actif (le RLS de follow_ups l'impose également).
// ====================================================================

import { supabase } from './supabase';
import { DataError, isMissingRelation, unwrap } from './postgrest';
import { currentUserId, logChurchAudit } from './api';
import type { ContactConsent, EvangelizedPerson, FollowUp } from '../types';

export const CONSENT_SELECT = 'id, consent_given, channels_authorized, consented_at, revoked_at, revocation_reason, created_at, recorded_by';

/** Dernier consentement enregistré (le plus récent fait foi). */
export function latestConsent(consents?: ContactConsent[] | null): ContactConsent | null {
  if (!consents || consents.length === 0) return null;
  return [...consents].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
}

export type ConsentState = 'active' | 'revoked' | 'none';

export function consentState(consents?: ContactConsent[] | null): ConsentState {
  const last = latestConsent(consents);
  if (!last) return 'none';
  if (last.consent_given && !last.revoked_at) return 'active';
  return 'revoked';
}

/** Contact autorisé = consentement actif ET fiche non arrêtée / anonymisée. */
export function canContact(person: Pick<EvangelizedPerson, 'follow_up_status'>, consents?: ContactConsent[] | null): boolean {
  return consentState(consents) === 'active' && !['stopped_by_person', 'to_delete'].includes(person.follow_up_status);
}

/** Canaux requis par type d'action de suivi. */
export const ACTION_CHANNELS: Record<FollowUp['action_type'], string[] | null> = {
  call: ['call'],
  message: ['sms', 'whatsapp', 'email'],
  visit: ['visit'],
  prayer: null,
  bible_study: null,
};

export function actionAllowed(action: FollowUp['action_type'], channels: string[] | null | undefined): boolean {
  const needed = ACTION_CHANNELS[action];
  if (!needed) return true;
  return (channels ?? []).some((c) => needed.includes(c));
}

/**
 * Appelle une RPC métier si elle est déployée (migration 20261022000003_frontend_rpc.sql),
 * sinon retourne `undefined` pour laisser place au repli direct sur les tables.
 */
async function tryRpc<T>(fn: string, params: Record<string, unknown>): Promise<T | undefined> {
  const { data, error } = await supabase.rpc(fn, params);
  if (error) {
    if (isMissingRelation(error)) return undefined;
    throw new DataError(error.message, error.code);
  }
  return (data ?? null) as T;
}

export async function recordConsent(churchId: string, personId: string, channels: string[]): Promise<void> {
  const viaRpc = await tryRpc('grant_person_consent', { p_person_id: personId, p_channels: channels });
  if (viaRpc !== undefined) return;
  const userId = await currentUserId();
  const now = new Date().toISOString();
  unwrap(
    await supabase.from('contact_consents').insert({
      church_id: churchId,
      person_id: personId,
      consent_given: true,
      channels_authorized: channels,
      consented_at: now,
      recorded_by: userId,
    }),
  );
  await logChurchAudit(churchId, 'consent.recorded', 'evangelized_person', personId, { channels });
}

/** Retrait du consentement : horodaté, motivé, irréversible pour cet enregistrement. */
export async function revokeConsent(churchId: string, personId: string, reason?: string): Promise<void> {
  const viaRpc = await tryRpc('revoke_person_consent', { p_person_id: personId, p_reason: reason ?? null });
  if (viaRpc !== undefined) return;
  const userId = await currentUserId();
  const now = new Date().toISOString();
  const { data: active, error } = await supabase
    .from('contact_consents')
    .select('id')
    .eq('church_id', churchId)
    .eq('person_id', personId)
    .eq('consent_given', true)
    .is('revoked_at', null);
  if (error) throw new DataError(error.message, error.code);

  if (active && active.length > 0) {
    unwrap(
      await supabase
        .from('contact_consents')
        .update({ consent_given: false, revoked_at: now, revocation_reason: reason ?? 'Retrait demandé par la personne' })
        .in(
          'id',
          active.map((a: { id: string }) => a.id),
        ),
    );
  } else {
    // Aucun consentement actif : on trace explicitement le refus.
    unwrap(
      await supabase.from('contact_consents').insert({
        church_id: churchId,
        person_id: personId,
        consent_given: false,
        channels_authorized: [],
        revoked_at: now,
        revocation_reason: reason ?? 'Refus de contact',
        recorded_by: userId,
      }),
    );
  }

  // Défense en profondeur (le trigger le fait déjà côté base).
  await supabase
    .from('follow_ups')
    .update({ status: 'cancelled', result_notes: 'Annulé : retrait du consentement' })
    .eq('church_id', churchId)
    .eq('person_id', personId)
    .eq('status', 'pending');
  await supabase.from('evangelized_people').update({ follow_up_status: 'stopped_by_person' }).eq('id', personId).eq('church_id', churchId);

  await logChurchAudit(churchId, 'consent.revoked', 'evangelized_person', personId, { reason: reason ?? null });
}

/** Anonymisation (droit à l'effacement) : suppression des données identifiantes. */
export async function anonymizePerson(churchId: string, personId: string): Promise<void> {
  const viaRpc = await tryRpc('anonymize_person', { p_person_id: personId });
  if (viaRpc !== undefined) return;
  await revokeConsent(churchId, personId, 'Demande de suppression des données');
  unwrap(
    await supabase
      .from('evangelized_people')
      .update({
        first_name: 'Personne anonymisée',
        last_name: null,
        phone: null,
        email: null,
        general_area: null,
        notes: null,
        follow_up_status: 'to_delete',
      })
      .eq('id', personId)
      .eq('church_id', churchId),
  );
  await logChurchAudit(churchId, 'person.anonymized', 'evangelized_person', personId);
}

export async function setFollowUpStatus(
  churchId: string,
  followUpId: string,
  status: 'completed' | 'cancelled' | 'pending',
  notes?: string,
): Promise<void> {
  const payload: Record<string, unknown> = { status };
  if (status === 'completed') payload.completed_at = new Date().toISOString();
  if (notes !== undefined) payload.result_notes = notes || null;
  const res = await supabase.from('follow_ups').update(payload).eq('id', followUpId).eq('church_id', churchId).select('id');
  const rows = unwrap(res) as { id: string }[];
  if (!rows.length) throw new DataError('Modification refusée : seuls la personne assignée et les administrateurs peuvent modifier ce suivi.', '42501');
}

export interface NewPersonInput {
  first_name: string;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  general_area: string | null;
  campaign_id: string | null;
  assigned_to: string | null;
  notes: string | null;
}

/** Création atomique fiche + consentement (RPC create_person_with_consent, repli direct sinon). */
export async function createPerson(
  churchId: string,
  person: NewPersonInput,
  consent: { given: boolean; channels: string[] },
): Promise<string> {
  const viaRpc = await tryRpc<{ person: { id: string } }>('create_person_with_consent', {
    p_church_id: churchId,
    p_person: person,
    p_consent: consent.given ? { given: true, channels: consent.channels, collection_method: 'digital' } : null,
  });
  if (viaRpc !== undefined && viaRpc?.person?.id) return viaRpc.person.id;

  const userId = await currentUserId();
  const created = unwrap(
    await supabase
      .from('evangelized_people')
      .insert({ ...person, church_id: churchId, recorded_by: userId, follow_up_status: consent.given ? 'accepted' : 'none' })
      .select('id')
      .single(),
  ) as { id: string };
  if (consent.given) await recordConsent(churchId, created.id, consent.channels);
  return created.id;
}

/** Revue d'un compte rendu (RPC review_campaign_report, repli direct sinon). */
export async function reviewReport(
  churchId: string,
  reportId: string,
  decision: 'approved' | 'returned' | 'rejected',
  comment?: string,
): Promise<void> {
  const viaRpc = await tryRpc('review_campaign_report', { p_report_id: reportId, p_decision: decision, p_comment: comment ?? null });
  if (viaRpc !== undefined) return;
  const status = decision === 'returned' ? 'rejected' : decision;
  const rows = unwrap(
    await supabase.from('campaign_reports').update({ status }).eq('id', reportId).eq('church_id', churchId).select('id'),
  ) as unknown[];
  if (!rows.length) throw new DataError('Validation réservée aux administrateurs.', '42501');
  await logChurchAudit(churchId, `report.${decision}`, 'campaign_report', reportId, { comment: comment ?? null });
}
