// ====================================================================
// ÉVANGILE CONNECT — IDENTITÉ VISUELLE DES ÉGLISES & GALERIE HD
// Chaque église dispose de sa propre identité visuelle (bannière HD de
// personnes physiques, palette chromatique, emblème et devise).
// Les images HD sont embarquées localement pour un affichage instantané
// même hors connexion, tout en supportant un logo/bannière externe (HTTPS).
// ====================================================================

import { ImageSourcePropType } from 'react-native';
import { Church } from '../types/database.types';

export type ChurchThemeId =
  | 'sanctuary_gold'
  | 'fellowship_royal'
  | 'worship_amber'
  | 'prayer_midnight'
  | 'mission_emerald';

export interface ChurchVisualPreset {
  id: ChurchThemeId;
  /** Valeur stockée dans `churches.logo_url` lorsqu'un thème intégré est choisi */
  token: `theme:${ChurchThemeId}`;
  label: string;
  subtitle: string;
  motto: string;
  banner: ImageSourcePropType;
  palette: readonly [string, string];
  accent: string;
  accentLight: string;
  badgeText: string;
}

/** Photographies HD locales de personnes physiques pour chaque écran du parcours */
export const SCREEN_HD_IMAGES = {
  welcome: require('../../assets/images/welcome_fellowship.jpg') as ImageSourcePropType,
  wordOfGod: require('../../assets/images/prayer_bible.jpg') as ImageSourcePropType,
  growTogether: require('../../assets/images/worship_assembly.jpg') as ImageSourcePropType,
  shareHope: require('../../assets/images/evangelism_mission.jpg') as ImageSourcePropType,
  features: require('../../assets/images/features_community.jpg') as ImageSourcePropType,
  publicHome: require('../../assets/images/pastor_sanctuary.jpg') as ImageSourcePropType,
  authLogin: require('../../assets/images/auth_login.jpg') as ImageSourcePropType,
  authRegister: require('../../assets/images/auth_register.jpg') as ImageSourcePropType,
} as const;

/** Les 5 identités visuelles d'église avec photographies HD de croyants africains */
export const CHURCH_VISUAL_PRESETS: readonly ChurchVisualPreset[] = [
  {
    id: 'sanctuary_gold',
    token: 'theme:sanctuary_gold',
    label: 'Sanctuaire & Pastorat',
    subtitle: 'Bleu nuit profond & Or spirituel',
    motto: 'Annoncer la Parole avec grâce et vérité',
    banner: require('../../assets/images/pastor_sanctuary.jpg'),
    palette: ['#14213D', '#D4A84F'] as const,
    accent: '#D4A84F',
    accentLight: '#FEF3C7',
    badgeText: '#92400E',
  },
  {
    id: 'fellowship_royal',
    token: 'theme:fellowship_royal',
    label: 'Communion & Famille',
    subtitle: 'Bleu royal & Accueil fraternel',
    motto: 'Une famille unie dans la foi et la joie du Christ',
    banner: require('../../assets/images/welcome_fellowship.jpg'),
    palette: ['#14213D', '#2563EB'] as const,
    accent: '#2563EB',
    accentLight: '#DBEAFE',
    badgeText: '#1E40AF',
  },
  {
    id: 'worship_amber',
    token: 'theme:worship_amber',
    label: 'Louange & Célébration',
    subtitle: 'Or vibrant & Assemblée en adoration',
    motto: 'Élever le nom du Seigneur d’un seul cœur',
    banner: require('../../assets/images/worship_assembly.jpg'),
    palette: ['#1E3A8A', '#D4A84F'] as const,
    accent: '#D97706',
    accentLight: '#FEF3C7',
    badgeText: '#92400E',
  },
  {
    id: 'prayer_midnight',
    token: 'theme:prayer_midnight',
    label: 'Prière & Parole Vivante',
    subtitle: 'Bleu saphir & Lumière des Écritures',
    motto: 'Enracinés dans la prière et la méditation biblique',
    banner: require('../../assets/images/prayer_bible.jpg'),
    palette: ['#0F172A', '#2563EB'] as const,
    accent: '#1D4ED8',
    accentLight: '#E0E7FF',
    badgeText: '#1E3A8A',
  },
  {
    id: 'mission_emerald',
    token: 'theme:mission_emerald',
    label: 'Mission & Évangélisation',
    subtitle: 'Espérance, terrain & accompagnement',
    motto: 'Aller vers chacun avec respect et amour fraternel',
    banner: require('../../assets/images/evangelism_mission.jpg'),
    palette: ['#14213D', '#15803D'] as const,
    accent: '#15803D',
    accentLight: '#DCFCE7',
    badgeText: '#166534',
  },
] as const;

export interface ResolvedChurchBranding {
  preset: ChurchVisualPreset;
  /** Source d'image prête pour `<Image source={...} />` (locale HD ou distante HTTPS) */
  bannerSource: ImageSourcePropType;
  /** URL distante éventuelle si l'église a configuré un logo HTTPS externe */
  customLogoUrl: string | null;
  displayName: string;
  palette: readonly [string, string];
  primaryColor: string;
  secondaryColor: string;
  accent: string;
  accentColor: string;
  accentLight: string;
  badgeText: string;
  badge: string;
  motto: string;
  welcomeMessage: string;
  serviceTimes: string;
  joinPolicy: 'invitation' | 'approval' | 'open';
  socialLinks: {
    facebook?: string | null;
    youtube?: string | null;
    whatsapp?: string | null;
    website?: string | null;
  };
}

export function encodePresetLogoUrl(id: ChurchThemeId): `theme:${ChurchThemeId}` {
  return `theme:${id}`;
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Choisit un thème par défaut cohérent selon la dénomination ou le nom/id de l'église,
 * afin que chaque église possède immédiatement sa propre identité visuelle distinctive.
 */
export function pickDefaultPreset(church?: {
  id?: string | null;
  name?: string | null;
  denomination?: string | null;
} | null): ChurchVisualPreset {
  if (!church) return CHURCH_VISUAL_PRESETS[0];
  const denom = (church.denomination || '').toLowerCase();
  if (denom.includes('pentec') || denom.includes('assembl')) {
    return CHURCH_VISUAL_PRESETS[2]; // worship_amber
  }
  if (denom.includes('baptist') || denom.includes('presbyt')) {
    return CHURCH_VISUAL_PRESETS[3]; // prayer_midnight
  }
  if (denom.includes('mission') || denom.includes('indep') || denom.includes('indép')) {
    return CHURCH_VISUAL_PRESETS[4]; // mission_emerald
  }
  const key = `${church.id || ''}:${church.name || ''}`;
  if (!key.trim() || key === ':') return CHURCH_VISUAL_PRESETS[0];
  const idx = hashString(key) % CHURCH_VISUAL_PRESETS.length;
  return CHURCH_VISUAL_PRESETS[idx];
}

/**
 * Résout l'identité visuelle complète d'une église à partir de son enregistrement.
 * Supporte :
 * - `logo_url = "theme:<id>"` (thème HD intégré choisi par l'administrateur)
 * - `logo_url = "https://..."` (image personnalisée hébergée)
 * - `logo_url = null` (attribution déterministe selon l'identité de l'église)
 */
export function resolveChurchBranding(
  church?: Partial<Church> | {
    id?: string | null;
    name?: string | null;
    denomination?: string | null;
    description?: string | null;
    logo_url?: string | null;
    settings?: {
      branding?: {
        display_name?: string | null;
        primary_color?: string | null;
        secondary_color?: string | null;
        accent_color?: string | null;
        cover_url?: string | null;
        welcome_message?: string | null;
        service_times?: string | null;
        join_policy?: 'invitation' | 'approval' | 'open' | null;
        social_links?: {
          facebook?: string | null;
          youtube?: string | null;
          whatsapp?: string | null;
          website?: string | null;
        } | null;
      };
      [key: string]: unknown;
    } | null;
  } | null,
): ResolvedChurchBranding {
  const rawLogo = church?.logo_url?.trim() || '';
  const customBranding = church?.settings?.branding;
  let preset = pickDefaultPreset(church);
  let customLogoUrl: string | null = null;

  if (rawLogo.startsWith('theme:')) {
    const id = rawLogo.slice('theme:'.length) as ChurchThemeId;
    const found = CHURCH_VISUAL_PRESETS.find((p) => p.id === id);
    if (found) preset = found;
  } else if (/^https?:\/\//i.test(rawLogo)) {
    customLogoUrl = rawLogo;
  }

  const coverUrl = customBranding?.cover_url?.trim();
  const bannerSource: ImageSourcePropType =
    coverUrl && /^https?:\/\//i.test(coverUrl)
      ? { uri: coverUrl }
      : customLogoUrl
        ? { uri: customLogoUrl }
        : preset.banner;

  const motto = church?.description?.trim()
    ? church.description.trim()
    : preset.motto;

  const badge = church?.denomination?.trim()
    ? church.denomination.trim()
    : preset.label;

  const displayName =
    customBranding?.display_name?.trim() ||
    church?.name?.trim() ||
    'Évangile Connect';

  const primaryColor = customBranding?.primary_color?.trim() || preset.palette[1] || '#2563EB';
  const secondaryColor = customBranding?.secondary_color?.trim() || preset.palette[0] || '#14213D';
  const accentColor = customBranding?.accent_color?.trim() || preset.accent;

  const welcomeMessage =
    customBranding?.welcome_message?.trim() ||
    `Bienvenue dans l'espace de ${displayName}. Que la paix et la grâce du Seigneur vous accompagnent.`;

  const serviceTimes =
    customBranding?.service_times?.trim() ||
    'Culte dominical : 09h00 · Intercession : Mercredi 18h30';

  const joinPolicy = customBranding?.join_policy || 'approval';
  const socialLinks = customBranding?.social_links || {};

  return {
    preset,
    bannerSource,
    customLogoUrl,
    displayName,
    palette: [secondaryColor, primaryColor] as const,
    primaryColor,
    secondaryColor,
    accent: accentColor,
    accentColor,
    accentLight: preset.accentLight,
    badgeText: preset.badgeText,
    badge,
    motto,
    welcomeMessage,
    serviceTimes,
    joinPolicy,
    socialLinks,
  };
}
