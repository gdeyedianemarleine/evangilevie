import React from 'react';
import {
  View,
  StyleSheet,
  ViewStyle,
  StyleProp,
  GestureResponderEvent,
} from 'react-native';
import { colors, borderRadius, shadows, spacing } from '../../lib/theme';
import { PressableScale } from '../motion/PressableScale';
import { AnimatedEntrance } from '../motion/AnimatedEntrance';

export type CardVariant = 'elevated' | 'outlined' | 'goldAccent' | 'primaryAccent' | 'flat';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: CardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  /** Rend la carte cliquable avec un retour visuel animé */
  onPress?: () => void;
  /** Anime l'apparition de la carte */
  animate?: boolean;
  animationDelay?: number;
  accessibilityLabel?: string;
  testID?: string;
}

export const Card: React.FC<CardProps> = ({
  children,
  style,
  variant = 'elevated',
  padding = 'md',
  onPress,
  animate = false,
  animationDelay = 0,
  accessibilityLabel,
  testID,
}) => {
  const getPadding = () => {
    switch (padding) {
      case 'none': return 0;
      case 'sm': return spacing.sm;
      case 'lg': return spacing.lg;
      default: return spacing.md;
    }
  };

  const getVariantStyle = (): ViewStyle => {
    switch (variant) {
      case 'outlined':
        return {
          borderWidth: 1,
          borderColor: colors.separator,
        };
      case 'goldAccent':
        return {
          borderLeftWidth: 4,
          borderLeftColor: colors.gold,
          ...shadows.card,
        };
      case 'primaryAccent':
        return {
          borderLeftWidth: 4,
          borderLeftColor: colors.primary,
          ...shadows.card,
        };
      case 'flat':
        return {
          backgroundColor: colors.inputFill,
        };
      default:
        return {
          ...shadows.hairline,
          borderWidth: 1,
          borderColor: colors.separator,
        };
    }
  };

  const cardStyle: StyleProp<ViewStyle> = [
    styles.base,
    getVariantStyle(),
    { padding: getPadding() },
    style,
  ];

  const content = <>{children}</>;

  const wrapped = onPress ? (
    <PressableScale
      testID={testID}
      onPress={onPress as (e: GestureResponderEvent) => void}
      style={cardStyle}
      accessibilityLabel={accessibilityLabel}
      scaleTo={0.985}
    >
      {content}
    </PressableScale>
  ) : (
    <View testID={testID} style={cardStyle}>
      {content}
    </View>
  );

  if (!animate) return wrapped;

  return (
    <AnimatedEntrance direction="up" distance={12} delay={animationDelay}>
      {wrapped}
    </AnimatedEntrance>
  );
};

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    marginVertical: spacing.xs,
  },
});
