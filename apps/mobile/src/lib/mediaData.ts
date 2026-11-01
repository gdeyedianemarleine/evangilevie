// ====================================================================
// ÉVANGILE CONNECT — DONNÉES DU MODULE MÉDIA
// Tables : media_categories, media_series, media_items, live_streams,
// live_chat_messages, user_media_favorites, user_media_progress
// (cf. supabase/migrations/20261020000002_media_schema.sql).
// ====================================================================

import { db, throwIfError } from './postgrest';
import { AppError } from './errors';
import { buildSearchPattern } from './supabaseData';
import {
  LiveChatMessage,
  LiveStream,
  MediaCategory,
  MediaItem,
  MediaSeries,
  UserMediaFavorite,
  UserMediaProgress,
} from '../types/database.types';

const requireChurch = (churchId?: string | null): string => {
  if (!churchId) throw new AppError('Aucune église active sélectionnée.');
  return churchId;
};

export async function getLiveStreams(churchId: string | undefined): Promise<LiveStream[]> {
  if (!churchId) return [];
  return (
    throwIfError(
      await db
        .from<LiveStream[]>('live_streams')
        .select('*')
        .eq('church_id', churchId)
        .order('scheduled_start', { ascending: true })
        .limit(50),
    ) || []
  );
}

export async function getLiveStream(churchId: string, streamId: string): Promise<LiveStream | null> {
  return throwIfError(
    await db.from<LiveStream>('live_streams').select('*').eq('church_id', requireChurch(churchId)).eq('id', streamId).maybeSingle(),
  );
}

export async function getChatMessages(churchId: string, streamId: string): Promise<LiveChatMessage[]> {
  return (
    throwIfError(
      await db
        .from<LiveChatMessage[]>('live_chat_messages')
        .select('*')
        .eq('church_id', requireChurch(churchId))
        .eq('stream_id', streamId)
        .neq('is_hidden', true)
        .order('created_at', { ascending: true })
        .limit(200),
    ) || []
  );
}

export async function sendChatMessage(params: {
  churchId: string;
  streamId: string;
  userId: string;
  userName: string;
  message: string;
}): Promise<void> {
  throwIfError(
    await db.from('live_chat_messages').insert({
      church_id: requireChurch(params.churchId),
      stream_id: params.streamId,
      user_id: params.userId,
      user_name: params.userName.trim() || 'Membre',
      message: params.message.trim(),
    }),
  );
}

export async function deleteChatMessage(churchId: string, messageId: string): Promise<void> {
  throwIfError(
    await db
      .from('live_chat_messages')
      .update({ is_hidden: true, is_moderated: true })
      .eq('church_id', requireChurch(churchId))
      .eq('id', messageId)
  );
}

export async function getMediaItems(
  churchId: string | undefined,
  filters: { type?: 'audio' | 'video'; seriesId?: string; search?: string; limit?: number } = {},
): Promise<MediaItem[]> {
  if (!churchId) return [];
  let query = db.from<MediaItem[]>('media_items').select('*').eq('church_id', churchId).eq('is_published', true);
  if (filters.type) query = query.eq('type', filters.type);
  if (filters.seriesId) query = query.eq('series_id', filters.seriesId);
  if (filters.search?.trim()) {
    const p = buildSearchPattern(filters.search);
    query = query.or(`title.ilike.${p},speaker_name.ilike.${p}`);
  }
  return throwIfError(await query.order('created_at', { ascending: !!filters.seriesId }).limit(filters.limit ?? 100)) || [];
}

export async function getMediaItemsByIds(churchId: string | undefined, ids: string[]): Promise<MediaItem[]> {
  if (!churchId || !ids.length) return [];
  return throwIfError(await db.from<MediaItem[]>('media_items').select('*').eq('church_id', churchId).in('id', ids)) || [];
}

export async function getMediaSeries(churchId: string | undefined, categoryId?: string): Promise<MediaSeries[]> {
  if (!churchId) return [];
  let query = db.from<MediaSeries[]>('media_series').select('*').eq('church_id', churchId).eq('is_published', true);
  if (categoryId) query = query.eq('category_id', categoryId);
  return throwIfError(await query.order('created_at', { ascending: false })) || [];
}

export async function getSeries(churchId: string, seriesId: string): Promise<MediaSeries | null> {
  return throwIfError(
    await db.from<MediaSeries>('media_series').select('*').eq('church_id', requireChurch(churchId)).eq('id', seriesId).maybeSingle(),
  );
}

export async function getMediaCategories(churchId: string | undefined): Promise<MediaCategory[]> {
  if (!churchId) return [];
  return (
    throwIfError(
      await db.from<MediaCategory[]>('media_categories').select('*').or(`church_id.eq.${churchId},church_id.is.null`).order('name', { ascending: true }),
    ) || []
  );
}

export async function getMediaFavoriteIds(userId: string | undefined): Promise<string[]> {
  if (!userId) return [];
  const rows = throwIfError(await db.from<UserMediaFavorite[]>('user_media_favorites').select('media_id').eq('user_id', userId)) || [];
  return rows.map((r) => r.media_id);
}

export async function setMediaFavorite(userId: string, mediaId: string, favorite: boolean): Promise<void> {
  if (favorite) {
    throwIfError(
      await db.from('user_media_favorites').upsert({ user_id: userId, media_id: mediaId }, { onConflict: 'user_id,media_id', ignoreDuplicates: true }),
    );
  } else {
    throwIfError(await db.from('user_media_favorites').delete().eq('user_id', userId).eq('media_id', mediaId));
  }
}

export async function getMediaProgress(userId: string | undefined, limit = 50): Promise<UserMediaProgress[]> {
  if (!userId) return [];
  return (
    throwIfError(
      await db
        .from<UserMediaProgress[]>('user_media_progress')
        .select('*')
        .eq('user_id', userId)
        .order('last_played_at', { ascending: false })
        .limit(limit),
    ) || []
  );
}

export async function saveMediaProgress(params: { userId: string; mediaId: string; positionSeconds: number; completed: boolean }): Promise<void> {
  throwIfError(
    await db.from('user_media_progress').upsert(
      {
        user_id: params.userId,
        media_id: params.mediaId,
        position_seconds: Math.max(0, Math.floor(params.positionSeconds)),
        completed: params.completed,
        last_played_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,media_id' },
    ),
  );
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
