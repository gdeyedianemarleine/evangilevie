// ====================================================================
// ÉVANGILE CONNECT — CHARGEUR ANIMÉ « CROIX • BIBLE • COURONNE »
// Anneau bleu → or en rotation ; au centre, la croix, la Bible ouverte
// et la couronne apparaissent tour à tour (fondu + léger zoom) ; sous
// l'anneau, trois pastilles indiquent le symbole affiché.
// react-native-svg + Animated (pilote natif), compatible Expo Go.
// ====================================================================

import React, { useEffect, useId, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { colors } from '../../lib/theme';

const STEP_MS = 1100;
const SYMBOLS = ['croix', 'bible', 'couronne'] as const;

function useSvgId(prefix: string): string {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

const goldStops = () => [
  <Stop key="a" offset="0%" stopColor="#F7D774" />,
  <Stop key="b" offset="55%" stopColor="#D4A84F" />,
  <Stop key="c" offset="100%" stopColor="#B3862D" />,
];

/** Croix latine or. */
export const CrossSymbol: React.FC<{ size: number }> = ({ size }) => {
  const g = useSvgId('crx');
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Defs>
        <LinearGradient id={g} x1="0%" y1="0%" x2="100%" y2="100%">
          {goldStops()}
        </LinearGradient>
      </Defs>
      <Rect x="20" y="3" width="8" height="42" rx="2.5" fill={`url(#${g})`} />
      <Rect x="9" y="13" width="30" height="8" rx="2.5" fill={`url(#${g})`} />
    </Svg>
  );
};

/** Bible ouverte (pages blanches, tranche bleue, signet or). */
export const BibleSymbol: React.FC<{ size: number }> = ({ size }) => (
  <Svg width={size} height={size} viewBox="0 0 48 48">
    <Path d="M24 14 C18 10 10 9 3 11 L3 38 C10 36 18 37 24 41 Z" fill="#2563EB" />
    <Path d="M24 14 C30 10 38 9 45 11 L45 38 C38 36 30 37 24 41 Z" fill="#1D4ED8" />
    <Path d="M24 12 C18 8 11 7 6 8.5 L6 35 C11 33.5 18 34.5 24 38.5 Z" fill="#FFFFFF" />
    <Path d="M24 12 C30 8 37 7 42 8.5 L42 35 C37 33.5 30 34.5 24 38.5 Z" fill="#E6EEFC" />
    <Path d="M10 15 L20 16.5 M10 20 L20 21.5 M10 25 L20 26.5 M28 16.5 L38 15 M28 21.5 L38 20 M28 26.5 L38 25" stroke="#93B4F0" strokeWidth={1.4} strokeLinecap="round" />
    <Path d="M31 9 L31 22 L33.5 19.5 L36 22 L36 8.2 Z" fill={colors.gold} />
  </Svg>
);

/** Couronne or à trois pointes, perles et bandeau. */
export const CrownSymbol: React.FC<{ size: number }> = ({ size }) => {
  const g = useSvgId('crw');
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Defs>
        <LinearGradient id={g} x1="0%" y1="0%" x2="100%" y2="100%">
          {goldStops()}
        </LinearGradient>
      </Defs>
      <Path d="M6 16 L15 26 L24 10 L33 26 L42 16 L39 36 L9 36 Z" fill={`url(#${g})`} />
      <Rect x="8" y="36" width="32" height="6" rx="2" fill="#B3862D" />
      <Circle cx="6" cy="15" r="3" fill="#F7D774" />
      <Circle cx="24" cy="8.5" r="3.2" fill="#F7D774" />
      <Circle cx="42" cy="15" r="3" fill="#F7D774" />
      <Circle cx="24" cy="29" r="3" fill="#2563EB" />
      <Circle cx="15" cy="31" r="1.8" fill="#FFFFFF" />
      <Circle cx="33" cy="31" r="1.8" fill="#FFFFFF" />
    </Svg>
  );
};

export const SymbolLoader: React.FC<{
  size?: number;
  /** « dark » : sur fond bleu nuit (par défaut) ; « light » : sur fond clair. */
  tone?: 'dark' | 'light';
  accessibilityLabel?: string;
}> = ({ size = 96, tone = 'dark', accessibilityLabel = 'Chargement en cours' }) => {
  const ring = useSvgId('ring');
  const rotation = useRef(new Animated.Value(0)).current;
  const phase = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spin = Animated.loop(
      Animated.timing(rotation, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }),
    );
    // phase : 0 → 3 en continu ; chaque symbole occupe un tiers du cycle.
    const cycle = Animated.loop(
      Animated.timing(phase, { toValue: 3, duration: STEP_MS * 3, easing: Easing.linear, useNativeDriver: true }),
    );
    spin.start();
    cycle.start();
    return () => {
      spin.stop();
      cycle.stop();
    };
  }, [rotation, phase]);

  const thickness = Math.max(3, size * 0.045);
  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;
  const symbolSize = size * 0.5;
  const turn = rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  // Fenêtre d'apparition du symbole i : fondu entrant, plateau, fondu sortant.
  const windowFor = (i: number, outside: number, inside: number) =>
    phase.interpolate({
      inputRange: [i, i + 0.18, i + 0.82, i + 1],
      outputRange: [outside, inside, inside, outside],
      extrapolate: 'clamp',
    });

  const track = tone === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(20,33,61,0.10)';
  const dotIdle = tone === 'dark' ? 'rgba(255,255,255,0.28)' : 'rgba(20,33,61,0.18)';

  return (
    <View style={styles.wrap} accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: turn }] }]}>
          <Svg width={size} height={size}>
            <Defs>
              <LinearGradient id={ring} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#60A5FA" />
                <Stop offset="50%" stopColor={colors.primary} />
                <Stop offset="100%" stopColor={colors.gold} />
              </LinearGradient>
            </Defs>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={thickness} fill="none" />
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={`url(#${ring})`}
              strokeWidth={thickness}
              strokeLinecap="round"
              strokeDasharray={`${circumference * 0.68} ${circumference}`}
              fill="none"
            />
          </Svg>
        </Animated.View>

        {SYMBOLS.map((name, i) => (
          <Animated.View
            key={name}
            style={[
              styles.symbol,
              { opacity: windowFor(i, 0, 1), transform: [{ scale: windowFor(i, 0.6, 1) }] },
            ]}
          >
            {name === 'croix' ? (
              <CrossSymbol size={symbolSize} />
            ) : name === 'bible' ? (
              <BibleSymbol size={symbolSize} />
            ) : (
              <CrownSymbol size={symbolSize} />
            )}
          </Animated.View>
        ))}
      </View>

      <View style={styles.dots}>
        {SYMBOLS.map((name, i) => (
          <View key={name} style={[styles.dot, { backgroundColor: dotIdle }]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.dotOn, { opacity: windowFor(i, 0, 1) }]} />
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  symbol: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 8, marginTop: 12 },
  dot: { width: 7, height: 7, borderRadius: 4, overflow: 'hidden' },
  dotOn: { backgroundColor: colors.gold, borderRadius: 4 },
});
