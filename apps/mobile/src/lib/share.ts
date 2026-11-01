// ====================================================================
// ÉVANGILE CONNECT — PARTAGE NATIF (sans publication automatique)
// Natif : feuille de partage du système. Web : Web Share API, sinon
// copie dans le presse-papiers.
// ====================================================================

import { Platform, Share } from 'react-native';

export type ShareOutcome = 'shared' | 'copied' | 'dismissed' | 'failed';

export async function shareText(message: string, title?: string): Promise<ShareOutcome> {
  if (Platform.OS === 'web') {
    const nav: any = typeof navigator !== 'undefined' ? navigator : null;
    try {
      if (nav?.share) {
        await nav.share({ text: message, title });
        return 'shared';
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return 'dismissed';
    }
    try {
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(message);
        return 'copied';
      }
    } catch {}
    return 'failed';
  }
  try {
    const result = await Share.share({ message, title });
    return result.action === Share.dismissedAction ? 'dismissed' : 'shared';
  } catch {
    return 'failed';
  }
}

/** Texte de partage d'un ou plusieurs versets (avec référence et traduction). */
export function formatVerseShare(verses: Array<{ verse: number; text: string }>, reference: string, translation: string): string {
  const body = verses.length === 1 ? verses[0].text : verses.map((v) => `${v.verse} ${v.text}`).join(' ');
  return `« ${body} »\n— ${reference} (${translation})\n\nPartagé via Évangile Connect`;
}
