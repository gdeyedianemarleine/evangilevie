// ====================================================================
// ÉVANGILE CONNECT — MENUS PERSONNALISÉS PAR RÔLE
// Description pure (sans React) des sections de l'onglet « Menu » et du
// tiroir ☰. Chaque entrée déclare les permissions requises (au moins une) :
// ce qui n'est pas permis n'est PAS affiché. Testé dans __tests__/permissions.test.ts.
// ====================================================================

import type { Permission, DataScope } from './permissions';

export type MenuIconName =
  | 'UserRound'
  | 'ClipboardList'
  | 'BookmarkCheck'
  | 'Bell'
  | 'Sprout'
  | 'GraduationCap'
  | 'Settings2'
  | 'Globe2'
  | 'Megaphone'
  | 'CalendarClock'
  | 'HandHeart'
  | 'Sparkles'
  | 'Headphones'
  | 'UserCheck'
  | 'CalendarCheck'
  | 'Users'
  | 'Target'
  | 'Activity'
  | 'PlusCircle'
  | 'Send'
  | 'Radio'
  | 'UserPlus'
  | 'Mail'
  | 'Church'
  | 'Gauge'
  | 'BookOpen';

export type MenuTone = 'blue' | 'gold' | 'night' | 'green' | 'rose' | 'violet';

export interface MenuEntry {
  id: string;
  title: string;
  subtitle: string;
  icon: MenuIconName;
  tone: MenuTone;
  /** Route Expo Router (absente pour une action). */
  href?: string;
  /** Action spéciale gérée par le composant (ex. création rapide). */
  action?: 'quick-create';
  /** Au moins une de ces permissions est requise. Vide = tout utilisateur connecté. */
  requires?: Permission[];
}

export interface MenuSection {
  id: 'mine' | 'church-life' | 'evangelism' | 'communication' | 'administration';
  title: string;
  entries: MenuEntry[];
}

export interface MenuContext {
  can: (permission: Permission) => boolean;
  hasChurch: boolean;
  peopleScope: DataScope;
  followUpsScope: DataScope;
}

const PEOPLE_SUBTITLE: Record<DataScope, string> = {
  none: '',
  own: 'Mes rencontres & consentements',
  group: 'Rencontres de mes équipes',
  all: "Toutes les fiches de l'église",
};

const FOLLOWUPS_TEAM_SUBTITLE: Record<DataScope, string> = {
  none: '',
  own: '',
  group: 'Suivis de mes équipes',
  all: "Suivis de toute l'église",
};

/** Construit les sections du menu visibles pour le rôle courant. */
export function buildMenuSections(ctx: MenuContext): MenuSection[] {
  const sections: MenuSection[] = [
    {
      id: 'mine',
      title: 'Mon espace',
      entries: [
        { id: 'profile', title: 'Mon profil', subtitle: 'Informations & préférences', icon: 'UserRound', tone: 'blue', href: '/(app)/(tabs)/profile', requires: ['profile.edit'] },
        { id: 'my-followups', title: 'Mes suivis', subtitle: 'Appels, visites & prières à faire', icon: 'ClipboardList', tone: 'green', href: '/(app)/follow-ups', requires: ['followups.view_own'] },
        { id: 'favorites', title: 'Versets favoris', subtitle: 'Ma collection biblique', icon: 'BookmarkCheck', tone: 'gold', href: '/(app)/(tabs)/bible?tab=favorites', requires: ['bible.favorites'] },
        { id: 'notifications', title: 'Notifications', subtitle: 'Alertes & rappels', icon: 'Bell', tone: 'violet', href: '/(app)/notifications', requires: ['notifications.view'] },
        { id: 'growth', title: 'Croissance spirituelle', subtitle: 'Journal & compagnon', icon: 'Sprout', tone: 'green', href: '/(space)/growth', requires: ['growth.use'] },
        { id: 'courses', title: 'Cours bibliques', subtitle: "Parcours d'affermissement", icon: 'GraduationCap', tone: 'violet', href: '/(space)/courses', requires: ['growth.use'] },
        { id: 'quiz', title: 'Quiz biblique', subtitle:'Solo, duels et équipes', icon: 'Sparkles', tone:'blue', href:'/public/quiz' },
        { id: 'stories', title: 'Récits animés', subtitle:'Pour enfants, jeunes et adultes', icon: 'BookOpen', tone:'blue', href:'/public/stories' },
        { id: 'community', title: 'Témoignages et directs', subtitle:'Encouragements et prières vocales', icon: 'Globe2', tone:'blue', href:'/public/community' },
        { id: 'prayers', title: 'Mur de prière', subtitle: 'Confier un sujet et prier ensemble', icon: 'Sparkles', tone: 'gold', href: '/public/prayers' },
        { id: 'discover', title: 'Découvrir l’application', subtitle: 'La mission de Lebest Corporation', icon: 'Globe2', tone: 'blue', href: '/public/discover' },
        { id: 'public-space', title: 'Espace découverte', subtitle: 'Fil public, Bible & prédications', icon: 'Globe2', tone: 'blue', href: '/(space)', requires: ['feed.view'] },
        { id: 'account', title: 'Compte & sécurité', subtitle: 'Mot de passe, affichage', icon: 'Settings2', tone: 'night', href: '/(space)/settings', requires: ['profile.edit'] },
      ],
    },
    {
      id: 'church-life',
      title: "Vie de l'église",
      entries: [
        { id: 'announcements', title: 'Annonces', subtitle: "Nouvelles & profil de l'église", icon: 'Megaphone', tone: 'gold', href: '/(app)/announcements', requires: ['announcements.view'] },
        { id: 'calendar', title: 'Calendrier', subtitle: 'Cultes, réunions & présences', icon: 'CalendarClock', tone: 'blue', href: '/(app)/calendar', requires: ['calendar.view'] },
        { id: 'pastoral', title: 'Prière & soin pastoral', subtitle: 'Requêtes & écoute', icon: 'Sparkles', tone: 'gold', href: '/(app)/pastoral-care', requires: ['pastoral.request'] },
        { id: 'sermons', title: 'Prédications', subtitle: 'Messages audio & vidéo', icon: 'Headphones', tone: 'violet', href: '/(space)/sermons', requires: ['media.view'] },
        { id: 'resources', title: 'Ressources & dons', subtitle: 'Études, dîmes & offrandes', icon: 'HandHeart', tone: 'rose', href: '/(app)/resources-giving', requires: ['giving.view'] },
      ],
    },
    {
      id: 'evangelism',
      title: 'Évangélisation',
      entries: [
        { id: 'people', title: 'Personnes rencontrées', subtitle: PEOPLE_SUBTITLE[ctx.peopleScope], icon: 'UserCheck', tone: 'blue', href: '/(app)/(tabs)/people', requires: ['people.view_own'] },
        { id: 'team-followups', title: 'Suivis', subtitle: FOLLOWUPS_TEAM_SUBTITLE[ctx.followUpsScope], icon: 'CalendarCheck', tone: 'green', href: '/(app)/follow-ups?scope=all', requires: ['followups.view_group', 'followups.view_all'] },
        { id: 'groups', title: 'Équipes', subtitle: "Équipes d'évangélisation", icon: 'Users', tone: 'night', href: '/(app)/(tabs)/groups', requires: ['groups.view'] },
        { id: 'campaigns', title: 'Campagnes & sorties', subtitle: 'Missions, participants, comptes rendus', icon: 'Target', tone: 'gold', href: '/(app)/(tabs)/campaigns', requires: ['campaigns.view'] },
        { id: 'activities', title: 'Activités du terrain', subtitle: 'Vue d’ensemble de la mission', icon: 'Activity', tone: 'blue', href: '/(app)/(tabs)/activities', requires: ['campaigns.view'] },
        { id: 'team-stats', title: 'Statistiques de mes équipes', subtitle: 'Rencontres, suivis, sorties', icon: 'Gauge', tone: 'green', href: '/(app)/(tabs)/dashboard', requires: ['dashboard.stats_team'] },
        { id: 'quick-create', title: 'Création rapide', subtitle: 'Rencontre, suivi, sortie…', icon: 'PlusCircle', tone: 'blue', action: 'quick-create', requires: ['people.create', 'campaigns.create', 'groups.create'] },
      ],
    },
    {
      id: 'communication',
      title: 'Communication',
      entries: [
        { id: 'publish', title: 'Publier une annonce', subtitle: 'Église ou équipe', icon: 'Megaphone', tone: 'gold', href: '/(app)/announcements', requires: ['announcements.publish', 'announcements.publish_group'] },
        { id: 'broadcast', title: 'Messages aux personnes rencontrées', subtitle: 'Exhortations & versets (avec consentement)', icon: 'Send', tone: 'green', href: '/(app)/evangelized-messages', requires: ['messages.broadcast'] },
        { id: 'media-admin', title: 'Médias & directs', subtitle: 'Programme et modération du chat', icon: 'Radio', tone: 'rose', href: '/(app)/media/schedule', requires: ['media.manage', 'media.moderate_chat'] },
      ],
    },
    {
      id: 'administration',
      title: "Administration de l'église",
      entries: [
        { id: 'members', title: 'Membres & rôles', subtitle: 'Approbations, rôles, suspensions', icon: 'UserPlus', tone: 'blue', href: '/(app)/church/members', requires: ['members.view'] },
        { id: 'invitations', title: 'Invitations', subtitle: "Codes d'invitation en cours", icon: 'Mail', tone: 'violet', href: '/(app)/church/members?tab=invitations', requires: ['members.invite'] },
        { id: 'settings', title: "Paramètres de l'église", subtitle: 'Identité, coordonnées, bannière', icon: 'Church', tone: 'night', href: '/(app)/church/settings', requires: ['church.settings'] },
        { id: 'dashboard', title: 'Tableau de bord', subtitle: "Statistiques de l'église", icon: 'Gauge', tone: 'green', href: '/(app)/(tabs)/dashboard', requires: ['dashboard.stats_church'] },
      ],
    },
  ];

  return sections
    .map((section) => ({
      ...section,
      entries: section.entries.filter((entry) => {
        if (!entry.requires || entry.requires.length === 0) return true;
        if (!entry.requires.some((p) => ctx.can(p))) return false;
        // Le tableau d'équipe est remplacé par le tableau de bord d'église chez l'admin.
        if (entry.id === 'team-stats' && ctx.can('dashboard.stats_church')) return false;
        return true;
      }),
    }))
    .filter((section) => section.entries.length > 0);
}

/** Toutes les routes référencées par le menu (contrôle « aucun écran orphelin »). */
export function menuRoutes(sections: MenuSection[]): string[] {
  return sections.flatMap((s) => s.entries.map((e) => e.href).filter((h): h is string => Boolean(h)));
}
