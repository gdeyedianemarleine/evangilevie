// ====================================================================
// ÉVANGILE CONNECT — DESIGN SYSTEM & TOKENS UI
// Charte officielle conforme à EvangileVie.md (Section 24)
// ====================================================================

export const colors = {
  // Palette identitaire
  midnight: '#14213D',     // Bleu nuit profond (accent d'identité)
  primary: '#2563EB',      // Bleu principal (actions principales)
  primaryDark: '#1D4ED8',  // Bleu principal pressé / actif
  primaryLight: '#DBEAFE', // Fond teinté bleu
  gold: '#D4A84F',         // Or doux (accent spirituel noble)
  goldLight: '#FEF3C7',    // Fond teinté or
  goldDark: '#B45309',

  // Surfaces & Fonds
  background: '#F7F8FC',   // Fond principal clair
  surface: '#FFFFFF',      // Cartes et conteneurs
  surfaceHover: '#F1F5F9', // État survol / pressé
  border: '#E4E8F0',       // Séparateurs et contours de champs
  borderFocus: '#2563EB',  // Contour actif

  // Typographie & Contrastes (WCAG AA)
  textPrimary: '#172033',  // Titres et textes dominants
  textSecondary: '#687386',// Sous-titres et métadonnées
  textMuted: '#94A3B8',    // Placeholders et désactivés
  textWhite: '#FFFFFF',    // Texte sur fond sombre ou bouton primaire
  white: '#FFFFFF',        // Alias blanc pur pour textes sur bannières HD

  // Statuts & Retours
  success: '#15803D',
  successLight: '#DCFCE7',
  warning: '#B45309',
  warningLight: '#FEF3C7',
  error: '#B91C1C',
  errorLight: '#FEE2E2',
  info: '#0284C7',
  infoLight: '#E0F2FE',

  // Surfaces épurées « fil social » (refonte inspirée des réseaux sociaux)
  canvas: '#FFFFFF',       // Fond d'écran blanc épuré
  separator: '#EDEFF3',    // Séparateurs fins (hairline)
  inputFill: '#F2F3F6',    // Champs & barre de recherche grisés arrondis
  pressed: '#F5F6F8',      // Surface pressée
  like: '#E11D48',         // Cœur « j'aime » (contraste AA sur blanc)
  overlay: 'rgba(15, 20, 35, 0.55)',
};

/**
 * Dégradé signature « anneau de story » : or → orange → rose → violet → bleu.
 * Rendu avec react-native-svg (LinearGradient), compatible Expo Go.
 */
export const gradients = {
  story: ['#D4A84F', '#F08A3C', '#E1306C', '#8B3FD1', '#2563EB'],
  gold: ['#F5D061', '#D4A84F', '#B3862D'],
  night: ['#1E3A8A', '#14213D'],
  dawn: ['#2563EB', '#8B3FD1', '#E1306C'],
  sunrise: ['#D4A84F', '#F08A3C', '#E1306C'],
  ocean: ['#0EA5E9', '#2563EB', '#14213D'],
  /** Anneau d'une story déjà vue */
  seen: ['#D7DBE3', '#D7DBE3'],
} as const;

export type GradientName = keyof typeof gradients;

/** Palettes des avatars à initiales (choix déterministe selon le nom). */
export const avatarGradients: ReadonlyArray<readonly string[]> = [
  ['#2563EB', '#8B3FD1'],
  ['#D4A84F', '#F08A3C'],
  ['#E1306C', '#8B3FD1'],
  ['#0EA5E9', '#2563EB'],
  ['#14213D', '#2563EB'],
  ['#F08A3C', '#E1306C'],
  ['#15803D', '#0EA5E9'],
];

/** Indice stable de palette pour un nom donné. */
export function gradientIndexFor(name?: string | null, size = avatarGradients.length): number {
  const value = (name || '?').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % size;
}

/** Initiales (2 lettres max) d'un nom affiché. */
export function initialsOf(name?: string | null): string {
  return (
    (name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  );
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const fonts = {
  regular: 'Nunito_400Regular',
  medium: 'Nunito_500Medium',
  semiBold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extraBold: 'Nunito_800ExtraBold',
  heading: 'Baloo2_700Bold',
  headingExtraBold: 'Baloo2_800ExtraBold',
};

/** Épaisseurs de trait des icônes (UIcons) : fines au repos, plus marquées à l'état actif. */
export const iconStroke = {
  thin: 1.6,
  regular: 1.85,
  active: 2.4,
} as const;

/** Taille minimale d'une cible tactile (WCAG / plateformes). */
export const touchTarget = 44;

export const typography = {
  titleLarge: {
    fontFamily: fonts.heading,
    fontSize: 26,
    fontWeight: '700' as const,
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  titleMedium: {
    fontFamily: fonts.heading,
    fontSize: 20,
    fontWeight: '700' as const,
    color: colors.textPrimary,
  },
  titleSmall: {
    fontFamily: fonts.semiBold,
    fontSize: 16,
    fontWeight: '600' as const,
    color: colors.textPrimary,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 15,
    fontWeight: '400' as const,
    color: colors.textPrimary,
    lineHeight: 22,
  },
  bodySecondary: {
    fontFamily: fonts.regular,
    fontSize: 13,
    fontWeight: '400' as const,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  caption: {
    fontFamily: fonts.medium,
    fontSize: 11,
    fontWeight: '500' as const,
    color: colors.textSecondary,
  },
  /** Nom de l'application en police de marque (barre supérieure) */
  brand: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 25,
    color: colors.midnight,
    letterSpacing: -0.4,
  },
  button: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
  },
};

export const borderRadius = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 22,
  full: 9999,
};

export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  /** Ombre très légère pour les éléments posés sur fond blanc */
  hairline: {
    shadowColor: '#0B1220',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  floating: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
};
