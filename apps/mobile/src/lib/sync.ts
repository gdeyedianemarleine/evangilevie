// ====================================================================
// ÉVANGILE CONNECT — SYNCHRONISATION POUR LE HORS LIGNE
// Au démarrage de l'espace personnel (et à chaque retour du réseau), les
// données principales sont préchargées dans le cache persistant : fil
// d'actualité (3 pages), prédications, églises qui accompagnent et leurs
// messages, favoris, journal, progression des cours. L'application reste
// ainsi utilisable sans Internet, comme Facebook ou Telegram.
// ====================================================================

import { onlineManager } from '@tanstack/react-query';
import { qk } from '../hooks/queries';
import { queryClient } from './queryClient';
import {
  FEED_PAGE_SIZE,
  SERMONS_PAGE_SIZE,
  getMyChurchFollowUps,
  getMyThread,
  getPublicFeed,
  nextFeedCursor,
} from './spaceData';
import { getBibleFavorites } from './supabaseData';
import { getJournal } from './growth';
import { getCourseProgress } from './courses';
import { flushOutbox } from './outbox';

let running: Promise<void> | null = null;
let lastRun = 0;
const MIN_INTERVAL = 1000 * 60 * 5;

/** Précharge les données de l'espace personnel (sans erreur bloquante). */
export function syncSpaceData(userId: string, options: { force?: boolean } = {}): Promise<void> {
  if (running) return running;
  if (!onlineManager.isOnline()) return Promise.resolve();
  if (!options.force && Date.now() - lastRun < MIN_INTERVAL) return Promise.resolve();

  running = (async () => {
    // D'abord renvoyer ce qui a été écrit hors ligne
    await flushOutbox().catch(() => 0);

    const tasks: Array<Promise<unknown>> = [
      queryClient.prefetchInfiniteQuery({
        queryKey: [...qk.publicFeed(), ''],
        queryFn: ({ pageParam }) => getPublicFeed({ limit: FEED_PAGE_SIZE, before: pageParam as string | null }),
        initialPageParam: null as string | null,
        getNextPageParam: nextFeedCursor(FEED_PAGE_SIZE),
        pages: 3,
      }),
      queryClient.prefetchInfiniteQuery({
        queryKey: [...qk.publicFeed(), 'media', ''],
        queryFn: ({ pageParam }) => getPublicFeed({ limit: SERMONS_PAGE_SIZE, before: pageParam as string | null, source: 'media' }),
        initialPageParam: null as string | null,
        getNextPageParam: nextFeedCursor(SERMONS_PAGE_SIZE),
        pages: 2,
      }),
      queryClient.prefetchQuery({ queryKey: qk.bibleFavorites(userId), queryFn: () => getBibleFavorites(userId) }),
      queryClient.prefetchQuery({ queryKey: qk.journal(userId), queryFn: () => getJournal(userId) }),
      queryClient.prefetchQuery({ queryKey: qk.courseProgress(userId), queryFn: () => getCourseProgress(userId) }),
      (async () => {
        const links = await queryClient.fetchQuery({ queryKey: qk.myFollowUpLinks(userId), queryFn: getMyChurchFollowUps });
        await Promise.all(
          (links ?? []).map((link) =>
            queryClient.prefetchQuery({ queryKey: qk.myThread(userId, link.person_id), queryFn: () => getMyThread(link) }),
          ),
        );
      })(),
    ];
    await Promise.allSettled(tasks);
    lastRun = Date.now();
  })().finally(() => {
    running = null;
  });
  return running;
}
