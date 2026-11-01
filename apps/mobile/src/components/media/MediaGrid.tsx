// ====================================================================
// ÉVANGILE CONNECT — GRILLE MÉDIA « EXPLORER »
// Vignettes carrées arrondies (dégradé + icône), titre en surimpression,
// durée, cœur favori. Le nombre de colonnes suit la largeur disponible
// (2 sur petit téléphone → 5-6 sur tablette / web).
// ====================================================================

import React, { useState } from 'react';
import { LayoutChangeEvent, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Headphones, Heart, Pause, Play, Video } from '../icons';
import { MediaItem } from '../../types/database.types';
import { useMediaPlayer } from '../../context/MediaPlayerContext';
import { formatDuration } from '../../lib/mediaData';
import { avatarGradients, colors, fonts, gradientIndexFor, iconStroke } from '../../lib/theme';
import { computeColumns } from '../../lib/responsive';
import { GradientFill } from '../visuals/Gradient';
import { PressableScale } from '../motion/PressableScale';
import { DoubleTapLike } from '../motion/DoubleTapLike';

const GAP = 8;

export const MediaTile: React.FC<{ item: MediaItem; size: number; subtitle?: string }> = ({ item, size, subtitle }) => {
  const { playMedia, currentMedia, isPlaying, togglePlayPause, toggleFavorite, isFavorite } = useMediaPlayer();
  const isCurrent = currentMedia?.id === item.id;
  const fav = isFavorite(item.id);
  const palette = avatarGradients[gradientIndexFor(item.title)];
  const TypeIcon = item.type === 'video' ? Video : Headphones;
  const meta = [subtitle ?? item.speaker_name, item.duration_seconds ? formatDuration(item.duration_seconds) : null].filter(Boolean).join(' · ');

  return (
    <View style={{ width: size }}>
      <DoubleTapLike
        onDoubleTap={() => {
          if (!fav) toggleFavorite(item.id);
        }}
        onPress={() => (isCurrent ? togglePlayPause() : playMedia(item))}
        style={[styles.tile, { width: size, height: size }]}
        accessibilityLabel={`${isCurrent && isPlaying ? 'Mettre en pause' : 'Lire'} ${item.title}`}
        heartSize={Math.min(80, size * 0.5)}
      >
        <GradientFill colors={palette} radius={16} />
        <View style={styles.center} pointerEvents="none">
          <View style={styles.playDot}>
            {isCurrent && isPlaying ? (
              <Pause size={22} color={colors.textWhite} strokeWidth={iconStroke.active} />
            ) : (
              <Play size={22} color={colors.textWhite} strokeWidth={iconStroke.active} />
            )}
          </View>
        </View>
        <View style={styles.typeChip} pointerEvents="none">
          <TypeIcon size={14} color={colors.textWhite} strokeWidth={iconStroke.active} />
          {item.duration_seconds ? <Text style={styles.typeText}>{formatDuration(item.duration_seconds)}</Text> : null}
        </View>
        <View style={styles.caption} pointerEvents="none">
          <Text style={styles.captionText} numberOfLines={2}>
            {item.title}
          </Text>
        </View>
      </DoubleTapLike>
      <PressableScale
        onPress={() => toggleFavorite(item.id)}
        scaleTo={0.85}
        style={styles.heart}
        accessibilityRole="button"
        accessibilityState={{ selected: fav }}
        accessibilityLabel={fav ? `Retirer ${item.title} des favoris` : `Ajouter ${item.title} aux favoris`}
      >
        <Heart size={20} color={colors.textWhite} fill={fav ? colors.like : 'transparent'} strokeWidth={iconStroke.active} />
      </PressableScale>
      {meta ? (
        <Text style={[styles.meta, isCurrent && { color: colors.primary }]} numberOfLines={1}>
          {meta}
        </Text>
      ) : null}
    </View>
  );
};

/** Grille de vignettes ; colonnes calculées d'après la largeur réelle du conteneur. */
export const MediaGrid: React.FC<{
  items: MediaItem[];
  minTileWidth?: number;
  maxColumns?: number;
  subtitleFor?: (item: MediaItem, index: number) => string | undefined;
  style?: StyleProp<ViewStyle>;
}> = ({ items, minTileWidth = 150, maxColumns = 6, subtitleFor, style }) => {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const columns = width > 0 ? Math.min(maxColumns, Math.max(2, computeColumns(width, minTileWidth, GAP))) : 2;
  const size = width > 0 ? Math.floor((width - GAP * (columns - 1)) / columns) : 0;

  return (
    <View onLayout={onLayout} style={[styles.grid, style]}>
      {size > 0
        ? items.map((item, i) => <MediaTile key={item.id} item={item} size={size} subtitle={subtitleFor?.(item, i)} />)
        : null}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, width: '100%' },
  tile: { borderRadius: 16, overflow: 'hidden', backgroundColor: colors.inputFill },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  playDot: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(15, 20, 35, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeChip: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 20, 35, 0.4)',
  },
  typeText: { fontFamily: fonts.bold, fontSize: 11, color: colors.textWhite },
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 10,
    paddingTop: 18,
    paddingBottom: 10,
    backgroundColor: 'rgba(15, 20, 35, 0.35)',
  },
  captionText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, color: colors.textWhite },
  heart: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 6, marginBottom: 4 },
});
