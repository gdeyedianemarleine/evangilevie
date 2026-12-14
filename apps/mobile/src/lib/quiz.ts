import { BIBLE_BOOKS } from './bible';
import { loadBookText } from './bibleData';
const books = BIBLE_BOOKS.map((b) => b.name);

export const themes = [
  'Toute la Bible',
  'Amour',
  'Foi',
  'Espérance',
  'Prière',
  'Pardon',
  'Sagesse',
  'Paix',
  'Joie',
  'Justice',
  'Création',
  'Évangiles',
  'Prophètes',
  'Épîtres',
];
const patterns = [
  /./,
  /amour|aime|charité/i,
  /\bfoi\b|croi[trs]|fidèle/i,
  /espér|espoir/i,
  /pri[èe]|pria|invoqu/i,
  /pardon|miséricorde/i,
  /sage|intelligence/i,
  /paix|repos/i,
  /joie|réjoui/i,
  /justi|juste/i,
  /créa|créé|commencement/i,
];
export type Verse = { book: number; ref: string; text: string; words: string[]; unique: boolean };
export type Question = { prompt: string; choices: string[]; correct: number; source: string };
export const bookNames = books;
let cache: Verse[] | undefined;
export function corpus() {
  if (cache) return cache;
  const counts = new Map<string, number>();
  const rows: Verse[] = [];
  for (const { nr: book, name } of BIBLE_BOOKS) {
    loadBookText(book)?.forEach((chapter, c) =>
      chapter.forEach((text, v) => {
        counts.set(text, (counts.get(text) ?? 0) + 1);
        const words = [...new Set(text.match(/[A-Za-zÀ-ÖØ-öø-ÿŒœ]{4,}/g) ?? [])]
          .sort((a, b) => b.length - a.length)
          .slice(0, 3);
        rows.push({ book, ref: name + ' ' + (c + 1) + '.' + (v + 1), text, words, unique: false });
      }),
    );
  }
  for (const row of rows) row.unique = counts.get(row.text) === 1 && row.text.length > 28;
  return (cache = rows);
}
export function matches(v: Verse, t: number) {
  return t === 11
    ? v.book >= 40 && v.book <= 43
    : t === 12
      ? v.book >= 23 && v.book <= 39
      : t === 13
        ? v.book >= 45 && v.book <= 65
        : patterns[t].test(v.text);
}
export function countQuestions(rows: Verse[]) {
  return rows.reduce((n, v) => n + 1 + v.words.length + Number(v.unique), 0);
}
export function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function question(v: Verse, kind: number): Question {
  const all = corpus();
  const book = kind > v.words.length;
  const answer = book ? books[v.book - 1] : kind === 0 ? v.text : v.words[kind - 1];
  const prompt = book
    ? 'Dans quel livre trouve-t-on ce passage ?\n\n« ' + v.text + ' »'
    : kind === 0
      ? 'Quel est le texte de ' + v.ref + ' ?'
      : 'Complétez ' +
        v.ref +
        '\n\n« ' +
        v.text.replace(
          new RegExp('(^|[^A-Za-zÀ-ÖØ-öø-ÿŒœ])' + answer + '(?![A-Za-zÀ-ÖØ-öø-ÿŒœ])'),
          '$1_____',
        ) +
        ' »';
  const choices = [answer];
  const start = Math.floor(Math.random() * all.length);
  for (let i = 0; choices.length < 4 && i < all.length; i++) {
    const other = all[(start + i) % all.length];
    const x = book ? books[(other.book + i) % books.length] : kind === 0 ? other.text : other.words[0];
    if (x && !choices.some((y) => y.toLowerCase() === x.toLowerCase())) choices.push(x);
  }
  shuffle(choices);
  return { prompt, choices, correct: choices.indexOf(answer), source: v.ref + ' · ' + v.text };
}
export function practice(theme: number, book: number) {
  const rows = corpus().filter((v) => (!book || v.book === book) && matches(v, theme));
  return shuffle(rows)
    .slice(0, 10)
    .map((v) => question(v, Math.floor(Math.random() * (1 + v.words.length + Number(!book && v.unique)))));
}
