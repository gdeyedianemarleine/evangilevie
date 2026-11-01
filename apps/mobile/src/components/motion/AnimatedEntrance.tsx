import React, { useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { durations, easings, getEnterOffset, EnterDirection } from '../../lib/motion';

export interface AnimatedEntranceProps {
  children: React.ReactNode;
  /** Délai avant le déclenchement de l'animation (ms) */
  delay?: number;
  duration?: number;
  /** Direction d'apparition du bloc */
  direction?: EnterDirection;
  /** Distance de déplacement en pixels */
  distance?: number;
  /** Opacité initiale (0 = invisible, 1 = déjà visible) */
  initialOpacity?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Bloc de contenu qui apparaît en fondu + translation.
 * Utilisé partout pour donner de la profondeur aux écrans.
 */
export const AnimatedEntrance: React.FC<AnimatedEntranceProps> = ({
  children,
  delay = 0,
  duration = durations.normal,
  direction = 'up',
  distance = 16,
  initialOpacity = 0,
  style,
  testID,
}) => {
  const progress = useSharedValue(initialOpacity);
  const offset = getEnterOffset(direction, distance);
  const offsetX = offset.x;
  const offsetY = offset.y;

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withTiming(1, { duration, easing: easings.decelerate }),
    );
  }, [delay, duration, progress]);

  const animatedStyle = useAnimatedStyle(() => {
    const transform: any[] = [
      { translateX: offsetX * (1 - progress.value) },
      { translateY: offsetY * (1 - progress.value) },
    ];

    if (direction === 'scale') {
      transform.push({ scale: 0.82 + 0.18 * progress.value });
    }

    return {
      opacity: progress.value,
      transform,
    };
  });

  return (
    <Animated.View testID={testID} style={[style, animatedStyle]}>
      {children}
    </Animated.View>
  );
};

export const FadeIn = AnimatedEntrance;

export const FadeInUp: React.FC<Omit<AnimatedEntranceProps, 'direction'>> = (props) => (
  <AnimatedEntrance {...props} direction="up" />
);

export const FadeInDown: React.FC<Omit<AnimatedEntranceProps, 'direction'>> = (props) => (
  <AnimatedEntrance {...props} direction="down" />
);
