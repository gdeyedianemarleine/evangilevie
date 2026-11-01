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

import { BIBLE_BOOKS, fetchChapter, getLocalChapter, getPassageText, parseReference, searchBible } from '../src/lib/bible';
import { loadBookText } from '../src/lib/bibleData';
import { buildLibraryContent, EMOTIONS, normalizeCompanionResponse, resolveVerses } from '../src/lib/growth';
import { BIBLE_COURSES, courseProgress, lessonKey } from '../src/lib/courses';
import { companionRequestSchema } from '../src/lib/schemas';

describe('Bible intégrale hors ligne (LSG 1910)', () => {
  it('embarque les 66 livres avec le bon nombre de chapitres', () => {
    expect(BIBLE_BOOKS).toHaveLength(66);
    let verses = 0;
    for (const book of BIBLE_BOOKS) {
      const text = loadBookText(book.nr);
      expect(text?.length).toBe(book.chapters);
      verses += text!.reduce((n, c) => n + c.length, 0);
    }
    expect(verses).toBe(31170);
  });

  it('lit Jean 3 sans réseau', async () => {
    const fetchSpy = jest.fn();
    (global as any).fetch = fetchSpy;
    const chapter = await fetchChapter(43, 3);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(chapter.verses).toHaveLength(36);
    expect(chapter.verses[15].text).toContain('Dieu a tant aimé le monde');
  });

  it('extrait un passage et refuse un chapitre inexistant', () => {
    const ref = parseReference('Matthieu 11:28-30')!;
    expect(getPassageText(ref).map((v) => v.verse)).toEqual([28, 29, 30]);
    expect(getLocalChapter(43, 22)).toBeNull();
  });

  it('recherche sans tenir compte des accents ni de la casse', () => {
    const hits = searchBible('DIEU a tant aime le monde');
    expect(hits[0]).toMatchObject({ bookNr: 43, chapter: 3, verse: 16 });
    expect(searchBible('a')).toEqual([]);
    expect(searchBible('paix', { testament: 'NT', limit: 5 }).every((h) => h.bookNr >= 40)).toBe(true);
  });
});

describe('Compagnon spirituel', () => {
  it('propose une sélection biblique valide pour chaque émotion', () => {
    for (const e of EMOTIONS) {
      const content = buildLibraryContent(e.key);
      expect(content.source).toBe('library');
      expect(content.verses.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("écarte les références inventées et n'utilise jamais un texte venant de l'IA", () => {
    const content = normalizeCompanionResponse({
      title: 'Courage',
      verses: [
        { reference: 'Ésaïe 41:10', why: 'Dieu est avec toi' },
        { reference: 'Livre inconnu 4:2' },
        { reference: 'Jean 99:1' },
      ],
      meditation: 'Méditation',
    });
    expect(content.verses).toHaveLength(1);
    expect(content.verses[0].reference).toBe('Ésaïe 41:10');
    expect(content.verses[0].verses[0].text).toContain('Ne crains rien');
  });

  it('limite un passage trop long', () => {
    expect(resolveVerses([{ reference: 'Psaumes 119:1-40' }])[0].verses).toHaveLength(8);
  });

  it('exige une émotion ou un besoin', () => {
    expect(companionRequestSchema.safeParse({ emotion: null, need: '' }).success).toBe(false);
    expect(companionRequestSchema.safeParse({ emotion: 'peur', need: '' }).success).toBe(true);
    expect(companionRequestSchema.safeParse({ emotion: null, need: 'Je suis inquiet pour mon travail' }).success).toBe(true);
  });
});

describe('Cours bibliques', () => {
  it('référence uniquement des passages existants', () => {
    for (const course of BIBLE_COURSES) {
      for (const lesson of course.lessons) {
        for (const r of [...lesson.readings, lesson.memoryVerse]) {
          const ref = parseReference(r);
          expect(ref).not.toBeNull();
          expect(getPassageText(ref!).length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('calcule la progression', () => {
    const course = BIBLE_COURSES[0];
    const done = new Set([lessonKey(course.id, course.lessons[0].id)]);
    expect(courseProgress(course, done)).toBe(Math.round(100 / course.lessons.length));
    expect(courseProgress(course, new Set())).toBe(0);
  });
});
