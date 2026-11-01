// ====================================================================
// ÉVANGILE CONNECT — MODULE BIBLE
// Traduction : Louis Segond 1910 (domaine public), EMBARQUÉE dans
// l'application (lecture hors ligne, lib/bibleData.ts). L'API libre
// getBible.net (v2) ne sert que de secours. Aucun verset n'est inventé.
// ====================================================================

import { BIBLE_API_BASE, BIBLE_TRANSLATION } from './config';
import { AppError } from './errors';
import { fetchWithTimeout } from './http';
import { loadBookText } from './bibleData';

export interface BibleBook {
  nr: number;
  name: string;
  chapters: number;
  testament: 'AT' | 'NT';
  aliases?: string[];
}

export const BIBLE_BOOKS: BibleBook[] = [
  { nr: 1, name: 'Genèse', chapters: 50, testament: 'AT', aliases: ['gn', 'gen'] },
  { nr: 2, name: 'Exode', chapters: 40, testament: 'AT', aliases: ['ex'] },
  { nr: 3, name: 'Lévitique', chapters: 27, testament: 'AT', aliases: ['lv', 'lev'] },
  { nr: 4, name: 'Nombres', chapters: 36, testament: 'AT', aliases: ['nb', 'nomb'] },
  { nr: 5, name: 'Deutéronome', chapters: 34, testament: 'AT', aliases: ['dt', 'deut'] },
  { nr: 6, name: 'Josué', chapters: 24, testament: 'AT', aliases: ['jos'] },
  { nr: 7, name: 'Juges', chapters: 21, testament: 'AT', aliases: ['jg'] },
  { nr: 8, name: 'Ruth', chapters: 4, testament: 'AT', aliases: ['rt'] },
  { nr: 9, name: '1 Samuel', chapters: 31, testament: 'AT', aliases: ['1s', '1sam'] },
  { nr: 10, name: '2 Samuel', chapters: 24, testament: 'AT', aliases: ['2s', '2sam'] },
  { nr: 11, name: '1 Rois', chapters: 22, testament: 'AT', aliases: ['1r'] },
  { nr: 12, name: '2 Rois', chapters: 25, testament: 'AT', aliases: ['2r'] },
  { nr: 13, name: '1 Chroniques', chapters: 29, testament: 'AT', aliases: ['1ch'] },
  { nr: 14, name: '2 Chroniques', chapters: 36, testament: 'AT', aliases: ['2ch'] },
  { nr: 15, name: 'Esdras', chapters: 10, testament: 'AT', aliases: ['esd'] },
  { nr: 16, name: 'Néhémie', chapters: 13, testament: 'AT', aliases: ['ne', 'neh'] },
  { nr: 17, name: 'Esther', chapters: 10, testament: 'AT', aliases: ['est'] },
  { nr: 18, name: 'Job', chapters: 42, testament: 'AT', aliases: ['jb'] },
  { nr: 19, name: 'Psaumes', chapters: 150, testament: 'AT', aliases: ['ps', 'psaume'] },
  { nr: 20, name: 'Proverbes', chapters: 31, testament: 'AT', aliases: ['pr', 'prov'] },
  { nr: 21, name: 'Ecclésiaste', chapters: 12, testament: 'AT', aliases: ['ec', 'eccl'] },
  { nr: 22, name: 'Cantique des cantiques', chapters: 8, testament: 'AT', aliases: ['ct', 'cantique'] },
  { nr: 23, name: 'Ésaïe', chapters: 66, testament: 'AT', aliases: ['es', 'esaie', 'isaie'] },
  { nr: 24, name: 'Jérémie', chapters: 52, testament: 'AT', aliases: ['jr', 'jer'] },
  { nr: 25, name: 'Lamentations', chapters: 5, testament: 'AT', aliases: ['la', 'lam'] },
  { nr: 26, name: 'Ézéchiel', chapters: 48, testament: 'AT', aliases: ['ez', 'ezechiel'] },
  { nr: 27, name: 'Daniel', chapters: 12, testament: 'AT', aliases: ['dn', 'dan'] },
  { nr: 28, name: 'Osée', chapters: 14, testament: 'AT', aliases: ['os'] },
  { nr: 29, name: 'Joël', chapters: 3, testament: 'AT', aliases: ['jl'] },
  { nr: 30, name: 'Amos', chapters: 9, testament: 'AT', aliases: ['am'] },
  { nr: 31, name: 'Abdias', chapters: 1, testament: 'AT', aliases: ['ab'] },
  { nr: 32, name: 'Jonas', chapters: 4, testament: 'AT', aliases: ['jon'] },
  { nr: 33, name: 'Michée', chapters: 7, testament: 'AT', aliases: ['mi'] },
  { nr: 34, name: 'Nahum', chapters: 3, testament: 'AT', aliases: ['na'] },
  { nr: 35, name: 'Habakuk', chapters: 3, testament: 'AT', aliases: ['ha'] },
  { nr: 36, name: 'Sophonie', chapters: 3, testament: 'AT', aliases: ['so'] },
  { nr: 37, name: 'Aggée', chapters: 2, testament: 'AT', aliases: ['ag'] },
  { nr: 38, name: 'Zacharie', chapters: 14, testament: 'AT', aliases: ['za'] },
  { nr: 39, name: 'Malachie', chapters: 4, testament: 'AT', aliases: ['ml', 'mal'] },
  { nr: 40, name: 'Matthieu', chapters: 28, testament: 'NT', aliases: ['mt', 'matt'] },
  { nr: 41, name: 'Marc', chapters: 16, testament: 'NT', aliases: ['mc'] },
  { nr: 42, name: 'Luc', chapters: 24, testament: 'NT', aliases: ['lc'] },
  { nr: 43, name: 'Jean', chapters: 21, testament: 'NT', aliases: ['jn'] },
  { nr: 44, name: 'Actes', chapters: 28, testament: 'NT', aliases: ['ac'] },
  { nr: 45, name: 'Romains', chapters: 16, testament: 'NT', aliases: ['rm', 'rom'] },
  { nr: 46, name: '1 Corinthiens', chapters: 16, testament: 'NT', aliases: ['1co', '1cor'] },
  { nr: 47, name: '2 Corinthiens', chapters: 13, testament: 'NT', aliases: ['2co', '2cor'] },
  { nr: 48, name: 'Galates', chapters: 6, testament: 'NT', aliases: ['ga', 'gal'] },
  { nr: 49, name: 'Éphésiens', chapters: 6, testament: 'NT', aliases: ['ep', 'eph'] },
  { nr: 50, name: 'Philippiens', chapters: 4, testament: 'NT', aliases: ['ph', 'phil'] },
  { nr: 51, name: 'Colossiens', chapters: 4, testament: 'NT', aliases: ['col'] },
  { nr: 52, name: '1 Thessaloniciens', chapters: 5, testament: 'NT', aliases: ['1th'] },
  { nr: 53, name: '2 Thessaloniciens', chapters: 3, testament: 'NT', aliases: ['2th'] },
  { nr: 54, name: '1 Timothée', chapters: 6, testament: 'NT', aliases: ['1tm', '1tim'] },
  { nr: 55, name: '2 Timothée', chapters: 4, testament: 'NT', aliases: ['2tm', '2tim'] },
  { nr: 56, name: 'Tite', chapters: 3, testament: 'NT', aliases: ['tt'] },
  { nr: 57, name: 'Philémon', chapters: 1, testament: 'NT', aliases: ['phm'] },
  { nr: 58, name: 'Hébreux', chapters: 13, testament: 'NT', aliases: ['he', 'heb'] },
  { nr: 59, name: 'Jacques', chapters: 5, testament: 'NT', aliases: ['jc', 'jac'] },
  { nr: 60, name: '1 Pierre', chapters: 5, testament: 'NT', aliases: ['1p', '1pi'] },
  { nr: 61, name: '2 Pierre', chapters: 3, testament: 'NT', aliases: ['2p', '2pi'] },
  { nr: 62, name: '1 Jean', chapters: 5, testament: 'NT', aliases: ['1jn'] },
  { nr: 63, name: '2 Jean', chapters: 1, testament: 'NT', aliases: ['2jn'] },
  { nr: 64, name: '3 Jean', chapters: 1, testament: 'NT', aliases: ['3jn'] },
  { nr: 65, name: 'Jude', chapters: 1, testament: 'NT', aliases: ['jd'] },
  { nr: 66, name: 'Apocalypse', chapters: 22, testament: 'NT', aliases: ['ap', 'apo'] },
];

export function getBook(nr: number): BibleBook | undefined {
  return BIBLE_BOOKS.find((b) => b.nr === nr);
}

export function getBookByName(name: string): BibleBook | undefined {
  const key = normalizeBookKey(name);
  return BIBLE_BOOKS.find(
    (b) => normalizeBookKey(b.name) === key || (b.aliases ?? []).some((a) => normalizeBookKey(a) === key),
  );
}

export function normalizeBookKey(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export interface BibleReference {
  book: BibleBook;
  chapter: number;
  verse?: number;
  verseEnd?: number;
}

/**
 * Analyse une référence saisie : « Jean 3:16 », « jn 3 16 », « 1 Co 13 », « Ps 23:1-4 ».
 * Retourne null si le livre est inconnu ou le chapitre hors limites.
 */
export function parseReference(input: string): BibleReference | null {
  const raw = input.trim();
  if (!raw) return null;
  const match = raw.match(/^([1-3]?\s*[^\d:]+?)\s*(\d{1,3})(?:\s*[:.,\s]\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?)?\s*$/i);
  if (!match) {
    const onlyBook = getBookByName(raw);
    return onlyBook ? { book: onlyBook, chapter: 1 } : null;
  }
  const book = getBookByName(match[1]);
  if (!book) return null;
  const chapter = Number(match[2]);
  if (!chapter || chapter > book.chapters) return null;
  const verse = match[3] ? Number(match[3]) : undefined;
  const verseEnd = match[4] ? Number(match[4]) : undefined;
  if (verse !== undefined && verse < 1) return null;
  if (verseEnd !== undefined && verse !== undefined && verseEnd < verse) return null;
  return { book, chapter, verse, verseEnd };
}

export function formatReference(bookName: string, chapter: number, verse?: number, verseEnd?: number): string {
  if (!verse) return `${bookName} ${chapter}`;
  if (verseEnd && verseEnd > verse) return `${bookName} ${chapter}:${verse}-${verseEnd}`;
  return `${bookName} ${chapter}:${verse}`;
}

/** Chapitre suivant / précédent (en traversant les livres). */
export function adjacentChapter(bookNr: number, chapter: number, delta: 1 | -1): { bookNr: number; chapter: number } | null {
  const book = getBook(bookNr);
  if (!book) return null;
  const next = chapter + delta;
  if (next >= 1 && next <= book.chapters) return { bookNr, chapter: next };
  const otherBook = getBook(bookNr + delta);
  if (!otherBook) return null;
  return { bookNr: otherBook.nr, chapter: delta === 1 ? 1 : otherBook.chapters };
}

export interface BibleVerse {
  verse: number;
  text: string;
}

export interface BibleChapter {
  bookNr: number;
  bookName: string;
  chapter: number;
  verses: BibleVerse[];
}

/** Nettoie les espaces fines / insécables renvoyées par l'API. */
export function cleanVerseText(text: string): string {
  return text.replace(/[   ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Chapitre depuis la Bible embarquée (null si indisponible localement). */
export function getLocalChapter(bookNr: number, chapter: number): BibleChapter | null {
  const book = getBook(bookNr);
  if (!book || chapter < 1 || chapter > book.chapters) return null;
  const text = loadBookText(bookNr)?.[chapter - 1];
  if (!text?.length) return null;
  return { bookNr, bookName: book.name, chapter, verses: text.map((t, i) => ({ verse: i + 1, text: t })) };
}

export async function fetchChapter(bookNr: number, chapter: number): Promise<BibleChapter> {
  const book = getBook(bookNr);
  if (!book || chapter < 1 || chapter > book.chapters) {
    throw new AppError('Référence biblique invalide.');
  }
  const local = getLocalChapter(bookNr, chapter);
  if (local) return local;

  let response: Response;
  try {
    response = await fetchWithTimeout(`${BIBLE_API_BASE}/${BIBLE_TRANSLATION}/${bookNr}/${chapter}.json`, {
      headers: { Accept: 'application/json' },
    });
  } catch (e: any) {
    throw new AppError(e?.message || 'Network request failed', { isNetwork: true });
  }
  if (!response.ok) {
    throw new AppError(`Texte biblique indisponible (HTTP ${response.status}).`, { status: response.status });
  }
  const payload = await response.json();
  const verses: BibleVerse[] = Array.isArray(payload?.verses)
    ? payload.verses.map((v: any) => ({ verse: Number(v.verse), text: cleanVerseText(String(v.text ?? '')) }))
    : [];
  if (!verses.length) throw new AppError('Chapitre vide ou indisponible.');
  return { bookNr, bookName: book.name, chapter, verses };
}

/** Texte d'un passage (versets `verse`..`verseEnd`) depuis la Bible embarquée. */
export function getPassageText(ref: BibleReference): BibleVerse[] {
  const chapter = getLocalChapter(ref.book.nr, ref.chapter);
  if (!chapter) return [];
  if (!ref.verse) return chapter.verses;
  const end = ref.verseEnd ?? ref.verse;
  return chapter.verses.filter((v) => v.verse >= ref.verse! && v.verse <= end);
}

export interface BibleSearchHit {
  bookNr: number;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
}

/** Normalise pour une recherche insensible aux accents et à la casse. */
export function normalizeSearchText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Recherche plein texte dans toute la Bible embarquée (tous les mots
 * doivent apparaître dans le verset). `testament` restreint la recherche.
 */
export function searchBible(query: string, options: { limit?: number; testament?: 'AT' | 'NT' } = {}): BibleSearchHit[] {
  const words = normalizeSearchText(query).split(/\s+/).filter((w) => w.length >= 2);
  if (!words.length) return [];
  const limit = options.limit ?? 100;
  const hits: BibleSearchHit[] = [];
  for (const book of BIBLE_BOOKS) {
    if (options.testament && book.testament !== options.testament) continue;
    const text = loadBookText(book.nr);
    if (!text) continue;
    for (let c = 0; c < text.length; c++) {
      const verses = text[c];
      for (let v = 0; v < verses.length; v++) {
        const normalized = normalizeSearchText(verses[v]);
        if (words.every((w) => normalized.includes(w))) {
          hits.push({ bookNr: book.nr, bookName: book.name, chapter: c + 1, verse: v + 1, text: verses[v] });
          if (hits.length >= limit) return hits;
        }
      }
    }
  }
  return hits;
}

/** Versets de référence pour l'évangélisation (le texte est chargé depuis l'API). */
export const SUGGESTED_REFERENCES: Array<{ label: string; theme: string; bookNr: number; chapter: number; verse: number }> = [
  { label: 'Jean 3:16', theme: 'Amour', bookNr: 43, chapter: 3, verse: 16 },
  { label: 'Romains 10:9', theme: 'Salut', bookNr: 45, chapter: 10, verse: 9 },
  { label: 'Matthieu 28:19', theme: 'Mission', bookNr: 40, chapter: 28, verse: 19 },
  { label: 'Psaumes 23:1', theme: 'Paix', bookNr: 19, chapter: 23, verse: 1 },
  { label: 'Ésaïe 40:31', theme: 'Espérance', bookNr: 23, chapter: 40, verse: 31 },
  { label: 'Philippiens 4:6', theme: 'Prière', bookNr: 50, chapter: 4, verse: 6 },
  { label: 'Proverbes 3:5', theme: 'Sagesse', bookNr: 20, chapter: 3, verse: 5 },
  { label: 'Jacques 1:12', theme: 'Persévérance', bookNr: 59, chapter: 1, verse: 12 },
];
