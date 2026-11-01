import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Share,
  Animated,
  Alert,
} from 'react-native';
import { Share2, BookOpen } from '../icons';
import { colors, fonts, borderRadius, shadows } from '../../lib/theme';
import { shareText } from '../../lib/share';
import { showAlert } from '../../lib/confirm';

interface VerseCardProps {
  verse: string;
  reference: string;
  animated?: boolean;
  canShare?: boolean;
}

export const VerseCard: React.FC<VerseCardProps> = ({
  verse,
  reference,
  animated = true,
  canShare = true,
}) => {
  const fadeAnim = useRef(new Animated.Value(animated ? 0 : 1)).current;
  const slideAnim = useRef(new Animated.Value(animated ? 14 : 0)).current;

  useEffect(() => {
    if (animated) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 900,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [animated]);

  const handleShare = async () => {
    const outcome = await shareText(`« ${verse} » — ${reference}\n\nPartagé via Évangile Connect`, reference);
    if (outcome === 'failed') showAlert('Partage', 'Impossible de partager ce verset pour le moment.');
  };

  return (
    <Animated.View
      style={[
        styles.card,
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.badge}>
          <BookOpen size={14} color={colors.goldDark} style={{ marginRight: 6 }} />
          <Text style={styles.badgeText}>{reference}</Text>
        </View>

        {canShare && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Partager ce verset biblique"
            onPress={handleShare}
            style={styles.shareButton}
          >
            <Share2 size={16} color={colors.goldDark} />
          </TouchableOpacity>
        )}
      </View>

      <Text style={styles.verseText}>« {verse} »</Text>

      <View style={styles.goldLine} />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: 20,
    borderLeftWidth: 4,
    borderLeftColor: colors.gold,
    borderWidth: 1,
    borderColor: '#EFE3C3',
    ...shadows.card,
    marginVertical: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.goldLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: borderRadius.full,
  },
  badgeText: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.goldDark,
  },
  shareButton: {
    padding: 6,
    borderRadius: borderRadius.full,
    backgroundColor: colors.goldLight,
  },
  verseText: {
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.midnight,
    lineHeight: 26,
    fontStyle: 'italic',
  },
  goldLine: {
    height: 2,
    width: 48,
    backgroundColor: colors.gold,
    marginTop: 14,
    borderRadius: 1,
  },
});
