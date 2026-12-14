// ====================================================================
// ÉVANGILE CONNECT — CACHE DE DONNÉES PERSISTANT (HORS LIGNE)
// Le cache TanStack Query est enregistré sur l'appareil (AsyncStorage) :
// au lancement, les écrans s'affichent immédiatement avec les dernières
// données connues, même sans réseau, puis se mettent à jour en arrière-plan
// (comme Facebook / Telegram). À la déconnexion, le cache est effacé pour
// ne jamais exposer les données d'un compte à un autre.
// ====================================================================

import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { AppError, isNetworkError } from './errors';

/** Durée de conservation hors ligne des données (30 jours). */
export const OFFLINE_MAX_AGE = 1000 * 60 * 60 * 24 * 30;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2,
      // Doit couvrir la durée de persistance : sinon les données seraient purgées avant d'être relues.
      gcTime: OFFLINE_MAX_AGE,
      // Cache non intrusif : les données déjà chargées restent visibles hors ligne.
      networkMode: 'offlineFirst',
      refetchOnReconnect: true,
      retry: (failureCount, error) => {
        const status = (error as AppError)?.status;
        if (status && status >= 400 && status < 500) return false; // droits / validation : inutile de réessayer
        return failureCount < (isNetworkError(error) ? 3 : 2);
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    },
    mutations: {
      networkMode: 'always',
      retry: 0,
    },
  },
});

export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'evangile_query_cache_v1',
  // Regroupe les écritures (défilement, actualisations rapprochées).
  throttleTime: 1500,
});

/** Requêtes à ne pas enregistrer : volumineuses ou recalculables localement. */
const NOT_PERSISTED = new Set(['bible-chapter', 'church-directory', 'quiz-room', 'community-media', 'prayer-wall', 'pastoral-requests']);

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister: queryPersister,
  maxAge: OFFLINE_MAX_AGE,
  // Changer cette valeur invalide les caches enregistrés (changement de format).
  buster: 'v1',
  dehydrateOptions: {
    shouldDehydrateQuery: (query) =>
      query.state.status === 'success' && !NOT_PERSISTED.has(String(query.queryKey[0])),
  },
};

/** Efface toutes les données en cache (mémoire + appareil), ex. à la déconnexion. */
export async function clearOfflineCache(): Promise<void> {
  queryClient.clear();
  try {
    await queryPersister.removeClient();
  } catch {}
}
