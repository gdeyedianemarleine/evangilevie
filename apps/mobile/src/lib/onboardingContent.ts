// ====================================================================
// ÉVANGILE CONNECT — CONTENU DE L'ONBOARDING (4 écrans, logique pure)
// Textes et versets (domaine public, Louis Segond 1910). Les photos sont
// associées par clé (src/lib/brandImages.ts) pour rester testables.
// ====================================================================

export type OnboardingIcon = 'bible' | 'community' | 'events' | 'impact';

export interface OnboardingSlide {
  key: string;
  icon: OnboardingIcon;
  /** Petit libellé or au-dessus du titre */
  kicker: string;
  title: string;
  body: string;
  verse: string;
  reference: string;
  image: 'onboardingWord' | 'onboardingCommunity' | 'onboardingEvents' | 'onboardingImpact';
}

export const ONBOARDING_SLIDES: readonly OnboardingSlide[] = [
  {
    key: 'word',
    icon: 'bible',
    kicker: 'La Parole de Dieu',
    title: 'Restez connecté à la Parole',
    body: 'Accédez à la Bible, aux prédications audio et vidéo, aux enseignements et laissez la Parole de Dieu transformer votre vie.',
    verse: 'Ta parole est une lampe à mes pieds et une lumière sur mon sentier.',
    reference: 'Psaume 119:105',
    image: 'onboardingWord',
  },
  {
    key: 'community',
    icon: 'community',
    kicker: 'Communauté',
    title: 'Vivez la communauté',
    body: 'Rejoignez votre église, participez aux groupes, aux événements et restez en contact avec vos frères et sœurs, où que vous soyez.',
    verse: "Car là où deux ou trois sont assemblés en mon nom, je suis au milieu d'eux.",
    reference: 'Matthieu 18:20',
    image: 'onboardingCommunity',
  },
  {
    key: 'events',
    icon: 'events',
    kicker: 'Événements',
    title: 'Restez informé de vos événements',
    body: 'Découvrez les cultes, réunions, formations et activités de votre église. Ne manquez plus aucune occasion de servir et de grandir.',
    verse: 'Tout a son temps, et il y a un temps pour chaque chose.',
    reference: 'Ecclésiaste 3:1',
    image: 'onboardingEvents',
  },
  {
    key: 'impact',
    icon: 'impact',
    kicker: 'Mission',
    title: "Un impact au-delà des murs de l'église",
    body: "Ensemble, faisons rayonner l'Évangile et transformons des vies, dans nos familles, nos quartiers et toute l'Afrique.",
    verse: 'Allez donc, et faites de toutes les nations des disciples.',
    reference: 'Matthieu 28:19',
    image: 'onboardingImpact',
  },
] as const;

/** Libellé du compteur « 1 / 4 ». */
export function onboardingCounter(index: number, total = ONBOARDING_SLIDES.length): string {
  const safe = Math.min(Math.max(index, 0), Math.max(total - 1, 0));
  return `${safe + 1} / ${total}`;
}

/** Vrai sur le dernier écran (le bouton devient « Commencer »). */
export function isLastOnboardingSlide(index: number, total = ONBOARDING_SLIDES.length): boolean {
  return index >= total - 1;
}
