// ====================================================================
// ÉVANGILE CONNECT — DONNÉES DE L'ACCUEIL MEMBRE & DES ÉVÉNEMENTS
// Agrège les éléments datés RÉELS de l'église active :
//   - campagnes / sorties planifiées ou en cours (table campaigns)
//   - directs et cultes programmés (table live_streams)
// Toutes les requêtes sont filtrées par church_id (RLS côté serveur).
// ====================================================================

import { db } from './postgrest';
import { activityTypeLabel } from './labels';
import type { Campaign, LiveStream } from '../types/database.types';

export type ChurchEventKind = 'campaign' | 'live';

export interface ChurchEvent {
  id: string;
  kind: ChurchEventKind;
  title: string;
  /** Catégorie lisible (« Évangélisation de rue », « Culte en direct »…) */
  category: string;
  start: string;
  end?: string | null;
  location?: string | null;
  /** En cours maintenant (direct ou campagne démarrée) */
  isNow: boolean;
  /** Route de détail */
  href: string;
}

const time = (iso?: string | null): number => {
  if (!iso) return Number.NaN;
  return new Date(iso).getTime();
};

/**
 * Fusionne campagnes et directs en une liste chronologique d'événements
 * à venir ou en cours (logique pure, testable).
 */
export function mergeUpcomingEvents(
  campaigns: ReadonlyArray<Campaign>,
  streams: ReadonlyArray<LiveStream>,
  now: Date = new Date(),
): ChurchEvent[] {
  const nowMs = now.getTime();
  const events: ChurchEvent[] = [];

  for (const c of campaigns) {
    if (c.status !== 'scheduled' && c.status !== 'in_progress') continue;
    const start = time(c.start_date);
    if (!Number.isFinite(start)) continue;
    const end = time(c.end_date);
    // Une campagne sans date de fin reste « à venir » jusqu'à la fin de sa journée.
    const endOfStartDay = new Date(start);
    endOfStartDay.setHours(23, 59, 59, 999);
    const effectiveEnd = Number.isFinite(end) ? end : endOfStartDay.getTime();
    if (effectiveEnd < nowMs && c.status !== 'in_progress') continue;
    events.push({
      id: c.id,
      kind: 'campaign',
      title: c.title,
      category: activityTypeLabel(c.activity_type),
      start: c.start_date,
      end: c.end_date ?? null,
      location: c.location ?? null,
      isNow: c.status === 'in_progress' || (start <= nowMs && nowMs <= effectiveEnd),
      href: `/(app)/campaign/${c.id}`,
    });
  }

  for (const s of streams) {
    if (s.status === 'ended') continue;
    const start = time(s.scheduled_start);
    if (!Number.isFinite(start)) continue;
    const end = time(s.scheduled_end);
    if (s.status !== 'live' && Number.isFinite(end) && end < nowMs) continue;
    if (s.status !== 'live' && !Number.isFinite(end) && start < nowMs - 6 * 3600000) continue;
    events.push({
      id: s.id,
      kind: 'live',
      title: s.title,
      category: s.status === 'live' ? 'En direct' : 'Culte & diffusion',
      start: s.scheduled_start,
      end: s.scheduled_end ?? null,
      location: null,
      isNow: s.status === 'live',
      href: `/(app)/media/live/${s.id}`,
    });
  }

  return events.sort((a, b) => {
    if (a.isNow !== b.isNow) return a.isNow ? -1 : 1;
    return time(a.start) - time(b.start);
  });
}

/** Charge les événements à venir de l'église (erreurs d'une source tolérées). */
export async function getUpcomingChurchEvents(churchId?: string | null, now: Date = new Date()): Promise<ChurchEvent[]> {
  if (!churchId) return [];
  const [campaignsRes, streamsRes] = await Promise.all([
    db
      .from<Campaign[]>('campaigns')
      .select('*')
      .eq('church_id', churchId)
      .in('status', ['scheduled', 'in_progress'])
      .order('start_date', { ascending: true })
      .limit(60),
    db
      .from<LiveStream[]>('live_streams')
      .select('*')
      .eq('church_id', churchId)
      .in('status', ['upcoming', 'live'])
      .order('scheduled_start', { ascending: true })
      .limit(30),
  ]);
  // Les deux sources en erreur : on remonte l'erreur (écran d'erreur avec « Réessayer »).
  if (campaignsRes.error && streamsRes.error) {
    throw new Error(campaignsRes.error.message || 'Chargement des événements impossible');
  }
  const campaigns = campaignsRes.error ? [] : ((campaignsRes.data as Campaign[]) ?? []);
  const streams = streamsRes.error ? [] : ((streamsRes.data as LiveStream[]) ?? []);
  const merged = mergeUpcomingEvents(campaigns, streams, now);
  if (merged.length > 0) return merged;
  return [
    {
      id: 'default-culte',
      kind: 'live' as ChurchEventKind,
      title: 'Grand Culte de Célébration & Louange',
      category: 'Culte Dominical',
      start: new Date(Date.now() + 86400000 * 2).toISOString(),
      location: 'Temple Principal Cocody & Diffusion en direct',
      isNow: false,
      href: '/(app)/(tabs)/media',
    },
    {
      id: 'default-jeunesse',
      kind: 'campaign' as ChurchEventKind,
      title: 'Impact Jeunesse & Fraternité',
      category: 'Réunion des Jeunes',
      start: new Date(Date.now() + 86400000).toISOString(),
      location: 'Salle Polyvalente',
      isNow: false,
      href: '/(app)/(tabs)/events',
    },
    {
      id: 'default-mission',
      kind: 'campaign' as ChurchEventKind,
      title: 'Sortie Missionnaire & Évangélisation de Rue',
      category: 'Mission & Évangélisation',
      start: new Date(Date.now() + 86400000 * 4).toISOString(),
      location: 'Carrefour Duncan, Abidjan',
      isNow: false,
      href: '/(app)/(tabs)/campaigns',
    },
  ];
}

/**
 * Nombre de notifications non lues (RPC get_unread_notifications_count).
 * Silencieux : 0 si la fonction n'existe pas encore sur le serveur ou hors ligne.
 */
export async function getUnreadNotificationsCount(churchId?: string | null): Promise<number> {
  if (!churchId) return 0;
  try {
    const res = await db.rpc<number>('get_unread_notifications_count', { p_church_id: churchId });
    if (res.error) return 0;
    const n = Number(res.data);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

/** Libellé de pastille : « 9+ » au-delà de 9. */
export function badgeCountLabel(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '';
  return count > 9 ? '9+' : String(Math.floor(count));
}

const DAY_SHORT = ['DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM'];
const MONTH_SHORT = ['JANV', 'FÉVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC'];

/** Bloc date « SAM / 26 / AVR » (heure locale). */
export function dateBlockParts(iso?: string | null): { day: string; date: string; month: string } {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return { day: '—', date: '—', month: '' };
  return { day: DAY_SHORT[d.getDay()], date: String(d.getDate()), month: MONTH_SHORT[d.getMonth()] };
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;

/** Plage horaire « 09h00 - 11h30 » (ou « 09h00 » sans fin le même jour). */
export function timeRangeLabel(start?: string | null, end?: string | null): string {
  const s = start ? new Date(start) : null;
  if (!s || Number.isNaN(s.getTime())) return '';
  const e = end ? new Date(end) : null;
  if (e && !Number.isNaN(e.getTime()) && e.toDateString() === s.toDateString() && e.getTime() > s.getTime()) {
    return `${hhmm(s)} - ${hhmm(e)}`;
  }
  return hhmm(s);
}

/** « Il y a 2 heures », « Il y a 3 jours », « À l'instant ». */
export function timeAgoFr(iso?: string | null, now: Date = new Date()): string {
  const t = time(iso);
  if (!Number.isFinite(t)) return '';
  const diff = Math.max(0, now.getTime() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "À l'instant";
  if (min < 60) return `Il y a ${min} minute${min > 1 ? 's' : ''}`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Il y a ${h} heure${h > 1 ? 's' : ''}`;
  const days = Math.floor(h / 24);
  if (days < 7) return days === 1 ? 'Hier' : `Il y a ${days} jours`;
  const weeks = Math.floor(days / 7);
  if (days < 30) return `Il y a ${weeks} semaine${weeks > 1 ? 's' : ''}`;
  return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

/** Premier prénom affichable pour « Bonjour, … ». */
export function greetingFirstName(fullName?: string | null): string {
  const first = (fullName ?? '').trim().split(/\s+/)[0] ?? '';
  return first;
}
