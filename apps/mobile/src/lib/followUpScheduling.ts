export const FOLLOW_UP_ACTION_TYPES = ['call', 'message', 'visit', 'prayer', 'bible_study'] as const;
export type FollowUpActionType = typeof FOLLOW_UP_ACTION_TYPES[number];

export function normalizeFollowUpActionType(value: string): FollowUpActionType {
  const normalized = value.trim().toLowerCase();
  const aliases: Record<string, FollowUpActionType> = {
    call: 'call',
    appel: 'call',
    'appel telephonique': 'call',
    message: 'message',
    sms: 'message',
    whatsapp: 'message',
    visit: 'visit',
    visite: 'visit',
    prayer: 'prayer',
    priere: 'prayer',
    'bible study': 'bible_study',
    'bible_study': 'bible_study',
    'etude biblique': 'bible_study',
  };

  if (aliases[normalized]) {
    return aliases[normalized];
  }

  if ((FOLLOW_UP_ACTION_TYPES as readonly string[]).includes(normalized)) {
    return normalized as FollowUpActionType;
  }

  throw new Error(
    `Type d'action invalide: "${value}". Valeurs attendues: ${FOLLOW_UP_ACTION_TYPES.join(', ')}`
  );
}

export function parseScheduledDate(input: string, now: Date = new Date()): string {
  const raw = input?.trim();
  if (!raw) {
    return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  }

  const normalized = raw.toLowerCase();
  // Uniquement les formats ISO explicites (évite les interprétations ambiguës de Date()).
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const dateCandidate = new Date(raw);
    if (!Number.isNaN(dateCandidate.getTime())) {
      return dateCandidate.toISOString();
    }
  }

  const nextDate = new Date(now);

  if (normalized.includes('demain')) {
    nextDate.setDate(nextDate.getDate() + 1);
  }

  const daysMatch = normalized.match(/dans\s+(\d+)\s+jours?/i);
  if (daysMatch) {
    nextDate.setDate(nextDate.getDate() + Number(daysMatch[1]));
  }

  const timeMatch = normalized.match(/(\d{1,2})\s*[:h]\s*(\d{2})?/i);

  if (timeMatch) {
    const hour = Math.min(23, Number(timeMatch[1]));
    const minutes = Math.min(59, Number(timeMatch[2] ?? '0'));
    nextDate.setHours(hour, minutes, 0, 0);
  } else {
    nextDate.setHours(14, 0, 0, 0);
  }

  if (!Number.isNaN(nextDate.getTime())) {
    return nextDate.toISOString();
  }

  return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
}

export type DueBucket = 'overdue' | 'today' | 'upcoming';

/** Classe un suivi en attente : en retard / aujourd'hui / à venir. */
export function dueBucket(scheduledIso: string, now: Date = new Date()): DueBucket {
  const date = new Date(scheduledIso);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTomorrow = startToday + 86400000;
  const t = date.getTime();
  if (t < startToday) return 'overdue';
  if (t < startTomorrow) return t < now.getTime() ? 'overdue' : 'today';
  return 'upcoming';
}

/** Regroupe des suivis en attente par échéance (ordre chronologique conservé). */
export function groupByDue<T extends { scheduled_date: string }>(items: T[], now: Date = new Date()): Record<DueBucket, T[]> {
  const groups: Record<DueBucket, T[]> = { overdue: [], today: [], upcoming: [] };
  [...items]
    .sort((a, b) => new Date(a.scheduled_date).getTime() - new Date(b.scheduled_date).getTime())
    .forEach((item) => groups[dueBucket(item.scheduled_date, now)].push(item));
  return groups;
}
