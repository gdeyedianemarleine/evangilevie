// ====================================================================
// ÉVANGILE CONNECT — CROISSANCE SPIRITUELLE & COMPAGNON IA
// L'utilisateur exprime une émotion, un sentiment ou un besoin ; le
// compagnon (IA hors ligne, lib/ai/engine.ts) propose des passages
// bibliques, une méditation, une prière et un pas concret.
// Le texte des versets provient TOUJOURS de la Bible LSG 1910 embarquée :
// une référence inconnue est écartée, aucun verset n'est inventé.
// ====================================================================

import { db, throwIfError } from './postgrest';
import { isMissingBackendFeature } from './supabaseData';
import { composeCompanion } from './ai/engine';
import {
  CompanionContent,
  CompanionVerse,
  EmotionKey,
  EMOTIONS,
  emotionLabel,
  RawCompanionResponse,
  resolveVerses,
} from './growthTypes';

export * from './growthTypes';

/** Passages de secours, vérifiés dans la Louis Segond 1910 (numérotation LSG). */
const FALLBACK_REFERENCES: Record<EmotionKey, string[]> = {
  joie: ['Psaumes 16:11', 'Philippiens 4:4', 'Néhémie 8:10'],
  gratitude: ['Psaumes 103:1-5', '1 Thessaloniciens 5:18', 'Psaumes 136:1'],
  paix: ['Jean 14:27', 'Philippiens 4:6-7', 'Ésaïe 26:3'],
  tristesse: ['Psaumes 34:19', 'Psaumes 147:3', 'Matthieu 5:4'],
  deuil: ['Apocalypse 21:4', 'Jean 11:25', 'Matthieu 5:4'],
  anxiete: ['1 Pierre 5:7', 'Philippiens 4:6-7', 'Matthieu 6:34'],
  peur: ['Ésaïe 41:10', 'Psaumes 23:4', 'Josué 1:9'],
  colere: ['Éphésiens 4:26', 'Jacques 1:19-20', 'Proverbes 15:1'],
  solitude: ['Hébreux 13:5', 'Deutéronome 31:8', 'Psaumes 27:10'],
  decouragement: ['Ésaïe 40:31', 'Galates 6:9', '2 Corinthiens 4:16'],
  culpabilite: ['1 Jean 1:9', 'Romains 8:1', 'Psaumes 103:12'],
  doute: ['Marc 9:24', 'Hébreux 11:1', 'Jacques 1:5'],
  fatigue: ['Matthieu 11:28-30', 'Ésaïe 40:29', 'Psaumes 4:9'],
  tentation: ['1 Corinthiens 10:13', 'Jacques 4:7', 'Hébreux 4:15-16'],
};

export function buildLibraryContent(emotion: EmotionKey): CompanionContent {
  return {
    title: `La Parole pour toi : ${emotionLabel(emotion).toLowerCase()}`,
    verses: resolveVerses(FALLBACK_REFERENCES[emotion].map((reference) => ({ reference }))),
    source: 'library',
  };
}

/** Normalise la réponse du compagnon (aucun champ n'est supposé fiable). */
export function normalizeCompanionResponse(raw: RawCompanionResponse): CompanionContent {
  return {
    title: raw.title?.trim() || 'Une parole pour toi',
    verses: resolveVerses(Array.isArray(raw.verses) ? raw.verses : []),
    meditation: raw.meditation?.trim() || undefined,
    prayer: raw.prayer?.trim() || undefined,
    action: raw.action?.trim() || undefined,
    source: 'ai',
  };
}

/**
 * Compagnon spirituel : IA HORS LIGNE exécutée sur l'appareil (gratuite,
 * sans API ni connexion). Le texte libre est analysé localement
 * (émotion, thèmes de vie, détresse) ; rien n'est envoyé sur Internet.
 */
export async function askCompanion(params: { emotion?: EmotionKey | null; need?: string | null }): Promise<CompanionContent> {
  return composeCompanion(params);
}

// --------------------------------------------------------------------
// JOURNAL DE CROISSANCE (personnel, table spiritual_journal_entries)
// --------------------------------------------------------------------

export interface JournalEntry {
  id: string;
  user_id: string;
  emotion?: EmotionKey | null;
  need?: string | null;
  title?: string | null;
  content: Partial<CompanionContent> & { references?: string[] };
  note?: string | null;
  created_at: string;
}

/** Journal (du plus récent au plus ancien). `null` si la table n'existe pas encore. */
export async function getJournal(userId: string | undefined): Promise<JournalEntry[] | null> {
  if (!userId) return [];
  const res = await db
    .from<JournalEntry[]>('spiritual_journal_entries')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (res.error && isMissingBackendFeature(res.error)) return null;
  return throwIfError(res) ?? [];
}

export async function saveJournalEntry(params: {
  userId: string;
  emotion?: EmotionKey | null;
  need?: string | null;
  content: CompanionContent;
  note?: string | null;
}): Promise<void> {
  const { verses, ...rest } = params.content;
  throwIfError(
    await db.from('spiritual_journal_entries').insert({
      user_id: params.userId,
      emotion: params.emotion ?? null,
      need: params.need?.trim() || null,
      title: params.content.title,
      // Seules les références sont stockées : le texte est relu depuis la Bible embarquée.
      content: { ...rest, references: verses.map((v) => v.reference), whys: verses.map((v) => v.why ?? null) },
      note: params.note?.trim() || null,
    }),
  );
}

export async function deleteJournalEntry(userId: string, id: string): Promise<void> {
  throwIfError(await db.from('spiritual_journal_entries').delete().eq('user_id', userId).eq('id', id));
}

/** Reconstitue le contenu d'une entrée de journal (versets relus localement). */
export function journalEntryContent(entry: JournalEntry): CompanionContent {
  const c = entry.content as any;
  const refs: string[] = Array.isArray(c?.references) ? c.references : [];
  const whys: Array<string | null> = Array.isArray(c?.whys) ? c.whys : [];
  return {
    title: entry.title || c?.title || 'Méditation',
    verses: resolveVerses(refs.map((reference, i) => ({ reference, why: whys[i] ?? undefined }))),
    meditation: c?.meditation,
    prayer: c?.prayer,
    action: c?.action,
    source: c?.source === 'library' ? 'library' : 'ai',
  };
}
