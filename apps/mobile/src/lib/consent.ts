// ====================================================================
// ÉVANGILE CONNECT — RÈGLES DE CONSENTEMENT (LOGIQUE PURE, TESTÉE)
// - Consentement explicite, horodaté, révocable.
// - Retrait du consentement = plus AUCUNE action de contact ou relance.
// - Les canaux de contact sont limités à ceux explicitement acceptés.
// ====================================================================

export type ContactChannel = 'call' | 'sms' | 'whatsapp' | 'email' | 'visit';

export const CONTACT_CHANNELS: ContactChannel[] = ['call', 'sms', 'whatsapp', 'email', 'visit'];

export const CHANNEL_LABELS: Record<ContactChannel, string> = {
  call: 'Appel téléphonique',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  visit: 'Visite',
};

export interface ConsentLike {
  id?: string;
  consent_given: boolean;
  channels_authorized?: string[] | null;
  consented_at?: string | null;
  revoked_at?: string | null;
  created_at?: string;
}

export type ConsentState = 'none' | 'active' | 'revoked';

function timestampOf(consent: ConsentLike): number {
  const raw = consent.revoked_at ?? consent.consented_at ?? consent.created_at;
  const t = raw ? new Date(raw).getTime() : 0;
  return Number.isFinite(t) ? t : 0;
}

/** Consentement le plus récent (par date d'enregistrement). */
export function getLatestConsent<T extends ConsentLike>(consents: T[] | null | undefined): T | null {
  if (!consents || consents.length === 0) return null;
  return [...consents].sort((a, b) => {
    const ca = a.created_at ? new Date(a.created_at).getTime() : timestampOf(a);
    const cb = b.created_at ? new Date(b.created_at).getTime() : timestampOf(b);
    return cb - ca;
  })[0];
}

export function isConsentActive(consent: ConsentLike | null | undefined): boolean {
  return Boolean(consent && consent.consent_given && !consent.revoked_at);
}

/**
 * État global du consentement d'une personne.
 * Un retrait (même ancien) n'est levé que par un NOUVEAU consentement explicite.
 */
export function getConsentState(consents: ConsentLike[] | null | undefined): ConsentState {
  const latest = getLatestConsent(consents);
  if (!latest) return 'none';
  if (isConsentActive(latest)) return 'active';
  return latest.revoked_at || latest.consent_given === false ? 'revoked' : 'none';
}

/** Canaux autorisés actuellement (vide si consentement absent ou retiré). */
export function getAllowedChannels(consents: ConsentLike[] | null | undefined): ContactChannel[] {
  const latest = getLatestConsent(consents);
  if (!isConsentActive(latest)) return [];
  return (latest?.channels_authorized ?? []).filter((c): c is ContactChannel =>
    (CONTACT_CHANNELS as string[]).includes(c),
  );
}

export function canUseChannel(consents: ConsentLike[] | null | undefined, channel: ContactChannel): boolean {
  return getAllowedChannels(consents).includes(channel);
}

/** Une relance / un suivi personnel ne peut être planifié que si le consentement est actif. */
export function canScheduleFollowUp(
  consents: ConsentLike[] | null | undefined,
  personStatus?: string | null,
): boolean {
  if (personStatus === 'stopped_by_person' || personStatus === 'to_delete') return false;
  return getConsentState(consents) === 'active';
}

/** Type d'action de suivi -> canal de contact requis (null = pas de contact direct requis). */
export function requiredChannelForAction(action: string): ContactChannel | null {
  switch (action) {
    case 'call':
      return 'call';
    case 'visit':
      return 'visit';
    case 'message':
      return 'sms';
    default:
      return null;
  }
}

/**
 * Vérifie qu'une action de suivi est compatible avec les canaux autorisés.
 * « message » est accepté si SMS ou WhatsApp est autorisé.
 */
export function isActionAllowed(consents: ConsentLike[] | null | undefined, action: string): boolean {
  if (getConsentState(consents) !== 'active') return false;
  const allowed = getAllowedChannels(consents);
  // Aligné sur le backend : message -> sms / whatsapp / email ; visit -> visit ; call -> call.
  if (action === 'message') return allowed.includes('sms') || allowed.includes('whatsapp') || allowed.includes('email');
  const required = requiredChannelForAction(action);
  return required ? allowed.includes(required) : action === 'prayer' || action === 'bible_study';
}

/** Normalise un numéro pour un lien tel:/wa.me (chiffres et + initial). */
export function sanitizePhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const trimmed = phone.trim();
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return '';
  return trimmed.startsWith('+') ? `+${digits}` : digits;
}

export function allowsPhone(channels: readonly string[]): boolean {
  return channels.some((channel) => ['call', 'sms', 'whatsapp'].includes(channel));
}
