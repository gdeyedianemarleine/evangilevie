// ====================================================================
// ÉVANGILE CONNECT — MATRICE DES DROITS (RBAC) & SÉCURITÉ GRANULAIRE
//
// SOURCE UNIQUE des droits côté application. Elle reflète les politiques
// RLS de Supabase (supabase/migrations) — la RLS reste l'AUTORITÉ : le
// front masque ce qui n'est pas permis et refuse les mutations avant
// l'appel réseau (défense en profondeur), mais n'accorde jamais rien.
//
// Rôles réels (contrainte CHECK de church_members.role) :
//   super_admin · admin (pasteur / administrateur) · group_leader · member
// Les rôles de plateforme SaaS (saas_super_admins) sont distincts et ne
// donnent aucun droit dans une église.
//
// Règle fondamentale : toute inscription est MEMBRE par défaut ; un rôle
// inconnu retombe sur « member » ; sans église active, seuls les droits
// personnels (Bible, médias publics, profil…) s'appliquent.
// ====================================================================

export type ChurchRole = 'super_admin' | 'admin' | 'group_leader' | 'member';

export const CHURCH_ROLES: ChurchRole[] = ['super_admin', 'admin', 'group_leader', 'member'];

/** Rôle attribué par défaut à toute inscription. */
export const DEFAULT_CHURCH_ROLE: ChurchRole = 'member';

export const ROLE_LABELS: Record<ChurchRole, string> = {
  super_admin: 'Super Administrateur',
  admin: 'Administrateur / Pasteur',
  group_leader: "Responsable d'équipe",
  member: 'Membre',
};

/** Libellé court (badge) du rôle, en français. */
export const ROLE_BADGES: Record<ChurchRole, string> = {
  super_admin: 'Super admin',
  admin: 'Pasteur · Admin',
  group_leader: 'Responsable',
  member: 'Membre',
};

export const ROLE_DESCRIPTIONS: Record<ChurchRole, string> = {
  super_admin: 'Administration complète de cette église. Les accès à la plateforme sont attribués séparément.',
  admin: "Administre l'église, ses membres, ses publications et sa configuration.",
  group_leader: 'Anime une équipe, publie pour son groupe et encadre le suivi.',
  member: 'Participe à la mission et accède aux enseignements de son église.',
};

// --------------------------------------------------------------------
// 1. PERMISSIONS FINES (par capacité)
// --------------------------------------------------------------------
export const PERMISSIONS = [
  // Personnes rencontrées (RLS ec_people_*)
  'people.view_own', // ses propres fiches (recorded_by / assigned_to)
  'people.view_group', // fiches des équipes que l'on dirige (is_group_leader)
  'people.view_all', // toutes les fiches de l'église (admin)
  'people.create',
  'people.edit',
  'people.anonymize', // suppression définitive d'une fiche (DELETE réservé admin ; l'effacement à la demande reste ouvert à l'auteur)
  'people.export',
  // Consentement (contact_consents : can_access_person)
  'consent.grant',
  'consent.revoke',
  // Suivis (follow_ups)
  'followups.view_own',
  'followups.view_group',
  'followups.view_all',
  'followups.create',
  'followups.assign', // attribuer un suivi à un autre membre
  'followups.delete',
  // Équipes d'évangélisation
  'groups.view',
  'groups.create',
  'groups.manage', // modifier une équipe (la sienne pour un responsable)
  'groups.manage_members',
  'groups.manage_all', // toutes les équipes de l'église (admin)
  // Campagnes & sorties
  'campaigns.view',
  'campaigns.create',
  'campaigns.manage',
  'campaigns.manage_all', // toutes les campagnes de l'église (admin)
  'campaigns.report', // rédiger un compte rendu
  'campaigns.review', // approuver / renvoyer un compte rendu (admin)
  'attendance.record', // émargement / feuilles de présence
  // Événements & calendrier
  'events.view',
  'events.create',
  'calendar.view', // agenda de l'église & présences (membre d'église)
  // Médias & directs
  'media.view',
  'media.manage',
  'media.moderate_chat',
  // Annonces
  'announcements.view',
  'announcements.publish_group', // annonce ciblée équipe / campagne
  'announcements.publish', // annonce à toute l'église
  'announcements.publish_public', // fil public (évangélisation externe)
  'announcements.moderate',
  // Messages aux personnes rencontrées
  'messages.person', // écrire à une personne depuis sa fiche
  'messages.broadcast', // diffusion à toutes les personnes reliées
  'messages.delete_any',
  // Soin pastoral
  'pastoral.request',
  'pastoral.view_team', // requêtes « équipe d'intercession »
  'pastoral.view_all', // toutes les requêtes (y compris « pasteurs uniquement »)
  'pastoral.manage',
  // Membres & rôles
  'members.view',
  'members.invite',
  'members.manage_roles',
  'members.suspend',
  // Église
  'church.settings',
  'church.audit',
  // Tableau de bord
  'dashboard.stats_team',
  'dashboard.stats_church',
  // Bible
  'bible.read',
  'bible.favorites',
  'bible.share_church',
  // Fil social
  'feed.view',
  'feed.post',
  'feed.moderate',
  // Espace personnel
  'profile.edit',
  'notifications.view',
  'growth.use',
  'giving.view',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Droits personnels — valables même sans église rattachée. */
const PERSONAL: Permission[] = [
  'bible.read',
  'bible.favorites',
  'media.view',
  'feed.view',
  'feed.post',
  'profile.edit',
  'notifications.view',
  'growth.use',
  'events.view',
];

/** Membre simple : ne voit que SES personnes rencontrées et SES suivis. */
const MEMBER_PERMS: Permission[] = [
  ...PERSONAL,
  'people.view_own',
  'people.create',
  'people.edit',
  'consent.grant',
  'consent.revoke',
  'followups.view_own',
  'followups.create',
  'groups.view',
  'campaigns.view',
  'campaigns.report',
  'calendar.view',
  'announcements.view',
  'messages.person',
  'pastoral.request',
  'bible.share_church',
  'giving.view',
];

/** Responsable d'équipe : périmètre de SES équipes et campagnes. */
const GROUP_LEADER_PERMS: Permission[] = [
  ...MEMBER_PERMS,
  'people.view_group',
  'followups.view_group',
  'followups.assign',
  'groups.create',
  'groups.manage',
  'groups.manage_members',
  'campaigns.create',
  'campaigns.manage',
  'attendance.record',
  'events.create',
  'announcements.publish_group',
  'messages.broadcast',
  'pastoral.view_team',
  'pastoral.manage',
  'dashboard.stats_team',
];

/** Administrateur / pasteur : toute l'église. */
const ADMIN_PERMS: Permission[] = [
  ...GROUP_LEADER_PERMS,
  'people.view_all',
  'people.anonymize',
  'people.export',
  'followups.view_all',
  'followups.delete',
  'groups.manage_all',
  'campaigns.manage_all',
  'campaigns.review',
  'media.manage',
  'media.moderate_chat',
  'announcements.publish',
  'announcements.publish_public',
  'announcements.moderate',
  'messages.delete_any',
  'pastoral.view_all',
  'members.view',
  'members.invite',
  'members.manage_roles',
  'members.suspend',
  'church.settings',
  'church.audit',
  'dashboard.stats_church',
  'feed.moderate',
];

/** Matrice rôle → ensemble de permissions (figée). */
export const ROLE_PERMISSIONS: Readonly<Record<ChurchRole, ReadonlySet<Permission>>> = Object.freeze({
  member: new Set(MEMBER_PERMS),
  group_leader: new Set(GROUP_LEADER_PERMS),
  admin: new Set(ADMIN_PERMS),
  super_admin: new Set(ADMIN_PERMS),
});

/** Permissions d'un utilisateur sans église active (fidèle indépendant). */
export const NO_CHURCH_PERMISSIONS: ReadonlySet<Permission> = new Set(PERSONAL);

export interface PermissionContext {
  /** Faux si l'utilisateur n'a aucune église active : droits personnels uniquement. */
  hasChurch?: boolean;
  denied?: readonly string[];
}

/** Vrai si le rôle dispose de la permission (dans l'église active). */
export function can(
  role: ChurchRole | string | null | undefined,
  permission: Permission,
  context: PermissionContext = {},
): boolean {
  if (context.hasChurch === false) return NO_CHURCH_PERMISSIONS.has(permission);
  return ROLE_PERMISSIONS[normalizeRole(role)].has(permission) && !context.denied?.includes(permission);
}

/** Vrai si au moins une des permissions est accordée. */
export function canAny(
  role: ChurchRole | string | null | undefined,
  permissions: Permission[],
  context: PermissionContext = {},
): boolean {
  return permissions.some((p) => can(role, p, context));
}

/** Liste triée des permissions d'un rôle (affichage, tests). */
export function permissionsFor(role: ChurchRole | string | null | undefined, context: PermissionContext = {}): Permission[] {
  return PERMISSIONS.filter((p) => can(role, p, context));
}

export type DataScope = 'none' | 'own' | 'group' | 'all';

/** Périmètre de visibilité des personnes rencontrées (aligné sur ec_people_select). */
export function peopleScope(role: ChurchRole | string | null | undefined, context: PermissionContext = {}): DataScope {
  if (can(role, 'people.view_all', context)) return 'all';
  if (can(role, 'people.view_group', context)) return 'group';
  if (can(role, 'people.view_own', context)) return 'own';
  return 'none';
}

/** Périmètre de visibilité des suivis (aligné sur ec_follow_ups_select). */
export function followUpsScope(role: ChurchRole | string | null | undefined, context: PermissionContext = {}): DataScope {
  if (can(role, 'followups.view_all', context)) return 'all';
  if (can(role, 'followups.view_group', context)) return 'group';
  if (can(role, 'followups.view_own', context)) return 'own';
  return 'none';
}

/** Erreur levée quand une action n'est pas permise (avant tout appel réseau). */
export class PermissionDeniedError extends Error {
  readonly code = '42501';
  readonly permission: Permission;
  constructor(permission: Permission) {
    // Le message contient « permission denied » : toUserMessage() le traduit
    // en « Vous n'avez pas les droits nécessaires pour cette action. »
    super(`permission denied: ${permission}`);
    this.name = 'PermissionDeniedError';
    this.permission = permission;
  }
}

/** Lève PermissionDeniedError si la permission n'est pas accordée. */
export function assertCan(
  role: ChurchRole | string | null | undefined,
  permission: Permission,
  context: PermissionContext = {},
): void {
  if (!can(role, permission, context)) throw new PermissionDeniedError(permission);
}

// --------------------------------------------------------------------
// 2. API HISTORIQUE (rétrocompatibilité) — dérivée de la matrice
// --------------------------------------------------------------------
export interface Permissions {
  /** Configurer l'église (identité, contacts, activation) */
  manageChurch: boolean;
  /** Inviter / approuver / supprimer des membres et attribuer les rôles */
  manageMembers: boolean;
  /** Gérer la bibliothèque média de l'église */
  manageMedia: boolean;
  /** Consulter les rapports, statistiques et journal d'audit */
  viewReports: boolean;
  /** Créer des campagnes et des sorties */
  createCampaign: boolean;
  /** Créer et piloter des équipes d'évangélisation */
  createGroup: boolean;
  /** Enregistrer une personne rencontrée et gérer le consentement */
  recordEncounter: boolean;
  /** Consulter les fiches des personnes rencontrées */
  viewPeople: boolean;
  /** Publier du contenu communautaire privé (messages d'église, enseignements internes) */
  publishChurchContent: boolean;
  /** Publier du contenu sur le fil public (ouvert à tous / évangélisation externe) */
  publishPublicContent: boolean;
  /** Modération pastorale (masquer/supprimer publications et commentaires) */
  moderateContent: boolean;
  /** Droit de créer une église (réservé aux utilisateurs authentifiés) */
  createChurch: boolean;
  /** Exporter des données personnelles (restreint et tracé) */
  exportData: boolean;
}

function legacyPermissions(role: ChurchRole | string | null | undefined, context: PermissionContext = {}): Permissions {
  const c = (p: Permission) => can(role, p, context);
  return {
    manageChurch: c('church.settings'),
    manageMembers: c('members.manage_roles'),
    manageMedia: c('media.manage'),
    viewReports: c('dashboard.stats_church'),
    createCampaign: c('campaigns.create'),
    createGroup: c('groups.create'),
    recordEncounter: c('people.create'),
    viewPeople: c('people.view_own'),
    publishChurchContent: c('announcements.publish_group') || c('announcements.publish'),
    publishPublicContent: c('announcements.publish_public'),
    moderateContent: c('announcements.moderate'),
    createChurch: true, // Tout utilisateur authentifié peut initier la création d'une église
    exportData: c('people.export'),
  };
}

/**
 * Matrice de résolution des droits selon le rôle.
 * Rôle inconnu ou absent => droits minimaux (membre).
 */
export function getPermissions(role?: ChurchRole | string | null, context: PermissionContext = {}): Permissions {
  return legacyPermissions(role, context);
}

/** Vrai si le rôle dispose d'au moins un des rôles autorisés. */
export function hasRole(role: ChurchRole | string | null | undefined, allowed: ChurchRole[]): boolean {
  if (!role) return false;
  return allowed.includes(normalizeRole(role));
}

/** Rôles autorisés à administrer une église. */
export const CHURCH_ADMIN_ROLES: ChurchRole[] = ['admin', 'super_admin'];

/** Vrai si l'utilisateur peut administrer l'église courante. */
export function canManageChurch(role?: ChurchRole | string | null): boolean {
  return Boolean(role) && can(role, 'church.settings');
}

/** Vrai si l'utilisateur peut diffuser des publications sur le fil public mondial. */
export function canPublishPublicContent(role?: ChurchRole | string | null): boolean {
  return Boolean(role) && can(role, 'announcements.publish_public');
}

/** Vrai si l'utilisateur peut publier des annonces ou enseignements privés dans son église. */
export function canPublishChurchContent(role?: ChurchRole | string | null): boolean {
  return Boolean(role) && (can(role, 'announcements.publish') || can(role, 'announcements.publish_group'));
}

/** Vrai si l'utilisateur peut modérer les publications et les commentaires. */
export function canModerateContent(role?: ChurchRole | string | null): boolean {
  return Boolean(role) && can(role, 'announcements.moderate');
}

/** Vrai si l'utilisateur a le droit d'exporter les fiches de données. */
export function canExportData(role?: ChurchRole | string | null): boolean {
  return Boolean(role) && can(role, 'people.export');
}

/**
 * Normalise un rôle brut issu de la base de données.
 * Toute valeur inconnue retombe sur le rôle par défaut : `member`.
 */
export function normalizeRole(role?: string | null): ChurchRole {
  if (!role) return DEFAULT_CHURCH_ROLE;
  const lower = role.toLowerCase().trim();
  if (lower === 'pastor') return 'admin';
  if (lower === 'team_leader' || lower === 'leader') return 'group_leader';
  if ((CHURCH_ROLES as string[]).includes(lower)) {
    return lower as ChurchRole;
  }
  return DEFAULT_CHURCH_ROLE;
}

/** Libellé lisible du rôle. */
export function getRoleLabel(role?: ChurchRole | string | null): string {
  return ROLE_LABELS[normalizeRole(role)];
}

/** Libellé court (badge) du rôle. */
export function getRoleBadge(role?: ChurchRole | string | null): string {
  return ROLE_BADGES[normalizeRole(role)];
}
