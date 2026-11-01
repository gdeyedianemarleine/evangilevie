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

import { QueryBuilder } from '../src/lib/postgrest';
import { feedItemToMedia, PERSON_MESSAGE_KIND_LABELS } from '../src/lib/spaceData';
import { churchMessageSchema, personReplySchema, PERSON_MESSAGE_KINDS } from '../src/lib/schemas';
import { PublicFeedItem } from '../src/types/database.types';

const baseFeedItem: PublicFeedItem = {
  id: 'm1',
  source: 'media',
  kind: 'preaching',
  title: 'La foi qui déplace les montagnes',
  body: 'Prédication du dimanche',
  media_type: 'audio',
  media_url: 'https://cdn.example.org/a.mp3',
  thumbnail_url: null,
  duration_seconds: 1800,
  speaker_name: 'Pasteur Jean',
  church_id: 'c1',
  church_name: 'Église A',
  church_city: 'Abidjan',
  published_at: '2026-10-20T10:00:00Z',
};

describe('Fil public', () => {
  it('convertit un média public pour le lecteur (sans téléchargement)', () => {
    const media = feedItemToMedia(baseFeedItem);
    expect(media).toMatchObject({
      id: 'm1',
      church_id: 'c1',
      type: 'audio',
      media_url: 'https://cdn.example.org/a.mp3',
      duration_seconds: 1800,
      is_download_allowed: false,
      visibility: 'public',
    });
  });

  it("n'associe aucun lecteur à une annonce publique", () => {
    expect(feedItemToMedia({ ...baseFeedItem, source: 'announcement', media_type: null, media_url: null })).toBeNull();
  });
});

describe('Messagerie église ↔ personne rencontrée', () => {
  it('a un libellé pour chaque type de message', () => {
    for (const kind of PERSON_MESSAGE_KINDS) expect(PERSON_MESSAGE_KIND_LABELS[kind]).toBeTruthy();
  });

  it('exige une référence pour un verset biblique', () => {
    const missing = churchMessageSchema.safeParse({ kind: 'verse', body: 'Dieu a tant aimé le monde…', verseReference: '' });
    expect(missing.success).toBe(false);
    if (!missing.success) expect(missing.error.issues[0].path).toEqual(['verseReference']);

    const ok = churchMessageSchema.safeParse({ kind: 'verse', body: 'Dieu a tant aimé le monde…', verseReference: 'Jean 3:16' });
    expect(ok.success).toBe(true);
  });

  it('accepte une exhortation sans titre et refuse un message vide', () => {
    expect(churchMessageSchema.safeParse({ kind: 'exhortation', body: 'Persévérez dans la prière.' }).success).toBe(true);
    expect(churchMessageSchema.safeParse({ kind: 'message', body: '   ' }).success).toBe(false);
  });

  it('limite la longueur des réponses de la personne', () => {
    expect(personReplySchema.safeParse({ body: 'Merci pour vos prières' }).success).toBe(true);
    expect(personReplySchema.safeParse({ body: 'x'.repeat(4001) }).success).toBe(false);
  });

  it('lit le fil individuel ET les diffusions de l’église', () => {
    const url = new QueryBuilder('church_person_messages')
      .select('*')
      .eq('church_id', 'c1')
      .or('person_id.eq.p1,person_id.is.null')
      .buildUrl();
    expect(url).toContain('church_id=eq.c1');
    expect(decodeURIComponent(url)).toContain('or=(person_id.eq.p1,person_id.is.null)');
  });
});
