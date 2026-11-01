import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Play, Pause, X, Disc } from '../icons';
import { useMediaPlayer } from '../../context/MediaPlayerContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { avatarGradients, colors, fonts, gradientIndexFor, iconStroke } from '../../lib/theme';
import { GradientFill } from '../visuals/Gradient';
import { TAB_BAR_HEIGHT } from '../navigation/SocialTabBar';

export const MiniPlayer: React.FC<{ /** Hauteur de la barre d'onglets sous le lecteur */ tabBarHeight?: number }> = ({ tabBarHeight = TAB_BAR_HEIGHT }) => {
  const {
    currentMedia,
    isPlaying,
    position,
    duration,
    isMiniPlayerVisible,
    togglePlayPause,
    closeMiniPlayer,
    openFullPlayer,
  } = useMediaPlayer();
  const insets = useSafeAreaInsets();

  if (!isMiniPlayerVisible || !currentMedia) {
    return null;
  }

  const progressPercent = duration > 0 ? (position / duration) * 100 : 0;

  return (
    <View style={[styles.container, { bottom: tabBarHeight + insets.bottom + 6 }]}>
      {/* Barre de progression fine sur le dessus */}
      <View style={styles.progressBarTrack}>
        <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
      </View>

      <TouchableOpacity
        style={styles.contentRow}
        activeOpacity={0.9}
        onPress={openFullPlayer}
        accessibilityRole="button"
        accessibilityLabel={`Ouvrir le lecteur : ${currentMedia.title}`}
      >
        {/* Icône du disque / pochette */}
        <View style={styles.artworkBox}>
          <GradientFill colors={avatarGradients[gradientIndexFor(currentMedia.title)]} radius={8} />
          <Disc size={22} color={colors.textWhite} strokeWidth={iconStroke.regular} />
        </View>

        {/* Informations sur l'enseignement */}
        <View style={styles.textContainer}>
          <Text style={styles.titleText} numberOfLines={1}>
            {currentMedia.title}
          </Text>
          <Text style={styles.speakerText} numberOfLines={1}>
            {currentMedia.speaker_name || 'Évangile Connect Média'}
          </Text>
        </View>

        {/* Contrôle Lecture / Pause */}
        <TouchableOpacity
          style={styles.actionBtn}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Mettre en pause' : 'Lire'}
          onPress={(e) => {
            e.stopPropagation();
            togglePlayPause();
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          {isPlaying ? (
            <Pause size={20} color={colors.midnight} />
          ) : (
            <Play size={20} color={colors.midnight} />
          )}
        </TouchableOpacity>

        {/* Fermer le lecteur */}
        <TouchableOpacity
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel="Fermer le lecteur"
          onPress={(e) => {
            e.stopPropagation();
            closeMiniPlayer();
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <X size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: TAB_BAR_HEIGHT + 6, // Juste au-dessus de la barre des onglets
    left: 8,
    right: 8,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 6,
    zIndex: 999,
    overflow: 'hidden',
  },
  progressBarTrack: {
    height: 3,
    backgroundColor: colors.border,
    width: '100%',
  },
  progressBarFill: {
    height: 3,
    backgroundColor: colors.primary,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  artworkBox: {
    width: 40,
    height: 40,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.midnight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    flex: 1,
  },
  titleText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  speakerText: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    padding: 6,
  },
});
