// ====================================================================
// ÉVANGILE CONNECT — FILE D'ATTENTE DES ENVOIS HORS LIGNE
// Sans réseau, un envoi (réponse à l'église, entrée du journal) n'est pas
// perdu : il est enregistré sur l'appareil puis renvoyé automatiquement
// au retour de la connexion, dans l'ordre, comme Telegram ou WhatsApp.
// Chaque élément porte l'identifiant de l'utilisateur : il n'est jamais
// envoyé au nom d'un autre compte.
// ====================================================================

import AsyncStorage from '@react-native-async-storage/async-storage';
import { onlineManager } from '@tanstack/react-query';
import { isNetworkError } from './errors';
import { getCurrentSession } from './auth';
import { uuidv4 } from './uuid';
import { queryClient } from './queryClient';
import { sendPersonReply } from './spaceData';
import { saveJournalEntry, CompanionContent, EmotionKey } from './growth';

const STORAGE_KEY = 'evangile_outbox_v1';
const MAX_ATTEMPTS = 20;

export type OutboxItem =
  | { id: string; userId: string; kind: 'person_reply'; createdAt: string; attempts: number; payload: { churchId: string; personId: string; body: string } }
  | {
      id: string;
      userId: string;
      kind: 'journal_entry';
      createdAt: string;
      attempts: number;
      payload: { emotion?: EmotionKey | null; need?: string | null; content: CompanionContent };
    };

type NewItem = Omit<OutboxItem, 'id' | 'createdAt' | 'attempts'>;

const listeners = new Set<(items: OutboxItem[]) => void>();
let flushing = false;

async function read(): Promise<OutboxItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as OutboxItem[]) : [];
  } catch {
    return [];
  }
}

async function write(items: OutboxItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {}
  listeners.forEach((l) => l(items));
}

/** Éléments en attente (de l'utilisateur courant). */
export async function getOutbox(userId?: string): Promise<OutboxItem[]> {
  const items = await read();
  return userId ? items.filter((i) => i.userId === userId) : items;
}

/** Notifie les écrans quand la file change (affichage « en attente d'envoi »). */
export function subscribeOutbox(listener: (items: OutboxItem[]) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function enqueue(item: NewItem): Promise<OutboxItem> {
  const full = { ...item, id: uuidv4(), createdAt: new Date().toISOString(), attempts: 0 } as OutboxItem;
  await write([...(await read()), full]);
  return full;
}

async function process(item: OutboxItem): Promise<void> {
  switch (item.kind) {
    case 'person_reply':
      await sendPersonReply(item.payload);
      await queryClient.invalidateQueries({ queryKey: ['my-thread'] });
      return;
    case 'journal_entry':
      await saveJournalEntry({ userId: item.userId, ...item.payload });
      await queryClient.invalidateQueries({ queryKey: ['spiritual-journal'] });
      return;
  }
}

/**
 * Renvoie les éléments en attente de l'utilisateur connecté, dans l'ordre.
 * S'arrête à la première erreur réseau (on réessaiera plus tard) ; une
 * erreur définitive (droits, validation) retire l'élément après plusieurs essais.
 */
export async function flushOutbox(): Promise<number> {
  if (flushing || !onlineManager.isOnline()) return 0;
  const userId = getCurrentSession()?.user?.id;
  if (!userId) return 0;
  flushing = true;
  let sent = 0;
  try {
    let items = await read();
    for (const item of items.filter((i) => i.userId === userId)) {
      try {
        await process(item);
        items = items.filter((i) => i.id !== item.id);
        sent += 1;
      } catch (e) {
        if (isNetworkError(e)) break;
        const attempts = item.attempts + 1;
        items = attempts >= MAX_ATTEMPTS ? items.filter((i) => i.id !== item.id) : items.map((i) => (i.id === item.id ? { ...i, attempts } : i));
      }
      await write(items);
    }
  } finally {
    flushing = false;
  }
  return sent;
}

let started = false;
/** À appeler une fois au démarrage : renvoi au retour du réseau + toutes les 60 s. */
export function startOutboxSync(): void {
  if (started) return;
  started = true;
  onlineManager.subscribe((online) => {
    if (online) flushOutbox().catch(() => undefined);
  });
  setTimeout(() => flushOutbox().catch(() => undefined), 3000);
  setInterval(() => flushOutbox().catch(() => undefined), 60000);
}

/**
 * Exécute un envoi immédiatement si possible ; sinon (hors ligne ou erreur
 * réseau) l'enregistre dans la file. Renvoie 'sent' ou 'queued'.
 */
export async function sendOrQueue(item: NewItem): Promise<'sent' | 'queued'> {
  const draft = { ...item, id: 'direct', createdAt: new Date().toISOString(), attempts: 0 } as OutboxItem;
  if (onlineManager.isOnline()) {
    try {
      await process(draft);
      return 'sent';
    } catch (e) {
      if (!isNetworkError(e)) throw e;
    }
  }
  await enqueue(item);
  return 'queued';
}
