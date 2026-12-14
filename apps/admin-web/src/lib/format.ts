// ====================================================================
// ÉVANGILE CONNECT — FORMATAGE & LIBELLÉS (FR)
// ====================================================================

import type { BadgeTone } from '../components/ui';

const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const numberFmt = new Intl.NumberFormat('fr-FR');

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dateFmt.format(d);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFmt.format(d);
}

export function formatNumber(n?: number | null): string {
  return numberFmt.format(Number(n ?? 0));
}

export function formatMoney(amount: number | string | null | undefined, currency = 'XOF'): string {
  const value = Number(amount ?? 0);
  try {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'XOF' ? 0 : 2,
    }).format(value);
  } catch {
    return `${numberFmt.format(value)} ${currency}`;
  }
}

export function relativeTime(iso?: string | null): string {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
  const minutes = Math.round(diff / 60000);
  if (Math.abs(minutes) < 60) return rtf.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, 'hour');
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return rtf.format(-days, 'day');
  return formatDate(iso);
}

/** Convertit une valeur ISO en valeur d'input datetime-local. */
export function toDateTimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeLocal(value?: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  return toDateTimeLocal(value) === value ? d.toISOString() : null;
}

export function personName(p?: { first_name?: string | null; last_name?: string | null } | null): string {
  if (!p) return '—';
  const name = [p.first_name, p.last_name].filter(Boolean).join(' ').trim();
  return name || 'Personne sans nom';
}

export function initials(name?: string | null): string {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');
}

type LabelMap = Record<string, { label: string; tone: BadgeTone }>;

export const CAMPAIGN_STATUS: LabelMap = {
  draft: { label: 'Brouillon', tone: 'neutral' },
  scheduled: { label: 'Planifiée', tone: 'info' },
  in_progress: { label: 'En cours', tone: 'gold' },
  completed: { label: 'Terminée', tone: 'success' },
  cancelled: { label: 'Annulée', tone: 'danger' },
};

export const ACTIVITY_TYPES: Record<string, string> = {
  evangelisation_rue: 'Évangélisation de rue',
  porte_a_porte: 'Porte-à-porte',
  hopital: 'Visite hôpital',
  prison: 'Visite prison',
  concert: 'Concert / événement',
  priere: 'Marche de prière',
  distribution: 'Distribution',
  autre: 'Autre',
};

export const FOLLOW_UP_STATUS: LabelMap = {
  none: { label: 'Aucun suivi', tone: 'neutral' },
  accepted: { label: 'Suivi accepté', tone: 'info' },
  to_plan: { label: 'À planifier', tone: 'warning' },
  planned: { label: 'Planifié', tone: 'info' },
  done: { label: 'Réalisé', tone: 'success' },
  pending: { label: 'En attente', tone: 'gold' },
  stopped_by_person: { label: 'Arrêté par la personne', tone: 'danger' },
  to_delete: { label: 'À supprimer / anonymisé', tone: 'danger' },
};

export const FOLLOW_UP_ACTION: Record<string, string> = {
  call: 'Appel',
  message: 'Message',
  visit: 'Visite',
  prayer: 'Prière',
  bible_study: 'Étude biblique',
};

export const TASK_STATUS: LabelMap = {
  pending: { label: 'À faire', tone: 'gold' },
  completed: { label: 'Réalisé', tone: 'success' },
  cancelled: { label: 'Annulé', tone: 'neutral' },
};

export const REPORT_STATUS: LabelMap = {
  draft: { label: 'Brouillon', tone: 'neutral' },
  submitted: { label: 'Soumis', tone: 'info' },
  approved: { label: 'Validé', tone: 'success' },
  rejected: { label: 'Refusé', tone: 'danger' },
  returned: { label: 'À corriger', tone: 'warning' },
  archived: { label: 'Archivé', tone: 'neutral' },
};

export const MEMBER_STATUS: LabelMap = {
  active: { label: 'Actif', tone: 'success' },
  pending: { label: 'En attente', tone: 'gold' },
  suspended: { label: 'Suspendu', tone: 'danger' },
};

export const CONSENT_CHANNELS: Record<string, string> = {
  call: 'Appel',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  visit: 'Visite',
  email: 'E-mail',
};

export const SUB_STATUS: LabelMap = {
  trialing: { label: 'Essai', tone: 'info' },
  active: { label: 'Actif', tone: 'success' },
  past_due: { label: 'Impayé', tone: 'warning' },
  canceled: { label: 'Résilié', tone: 'danger' },
  expired: { label: 'Expiré', tone: 'neutral' },
  paused: { label: 'En pause', tone: 'neutral' },
};

export const TX_STATUS: LabelMap = {
  pending: { label: 'En attente', tone: 'gold' },
  processing: { label: 'En traitement', tone: 'info' },
  successful: { label: 'Réussi', tone: 'success' },
  completed: { label: 'Réussi', tone: 'success' },
  failed: { label: 'Échoué', tone: 'danger' },
  refunded: { label: 'Remboursé', tone: 'neutral' },
  cancelled: { label: 'Annulé', tone: 'neutral' },
};

export const PAYMENT_METHODS: Record<string, string> = {
  wave: 'Wave',
  orange_money: 'Orange Money',
  mtn_momo: 'MTN MoMo',
  moov_money: 'Moov Money',
  credit_card: 'Carte bancaire',
  card: 'Carte bancaire',
  bank_transfer: 'Virement',
  cash: 'Espèces',
  other: 'Autre',
};

export const TICKET_STATUS: LabelMap = {
  open: { label: 'Ouvert', tone: 'info' },
  in_progress: { label: 'En cours', tone: 'gold' },
  waiting_on_church: { label: 'Attente église', tone: 'warning' },
  waiting_church: { label: 'Attente église', tone: 'warning' },
  resolved: { label: 'Résolu', tone: 'success' },
  closed: { label: 'Fermé', tone: 'neutral' },
};

export const PRIORITY: LabelMap = {
  low: { label: 'Basse', tone: 'neutral' },
  normal: { label: 'Normale', tone: 'info' },
  medium: { label: 'Moyenne', tone: 'info' },
  high: { label: 'Haute', tone: 'warning' },
  urgent: { label: 'Urgente', tone: 'danger' },
};

export const SEVERITY: LabelMap = {
  info: { label: 'Info', tone: 'info' },
  low: { label: 'Faible', tone: 'neutral' },
  normal: { label: 'Normale', tone: 'info' },
  medium: { label: 'Moyenne', tone: 'gold' },
  warning: { label: 'Avertissement', tone: 'warning' },
  high: { label: 'Haute', tone: 'warning' },
  critical: { label: 'Critique', tone: 'danger' },
  danger: { label: 'Danger', tone: 'danger' },
};

export const STREAM_STATUS: LabelMap = {
  upcoming: { label: 'À venir', tone: 'info' },
  live: { label: 'En direct', tone: 'danger' },
  ended: { label: 'Terminé', tone: 'neutral' },
};

export function labelOf(map: LabelMap, key?: string | null) {
  return (key && map[key]) || { label: key ?? '—', tone: 'neutral' as BadgeTone };
}
