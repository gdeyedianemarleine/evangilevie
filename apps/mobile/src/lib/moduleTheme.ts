// ====================================================================
// ÉVANGILE CONNECT — JETONS DES MODULES COMMUNAUTAIRES
// Alias sémantiques au-dessus de theme.ts (aucune nouvelle couleur) :
// annonces, notifications, calendrier, pastoral, ressources & support.
// ====================================================================

import { borderRadius, colors as baseColors, shadows as baseShadows, spacing } from './theme';

export const colors = {
  ...baseColors,
  canvas: baseColors.background,
  surfaceMuted: baseColors.inputFill,
  borderSubtle: baseColors.border,
  primarySoft: baseColors.primaryLight,
  danger: baseColors.error,
};

export const radius = borderRadius;

export const shadows = {
  ...baseShadows,
  sm: baseShadows.hairline,
};

export { spacing };
