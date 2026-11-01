// ====================================================================
// ÉVANGILE CONNECT — IA HORS LIGNE (sur l'appareil, gratuite, sans API)
// Moteur d'analyse du langage français (règles pondérées, gestion de la
// négation, détection de détresse) qui :
//  - comprend l'émotion, les thèmes de vie et les besoins exprimés ;
//  - compose une réponse pastorale (versets, méditation, prière, pas
//    concret) à partir de la base de connaissances vérifiée ;
//  - analyse les publications du fil (thèmes, résumé, versets liés).
// Aucune donnée ne quitte l'appareil ; le texte biblique vient toujours
// de la Louis Segond 1910 embarquée (aucun verset n'est inventé).
// ====================================================================

import type { CompanionContent, CompanionVerse, EmotionKey } from '../growthTypes';
import { resolveVerses } from '../growthTypes';
import { CRISIS_ACTION, CRISIS_TERMS, EMOTION_CONTENT, EMOTION_LEXICON, LIFE_THEMES, ThemeContent } from './knowledge';

const NEGATION_MARKERS = ['pas', 'plus', 'jamais', 'aucun', 'aucune', 'ni', 'rien'];

/** Minuscules, sans accents ni ponctuation (apostrophes → espace). */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`-]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Vrai si le terme situé à `idx` est nié : « sans … » ou « ne/n' … pas/plus/jamais »
 * dans les 4 mots qui précèdent (« je suis plus triste » n'est pas une négation).
 */
function isNegated(text: string, idx: number): boolean {
  const before = text.slice(0, idx).trim().split(' ').slice(-4);
  if (before.includes('sans')) return true;
  return (before.includes('ne') || before.includes('n')) && before.some((w) => NEGATION_MARKERS.includes(w));
}

/** Score d'un terme dans le texte (début de mot), retranché s'il est nié. */
function termScore(text: string, term: string, weight: number): number {
  let score = 0;
  let from = 0;
  for (;;) {
    const idx = text.indexOf(term, from);
    if (idx === -1) break;
    if (idx === 0 || text[idx - 1] === ' ') score += isNegated(text, idx) ? -weight / 2 : weight;
    from = idx + term.length;
  }
  return score;
}

export interface TextAnalysis {
  emotions: Array<{ key: EmotionKey; score: number }>;
  themes: Array<{ theme: ThemeContent; score: number }>;
  crisis: boolean;
}

export function analyzeText(raw: string): TextAnalysis {
  const text = normalizeText(raw);
  const emotions = (Object.keys(EMOTION_LEXICON) as EmotionKey[])
    .map((key) => ({ key, score: EMOTION_LEXICON[key].reduce((s, [term, w]) => s + termScore(text, term, w), 0) }))
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score);
  const themes = LIFE_THEMES.map((theme) => ({ theme, score: theme.keywords.reduce((s, k) => s + termScore(text, k, 1), 0) }))
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score);
  const crisis = CRISIS_TERMS.some((t) => text.includes(t));
  return { emotions, themes, crisis };
}

/** Graine stable du jour + du texte : varie les passages proposés sans être aléatoire. */
function seedOf(value: string): number {
  let h = new Date().getDate() * 31 + new Date().getMonth() * 997;
  for (let i = 0; i < value.length; i++) h = (h * 33 + value.charCodeAt(i)) >>> 0;
  return h;
}

function rotate<T>(list: T[], seed: number): T[] {
  if (!list.length) return list;
  const k = seed % list.length;
  return [...list.slice(k), ...list.slice(0, k)];
}

function uniqueVerses(items: Array<{ reference: string; why?: string }>, max: number): CompanionVerse[] {
  const seen = new Set<string>();
  const out: CompanionVerse[] = [];
  for (const v of resolveVerses(items)) {
    if (seen.has(v.reference)) continue;
    seen.add(v.reference);
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Compagnon spirituel hors ligne : compose une parole adaptée à l'émotion
 * choisie et/ou au texte libre (émotion déduite, thèmes de vie, détresse).
 */
export function composeCompanion(params: { emotion?: EmotionKey | null; need?: string | null }): CompanionContent {
  const need = params.need?.trim() ?? '';
  const analysis = analyzeText(need);
  const emotion: EmotionKey | null = params.emotion ?? analysis.emotions[0]?.key ?? null;
  const theme = analysis.themes[0]?.theme ?? null;
  const seed = seedOf(`${emotion ?? ''}|${need}`);

  // Aucun signal reconnu : parole d'encouragement générale (paix + vie spirituelle)
  const base = emotion ? EMOTION_CONTENT[emotion] : theme ?? EMOTION_CONTENT.paix;

  const verseItems = [
    ...rotate(base.refs, seed).slice(0, theme && emotion ? 2 : 3).map((reference) => ({ reference, why: emotion ? whyEmotion(emotion) : undefined })),
    ...(theme && theme !== base ? rotate(theme.refs, seed).slice(0, 2).map((reference) => ({ reference, why: `Pour ta situation : ${theme.label.toLowerCase()}.` })) : []),
  ];

  const meditation = [base.meditation, theme && theme !== base ? theme.meditation : null].filter(Boolean).join('\n\n');
  const prayer = theme && theme !== base ? `${base.prayer.replace(/ ?(Au nom de Jésus, )?[Aa]men\.$/, '')} ${theme.prayer}` : base.prayer;
  const action = analysis.crisis ? CRISIS_ACTION : theme && theme !== base ? theme.action : base.action;
  const title = analysis.crisis
    ? 'Tu comptes pour Dieu'
    : theme && emotion
      ? `${EMOTION_CONTENT[emotion].title} — ${theme.label}`
      : base.title;

  return {
    title,
    verses: uniqueVerses(verseItems, 4),
    meditation,
    prayer,
    action,
    source: 'ai',
  };
}

function whyEmotion(emotion: EmotionKey): string {
  const map: Record<EmotionKey, string> = {
    joie: 'Pour rendre grâce de ta joie.',
    gratitude: 'Pour nourrir ta reconnaissance.',
    paix: 'Pour recevoir la paix de Dieu.',
    tristesse: 'Dieu console ceux qui pleurent.',
    deuil: "L'espérance au cœur de la perte.",
    anxiete: 'Pour déposer tes soucis.',
    peur: 'Dieu est avec toi.',
    colere: 'Pour apaiser ta colère.',
    solitude: "Dieu ne t'abandonne pas.",
    decouragement: 'Pour reprendre courage.',
    culpabilite: 'Le pardon de Dieu.',
    doute: 'Pour fortifier ta foi.',
    fatigue: 'Pour trouver le repos.',
    tentation: 'Pour résister avec Dieu.',
  };
  return map[emotion];
}

// --------------------------------------------------------------------
// IA DU FIL D'ACTUALITÉ
// --------------------------------------------------------------------

export interface PostInsight {
  /** Thèmes reconnus (libellés) */
  themes: string[];
  /** Résumé extractif (première(s) phrase(s), ≤ 180 caractères) */
  summary: string | null;
  /** Temps de lecture estimé en minutes */
  readingMinutes: number;
  /** Passages liés au contenu (texte LSG embarqué) */
  verses: CompanionVerse[];
}

const insightCache = new Map<string, PostInsight>();

/** Résumé extractif : première(s) phrase(s) complète(s) tenant dans `max` caractères. */
export function summarize(body: string, max = 180): string | null {
  const clean = body.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return null; // texte déjà court : pas de résumé utile
  const sentences = clean.match(/[^.!?]+[.!?]+/g) ?? [clean];
  let out = '';
  for (const s of sentences) {
    if ((out + s).length > max) break;
    out += s;
  }
  return (out || clean.slice(0, max - 1) + '…').trim();
}

/** Analyse une publication (mise en cache par identifiant). */
export function analyzePost(post: { id: string; title: string; body?: string | null }): PostInsight {
  const cached = insightCache.get(post.id);
  if (cached) return cached;
  const text = `${post.title}. ${post.body ?? ''}`;
  const analysis = analyzeText(text);
  const words = (post.body ?? '').split(/\s+/).filter(Boolean).length;
  const seed = seedOf(post.id);
  const themes = analysis.themes.slice(0, 2).map((t) => t.theme);
  const emotion = analysis.emotions[0]?.key;
  const refs = [
    ...themes.flatMap((t) => rotate(t.refs, seed).slice(0, 1).map((reference) => ({ reference, why: t.label }))),
    ...(emotion ? rotate(EMOTION_CONTENT[emotion].refs, seed).slice(0, 1).map((reference) => ({ reference })) : []),
  ];
  const insight: PostInsight = {
    themes: [...themes.map((t) => t.label), ...(emotion && themes.length < 2 ? [emotionTheme(emotion)] : [])],
    summary: summarize(post.body ?? ''),
    readingMinutes: Math.max(1, Math.round(words / 200)),
    verses: uniqueVerses(refs, 2),
  };
  insightCache.set(post.id, insight);
  return insight;
}

function emotionTheme(emotion: EmotionKey): string {
  const map: Partial<Record<EmotionKey, string>> = {
    joie: 'Joie', gratitude: 'Louange', paix: 'Paix', tristesse: 'Consolation', deuil: 'Espérance',
    anxiete: 'Confiance', peur: 'Courage', colere: 'Maîtrise de soi', solitude: 'Présence de Dieu',
    decouragement: 'Persévérance', culpabilite: 'Pardon', doute: 'Foi', fatigue: 'Repos', tentation: 'Victoire',
  };
  return map[emotion] ?? 'Foi';
}
