import React, { useEffect, useRef } from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Heart } from '../icons';
import { colors } from '../../lib/theme';
import { springs, durations, easings } from '../../lib/motion';

const DOUBLE_TAP_DELAY = 260;

interface DoubleTapLikeProps {
  children: React.ReactNode;
  /** Double appui : « j'aime » (le cœur animé s'affiche) */
  onDoubleTap: () => void;
  /** Appui simple (déclenché après le délai du double appui) */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  heartSize?: number;
}

/**
 * Zone « double-tap pour aimer » : un grand cœur apparaît, rebondit
 * puis s'efface au centre du contenu.
 */
export const DoubleTapLike: React.FC<DoubleTapLikeProps> = ({
  children,
  onDoubleTap,
  onPress,
  style,
  accessibilityLabel,
  accessibilityHint = 'Touchez deux fois pour aimer',
  heartSize = 96,
}) => {
  const lastTap = useRef(0);
  const singleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(
    () => () => {
      if (singleTimer.current) clearTimeout(singleTimer.current);
    },
    [],
  );

  const burst = () => {
    scale.value = 0.3;
    opacity.value = 1;
    scale.value = withSequence(withSpring(1.1, springs.bouncy), withSpring(1, springs.snappy), withDelay(380, withTiming(0.6, { duration: durations.fast })));
    opacity.value = withDelay(620, withTiming(0, { duration: durations.fast, easing: easings.accelerate }));
  };

  const handlePress = () => {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_DELAY) {
      lastTap.current = 0;
      if (singleTimer.current) clearTimeout(singleTimer.current);
      singleTimer.current = null;
      burst();
      onDoubleTap();
      return;
    }
    lastTap.current = now;
    if (onPress) {
      if (singleTimer.current) clearTimeout(singleTimer.current);
      singleTimer.current = setTimeout(() => {
        singleTimer.current = null;
        onPress();
      }, DOUBLE_TAP_DELAY);
    }
  };

  const heartStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={handlePress}
      style={style}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityActions={[{ name: 'activate' }, { name: 'longpress', label: 'Aimer' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'longpress') {
          burst();
          onDoubleTap();
        } else onPress?.();
      }}
    >
      {children}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
        <Animated.View style={heartStyle}>
          <Heart size={heartSize} color={colors.textWhite} fill={colors.textWhite} strokeWidth={1} />
        </Animated.View>
      </View>
    </Pressable>
  );
};

/** Icône cœur qui « pop » quand elle passe à l'état aimé. */
export const LikeHeart: React.FC<{ liked: boolean; size?: number; color?: string }> = ({ liked, size = 26, color = colors.textPrimary }) => {
  const scale = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (liked) scale.value = withSequence(withSpring(1.25, springs.bouncy), withSpring(1, springs.snappy));
  }, [liked, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={style}>
      <Heart size={size} color={liked ? colors.like : color} fill={liked ? colors.like : 'transparent'} strokeWidth={liked ? 2 : 1.85} />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
