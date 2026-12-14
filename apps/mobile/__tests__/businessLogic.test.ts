import {
  getConsentState,
  getAllowedChannels,
  canScheduleFollowUp,
  isActionAllowed,
  getLatestConsent,
  sanitizePhone,
} from '../src/lib/consent';
import { groupByDue, dueBucket, parseScheduledDate } from '../src/lib/followUpScheduling';
import { combineDateTime, isValidDateInput, bucketByWeek, relativeDay } from '../src/lib/dates';
import { parseReference, adjacentChapter, BIBLE_BOOKS, formatReference, cleanVerseText } from '../src/lib/bible';
import { toUserMessage, isNetworkError, AppError } from '../src/lib/errors';
import { getPermissions, canManageChurch, normalizeRole } from '../src/lib/permissions';

const active = { id: 'c1', consent_given: true, channels_authorized: ['call', 'visit'], consented_at: '2026-01-01T10:00:00Z', revoked_at: null, created_at: '2026-01-01T10:00:00Z' };
const revoked = { id: 'c2', consent_given: false, channels_authorized: [], consented_at: '2026-01-01T10:00:00Z', revoked_at: '2026-02-01T10:00:00Z', created_at: '2026-02-01T09:00:00Z' };

describe('Consentement : explicite, horodaté, révocable', () => {
  it('aucun consentement => simple rencontre, aucun contact possible', () => {
    expect(getConsentState([])).toBe('none');
    expect(getAllowedChannels([])).toEqual([]);
    expect(canScheduleFollowUp([])).toBe(false);
  });

  it('consentement actif => canaux autorisés uniquement', () => {
    expect(getConsentState([active])).toBe('active');
    expect(getAllowedChannels([active])).toEqual(['call', 'visit']);
    expect(isActionAllowed([active], 'call')).toBe(true);
    expect(isActionAllowed([active], 'visit')).toBe(true);
    expect(isActionAllowed([active], 'message')).toBe(false);
    expect(isActionAllowed([active], 'prayer')).toBe(true);
  });

  it('message autorisé par SMS, WhatsApp ou e-mail', () => {
    const c = { ...active, channels_authorized: ['email'] };
    expect(isActionAllowed([c], 'message')).toBe(true);
  });

  it('le retrait le plus récent bloque immédiatement tout contact et toute relance', () => {
    const consents = [active, revoked];
    expect(getLatestConsent(consents)?.id).toBe('c2');
    expect(getConsentState(consents)).toBe('revoked');
    expect(getAllowedChannels(consents)).toEqual([]);
    expect(canScheduleFollowUp(consents)).toBe(false);
    expect(isActionAllowed(consents, 'prayer')).toBe(false);
  });

  it('un nouveau consentement explicite postérieur au retrait réactive le suivi', () => {
    const renewed = { ...active, id: 'c3', created_at: '2026-03-01T10:00:00Z' };
    expect(getConsentState([active, revoked, renewed])).toBe('active');
  });

  it("une fiche arrêtée ou à supprimer n'autorise jamais de suivi", () => {
    expect(canScheduleFollowUp([active], 'stopped_by_person')).toBe(false);
    expect(canScheduleFollowUp([active], 'to_delete')).toBe(false);
  });

  it('normalise un numéro pour tel:/wa.me', () => {
    expect(sanitizePhone('+225 07-00.00 00')).toBe('+22507000000');
    expect(sanitizePhone(null)).toBe('');
  });
});

describe('Suivis : échéances', () => {
  const now = new Date(2026, 9, 20, 12, 0, 0);
  it('classe en retard / aujourd’hui / à venir', () => {
    expect(dueBucket(new Date(2026, 9, 19, 9).toISOString(), now)).toBe('overdue');
    expect(dueBucket(new Date(2026, 9, 20, 10).toISOString(), now)).toBe('overdue');
    expect(dueBucket(new Date(2026, 9, 20, 16).toISOString(), now)).toBe('today');
    expect(dueBucket(new Date(2026, 9, 22, 9).toISOString(), now)).toBe('upcoming');
  });
  it('regroupe en conservant l’ordre chronologique', () => {
    const items = [
      { id: 'b', scheduled_date: new Date(2026, 9, 25).toISOString() },
      { id: 'a', scheduled_date: new Date(2026, 9, 21).toISOString() },
      { id: 'c', scheduled_date: new Date(2026, 9, 1).toISOString() },
    ];
    const g = groupByDue(items, now);
    expect(g.overdue.map((i) => i.id)).toEqual(['c']);
    expect(g.upcoming.map((i) => i.id)).toEqual(['a', 'b']);
  });
  it('interprète « demain à 14h30 »', () => {
    const iso = parseScheduledDate('demain à 14h30', now);
    const d = new Date(iso);
    expect(d.getDate()).toBe(21);
    expect(d.getHours()).toBe(14);
    expect(d.getMinutes()).toBe(30);
  });
});

describe('Dates', () => {
  it('valide les dates réelles uniquement', () => {
    expect(isValidDateInput('2026-02-28')).toBe(true);
    expect(isValidDateInput('2026-02-30')).toBe(false);
    expect(isValidDateInput('28/02/2026')).toBe(false);
  });
  it('combine date et heure locales', () => {
    const iso = combineDateTime('2026-11-07', '09:30')!;
    const d = new Date(iso);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 10, 7, 9, 30]);
    expect(combineDateTime('2026-13-01', '09:00')).toBeNull();
  });
  it('agrège par semaine', () => {
    const now = new Date(2026, 9, 21);
    const weeks = bucketByWeek([new Date(2026, 9, 20).toISOString(), new Date(2026, 9, 21).toISOString(), new Date(2026, 9, 13).toISOString()], 4, now);
    expect(weeks).toHaveLength(4);
    expect(weeks[3].count).toBe(2);
    expect(weeks[2].count).toBe(1);
  });
  it('libellé relatif', () => {
    const now = new Date(2026, 9, 20, 8);
    expect(relativeDay(new Date(2026, 9, 21, 20).toISOString(), now)).toBe('Demain');
    expect(relativeDay(new Date(2026, 9, 17).toISOString(), now)).toBe('Il y a 3 j');
  });
});

describe('Bible (LSG 1910)', () => {
  it('compte 66 livres (39 AT + 27 NT)', () => {
    expect(BIBLE_BOOKS).toHaveLength(66);
    expect(BIBLE_BOOKS.filter((b) => b.testament === 'AT')).toHaveLength(39);
  });
  it('analyse des références variées', () => {
    expect(parseReference('Jean 3:16')).toMatchObject({ chapter: 3, verse: 16, book: { nr: 43 } });
    expect(parseReference('1 Co 13:4-7')).toMatchObject({ chapter: 13, verse: 4, verseEnd: 7, book: { nr: 46 } });
    expect(parseReference('ps 23')).toMatchObject({ chapter: 23, book: { nr: 19 } });
    expect(parseReference('Esaie 40 31')).toMatchObject({ chapter: 40, verse: 31, book: { nr: 23 } });
  });
  it('refuse les références inventées ou hors limites', () => {
    expect(parseReference('Jean 22:1')).toBeNull();
    expect(parseReference('Livre inconnu 1')).toBeNull();
  });
  it('navigue entre chapitres et livres', () => {
    expect(adjacentChapter(43, 21, 1)).toEqual({ bookNr: 44, chapter: 1 });
    expect(adjacentChapter(44, 1, -1)).toEqual({ bookNr: 43, chapter: 21 });
    expect(adjacentChapter(66, 22, 1)).toBeNull();
    expect(formatReference('Jean', 3, 16, 18)).toBe('Jean 3:16-18');
    expect(cleanVerseText('Rabbi : nous   savons')).toBe('Rabbi : nous savons');
  });
});

describe('Erreurs & permissions', () => {
  it('messages compréhensibles', () => {
    expect(toUserMessage(new AppError('Network request failed', { isNetwork: true }))).toMatch(/Connexion impossible/);
    expect(toUserMessage({ message: 'new row violates row-level security policy', code: '42501' })).toMatch(/droits/);
    expect(toUserMessage({ message: 'Invalid login credentials' })).toMatch(/Identifiants incorrects/);
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
  });
  it('rôle inconnu => membre ; administration réservée aux admins', () => {
    expect(normalizeRole('pasteur')).toBe('member');
    expect(getPermissions('member').manageMembers).toBe(false);
    expect(getPermissions('group_leader').createCampaign).toBe(true);
    expect(canManageChurch('group_leader')).toBe(false);
    expect(canManageChurch('admin')).toBe(true);
  });
});

it('refuse une heure inexistante au lieu de la remplacer par 09:00', () => {
  expect(combineDateTime('2026-06-01', '25:30')).toBeNull();
  expect(combineDateTime('2026-06-01', '10:90')).toBeNull();
});

it('refuse une action inconnue même si un canal est autorisé', () => {
  expect(isActionAllowed([{ consent_given: true, channels_authorized: ['call'] }], 'unknown')).toBe(false);
});
