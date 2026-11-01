// ====================================================================
// ÉVANGILE CONNECT — TYPES & RÉSOLUTION DE CROISSANCE SPIRITUELLE
// ====================================================================

import { BibleVerse, formatReference, getPassageText, parseReference } from './bible';

export type EmotionKey =
  | 'joie' | 'gratitude' | 'paix' | 'tristesse' | 'deuil' | 'anxiete' | 'peur'
  | 'colere' | 'solitude' | 'decouragement' | 'culpabilite' | 'doute' | 'fatigue' | 'tentation';

export const EMOTIONS: Array<{ key: EmotionKey; label: string; emoji: string }> = [
  { key: 'joie', label: 'Joie', emoji: '😊' },
  { key: 'gratitude', label: 'Gratitude', emoji: '🙏' },
  { key: 'paix', label: 'Besoin de paix', emoji: '🕊️' },
  { key: 'tristesse', label: 'Tristesse', emoji: '😢' },
  { key: 'deuil', label: 'Deuil', emoji: '🖤' },
  { key: 'anxiete', label: 'Anxiété', emoji: '😟' },
  { key: 'peur', label: 'Peur', emoji: '😨' },
  { key: 'colere', label: 'Colère', emoji: '😠' },
  { key: 'solitude', label: 'Solitude', emoji: '💭' },
  { key: 'decouragement', label: 'Découragement', emoji: '😞' },
  { key: 'culpabilite', label: 'Culpabilité', emoji: '😔' },
  { key: 'doute', label: 'Doute', emoji: '🤔' },
  { key: 'fatigue', label: 'Fatigue', emoji: '😩' },
  { key: 'tentation', label: 'Tentation', emoji: '⚔️' },
];

export function emotionLabel(key?: string | null): string {
  return EMOTIONS.find((e) => e.key === key)?.label ?? 'Besoin personnel';
}

export interface CompanionVerse {
  reference: string;
  why?: string;
  verses: BibleVerse[];
}

export interface CompanionContent {
  title: string;
  verses: CompanionVerse[];
  meditation?: string;
  prayer?: string;
  action?: string;
  /** 'ai' : généré par le compagnon ; 'library' : sélection hors ligne */
  source: 'ai' | 'library';
}

export interface RawCompanionResponse {
  title?: string;
  verses?: Array<{ reference?: string; why?: string }>;
  meditation?: string;
  prayer?: string;
  action?: string;
}

/** Résout les références avec la Bible embarquée ; les références invalides sont écartées. */
export function resolveVerses(items: Array<{ reference?: string; why?: string }>): CompanionVerse[] {
  const out: CompanionVerse[] = [];
  for (const item of items) {
    const ref = item.reference ? parseReference(item.reference) : null;
    if (!ref || !ref.verse) continue;
    const verses = getPassageText(ref).slice(0, 8);
    if (!verses.length) continue;
    out.push({
      reference: formatReference(ref.book.name, ref.chapter, ref.verse, ref.verseEnd),
      why: item.why?.trim() || undefined,
      verses,
    });
  }
  return out;
}
