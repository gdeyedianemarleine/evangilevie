import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { colors, borderRadius, typography } from '../../lib/theme';
import { easings } from '../../lib/motion';

export type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'gold' | 'default' | 'primary';

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  style?: ViewStyle;
  textStyle?: TextStyle;
  /** Ajoute une pastille animée (statut live, activité en cours) */
  pulse?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  label,
  variant = 'default',
  style,
  textStyle,
  pulse = false,
}) => {
  const pulseValue = useSharedValue(1);

  useEffect(() => {
    if (!pulse) return;
    pulseValue.value = withRepeat(
      withSequence(
        withTiming(1.25, { duration: 700, easing: easings.standard }),
        withTiming(1, { duration: 700, easing: easings.standard }),
      ),
      -1,
      false,
    );
  }, [pulse, pulseValue]);

  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseValue.value }],
    opacity: 0.55 + (pulseValue.value - 1) * 0.9,
  }));

  const getColors = () => {
    switch (variant) {
      case 'success':
        return { bg: colors.successLight, text: colors.success, dot: colors.success };
      case 'warning':
        return { bg: colors.warningLight, text: colors.warning, dot: colors.warning };
      case 'error':
        return { bg: colors.errorLight, text: colors.error, dot: colors.error };
      case 'info':
        return { bg: colors.infoLight, text: colors.info, dot: colors.info };
      case 'gold':
        return { bg: colors.goldLight, text: colors.goldDark, dot: colors.gold };
      case 'primary':
        return { bg: colors.primaryLight, text: colors.primaryDark, dot: colors.primary };
      default:
        return { bg: colors.border, text: colors.textSecondary, dot: colors.textMuted };
    }
  };

  const { bg, text, dot } = getColors();

  return (
    <View style={[styles.badge, { backgroundColor: bg }, style]}>
      {pulse ? <Animated.View style={[styles.dot, { backgroundColor: dot }, dotStyle]} /> : null}
      <Text style={[styles.label, { color: text }, textStyle]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  label: {
    ...typography.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
});
