// ====================================================================
// ÉVANGILE CONNECT — CLÉS DE CACHE & MUTATIONS (TanStack Query)
// Toutes les clés incluent l'église active : changer d'église ne
// réutilise jamais les données d'un autre espace (multi-tenant).
// ====================================================================

import { useCallback, useRef } from 'react';
import { QueryKey, useMutation, useQueryClient, UseMutationResult } from '@tanstack/react-query';
import { useToast } from '../components/ui/Toast';
import { toUserMessage } from '../lib/errors';
import type { Permission } from '../lib/permissions';
import { usePermissions } from './usePermissions';

export const qk = {
  stats: (churchId?: string, userId?: string) => ['church-stats', churchId, userId] as const,
  members: (churchId?: string) => ['church-members', churchId] as const,
  groups: (churchId?: string) => ['groups', churchId] as const,
  group: (churchId?: string, id?: string) => ['group', churchId, id] as const,
  groupMembers: (churchId?: string, id?: string) => ['group-members', churchId, id] as const,
  campaigns: (churchId?: string) => ['campaigns', churchId] as const,
  campaign: (churchId?: string, id?: string) => ['campaign', churchId, id] as const,
  participants: (churchId?: string, id?: string) => ['campaign-participants', churchId, id] as const,
  reports: (churchId?: string, id?: string) => ['campaign-reports', churchId, id] as const,
  campaignPeople: (churchId?: string, id?: string) => ['campaign-people-count', churchId, id] as const,
  people: (churchId?: string, filters?: Record<string, unknown>) => ['people', churchId, filters ?? {}] as const,
  person: (churchId?: string, id?: string) => ['person', churchId, id] as const,
  followUps: (churchId?: string, filters?: Record<string, unknown>) => ['follow-ups', churchId, filters ?? {}] as const,
  bibleFavorites: (userId?: string) => ['bible-favorites', userId] as const,
  sharedVerses: (churchId?: string) => ['shared-verses', churchId] as const,
  bibleChapter: (bookNr: number, chapter: number) => ['bible-chapter', bookNr, chapter] as const,
  liveStreams: (churchId?: string) => ['live-streams', churchId] as const,
  liveStream: (churchId?: string, id?: string) => ['live-stream', churchId, id] as const,
  chat: (churchId?: string, id?: string) => ['live-chat', churchId, id] as const,
  mediaItems: (churchId?: string, filters?: Record<string, unknown>) => ['media-items', churchId, filters ?? {}] as const,
  mediaSeries: (churchId?: string) => ['media-series', churchId] as const,
  series: (churchId?: string, id?: string) => ['series', churchId, id] as const,
  mediaCategories: (churchId?: string) => ['media-categories', churchId] as const,
  mediaFavorites: (userId?: string) => ['media-favorites', userId] as const,
  mediaProgress: (userId?: string) => ['media-progress', userId] as const,
  invitations: (churchId?: string) => ['church-invitations', churchId] as const,
  // Espace sans église / personne rencontrée (non lié à l'église active)
  publicFeed: () => ['public-feed'] as const,
  myFollowUpLinks: (userId?: string) => ['my-church-follow-ups', userId] as const,
  myThread: (userId?: string, personId?: string) => ['my-thread', userId, personId] as const,
  personThread: (churchId?: string, personId?: string) => ['person-thread', churchId, personId] as const,
  broadcasts: (churchId?: string) => ['church-broadcasts', churchId] as const,
  courseProgress: (userId?: string) => ['course-progress', userId] as const,
  journal: (userId?: string) => ['spiritual-journal', userId] as const,
  // Accueil membre & onglet Événements
  churchEvents: (churchId?: string) => ['church-events', churchId] as const,
  unreadNotifications: (churchId?: string, userId?: string) => ['unread-notifications', churchId, userId] as const,
  /** Même clé que l'écran Annonces (cache partagé). */
  announcements: (churchId?: string) => ['church-announcements', churchId] as const,
};

/** Préfixes à invalider après une modification touchant les personnes / suivis. */
export const peopleRelatedKeys = (churchId?: string): QueryKey[] => [
  ['people', churchId],
  ['person', churchId],
  ['follow-ups', churchId],
  ['church-stats', churchId],
  ['campaign-people-count', churchId],
];

interface AppMutationOptions<TVars, TData> {
  mutationFn: (vars: TVars) => Promise<TData>;
  /** Message de succès (toast) */
  successMessage?: string | ((data: TData, vars: TVars) => string);
  successDetail?: string | ((data: TData, vars: TVars) => string | undefined);
  errorTitle?: string;
  /** Préfixes de cache à invalider après succès */
  invalidate?: QueryKey[] | ((vars: TVars) => QueryKey[]);
  onSuccess?: (data: TData, vars: TVars) => void;
  /**
   * Permission exigée : vérifiée AVANT l'appel Supabase (défense en profondeur,
   * la RLS reste l'autorité). Refus => toast « droits insuffisants », aucun appel réseau.
   */
  permission?: Permission;
}

export type AppMutation<TVars, TData> = UseMutationResult<TData, Error, TVars> & {
  /** Exécute la mutation en ignorant les doubles soumissions. */
  submit: (vars: TVars) => void;
};

/**
 * Mutation standardisée : verrou anti double-soumission, toasts de
 * succès / d'erreur explicites, invalidation ciblée du cache.
 */
export function useAppMutation<TVars = void, TData = unknown>(options: AppMutationOptions<TVars, TData>): AppMutation<TVars, TData> {
  const queryClient = useQueryClient();
  const toast = useToast();
  const lock = useRef(false);
  const { ensure } = usePermissions();
  const { permission, mutationFn } = options;
  const guardedMutationFn = useCallback(
    async (vars: TVars) => {
      if (permission) ensure(permission);
      return mutationFn(vars);
    },
    [permission, ensure, mutationFn],
  );

  const mutation = useMutation<TData, Error, TVars>({
    mutationFn: guardedMutationFn,
    networkMode: 'always',
    onSuccess: async (data, vars) => {
      const keys = typeof options.invalidate === 'function' ? options.invalidate(vars) : options.invalidate ?? [];
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      if (options.successMessage) {
        const title = typeof options.successMessage === 'function' ? options.successMessage(data, vars) : options.successMessage;
        const detail = typeof options.successDetail === 'function' ? options.successDetail(data, vars) : options.successDetail;
        toast.success(title, detail);
      }
      options.onSuccess?.(data, vars);
    },
    onError: (error) => {
      toast.error(options.errorTitle ?? 'Action impossible', toUserMessage(error));
    },
  });

  const { mutate } = mutation;
  const submit = useCallback(
    (vars: TVars) => {
      if (lock.current) return;
      lock.current = true;
      mutate(vars, {
        onSettled: () => {
          lock.current = false;
        },
      });
    },
    [mutate],
  );

  return Object.assign(mutation, { submit });
}
