export type CurrencyMode = 'XOF' | 'EUR';
export type PeriodFilter = '30d' | '90d' | '1y' | 'all';
export interface Payment {
  amount: number | string;
  status: string;
  currency: string;
  paid_at: string | null;
  created_at: string;
}

export const periods = {
  '30d': '30 derniers jours',
  '90d': '90 derniers jours',
  '1y': '12 derniers mois',
  all: 'Depuis le premier encaissement',
};

/** Jours et mois civils dans le fuseau du navigateur. */
export function revenueStart(period: PeriodFilter, now: Date): Date | null {
  if (period === 'all') return null;
  if (period === '1y') return new Date(now.getFullYear(), now.getMonth() - 11, 1);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - (period === '30d' ? 29 : 89));
}

export function revenueSeries(rows: Payment[], currency: CurrencyMode, period: PeriodFilter, now: Date) {
  const start = revenueStart(period, now);
  const daily = period === '30d';
  const annual = period === 'all';
  const key = (date: Date) => annual ? date.getFullYear()
    : daily ? date.getTime() : date.getFullYear() * 12 + date.getMonth();
  const totals = new Map<number, number>();
  let first = start ?? now;
  for (const row of rows) {
    if (row.currency !== currency || !['successful', 'completed'].includes(row.status)) continue;
    const paid = new Date(row.paid_at ?? row.created_at);
    const amount = Number(row.amount);
    if (!Number.isFinite(paid.getTime()) || paid > now || (start && paid < start) || !Number.isFinite(amount) || amount < 0) continue;
    if (paid < first) first = paid;
    paid.setHours(0, 0, 0, 0);
    const id = key(paid);
    // Additionner les centimes pour ne pas cumuler les erreurs d'arrondi.
    totals.set(id, (totals.get(id) ?? 0) + Math.round(amount * 100));
  }
  if (annual && !totals.size) return [];
  const cursor = new Date(first.getFullYear(), annual ? 0 : first.getMonth(), daily ? first.getDate() : 1);
  const fmt = new Intl.DateTimeFormat('fr-FR', annual ? { year: 'numeric' }
    : daily ? { day: '2-digit', month: '2-digit' } : { month: 'short', year: '2-digit' });
  const points = [];
  while (cursor <= now) {
    points.push({ label: fmt.format(cursor), value: (totals.get(key(cursor)) ?? 0) / 100 });
    if (annual) cursor.setFullYear(cursor.getFullYear() + 1);
    else if (daily) cursor.setDate(cursor.getDate() + 1);
    else cursor.setMonth(cursor.getMonth() + 1);
  }
  return points;
}
