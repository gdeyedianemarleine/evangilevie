const mockStore: Record<string, string> = {};

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore[key] ?? null),
  setItemAsync: jest.fn(async (key: string, val: string) => {
    mockStore[key] = val;
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    delete mockStore[key];
  }),
}));

import {
  badgeCountLabel,
  dateBlockParts,
  greetingFirstName,
  mergeUpcomingEvents,
  timeAgoFr,
  timeRangeLabel,
} from '../src/lib/memberHome';
import type { Campaign, LiveStream } from '../src/types/database.types';

const NOW = new Date(2026, 3, 24, 10, 0, 0); // vendredi 24 avril 2026, 10:00 (heure locale)
const at = (d: number, h: number, m = 0) => new Date(2026, 3, d, h, m, 0).toISOString();

const campaign = (over: Partial<Campaign>): Campaign => ({
  id: 'c',
  church_id: 'church-A',
  title: 'Sortie',
  activity_type: 'evangelisation_rue',
  start_date: at(26, 9),
  status: 'scheduled',
  created_at: at(1, 9),
  ...over,
});

const stream = (over: Partial<LiveStream>): LiveStream => ({
  id: 's',
  church_id: 'church-A',
  title: 'Culte dominical',
  scheduled_start: at(26, 9),
  status: 'upcoming',
  is_chat_enabled: true,
  created_at: at(1, 9),
  ...over,
});

describe('Accueil membre — prochaines activités', () => {
  test('fusionne campagnes et directs, en cours d’abord puis ordre chronologique', () => {
    const events = mergeUpcomingEvents(
      [
        campaign({ id: 'later', start_date: at(30, 9) }),
        campaign({ id: 'draft', status: 'draft', start_date: at(25, 9) }),
        campaign({ id: 'done', status: 'completed', start_date: at(25, 9) }),
        campaign({ id: 'soon', start_date: at(25, 14), location: 'Marché central' }),
      ],
      [
        stream({ id: 'live', status: 'live', scheduled_start: at(24, 9) }),
        stream({ id: 'ended', status: 'ended', scheduled_start: at(26, 9) }),
        stream({ id: 'sunday', scheduled_start: at(26, 9), scheduled_end: at(26, 11, 30) }),
      ],
      NOW,
    );
    expect(events.map((e) => e.id)).toEqual(['live', 'soon', 'sunday', 'later']);
    expect(events[0].isNow).toBe(true);
    expect(events[1].href).toBe('/(app)/campaign/soon');
    expect(events[1].category).toBe('Évangélisation de rue');
    expect(events[2].href).toBe('/(app)/media/live/sunday');
  });

  test('exclut les campagnes planifiées déjà passées et les directs terminés', () => {
    const events = mergeUpcomingEvents(
      [campaign({ id: 'past', start_date: at(20, 9), end_date: at(20, 12) })],
      [stream({ id: 'past-stream', scheduled_start: at(23, 9), scheduled_end: at(23, 11) })],
      NOW,
    );
    expect(events).toEqual([]);
  });

  test('une campagne en cours reste affichée même après sa date de début', () => {
    const events = mergeUpcomingEvents([campaign({ id: 'running', status: 'in_progress', start_date: at(22, 9) })], [], NOW);
    expect(events).toHaveLength(1);
    expect(events[0].isNow).toBe(true);
  });
});

describe('Accueil membre — mise en forme', () => {
  test('bloc date « SAM / 25 / AVR »', () => {
    expect(dateBlockParts(at(25, 9))).toEqual({ day: 'SAM', date: '25', month: 'AVR' });
    expect(dateBlockParts(null).day).toBe('—');
  });

  test('plage horaire « 09h00 - 11h30 »', () => {
    expect(timeRangeLabel(at(26, 9), at(26, 11, 30))).toBe('09h00 - 11h30');
    expect(timeRangeLabel(at(26, 9), null)).toBe('09h00');
    expect(timeRangeLabel(at(26, 9), at(27, 9))).toBe('09h00');
  });

  test('ancienneté « Il y a 2 heures »', () => {
    expect(timeAgoFr(new Date(NOW.getTime() - 2 * 3600000).toISOString(), NOW)).toBe('Il y a 2 heures');
    expect(timeAgoFr(new Date(NOW.getTime() - 30000).toISOString(), NOW)).toBe("À l'instant");
    expect(timeAgoFr(new Date(NOW.getTime() - 5 * 60000).toISOString(), NOW)).toBe('Il y a 5 minutes');
    expect(timeAgoFr(new Date(NOW.getTime() - 26 * 3600000).toISOString(), NOW)).toBe('Hier');
    expect(timeAgoFr(undefined, NOW)).toBe('');
  });

  test('pastille de notifications et prénom', () => {
    expect(badgeCountLabel(0)).toBe('');
    expect(badgeCountLabel(3)).toBe('3');
    expect(badgeCountLabel(14)).toBe('9+');
    expect(greetingFirstName('  Jean-Baptiste Kouadio ')).toBe('Jean-Baptiste');
    expect(greetingFirstName(null)).toBe('');
  });
});
