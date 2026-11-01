// ====================================================================
// ÉVANGILE CONNECT — SYSTÈME RESPONSIVE
// Adaptation des écrans du mobile (phones / tablettes / web / desktop)
// ====================================================================

import { useWindowDimensions, Platform } from 'react-native';

/**
 * Points de rupture (largeur en pixels logiques).
 * xs : très petits téléphones  -> sm : phones standards
 * md : grands phones            -> lg : tablettes portraites
 * xl : tablettes paysage / web  -> xxl : grands écrans
 */
export const breakpoints = {
  xs: 0,
  sm: 360,
  md: 480,
  lg: 768,
  xl: 1024,
  xxl: 1280,
} as const;

export type Breakpoint = keyof typeof breakpoints;

export interface ResponsiveInfo {
  width: number;
  height: number;
  breakpoint: Breakpoint;
  /** Téléphone ( < 768px ) */
  isPhone: boolean;
  /** Tablette ( 768px → 1023px ) */
  isTablet: boolean;
  /** Bureau / web ( >= 1024px ) */
  isDesktop: boolean;
  /** Très grand écran ( >= 1280px ) */
  isWide: boolean;
  isWeb: boolean;
  isLandscape: boolean;
  /** Espacement horizontal externe adapté à la taille d'écran */
  gutter: number;
  /** Nombre de colonnes pour les grilles de cartes */
  columns: number;
  /** Largeur maximale du contenu (lecture confortable sur grand écran) */
  contentMaxWidth: number;
  /** Largeur minimale d'une carte dans une grille responsive */
  cardMinWidth: number;
  /** Facteur d'échelle typographique (accessibilité sur petits écrans) */
  fontScale: number;
}

export function resolveBreakpoint(width: number): Breakpoint {
  if (width >= breakpoints.xxl) return 'xxl';
  if (width >= breakpoints.xl) return 'xl';
  if (width >= breakpoints.lg) return 'lg';
  if (width >= breakpoints.md) return 'md';
  if (width >= breakpoints.sm) return 'sm';
  return 'xs';
}

/**
 * Calcule l'ensemble des métriques responsive à partir d'une largeur.
 * Utilisé par `useResponsive` mais exporté pour les tests unitaires.
 */
export function getResponsiveInfo(
  width: number,
  height: number,
  isWeb: boolean = Platform.OS === 'web',
): ResponsiveInfo {
  const breakpoint = resolveBreakpoint(width);
  const isPhone = width < breakpoints.lg;
  const isTablet = width >= breakpoints.lg && width < breakpoints.xl;
  const isDesktop = width >= breakpoints.xl;
  const isWide = width >= breakpoints.xxl;

  let gutter = 16;
  if (width >= breakpoints.md) gutter = 18;
  if (width >= breakpoints.lg) gutter = 22;
  if (width >= breakpoints.xl) gutter = 28;

  let columns = 1;
  if (width >= breakpoints.md) columns = 2;
  if (width >= breakpoints.lg) columns = 2;
  if (width >= breakpoints.xl) columns = 3;
  if (width >= breakpoints.xxl) columns = 4;

  let contentMaxWidth = width;
  if (width >= breakpoints.lg) contentMaxWidth = 820;
  if (width >= breakpoints.xl) contentMaxWidth = 1080;
  if (width >= breakpoints.xxl) contentMaxWidth = 1240;

  const cardMinWidth = isPhone ? 140 : isTablet ? 220 : 260;

  const fontScale = width < breakpoints.sm ? 0.95 : width < breakpoints.md ? 1 : 1.05;

  return {
    width,
    height,
    breakpoint,
    isPhone,
    isTablet,
    isDesktop,
    isWide,
    isWeb,
    isLandscape: width > height,
    gutter,
    columns,
    contentMaxWidth,
    cardMinWidth,
    fontScale,
  };
}

/**
 * Hook principal : expose les métriques responsive et se met à jour
 * automatiquement lors d'un redimensionnement ou d'un changement d'orientation.
 */
export function useResponsive(): ResponsiveInfo {
  const { width, height } = useWindowDimensions();
  return getResponsiveInfo(width, height);
}

/**
 * Sélectionne une valeur selon la taille d'écran.
 * `useResponsiveValue({ phone: 1, tablet: 2, desktop: 3 })`
 */
export function useResponsiveValue<T>(values: {
  phone?: T;
  tablet?: T;
  desktop?: T;
}): T | undefined {
  const { isPhone, isTablet } = useResponsive();
  if (isPhone) return values.phone;
  if (isTablet) return values.tablet;
  return values.desktop;
}

/**
 * Calcule le nombre de colonnes d'une grille en fonction d'une largeur
 * cible par colonne (utile pour des grilles fluides).
 */
export function computeColumns(
  containerWidth: number,
  minItemWidth: number,
  gap: number = 12,
): number {
  if (containerWidth <= 0) return 1;
  return Math.max(1, Math.floor((containerWidth + gap) / (minItemWidth + gap)));
}
