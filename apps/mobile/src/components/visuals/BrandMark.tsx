// ====================================================================
// ÉVANGILE CONNECT — IDENTITÉ DE MARQUE (maquettes 2026)
// - BrandMark      : croix or au-dessus d'une Bible ouverte bleu / or
// - BrandWordmark  : « Évangile » + « Connect » (or), slogan optionnel
// - AfricaSilhouette : silhouette discrète du continent (arrière-plan)
// - BrandSpinner   : chargeur circulaire bleu → or
// Tout en react-native-svg (compatible Expo Go, aucune dépendance native).
// ====================================================================

import React, { useEffect, useId, useRef } from 'react';
import { Animated, Easing, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { colors, fonts } from '../../lib/theme';

function useSvgId(prefix: string): string {
  const raw = useId();
  return `${prefix}${raw.replace(/[^a-zA-Z0-9]/g, '')}`;
}

export const BRAND_SLOGAN = 'Connecter • Organiser • Grandir';

/** Fond « bleu nuit → bleu profond » (splash, chargement de session). */
export const SPLASH_BACKGROUND_STOPS = [
  { offset: 0, color: '#0B1630' },
  { offset: 0.45, color: colors.midnight },
  { offset: 1, color: '#16306E' },
] as const;

// --------------------------------------------------------------------
// LOGO : croix + Bible ouverte
// --------------------------------------------------------------------
export const BrandMark: React.FC<{ size?: number; style?: StyleProp<ViewStyle> }> = ({ size = 72, style }) => {
  const gold = useSvgId('bmGold');
  const page = useSvgId('bmPage');
  const height = size * (100 / 120);
  return (
    <View
      style={[{ width: size, height }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Logo Évangile Connect"
    >
      <Svg width={size} height={height} viewBox="0 0 120 100">
        <Defs>
          <LinearGradient id={gold} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#F7D774" />
            <Stop offset="55%" stopColor="#D4A84F" />
            <Stop offset="100%" stopColor="#B3862D" />
          </LinearGradient>
          <LinearGradient id={page} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" />
            <Stop offset="100%" stopColor="#DCE7FB" />
          </LinearGradient>
        </Defs>
        {/* Croix */}
        <Rect x="55" y="2" width="10" height="50" rx="2.5" fill={`url(#${gold})`} />
        <Rect x="41" y="15" width="38" height="9" rx="2.5" fill={`url(#${gold})`} />
        {/* Pages bleues (tranche) */}
        <Path d="M60 68 C48 60 30 58 10 62 L10 84 C30 80 48 82 60 90 Z" fill="#2563EB" />
        <Path d="M60 68 C72 60 90 58 110 62 L110 84 C90 80 72 82 60 90 Z" fill="#1D4ED8" />
        {/* Pages blanches */}
        <Path d="M60 62 C48 54 30 52 14 56 L14 78 C30 74 48 76 60 84 Z" fill={`url(#${page})`} />
        <Path d="M60 62 C72 54 90 52 106 56 L106 78 C90 74 72 76 60 84 Z" fill={`url(#${page})`} />
        {/* Socle or */}
        <Path
          d="M6 84 C30 80 48 84 60 94 C72 84 90 80 114 84 L114 88 C90 85 72 89 60 99 C48 89 30 85 6 88 Z"
          fill={`url(#${gold})`}
        />
      </Svg>
    </View>
  );
};

// --------------------------------------------------------------------
// NOM DE MARQUE
// --------------------------------------------------------------------
export const BrandWordmark: React.FC<{
  /** « light » : texte blanc (fond sombre) ; « dark » : bleu nuit (fond clair) */
  tone?: 'light' | 'dark';
  size?: number;
  layout?: 'stacked' | 'inline';
  showSlogan?: boolean;
  align?: 'center' | 'left';
}> = ({ tone = 'light', size = 40, layout = 'stacked', showSlogan = false, align = 'center' }) => {
  const main = tone === 'light' ? colors.textWhite : colors.midnight;
  const textAlign = align;
  const common = {
    fontFamily: fonts.headingExtraBold,
    fontSize: size,
    lineHeight: Math.round(size * 1.12),
    letterSpacing: -0.5,
  } as const;
  return (
    <View style={{ alignItems: align === 'center' ? 'center' : 'flex-start' }} accessible accessibilityRole="header" accessibilityLabel="Évangile Connect">
      {layout === 'stacked' ? (
        <>
          <Text style={[common, { color: main, textAlign }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
            Évangile
          </Text>
          <Text style={[common, { color: colors.gold, textAlign, marginTop: -Math.round(size * 0.18) }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
            Connect
          </Text>
        </>
      ) : (
        <Text style={[common, { color: main, textAlign }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
          Évangile <Text style={{ color: colors.gold }}>Connect</Text>
        </Text>
      )}
      {showSlogan ? (
        <Text
          style={[styles.slogan, { color: tone === 'light' ? 'rgba(255,255,255,0.92)' : colors.textPrimary, fontSize: Math.max(12, size * 0.36), textAlign }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.2}
        >
          {BRAND_SLOGAN}
        </Text>
      ) : null}
    </View>
  );
};

// --------------------------------------------------------------------
// SILHOUETTE DE L'AFRIQUE (décor)
// --------------------------------------------------------------------
const AFRICA_PATH =
  'M30 8 L38 6 L46 5 L52 4 L56 7 L61 9 L66 8 L72 10 L75 13 L77 18 L80 24 L83 29 L87 34 L92 36 L98 37 L96 42 L91 49 L87 55 L84 61 L83 67 L80 73 L77 78 L74 84 L70 90 L64 95 L57 96 L53 92 L51 86 L49 79 L47 72 L45 65 L44 58 L41 52 L37 48 L31 47 L25 47 L19 46 L13 43 L8 38 L4 32 L5 26 L8 20 L13 15 L19 12 L24 10 Z M90 72 L93 68 L95 72 L93 80 L90 82 Z';

export const AfricaSilhouette: React.FC<{
  width: number;
  color?: string;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}> = ({ width, color = '#3B6FD8', opacity = 0.18, style }) => {
  const glow = useSvgId('africa');
  return (
    <View pointerEvents="none" style={[{ width, height: width }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={width} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={glow} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={color} stopOpacity={opacity * 1.4} />
            <Stop offset="100%" stopColor={color} stopOpacity={opacity * 0.5} />
          </LinearGradient>
        </Defs>
        <Path d={AFRICA_PATH} fill={`url(#${glow})`} stroke={color} strokeOpacity={opacity * 1.6} strokeWidth={0.4} />
      </Svg>
    </View>
  );
};

// --------------------------------------------------------------------
// CHARGEUR CIRCULAIRE BLEU → OR
// --------------------------------------------------------------------
export const BrandSpinner: React.FC<{ size?: number; thickness?: number; accessibilityLabel?: string }> = ({
  size = 44,
  thickness = 4,
  accessibilityLabel = 'Chargement en cours',
}) => {
  const grad = useSvgId('spin');
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(rotation, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [rotation]);

  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;
  const spin = rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={{ width: size, height: size, transform: [{ rotate: spin }] }}>
        <Svg width={size} height={size}>
          <Defs>
            <LinearGradient id={grad} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#60A5FA" />
              <Stop offset="55%" stopColor={colors.primary} />
              <Stop offset="100%" stopColor={colors.gold} />
            </LinearGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.14)" strokeWidth={thickness} fill="none" />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={`url(#${grad})`}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.72} ${circumference}`}
            fill="none"
          />
        </Svg>
      </Animated.View>
    </View>
  );
};

// --------------------------------------------------------------------
// VAGUE OR (séparation photo / bloc d'actions)
// --------------------------------------------------------------------
export const GoldWave: React.FC<{ height?: number; fill?: string }> = ({ height = 38, fill = colors.midnight }) => (
  <View style={{ height, width: '100%' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width="100%" height={height} viewBox="0 0 400 40" preserveAspectRatio="none">
      <Path d="M0 40 L0 28 C110 4 250 46 400 10 L400 40 Z" fill={fill} />
      <Path d="M0 28 C110 4 250 46 400 10" stroke={colors.gold} strokeWidth={3} fill="none" />
    </Svg>
  </View>
);

const styles = StyleSheet.create({
  slogan: {
    fontFamily: fonts.semiBold,
    marginTop: 6,
    letterSpacing: 0.2,
  },
});
