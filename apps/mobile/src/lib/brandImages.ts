// ====================================================================
// ÉVANGILE CONNECT — PHOTOGRAPHIES DE MARQUE (point d'entrée unique)
// Pour remplacer une photo par un original HD, déposez simplement le
// nouveau fichier sous le même nom dans assets/images/brand-photos/
// (JPEG recommandé, ~1080 px de large minimum) : aucun code à modifier.
// ====================================================================

import type { ImageSourcePropType } from 'react-native';

export const BRAND_IMAGES = {
  /** Écran d'accueil / bienvenue (avant connexion) et en-têtes d'authentification */
  welcomeHero: require('../../assets/images/brand-photos/welcome-hero.jpg') as ImageSourcePropType,
  /** Ville de nuit avec église (bas du splash) */
  splashCity: require('../../assets/images/brand-photos/splash-city.jpg') as ImageSourcePropType,
  /** Église illuminée au crépuscule (splash officiel avec assemblée en prière) */
  splashChurchDusk: require('../../assets/images/brand-photos/splash-church-dusk.jpg') as ImageSourcePropType,
  /** Ville et église au crépuscule (« Ensemble pour une église plus forte ») */
  splashCityDusk: require('../../assets/images/brand-photos/splash-city-dusk.jpg') as ImageSourcePropType,
  /** Avatar membre officiel (Jean-Baptiste Kouamé) */
  memberAvatar: require('../../assets/images/brand-photos/member-avatar.jpg') as ImageSourcePropType,
  /** Vignette officielle de l'assemblée locale */
  churchThumb: require('../../assets/images/brand-photos/church-thumb.jpg') as ImageSourcePropType,
  /** Vignette annonce réunion des jeunes */
  youthThumb: require('../../assets/images/brand-photos/youth-thumb.jpg') as ImageSourcePropType,
  /** Onboarding 1/4 — La Parole de Dieu */
  onboardingWord: require('../../assets/images/brand-photos/onboarding-1-parole.jpg') as ImageSourcePropType,
  /** Onboarding 2/4 — Communauté */
  onboardingCommunity: require('../../assets/images/brand-photos/onboarding-2-communaute.jpg') as ImageSourcePropType,
  /** Onboarding 3/4 — Événements */
  onboardingEvents: require('../../assets/images/brand-photos/onboarding-3-evenements.jpg') as ImageSourcePropType,
  /** Onboarding 4/4 — Impact / mission */
  onboardingImpact: require('../../assets/images/brand-photos/onboarding-4-impact.jpg') as ImageSourcePropType,
} as const;

export type BrandImageKey = keyof typeof BRAND_IMAGES;
