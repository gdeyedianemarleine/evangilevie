// ====================================================================
// ÉVANGILE CONNECT — BIBLE INTÉGRALE HORS LIGNE (Louis Segond 1910)
// Texte du domaine public, extrait de getBible.net (ls1910) et embarqué
// dans l'application : 66 livres, 31 170 versets, lecture sans réseau.
// Un fichier par livre, chargé à la demande (require paresseux).
// Fichier généré — ne pas modifier à la main.
// ====================================================================

/** Chapitres d'un livre : chaque chapitre est la liste ordonnée de ses versets (verset n = index n-1). */
export type BookText = string[][];

const LOADERS: Record<number, () => BookText> = {
  1: () => require('../../assets/bible/ls1910/1.json'),
  2: () => require('../../assets/bible/ls1910/2.json'),
  3: () => require('../../assets/bible/ls1910/3.json'),
  4: () => require('../../assets/bible/ls1910/4.json'),
  5: () => require('../../assets/bible/ls1910/5.json'),
  6: () => require('../../assets/bible/ls1910/6.json'),
  7: () => require('../../assets/bible/ls1910/7.json'),
  8: () => require('../../assets/bible/ls1910/8.json'),
  9: () => require('../../assets/bible/ls1910/9.json'),
  10: () => require('../../assets/bible/ls1910/10.json'),
  11: () => require('../../assets/bible/ls1910/11.json'),
  12: () => require('../../assets/bible/ls1910/12.json'),
  13: () => require('../../assets/bible/ls1910/13.json'),
  14: () => require('../../assets/bible/ls1910/14.json'),
  15: () => require('../../assets/bible/ls1910/15.json'),
  16: () => require('../../assets/bible/ls1910/16.json'),
  17: () => require('../../assets/bible/ls1910/17.json'),
  18: () => require('../../assets/bible/ls1910/18.json'),
  19: () => require('../../assets/bible/ls1910/19.json'),
  20: () => require('../../assets/bible/ls1910/20.json'),
  21: () => require('../../assets/bible/ls1910/21.json'),
  22: () => require('../../assets/bible/ls1910/22.json'),
  23: () => require('../../assets/bible/ls1910/23.json'),
  24: () => require('../../assets/bible/ls1910/24.json'),
  25: () => require('../../assets/bible/ls1910/25.json'),
  26: () => require('../../assets/bible/ls1910/26.json'),
  27: () => require('../../assets/bible/ls1910/27.json'),
  28: () => require('../../assets/bible/ls1910/28.json'),
  29: () => require('../../assets/bible/ls1910/29.json'),
  30: () => require('../../assets/bible/ls1910/30.json'),
  31: () => require('../../assets/bible/ls1910/31.json'),
  32: () => require('../../assets/bible/ls1910/32.json'),
  33: () => require('../../assets/bible/ls1910/33.json'),
  34: () => require('../../assets/bible/ls1910/34.json'),
  35: () => require('../../assets/bible/ls1910/35.json'),
  36: () => require('../../assets/bible/ls1910/36.json'),
  37: () => require('../../assets/bible/ls1910/37.json'),
  38: () => require('../../assets/bible/ls1910/38.json'),
  39: () => require('../../assets/bible/ls1910/39.json'),
  40: () => require('../../assets/bible/ls1910/40.json'),
  41: () => require('../../assets/bible/ls1910/41.json'),
  42: () => require('../../assets/bible/ls1910/42.json'),
  43: () => require('../../assets/bible/ls1910/43.json'),
  44: () => require('../../assets/bible/ls1910/44.json'),
  45: () => require('../../assets/bible/ls1910/45.json'),
  46: () => require('../../assets/bible/ls1910/46.json'),
  47: () => require('../../assets/bible/ls1910/47.json'),
  48: () => require('../../assets/bible/ls1910/48.json'),
  49: () => require('../../assets/bible/ls1910/49.json'),
  50: () => require('../../assets/bible/ls1910/50.json'),
  51: () => require('../../assets/bible/ls1910/51.json'),
  52: () => require('../../assets/bible/ls1910/52.json'),
  53: () => require('../../assets/bible/ls1910/53.json'),
  54: () => require('../../assets/bible/ls1910/54.json'),
  55: () => require('../../assets/bible/ls1910/55.json'),
  56: () => require('../../assets/bible/ls1910/56.json'),
  57: () => require('../../assets/bible/ls1910/57.json'),
  58: () => require('../../assets/bible/ls1910/58.json'),
  59: () => require('../../assets/bible/ls1910/59.json'),
  60: () => require('../../assets/bible/ls1910/60.json'),
  61: () => require('../../assets/bible/ls1910/61.json'),
  62: () => require('../../assets/bible/ls1910/62.json'),
  63: () => require('../../assets/bible/ls1910/63.json'),
  64: () => require('../../assets/bible/ls1910/64.json'),
  65: () => require('../../assets/bible/ls1910/65.json'),
  66: () => require('../../assets/bible/ls1910/66.json'),
};

const cache = new Map<number, BookText>();

/** Texte complet d'un livre (null si le numéro est inconnu). */
export function loadBookText(bookNr: number): BookText | null {
  const cached = cache.get(bookNr);
  if (cached) return cached;
  const loader = LOADERS[bookNr];
  if (!loader) return null;
  const text = loader();
  cache.set(bookNr, text);
  return text;
}
