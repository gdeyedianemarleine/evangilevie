// ====================================================================
// ÉVANGILE CONNECT — LECTEUR MÉDIA
// - Web : lecture réelle via l'élément HTML5 Audio (play/pause, avance,
//   vitesse, minuterie de sommeil).
// - Natif : sans module audio natif installé, le média est ouvert dans
//   le lecteur du système (Linking) ; la progression est enregistrée.
// - Favoris et progression synchronisés avec Supabase
//   (user_media_favorites / user_media_progress, isolés par utilisateur).
// ====================================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MediaItem, UserMediaProgress } from '../types/database.types';
import { AuthContext } from '../hooks/useAuth';
import { getMediaFavoriteIds, getMediaProgress, saveMediaProgress, setMediaFavorite } from '../lib/mediaData';
import { qk } from '../hooks/queries';

export interface MediaPlayerContextType {
  currentMedia: MediaItem | null;
  isPlaying: boolean;
  position: number;
  duration: number;
  playbackRate: number;
  isBuffering: boolean;
  sleepTimerMinutes: number | null;
  sleepTimerRemaining: number | null;
  isMiniPlayerVisible: boolean;
  isFullPlayerVisible: boolean;
  favorites: string[];
  history: UserMediaProgress[];
  /** Vrai si la lecture intégrée est disponible (web). */
  supportsInlinePlayback: boolean;
  playerError: string | null;

  playMedia: (item: MediaItem, startPosition?: number) => void;
  pauseMedia: () => void;
  resumeMedia: () => void;
  togglePlayPause: () => void;
  seekTo: (seconds: number) => void;
  seekForward: (seconds?: number) => void;
  seekBackward: (seconds?: number) => void;
  setRate: (rate: number) => void;
  setSleepTimer: (minutes: number | null) => void;
  openFullPlayer: () => void;
  closeFullPlayer: () => void;
  closeMiniPlayer: () => void;
  toggleFavorite: (mediaId: string) => void;
  isFavorite: (mediaId: string) => boolean;
}

const MediaPlayerContext = createContext<MediaPlayerContextType | null>(null);

export const useMediaPlayer = () => {
  const context = useContext(MediaPlayerContext);
  if (!context) {
    throw new Error('useMediaPlayer must be used within a MediaPlayerProvider');
  }
  return context;
};

const INLINE = Platform.OS === 'web' && typeof window !== 'undefined' && typeof (window as any).Audio === 'function';

export const MediaPlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useContext(AuthContext);
  const queryClient = useQueryClient();
  const [currentMedia, setCurrentMedia] = useState<MediaItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [isBuffering, setIsBuffering] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [sleepTimerRemaining, setSleepTimerRemaining] = useState<number | null>(null);
  const [isMiniPlayerVisible, setIsMiniPlayerVisible] = useState(false);
  const [isFullPlayerVisible, setIsFullPlayerVisible] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [optimisticFavorites, setOptimisticFavorites] = useState<Record<string, boolean>>({});

  const audioRef = useRef<any>(null);
  const lastSavedRef = useRef(0);

  const favoritesQuery = useQuery({
    queryKey: qk.mediaFavorites(user?.id),
    queryFn: () => getMediaFavoriteIds(user?.id),
    enabled: Boolean(user?.id),
  });
  const historyQuery = useQuery({
    queryKey: qk.mediaProgress(user?.id),
    queryFn: () => getMediaProgress(user?.id),
    enabled: Boolean(user?.id),
  });

  const favorites = useMemo(() => {
    const set = new Set(favoritesQuery.data ?? []);
    Object.entries(optimisticFavorites).forEach(([id, fav]) => (fav ? set.add(id) : set.delete(id)));
    return Array.from(set);
  }, [favoritesQuery.data, optimisticFavorites]);

  const persistProgress = useCallback(
    async (media: MediaItem | null, pos: number, completed = false) => {
      if (!media || !user?.id) return;
      try {
        await saveMediaProgress({ userId: user.id, mediaId: media.id, positionSeconds: pos, completed });
        queryClient.invalidateQueries({ queryKey: qk.mediaProgress(user.id) });
      } catch {}
    },
    [user?.id, queryClient],
  );

  // Élément audio HTML5 (web uniquement).
  useEffect(() => {
    if (!INLINE) return;
    const audio = new (window as any).Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;
    const onTime = () => setPosition(audio.currentTime || 0);
    const onDuration = () => Number.isFinite(audio.duration) && setDuration(audio.duration);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => setIsBuffering(true);
    const onPlaying = () => setIsBuffering(false);
    const onError = () => {
      setIsBuffering(false);
      setIsPlaying(false);
      setPlayerError('Lecture impossible : média indisponible ou format non pris en charge.');
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('durationchange', onDuration);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('error', onError);
    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('durationchange', onDuration);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('error', onError);
    };
  }, []);

  // Fin de lecture + sauvegarde périodique de la progression.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      setIsPlaying(false);
      persistProgress(currentMedia, duration, true);
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [currentMedia, duration, persistProgress]);

  useEffect(() => {
    if (!isPlaying || !currentMedia) return;
    if (Math.abs(position - lastSavedRef.current) >= 20) {
      lastSavedRef.current = position;
      persistProgress(currentMedia, position);
    }
  }, [position, isPlaying, currentMedia, persistProgress]);

  // Minuterie de sommeil.
  useEffect(() => {
    if (sleepTimerRemaining === null || !isPlaying) return;
    const timer = setInterval(() => {
      setSleepTimerRemaining((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          audioRef.current?.pause();
          setSleepTimerMinutes(null);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [sleepTimerRemaining, isPlaying]);

  const playMedia = useCallback(
    (item: MediaItem, startPosition?: number) => {
      setPlayerError(null);
      setCurrentMedia(item);
      setDuration(item.duration_seconds || 0);
      setPosition(startPosition || 0);
      lastSavedRef.current = startPosition || 0;

      if (INLINE && item.type === 'audio' && audioRef.current) {
        const audio = audioRef.current;
        if (audio.src !== item.media_url) audio.src = item.media_url;
        audio.playbackRate = playbackRate;
        try {
          if (startPosition) audio.currentTime = startPosition;
        } catch {}
        setIsBuffering(true);
        const p = audio.play();
        if (p?.catch) {
          p.catch(() => {
            setIsBuffering(false);
            setPlayerError('La lecture a été bloquée par le navigateur. Appuyez sur lecture pour réessayer.');
          });
        }
        setIsMiniPlayerVisible(true);
        persistProgress(item, startPosition || 0);
        return;
      }

      // Natif (ou vidéo) : ouverture dans le lecteur du système.
      Linking.openURL(item.media_url).catch(() => setPlayerError("Impossible d'ouvrir ce média sur cet appareil."));
      persistProgress(item, startPosition || 0);
    },
    [playbackRate, persistProgress],
  );

  const pauseMedia = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
    persistProgress(currentMedia, position);
  }, [currentMedia, position, persistProgress]);

  const resumeMedia = useCallback(() => {
    if (!currentMedia) return;
    if (audioRef.current) {
      const p = audioRef.current.play();
      p?.catch?.(() => setPlayerError('Lecture impossible.'));
    } else {
      Linking.openURL(currentMedia.media_url).catch(() => undefined);
    }
  }, [currentMedia]);

  const togglePlayPause = useCallback(() => (isPlaying ? pauseMedia() : resumeMedia()), [isPlaying, pauseMedia, resumeMedia]);

  const seekTo = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.min(seconds, duration || seconds));
      if (audioRef.current) {
        try {
          audioRef.current.currentTime = clamped;
        } catch {}
      }
      setPosition(clamped);
    },
    [duration],
  );

  const setRate = useCallback((rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, []);

  const setSleepTimer = useCallback((minutes: number | null) => {
    setSleepTimerMinutes(minutes);
    setSleepTimerRemaining(minutes && minutes > 0 ? minutes * 60 : null);
  }, []);

  const closeMiniPlayer = useCallback(() => {
    persistProgress(currentMedia, position);
    audioRef.current?.pause();
    setIsPlaying(false);
    setIsMiniPlayerVisible(false);
    setIsFullPlayerVisible(false);
    setCurrentMedia(null);
  }, [currentMedia, position, persistProgress]);

  const isFavorite = useCallback((mediaId: string) => favorites.includes(mediaId), [favorites]);

  const toggleFavorite = useCallback(
    (mediaId: string) => {
      if (!user?.id) return;
      const next = !favorites.includes(mediaId);
      setOptimisticFavorites((prev) => ({ ...prev, [mediaId]: next }));
      setMediaFavorite(user.id, mediaId, next)
        .then(() => queryClient.invalidateQueries({ queryKey: qk.mediaFavorites(user.id) }))
        .catch(() => setOptimisticFavorites((prev) => ({ ...prev, [mediaId]: !next })))
        .finally(() =>
          setOptimisticFavorites((prev) => {
            const { [mediaId]: _removed, ...rest } = prev;
            return rest;
          }),
        );
    },
    [user?.id, favorites, queryClient],
  );

  const value: MediaPlayerContextType = {
    currentMedia,
    isPlaying,
    position,
    duration,
    playbackRate,
    isBuffering,
    sleepTimerMinutes,
    sleepTimerRemaining,
    isMiniPlayerVisible,
    isFullPlayerVisible,
    favorites,
    history: historyQuery.data ?? [],
    supportsInlinePlayback: INLINE,
    playerError,
    playMedia,
    pauseMedia,
    resumeMedia,
    togglePlayPause,
    seekTo,
    seekForward: (s = 15) => seekTo(position + s),
    seekBackward: (s = 15) => seekTo(position - s),
    setRate,
    setSleepTimer,
    openFullPlayer: () => setIsFullPlayerVisible(true),
    closeFullPlayer: () => setIsFullPlayerVisible(false),
    closeMiniPlayer,
    toggleFavorite,
    isFavorite,
  };

  return <MediaPlayerContext.Provider value={value}>{children}</MediaPlayerContext.Provider>;
};
