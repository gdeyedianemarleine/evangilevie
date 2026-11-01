// ====================================================================
// ÉVANGILE CONNECT — ESPACE SANS ÉGLISE & PERSONNES RENCONTRÉES
// - Fil public : contenus publiés en « public » par toutes les églises.
// - Espace de la personne rencontrée : églises qui l'accompagnent,
//   messages du département d'évangélisation, réponses.
// - Côté église : fil de discussion d'une fiche et diffusions.
// Le consentement est vérifié en base (RLS) : sans consentement actif,
// aucun nouveau message ne peut être envoyé.
// ====================================================================

import { db, throwIfError } from './postgrest';
import { AppError } from './errors';
import { isMissingBackendFeature } from './supabaseData';
import {
  ChurchFollowUpLink,
  MediaItem,
  PersonMessage,
  PersonMessageKind,
  PublicFeedItem,
} from '../types/database.types';

const clean = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export const PERSON_MESSAGE_KIND_LABELS: Record<PersonMessageKind, string> = {
  message: 'Message',
  exhortation: 'Exhortation',
  verse: 'Verset biblique',
  teaching: 'Enseignement',
};

export const PUBLIC_FEED_KIND_LABELS: Record<PublicFeedItem['kind'], string> = {
  message: 'Message',
  teaching: 'Enseignement',
  preaching: 'Prédication',
  exhortation: 'Exhortation',
  event: 'Événement',
};

// --------------------------------------------------------------------
// FIL PUBLIC
// --------------------------------------------------------------------

/** Fil public, du plus récent au plus ancien. `null` si la migration n'est pas appliquée. */
export async function getPublicFeed(
  params: { limit?: number; before?: string | null; search?: string | null; source?: PublicFeedItem['source'] | null } = {},
): Promise<PublicFeedItem[] | null> {
  // Les paramètres de recherche ne sont envoyés que s'ils sont utilisés
  // (compatibilité avec un serveur qui n'a pas encore la migration 011).
  const search = params.search?.trim();
  const res = await db.rpc<PublicFeedItem[]>('get_public_feed', {
    p_limit: params.limit ?? 30,
    p_before: params.before ?? null,
    ...(search ? { p_search: search.slice(0, 100) } : {}),
    ...(params.source ? { p_source: params.source } : {}),
  });
  if (res.error && isMissingBackendFeature(res.error)) return null;
  return throwIfError(res) ?? [];
}

export const FEED_PAGE_SIZE = 20;
export const SERMONS_PAGE_SIZE = 30;

/** Curseur de la page suivante (date de la dernière publication) ou undefined en fin de liste. */
export function nextFeedCursor(pageSize: number) {
  return (last: PublicFeedItem[] | null) => (last && last.length === pageSize ? last[last.length - 1].published_at : undefined);
}

/** Adapte un média du fil public au lecteur audio/vidéo de l'application. */
export function feedItemToMedia(item: PublicFeedItem): MediaItem | null {
  if (item.source !== 'media' || !item.media_url || !item.media_type) return null;
  return {
    id: item.id,
    church_id: item.church_id,
    title: item.title,
    description: item.body,
    type: item.media_type,
    media_url: item.media_url,
    thumbnail_url: item.thumbnail_url,
    duration_seconds: item.duration_seconds ?? 0,
    speaker_name: item.speaker_name,
    is_download_allowed: false,
    view_count: 0,
    is_published: true,
    visibility: 'public',
    created_at: item.published_at,
  };
}

// --------------------------------------------------------------------
// ESPACE DE LA PERSONNE RENCONTRÉE
// --------------------------------------------------------------------

/**
 * Relie le compte aux fiches enregistrées par les églises (identifiant
 * vérifié identique + consentement actif), puis liste ces églises.
 * `null` si la fonctionnalité n'est pas encore déployée côté serveur.
 */
export async function getMyChurchFollowUps(): Promise<ChurchFollowUpLink[] | null> {
  const claim = await db.rpc<number>('claim_my_evangelized_records', {});
  if (claim.error && !isMissingBackendFeature(claim.error)) throwIfError(claim);

  const res = await db.rpc<ChurchFollowUpLink[]>('get_my_church_follow_ups', {});
  if (res.error && isMissingBackendFeature(res.error)) return null;
  return throwIfError(res) ?? [];
}

/** Messages reçus d'une église (fil individuel + diffusions), du plus ancien au plus récent. */
export async function getMyThread(link: Pick<ChurchFollowUpLink, 'church_id' | 'person_id'>): Promise<PersonMessage[]> {
  const rows =
    throwIfError(
      await db
        .from<PersonMessage[]>('church_person_messages')
        .select('*')
        .eq('church_id', link.church_id)
        .or(`person_id.eq.${link.person_id},person_id.is.null`)
        .order('created_at', { ascending: false })
        .limit(100),
    ) ?? [];
  return rows.reverse();
}

/** Réponse de la personne à l'équipe d'évangélisation. */
export async function sendPersonReply(params: { churchId: string; personId: string; body: string }): Promise<void> {
  throwIfError(
    await db.from('church_person_messages').insert({
      church_id: params.churchId,
      person_id: params.personId,
      direction: 'person',
      kind: 'message',
      body: params.body.trim(),
    }),
  );
}

/** Accusé de lecture des messages adressés à la personne. */
export async function markMyThreadRead(link: Pick<ChurchFollowUpLink, 'church_id' | 'person_id'>): Promise<void> {
  throwIfError(
    await db
      .from('church_person_messages')
      .update({ read_at: new Date().toISOString() })
      .eq('church_id', link.church_id)
      .eq('person_id', link.person_id)
      .eq('direction', 'church')
      .is('read_at', null),
  );
}

/** Retrait du consentement par la personne : tout contact est bloqué immédiatement. */
export async function revokeMyConsent(personId: string, reason?: string): Promise<void> {
  throwIfError(await db.rpc('revoke_my_consent', { p_person_id: personId, p_reason: clean(reason) }));
}

/** Délie le compte de la fiche (l'église ne peut plus écrire dans cet espace). */
export async function unlinkMyFollowUp(personId: string): Promise<void> {
  throwIfError(await db.rpc('unlink_my_church_follow_up', { p_person_id: personId }));
}

// --------------------------------------------------------------------
// CÔTÉ ÉGLISE (département d'évangélisation)
// --------------------------------------------------------------------

export interface ChurchMessageInput {
  churchId: string;
  /** null : diffusion à toutes les personnes rencontrées joignables */
  personId: string | null;
  kind: PersonMessageKind;
  title?: string | null;
  body: string;
  verseReference?: string | null;
}

export async function sendChurchMessage(input: ChurchMessageInput): Promise<void> {
  if (!input.churchId) throw new AppError('Aucune église active sélectionnée.');
  throwIfError(
    await db.from('church_person_messages').insert({
      church_id: input.churchId,
      person_id: input.personId,
      direction: 'church',
      kind: input.kind,
      title: clean(input.title),
      body: input.body.trim(),
      verse_reference: input.kind === 'verse' ? clean(input.verseReference) : null,
    }),
  );
}

/** Fil d'une fiche (messages individuels uniquement), du plus ancien au plus récent. */
export async function getPersonThread(churchId: string, personId: string): Promise<PersonMessage[] | null> {
  const res = await db
    .from<PersonMessage[]>('church_person_messages')
    .select('*')
    .eq('church_id', churchId)
    .eq('person_id', personId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (res.error && isMissingBackendFeature(res.error)) return null;
  return (throwIfError(res) ?? []).reverse();
}

/** Accusé de lecture des réponses de la personne, côté équipe. */
export async function markPersonRepliesRead(churchId: string, personId: string): Promise<void> {
  throwIfError(
    await db
      .from('church_person_messages')
      .update({ read_at: new Date().toISOString() })
      .eq('church_id', churchId)
      .eq('person_id', personId)
      .eq('direction', 'person')
      .is('read_at', null),
  );
}

/** Diffusions de l'église aux personnes rencontrées. */
export async function getBroadcasts(churchId: string | undefined): Promise<PersonMessage[] | null> {
  if (!churchId) return [];
  const res = await db
    .from<PersonMessage[]>('church_person_messages')
    .select('*')
    .eq('church_id', churchId)
    .is('person_id', null)
    .order('created_at', { ascending: false })
    .limit(50);
  if (res.error && isMissingBackendFeature(res.error)) return null;
  return throwIfError(res) ?? [];
}

export async function deleteChurchMessage(churchId: string, messageId: string): Promise<void> {
  throwIfError(await db.from('church_person_messages').delete().eq('church_id', churchId).eq('id', messageId));
}
