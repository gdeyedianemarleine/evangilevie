// ====================================================================
// ÉVANGILE CONNECT — DATES (LOGIQUE PURE)
// Saisie simple « AAAA-MM-JJ » + « HH:MM » (heure locale), sans
// dépendance native de sélecteur de date.
// ====================================================================

const pad = (n: number) => String(n).padStart(2, '0');

/** Date locale -> « AAAA-MM-JJ ». */
export function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Date locale -> « HH:MM ». */
export function toTimeInput(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const DATE_INPUT_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_INPUT_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Vérifie qu'une saisie « AAAA-MM-JJ » correspond à une date réelle. */
export function isValidDateInput(value: string): boolean {
  if (!DATE_INPUT_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/** Combine date + heure locales en ISO (UTC). Retourne null si invalide. */
export function combineDateTime(dateInput: string, timeInput = '09:00'): string | null {
  if (!isValidDateInput(dateInput)) return null;
  if (!TIME_INPUT_REGEX.test(timeInput)) return null;
  const [y, m, d] = dateInput.split('-').map(Number);
  const [hh, mm] = timeInput.split(':').map(Number);
  const date = new Date(y, m - 1, d, hh, mm, 0, 0);
  return toDateInput(date) === dateInput && toTimeInput(date) === timeInput ? date.toISOString() : null;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export interface QuickDate {
  label: string;
  value: string;
}

/** Raccourcis de dates (aujourd'hui, demain, dans 3 jours, dans 1 semaine…). */
export function quickDates(now = new Date()): QuickDate[] {
  const nextSaturday = addDays(now, ((6 - now.getDay() + 7) % 7) || 7);
  return [
    { label: "Aujourd'hui", value: toDateInput(now) },
    { label: 'Demain', value: toDateInput(addDays(now, 1)) },
    { label: 'Dans 3 jours', value: toDateInput(addDays(now, 3)) },
    { label: 'Samedi', value: toDateInput(nextSaturday) },
    { label: 'Dans 1 semaine', value: toDateInput(addDays(now, 7)) },
  ];
}

export function formatDate(iso?: string | null, opts: Intl.DateTimeFormatOptions = {}): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', ...opts });
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · ${toTimeInput(date)}`;
}

/** Libellé relatif court : « Aujourd'hui », « Demain », « Il y a 2 j », « Dans 5 j ». */
export function relativeDay(iso?: string | null, now = new Date()): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOf(date) - startOf(now)) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Demain';
  if (diff === -1) return 'Hier';
  return diff > 0 ? `Dans ${diff} j` : `Il y a ${-diff} j`;
}

/** Début de semaine (lundi 00:00 local). */
export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return d;
}

/**
 * Regroupe des dates ISO par semaine sur les `weeks` dernières semaines.
 * Retourne un tableau chronologique { label, count }.
 */
export function bucketByWeek(isoDates: string[], weeks = 8, now = new Date()): Array<{ label: string; start: Date; count: number }> {
  const current = startOfWeek(now);
  const buckets = Array.from({ length: weeks }, (_, i) => {
    const start = addDays(current, -7 * (weeks - 1 - i));
    return {
      start,
      label: `${pad(start.getDate())}/${pad(start.getMonth() + 1)}`,
      count: 0,
    };
  });
  for (const iso of isoDates) {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) continue;
    for (let i = buckets.length - 1; i >= 0; i--) {
      if (t >= buckets[i].start.getTime()) {
        const end = addDays(buckets[i].start, 7).getTime();
        if (t < end) buckets[i].count += 1;
        break;
      }
    }
  }
  return buckets;
}
