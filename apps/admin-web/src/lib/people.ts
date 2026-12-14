// ====================================================================
// ÉVANGILE CONNECT — PERSONNES RENCONTRÉES, CONSENTEMENT & SUIVIS
// Règle métier : le retrait du consentement bloque immédiatement tout
// contact ou relance. Côté base, le trigger trg_consent_revocation
// annule les suivis en attente et passe la fiche en « stopped_by_person ».
// Côté interface, toute action de contact est désactivée sans
// consentement actif (le RLS de follow_ups l'impose également).
// ====================================================================

import { contactFields } from './personForm';
import { supabase } from './supabase';
import { DataError, unwrap } from './postgrest';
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
    if (error.code === 'PGRST202') return undefined;
    throw new DataError(error.message, error.code);
  }
  return (data ?? null) as T;
}

export async function recordConsent(churchId: string, personId: string, channels: string[]): Promise<void> {
  if (!channels.length) throw new DataError('Sélectionnez au moins un canal.');
  const viaRpc = await tryRpc<ContactConsent>('grant_person_consent', { p_person_id: personId, p_channels: channels });
  if (viaRpc !== undefined) {
    if (!viaRpc?.id || viaRpc.person_id !== personId || viaRpc.church_id !== churchId || !viaRpc.consent_given || viaRpc.revoked_at) {
      throw new DataError('Accord non confirmé. Actualisez la fiche avant de réessayer.');
    }
    return;
  }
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
  const viaRpc = await tryRpc<{ person_id: string; follow_up_status: string }>('revoke_person_consent', { p_person_id: personId, p_reason: reason ?? null });
  if (viaRpc !== undefined) {
    if (viaRpc?.person_id !== personId || !['stopped_by_person', 'to_delete'].includes(viaRpc.follow_up_status)) {
      throw new DataError('Retrait non confirmé. Actualisez la fiche avant de réessayer.');
    }
    return;
  }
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

  await logChurchAudit(churchId, 'consent.revoked', 'evangelized_person', personId, { reason: reason ?? null });
}

/** Anonymisation (droit à l'effacement) : suppression des données identifiantes. */
export async function anonymizePerson(churchId: string, personId: string): Promise<void> {
  if (!churchId) throw new DataError('Église non sélectionnée.');
  const result = unwrap(await supabase.rpc('anonymize_person', { p_person_id: personId })) as
    { person_id: string; anonymized_at: string } | null;
  if (result?.person_id !== personId || !result.anonymized_at) {
    throw new DataError('Anonymisation non confirmée. Actualisez la fiche avant de réessayer.');
  }
}

export async function setFollowUpStatus(
  churchId: string,
  followUpId: string,
  status: 'completed' | 'cancelled',
  notes?: string,
): Promise<void> {
  const payload: Record<string, unknown> = { status };
  if (status === 'completed') payload.completed_at = new Date().toISOString();
  if (notes !== undefined) payload.result_notes = notes || null;
  const res = await supabase.from('follow_ups').update(payload).eq('id', followUpId).eq('church_id', churchId).eq('status', 'pending').select('id');
  const rows = unwrap(res) as { id: string }[];
  if (!rows.length) throw new DataError('Ce suivi a déjà été traité ou vous n’avez plus accès à cette action. Actualisez la liste.', '42501');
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

/** Une seule transaction pour ne jamais créer une fiche partielle ou en double. */
export async function createPerson(
  churchId: string,
  person: NewPersonInput,
  consent: { given: boolean; channels: string[] },
): Promise<string> {
  if (consent.given && !consent.channels.length) throw new DataError('Sélectionnez au moins un canal.');
  const fields = contactFields(consent.given ? consent.channels : []);
  const result = unwrap(await supabase.rpc('create_person_with_consent', {
    p_church_id: churchId,
    p_person: { ...person, phone: fields.phone ? person.phone : null, email: fields.email ? person.email : null },
    p_consent: consent.given ? { given: true, channels: consent.channels, collection_method: 'digital' } : null,
  })) as { person: { id: string; church_id: string }; consent_id: string | null } | null;
  if (!result?.person?.id || result.person.church_id !== churchId || (consent.given && !result.consent_id)) {
    throw new DataError('Création non confirmée. Vérifiez la liste des personnes avant de réessayer.');
  }
  return result.person.id;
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
