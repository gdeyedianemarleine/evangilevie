// ====================================================================
// ÉVANGILE CONNECT — JETONS D'ANIMATION (MOTION DESIGN)
// Durées, courbes d'accélération et ressorts harmonisés pour
// l'ensemble de l'application (entrées, sorties, micro-interactions).
// ====================================================================

// Easing de Reanimated : ces courbes sont passées à withTiming (worklets UI).
import { Easing } from 'react-native-reanimated';

export const durations = {
  instant: 120,
  fast: 200,
  normal: 320,
  slow: 480,
  slower: 680,
} as const;

export const easings = {
  /** Courbe standard Material : accélération douce, décélération douce */
  standard: Easing.bezier(0.4, 0, 0.2, 1),
  /** Entrée rapide (éléments qui apparaissent) */
  decelerate: Easing.bezier(0, 0, 0.2, 1),
  /** Sortie rapide (éléments qui disparaissent) */
  accelerate: Easing.bezier(0.4, 0, 1, 1),
  /** Retour élastique léger (feedback de bouton) */
  emphasis: Easing.bezier(0.2, 0, 0, 1),
} as const;

export const springs = {
  /** Interpolation douce, très peu de rebond */
  gentle: { damping: 18, stiffness: 160, mass: 0.9 },
  /** Réaction vive pour les boutons */
  snappy: { damping: 15, stiffness: 220, mass: 0.7 },
  /** Rebond léger pour les cartes sélectionnées */
  bouncy: { damping: 12, stiffness: 240, mass: 0.6 },
  /** Retour très doux pour les transitions d'écran */
  soft: { damping: 22, stiffness: 120, mass: 1 },
} as const;

export type SpringConfig = (typeof springs)[keyof typeof springs];

/** Direction d'apparition d'un bloc de contenu. */
export type EnterDirection = 'up' | 'down' | 'left' | 'right' | 'none' | 'scale';

/** Calcule le décalage (translate) selon la direction d'entrée. */
export function getEnterOffset(direction: EnterDirection, distance: number) {
  switch (direction) {
    case 'up':
      return { x: 0, y: distance };
    case 'down':
      return { x: 0, y: -distance };
    case 'left':
      return { x: distance, y: 0 };
    case 'right':
      return { x: -distance, y: 0 };
    default:
      return { x: 0, y: 0 };
  }
}

/** Délai d'échelonnement par défaut entre deux éléments d'une liste. */
export const staggerDelay = 55;
