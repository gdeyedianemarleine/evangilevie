// ====================================================================
// ÉVANGILE CONNECT — LIBELLÉS & VARIANTES DE STATUTS
// Statuts opérationnels, jamais une mesure de valeur spirituelle.
// ====================================================================

import type { BadgeVariant } from '../components/ui/Badge';

export const FOLLOW_UP_STATUS_LABELS: Record<string, string> = {
  none: 'Aucun suivi demandé',
  accepted: 'Suivi accepté',
  to_plan: 'Suivi à planifier',
  planned: 'Suivi planifié',
  done: 'Suivi réalisé',
  pending: 'En attente de réponse',
  stopped_by_person: 'Arrêté à la demande de la personne',
  to_delete: 'Données à supprimer',
};

export const FOLLOW_UP_STATUS_VARIANTS: Record<string, BadgeVariant> = {
  none: 'default',
  accepted: 'success',
  to_plan: 'warning',
  planned: 'info',
  done: 'primary',
  pending: 'gold',
  stopped_by_person: 'error',
  to_delete: 'error',
};

export const PERSON_STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'Tous' },
  { value: 'accepted', label: 'Acceptés' },
  { value: 'to_plan', label: 'À planifier' },
  { value: 'planned', label: 'Planifiés' },
  { value: 'done', label: 'Réalisés' },
  { value: 'pending', label: 'En attente' },
  { value: 'none', label: 'Sans suivi' },
  { value: 'stopped_by_person', label: 'Arrêtés' },
];

export const CAMPAIGN_STATUS_LABELS: Record<string, string> = {
  draft: 'Brouillon',
  scheduled: 'Planifiée',
  in_progress: 'En cours',
  completed: 'Terminée',
  cancelled: 'Annulée',
};

export const CAMPAIGN_STATUS_VARIANTS: Record<string, BadgeVariant> = {
  draft: 'default',
  scheduled: 'info',
  in_progress: 'success',
  completed: 'primary',
  cancelled: 'error',
};

export const CAMPAIGN_ACTIVITY_TYPES: Array<{ value: string; label: string }> = [
  { value: 'evangelisation_rue', label: 'Évangélisation de rue' },
  { value: 'porte_a_porte', label: 'Porte-à-porte' },
  { value: 'evenement', label: 'Événement / Concert' },
  { value: 'visite', label: 'Visites' },
  { value: 'priere', label: 'Marche de prière' },
  { value: 'action_sociale', label: 'Action sociale' },
  { value: 'autre', label: 'Autre' },
];

export function activityTypeLabel(value?: string | null): string {
  return CAMPAIGN_ACTIVITY_TYPES.find((t) => t.value === value)?.label ?? 'Activité';
}

export const FOLLOW_UP_ACTION_LABELS: Record<string, string> = {
  call: 'Appel',
  message: 'Message',
  visit: 'Visite',
  prayer: 'Prière',
  bible_study: 'Étude biblique',
};

export const FOLLOW_UP_STATE_LABELS: Record<string, string> = {
  pending: 'À faire',
  completed: 'Réalisé',
  cancelled: 'Annulé',
};

export const FOLLOW_UP_STATE_VARIANTS: Record<string, BadgeVariant> = {
  pending: 'warning',
  completed: 'success',
  cancelled: 'default',
};

export const REPORT_STATUS_LABELS: Record<string, string> = {
  draft: 'Brouillon',
  submitted: 'Soumis',
  approved: 'Validé',
  rejected: 'Refusé',
  returned: 'À corriger',
  archived: 'Archivé',
};

export const REPORT_STATUS_VARIANTS: Record<string, BadgeVariant> = {
  draft: 'default',
  submitted: 'info',
  approved: 'success',
  rejected: 'error',
  returned: 'warning',
  archived: 'default',
};

export const MEMBER_STATUS_LABELS: Record<string, string> = {
  active: 'Actif',
  pending: 'En attente',
  suspended: 'Suspendu',
};
