import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { colors, fonts } from '../../lib/theme';

interface BrandLogoProps {
  size?: number;
  showText?: boolean;
  textColor?: string;
  sloganColor?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 80,
  showText = false,
  textColor = colors.midnight,
  sloganColor = colors.textSecondary,
}) => {
  const iconSize = size;

  return (
    <View style={styles.container}>
      <View style={[styles.badge, { width: iconSize, height: iconSize, borderRadius: iconSize * 0.28 }]}>
        <Svg width={iconSize} height={iconSize} viewBox="0 0 100 100">
          <Defs>
            {/* Dégradé Bleu Nuit */}
            <LinearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#1B2A4A" />
              <Stop offset="100%" stopColor="#0F172A" />
            </LinearGradient>
            {/* Dégradé Or Spirituel */}
            <LinearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#F5D061" />
              <Stop offset="50%" stopColor="#D4A84F" />
              <Stop offset="100%" stopColor="#B3862D" />
            </LinearGradient>
            {/* Dégradé Halo */}
            <LinearGradient id="haloGrad" x1="50%" y1="0%" x2="50%" y2="100%">
              <Stop offset="0%" stopColor="#D4A84F" stopOpacity="0.4" />
              <Stop offset="100%" stopColor="#D4A84F" stopOpacity="0" />
            </LinearGradient>
          </Defs>

          {/* Fond Blason */}
          <Path
            d="M 50 4 C 75 4 92 18 92 46 C 92 72 65 92 50 96 C 35 92 8 72 8 46 C 8 18 25 4 50 4 Z"
            fill="url(#bgGrad)"
          />

          {/* Anneau / Halo supérieur */}
          <Circle cx="50" cy="38" r="28" fill="url(#haloGrad)" />

          {/* Croix stylisée avec rayons de lumière */}
          {/* Faisceau vertical */}
          <Path
            d="M 46 22 C 46 20 48 18 50 18 C 52 18 54 20 54 22 L 54 74 C 54 76 52 78 50 78 C 48 78 46 76 46 74 Z"
            fill="url(#goldGrad)"
          />
          {/* Traverse horizontale */}
          <Path
            d="M 28 36 C 26 36 24 38 24 40 C 24 42 26 44 28 44 L 72 44 C 74 44 76 42 76 40 C 76 38 74 36 72 36 Z"
            fill="url(#goldGrad)"
          />

          {/* Colombe stylisée / Flamme de l'Esprit au centre */}
          <Circle cx="50" cy="40" r="4.5" fill="#FFFFFF" />
          <Path
            d="M 50 32 C 54 36 57 41 50 48 C 43 41 46 36 50 32 Z"
            fill="#FFFFFF"
            opacity={0.9}
          />
        </Svg>
      </View>

      {showText && (
        <View style={styles.textContainer}>
          <Text style={[styles.title, { color: textColor }]}>Évangile Connect</Text>
          <Text style={[styles.slogan, { color: sloganColor }]}>
            Connectés par la foi, unis pour partager l'Évangile
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#14213D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8,
  },
  textContainer: {
    alignItems: 'center',
    marginTop: 14,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  slogan: {
    fontFamily: fonts.regular,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 280,
    lineHeight: 18,
  },
});
