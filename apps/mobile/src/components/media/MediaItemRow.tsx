import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Headphones, Video, Play, Pause, Download } from '../icons';
import { MediaItem } from '../../types/database.types';
import { useMediaPlayer } from '../../context/MediaPlayerContext';
import { formatDuration } from '../../lib/mediaData';
import { avatarGradients, colors, fonts, gradientIndexFor, iconStroke, typography, spacing } from '../../lib/theme';
import { PressableScale } from '../motion/PressableScale';
import { LikeHeart } from '../motion/DoubleTapLike';
import { GradientFill } from '../visuals/Gradient';
import { Linking } from 'react-native';

/** Ligne de média réutilisable : lecture, favori, téléchargement autorisé. */
export const MediaItemRow: React.FC<{ item: MediaItem; showDownload?: boolean; subtitle?: string }> = ({ item, showDownload, subtitle }) => {
  const { playMedia, currentMedia, isPlaying, togglePlayPause, toggleFavorite, isFavorite } = useMediaPlayer();
  const isCurrent = currentMedia?.id === item.id;
  const fav = isFavorite(item.id);

  return (
    <View style={styles.row}>
      <PressableScale
        onPress={() => (isCurrent ? togglePlayPause() : playMedia(item))}
        style={styles.play}
        accessibilityRole="button"
        accessibilityLabel={`${isCurrent && isPlaying ? 'Mettre en pause' : 'Lire'} ${item.title}`}
      >
        <GradientFill colors={avatarGradients[gradientIndexFor(item.title)]} radius={12} />
        {isCurrent && isPlaying ? (
          <Pause size={22} color={colors.textWhite} strokeWidth={iconStroke.active} />
        ) : (
          <Play size={22} color={colors.textWhite} strokeWidth={iconStroke.active} />
        )}
      </PressableScale>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.title, isCurrent && { color: colors.primary }]} numberOfLines={2}>
          {item.title}
        </Text>
        <View style={styles.metaRow}>
          {item.type === 'audio' ? <Headphones size={14} color={colors.textSecondary} strokeWidth={iconStroke.regular} /> : <Video size={14} color={colors.textSecondary} strokeWidth={iconStroke.regular} />}
          <Text style={styles.meta} numberOfLines={1}>
            {[subtitle ?? item.speaker_name, item.duration_seconds ? formatDuration(item.duration_seconds) : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      {showDownload && item.is_download_allowed ? (
        <PressableScale
          onPress={() => Linking.openURL(item.media_url).catch(() => undefined)}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel={`Télécharger ${item.title}`}
        >
          <Download size={22} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
        </PressableScale>
      ) : null}
      <PressableScale
        onPress={() => toggleFavorite(item.id)}
        style={styles.iconBtn}
        accessibilityRole="button"
        accessibilityState={{ selected: fav }}
        accessibilityLabel={fav ? `Retirer ${item.title} des favoris` : `Ajouter ${item.title} aux favoris`}
      >
        <LikeHeart liked={fav} size={22} />
      </PressableScale>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 72,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  play: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  meta: { ...typography.bodySecondary, flexShrink: 1 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
