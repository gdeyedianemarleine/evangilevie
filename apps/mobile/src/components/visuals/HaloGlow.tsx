import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { colors } from '../../lib/theme';

interface HaloGlowProps {
  size?: number;
  pulse?: boolean;
}

export const HaloGlow: React.FC<HaloGlowProps> = ({ size = 260, pulse = true }) => {
  const pulseAnim = useRef(new Animated.Value(0.85)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!pulse) return;

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.15,
          duration: 2400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.85,
          duration: 2400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const rotateLoop = Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 20000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    pulseLoop.start();
    rotateLoop.start();

    return () => {
      pulseLoop.stop();
      rotateLoop.stop();
    };
  }, [pulse]);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Animated.View
        style={[
          styles.glowLayer,
          {
            width: size,
            height: size,
            transform: [{ scale: pulseAnim }, { rotate: spin }],
          },
        ]}
      >
        <Svg width={size} height={size} viewBox="0 0 200 200">
          <Defs>
            <RadialGradient id="goldRadial" cx="50%" cy="50%" rx="50%" ry="50%" fx="50%" fy="50%">
              <Stop offset="0%" stopColor="#F5D061" stopOpacity="0.65" />
              <Stop offset="35%" stopColor={colors.gold} stopOpacity="0.4" />
              <Stop offset="70%" stopColor={colors.goldDark} stopOpacity="0.15" />
              <Stop offset="100%" stopColor={colors.gold} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="100" cy="100" r="95" fill="url(#goldRadial)" />
        </Svg>
      </Animated.View>

      {/* Particules d'éclat fixes légères */}
      <View style={[styles.sparkle, { top: '15%', left: '25%' }]} />
      <View style={[styles.sparkle, { top: '25%', right: '20%', width: 6, height: 6 }]} />
      <View style={[styles.sparkle, { bottom: '20%', left: '30%', width: 5, height: 5 }]} />
      <View style={[styles.sparkle, { bottom: '25%', right: '25%', width: 7, height: 7 }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 0,
  },
  glowLayer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkle: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFEBB7',
    opacity: 0.85,
    shadowColor: '#F5D061',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
});
