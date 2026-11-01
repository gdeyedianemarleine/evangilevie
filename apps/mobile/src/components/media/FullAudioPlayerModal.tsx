import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
// Modale par portail : le <Modal> natif reste à 0 × 0 sur Android (RN 0.76).
import { AppModal as Modal } from '../ui/AppModal';
import {
  ChevronDown,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Heart,
  Share2,
  Clock,
  Gauge,
  Headphones,
} from '../icons';
import { useMediaPlayer } from '../../context/MediaPlayerContext';
import { avatarGradients, colors, fonts, gradientIndexFor, iconStroke } from '../../lib/theme';
import { GradientFill } from '../visuals/Gradient';
import { LikeHeart } from '../motion/DoubleTapLike';

export const FullAudioPlayerModal: React.FC = () => {
  const {
    currentMedia,
    isPlaying,
    position,
    duration,
    playbackRate,
    sleepTimerMinutes,
    sleepTimerRemaining,
    isFullPlayerVisible,
    togglePlayPause,
    seekForward,
    seekBackward,
    setRate,
    setSleepTimer,
    closeFullPlayer,
    toggleFavorite,
    isFavorite,
  } = useMediaPlayer();

  if (!currentMedia) return null;

  const formatTime = (secs: number) => {
    const total = Math.floor(secs);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const cycleRate = () => {
    const rates = [0.75, 1.0, 1.25, 1.5, 2.0];
    const currentIndex = rates.indexOf(playbackRate);
    const nextIndex = (currentIndex + 1) % rates.length;
    setRate(rates[nextIndex]);
  };

  const cycleSleepTimer = () => {
    const options = [null, 15, 30, 45, 60];
    const currentIndex = options.indexOf(sleepTimerMinutes);
    const nextIndex = (currentIndex + 1) % options.length;
    setSleepTimer(options[nextIndex]);
  };

  const progressPercent = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  const favorited = isFavorite(currentMedia.id);

  return (
    <Modal
      visible={isFullPlayerVisible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={closeFullPlayer}
    >
      <SafeAreaView style={styles.container}>
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity onPress={closeFullPlayer} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Réduire le lecteur">
            <ChevronDown size={28} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Enseignement en cours</Text>
          <TouchableOpacity
            onPress={() => toggleFavorite(currentMedia.id)}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityState={{ selected: favorited }}
            accessibilityLabel={favorited ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          >
            <LikeHeart liked={favorited} size={26} />
          </TouchableOpacity>
        </View>

        {/* ARTWORK CARD */}
        <View style={styles.artworkContainer}>
          <View style={styles.artworkCard}>
            <GradientFill colors={avatarGradients[gradientIndexFor(currentMedia.title)]} radius={24} />
            <Headphones size={80} color={colors.textWhite} strokeWidth={1.6} />
            <Text style={styles.artworkBadge}>Évangile Connect Audio</Text>
          </View>
        </View>

        {/* METADATA */}
        <View style={styles.metaContainer}>
          <Text style={styles.mediaTitle} numberOfLines={2}>
            {currentMedia.title}
          </Text>
          <Text style={styles.mediaSpeaker}>
            {currentMedia.speaker_name || 'Prédicateur invité'}
          </Text>
        </View>

        {/* SCRUBBER & PROGRESS */}
        <View style={styles.progressContainer}>
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarActive, { width: `${progressPercent}%` }]} />
          </View>
          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatTime(position)}</Text>
            <Text style={styles.timeText}>{formatTime(duration)}</Text>
          </View>
        </View>

        {/* MAIN CONTROLS */}
        <View style={styles.controlsRow}>
          {/* Recul 15s */}
          <TouchableOpacity
            style={styles.secondaryControlBtn}
            onPress={() => seekBackward(15)}
          >
            <RotateCcw size={26} color={colors.midnight} />
            <Text style={styles.seekBadge}>-15s</Text>
          </TouchableOpacity>

          {/* Bouton Principal Lecture / Pause */}
          <TouchableOpacity
            style={styles.playPauseBtn}
            onPress={togglePlayPause}
            activeOpacity={0.85}
          >
            {isPlaying ? (
              <Pause size={34} color={colors.textWhite} />
            ) : (
              <Play size={34} color={colors.textWhite} style={{ marginLeft: 4 }} />
            )}
          </TouchableOpacity>

          {/* Avance 15s */}
          <TouchableOpacity
            style={styles.secondaryControlBtn}
            onPress={() => seekForward(15)}
          >
            <RotateCw size={26} color={colors.midnight} />
            <Text style={styles.seekBadge}>+15s</Text>
          </TouchableOpacity>
        </View>

        {/* FOOTER ACTIONS (VITESSE & SOMMEIL & PARTAGE) */}
        <View style={styles.footerRow}>
          {/* Vitesse */}
          <TouchableOpacity style={styles.footerActionBtn} onPress={cycleRate}>
            <Gauge size={18} color={colors.primary} />
            <Text style={styles.footerActionText}>{playbackRate}x</Text>
          </TouchableOpacity>

          {/* Minuterie */}
          <TouchableOpacity style={styles.footerActionBtn} onPress={cycleSleepTimer}>
            <Clock size={18} color={sleepTimerMinutes ? colors.goldDark : colors.textSecondary} />
            <Text
              style={[
                styles.footerActionText,
                sleepTimerMinutes ? { color: colors.goldDark, fontWeight: '700' } : null,
              ]}
            >
              {sleepTimerRemaining !== null
                ? `${Math.ceil(sleepTimerRemaining / 60)}m`
                : 'Veille'}
            </Text>
          </TouchableOpacity>

          {/* Partage */}
          <TouchableOpacity style={styles.footerActionBtn}>
            <Share2 size={18} color={colors.textSecondary} />
            <Text style={styles.footerActionText}>Partager</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  headerTitle: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    color: colors.textSecondary,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artworkContainer: {
    alignItems: 'center',
    marginVertical: 20,
  },
  artworkCard: {
    width: '72%',
    maxWidth: 300,
    aspectRatio: 1,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: colors.midnight,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.15,
    shadowRadius: 18,
    elevation: 8,
  },
  artworkBadge: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.gold,
    marginTop: 16,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  metaContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  mediaTitle: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.midnight,
    textAlign: 'center',
    marginBottom: 6,
  },
  mediaSpeaker: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  progressContainer: {
    marginBottom: 24,
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressBarActive: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  timeText: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    marginBottom: 32,
  },
  playPauseBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  secondaryControlBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  seekBadge: {
    fontFamily: fonts.semiBold,
    fontSize: 10,
    color: colors.midnight,
    marginTop: 2,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerActionBtn: {
    alignItems: 'center',
    gap: 4,
    padding: 8,
  },
  footerActionText: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.textSecondary,
  },
});
