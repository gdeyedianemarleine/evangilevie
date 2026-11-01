import React from 'react';
import {
  Pressable,
  StyleProp,
  ViewStyle,
  GestureResponderEvent,
  AccessibilityProps,
  Insets,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { springs } from '../../lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressableScaleProps extends AccessibilityProps {
  children?: React.ReactNode;
  onPress?: (e: GestureResponderEvent) => void;
  onLongPress?: (e: GestureResponderEvent) => void;
  /** Échelle appliquée pendant l'appui (0.97 = léger enfoncement) */
  scaleTo?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  hitSlop?: number | Insets;
  delayLongPress?: number;
}

/**
 * Enveloppe tactile avec retour visuel animé (enfoncement élastique).
 * Le style est appliqué directement à la zone pressable : les mises en page
 * (flexDirection, alignItems, gap…) s'appliquent bien aux enfants.
 */
export const PressableScale: React.FC<PressableScaleProps> = ({
  children,
  onPress,
  onLongPress,
  scaleTo = 0.97,
  disabled = false,
  style,
  testID,
  hitSlop,
  delayLongPress,
  ...accessibility
}) => {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      hitSlop={hitSlop}
      onPressIn={() => {
        scale.value = withSpring(scaleTo, springs.snappy);
      }}
      onPressOut={() => {
        scale.value = withSpring(1, springs.snappy);
      }}
      style={[style, animatedStyle]}
      {...accessibility}
    >
      {children}
    </AnimatedPressable>
  );
};
