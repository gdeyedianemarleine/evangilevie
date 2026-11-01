// ====================================================================
// ÉVANGILE CONNECT — DÉGRADÉS SVG (compatibles Expo Go)
// Remplissage dégradé, anneau « story » et avatar à initiales.
// Réalisés avec react-native-svg : aucun module natif supplémentaire.
// ====================================================================

import React, { useId } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { avatarGradients, colors, fonts, gradientIndexFor, gradients, GradientName, initialsOf } from '../../lib/theme';

type Direction = 'diagonal' | 'horizontal' | 'vertical' | 'diagonalUp';

const DIRECTIONS: Record<Direction, { x1: string; y1: string; x2: string; y2: string }> = {
  diagonal: { x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
  diagonalUp: { x1: '0%', y1: '100%', x2: '100%', y2: '0%' },
  horizontal: { x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
  vertical: { x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
};

/** Identifiant SVG unique (les id dupliqués se mélangent sur le web). */
function useSvgId(prefix: string): string {
  const raw = useId();
  return `${prefix}${raw.replace(/[^a-zA-Z0-9]/g, '')}`;
}

function resolveColors(value: GradientName | readonly string[]): readonly string[] {
  return typeof value === 'string' ? gradients[value as GradientName] : value;
}

function gradientStops(palette: readonly string[]) {
  const last = Math.max(1, palette.length - 1);
  return palette.map((color, index) => (
    <Stop key={`${color}-${index}`} offset={`${(index / last) * 100}%`} stopColor={color} stopOpacity={1} />
  ));
}

// --------------------------------------------------------------------
// REMPLISSAGE DÉGRADÉ (fond d'une carte, d'un bouton, d'une tuile)
// --------------------------------------------------------------------
/** Arrêt de dégradé explicite (position 0→1, opacité 0→1). */
export interface GradientStopSpec {
  offset: number;
  color: string;
  opacity?: number;
}

export const GradientFill: React.FC<{
  colors?: GradientName | readonly string[];
  /** Arrêts explicites avec opacité (voiles de lisibilité sur photo). Prioritaire sur `colors`. */
  stops?: readonly GradientStopSpec[];
  direction?: Direction;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}> = ({ colors: palette = 'story', stops, direction = 'diagonal', radius = 0, style }) => {
  const id = useSvgId('fill');
  const dir = DIRECTIONS[direction];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1={dir.x1} y1={dir.y1} x2={dir.x2} y2={dir.y2}>
            {stops && stops.length
              ? stops.map((s, index) => (
                  <Stop
                    key={`${s.color}-${index}`}
                    offset={`${Math.min(1, Math.max(0, s.offset)) * 100}%`}
                    stopColor={s.color}
                    stopOpacity={s.opacity ?? 1}
                  />
                ))
              : gradientStops(resolveColors(palette))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" rx={radius} ry={radius} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
};

// --------------------------------------------------------------------
// ANNEAU « STORY » (contour dégradé autour d'un avatar)
// --------------------------------------------------------------------
export const GradientRing: React.FC<{
  size: number;
  /** Épaisseur de l'anneau */
  thickness?: number;
  /** Espace blanc entre l'anneau et le contenu */
  gap?: number;
  colors?: GradientName | readonly string[];
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ size, thickness = 2.5, gap = 2.5, colors: palette = 'story', children, style }) => {
  const id = useSvgId('ring');
  const r = (size - thickness) / 2;
  const inner = size - 2 * (thickness + gap);
  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0%" y1="100%" x2="100%" y2="0%">
            {gradientStops(resolveColors(palette))}
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={`url(#${id})`} strokeWidth={thickness} fill="none" />
      </Svg>
      <View style={{ width: inner, height: inner, borderRadius: inner / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {children}
      </View>
    </View>
  );
};

// --------------------------------------------------------------------
// AVATAR À INITIALES SUR DÉGRADÉ
// --------------------------------------------------------------------
export const GradientAvatar: React.FC<{
  name?: string | null;
  size?: number;
  palette?: readonly string[];
  /** Icône à la place des initiales */
  icon?: React.ReactNode;
}> = ({ name, size = 40, palette, icon }) => {
  const colorsPair = palette ?? avatarGradients[gradientIndexFor(name)];
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <GradientFill colors={colorsPair} radius={size / 2} />
      {icon ?? (
        <Text style={{ fontFamily: fonts.extraBold, color: colors.textWhite, fontSize: Math.max(11, size * 0.36), letterSpacing: 0.3 }}>
          {initialsOf(name)}
        </Text>
      )}
    </View>
  );
};
