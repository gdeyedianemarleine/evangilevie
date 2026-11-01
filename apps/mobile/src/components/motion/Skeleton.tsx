import React, { useEffect, useState } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors, borderRadius } from '../../lib/theme';
import { easings } from '../../lib/motion';

export interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  /** Durée d'un cycle de brillance (ms) */
  duration?: number;
}

/**
 * Squelette de chargement avec effet de brillance animé.
 * Remplace les spinners pour un rendu plus professionnel.
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = 16,
  borderRadius: radius = borderRadius.md,
  style,
  duration = 1200,
}) => {
  const translateX = useSharedValue(-1);
  const [measuredWidth, setMeasuredWidth] = useState(0);

  useEffect(() => {
    translateX.value = withRepeat(
      withTiming(1, { duration, easing: easings.standard }),
      -1,
      false,
    );
  }, [duration, translateX]);

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value * (measuredWidth + 160) }],
  }));

  return (
    <View
      onLayout={(e) => setMeasuredWidth(e.nativeEvent.layout.width)}
      style={[
        {
          width: width as any,
          height,
          borderRadius: radius,
          backgroundColor: colors.inputFill,
          overflow: 'hidden',
        },
        style,
      ]}
      accessibilityRole="progressbar"
      accessibilityLabel="Chargement en cours"
    >
      <Animated.View
        style={[
          {
            width: '60%',
            height: '100%',
            backgroundColor: '#F7F8FA',
            opacity: 0.9,
          },
          shimmerStyle,
        ]}
      />
    </View>
  );
};

export interface SkeletonListProps {
  count?: number;
  itemHeight?: number;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  /** 'row' : avatar rond + deux lignes (listes façon fil social) */
  variant?: 'block' | 'row';
}

/** Liste de squelettes pour les états de chargement. */
export const SkeletonList: React.FC<SkeletonListProps> = ({
  count = 3,
  itemHeight = 84,
  gap = 12,
  style,
  variant = 'block',
}) => (
  <View style={style}>
    {Array.from({ length: count }).map((_, index) =>
      variant === 'row' ? (
        <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
          <Skeleton width={50} height={50} borderRadius={25} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="55%" height={13} borderRadius={7} />
            <Skeleton width="80%" height={11} borderRadius={6} />
          </View>
        </View>
      ) : (
        <Skeleton
          key={index}
          height={itemHeight}
          borderRadius={borderRadius.lg}
          style={{ marginBottom: gap }}
        />
      ),
    )}
  </View>
);
