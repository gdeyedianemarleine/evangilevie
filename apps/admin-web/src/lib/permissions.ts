// ====================================================================
// ÉVANGILE CONNECT — MATRICE DES DROITS (WEB ADMIN) & SÉCURITÉ GRANULAIRE
// Même règle que l'application mobile : tout inscrit est membre par
// défaut ; seuls les administrateurs et pasteurs administrent leur église.
// ====================================================================

export type ChurchRole = 'super_admin' | 'admin' | 'group_leader' | 'member';

export const CHURCH_ROLES: ChurchRole[] = [
  'super_admin',
  'admin',
  'group_leader',
  'member',
];

export const DEFAULT_CHURCH_ROLE: ChurchRole = 'member';

export const ROLE_LABELS: Record<ChurchRole, string> = {
  super_admin: 'Super Administrateur',
  admin: 'Administrateur / Pasteur',
  group_leader: "Responsable d'équipe",
  member: 'Membre',
};

export const ROLE_DESCRIPTIONS: Record<ChurchRole, string> = {
  super_admin: 'Administration complète de cette église. Les accès à la plateforme sont attribués séparément.',
  admin: "Administre l'église, ses membres, ses publications et sa configuration.",
  group_leader: 'Anime une équipe, publie pour son groupe et encadre le suivi.',
  member: 'Participe à la mission et accède aux enseignements de son église.',
};

export interface Permissions {
  manageChurch: boolean;
  manageMembers: boolean;
  manageMedia: boolean;
  viewReports: boolean;
  createCampaign: boolean;
  createGroup: boolean;
  recordEncounter: boolean;
  planFollowUp: boolean;
  createReport: boolean;
  viewPeople: boolean;
  publishChurchContent: boolean;
  publishPublicContent: boolean;
  moderateContent: boolean;
  createChurch: boolean;
  exportData: boolean;
}

const NONE: Permissions = {
  manageChurch: false,
  manageMembers: false,
  manageMedia: false,
  viewReports: false,
  createCampaign: false,
  createGroup: false,
  recordEncounter: false,
  planFollowUp: false,
  createReport: false,
  viewPeople: false,
  publishChurchContent: false,
  publishPublicContent: false,
  moderateContent: false,
  createChurch: true,
  exportData: false,
};

const MEMBER: Permissions = {
  ...NONE,
  recordEncounter: true,
  planFollowUp: true,
  createReport: true,
  viewPeople: true,
};

const GROUP_LEADER: Permissions = {
  ...MEMBER,
  createCampaign: true,
  createGroup: true,
  publishChurchContent: true,
  publishPublicContent: false,
};

const ADMIN: Permissions = {
  ...GROUP_LEADER,
  manageChurch: true,
  manageMembers: true,
  manageMedia: true,
  viewReports: true,
  publishChurchContent: true,
  publishPublicContent: true,
  moderateContent: true,
  exportData: true,
};

export const CREATION_RIGHTS = [
  { id: 'people.create', field: 'recordEncounter', label: 'Enregistrer une rencontre' },
  { id: 'followups.create', field: 'planFollowUp', label: 'Planifier un suivi' },
  { id: 'campaigns.report', field: 'createReport', label: 'Déposer un compte rendu' },
  { id: 'campaigns.create', field: 'createCampaign', label: 'Créer une campagne' },
  { id: 'groups.create', field: 'createGroup', label: 'Créer un groupe' },
] as const;

export function getPermissions(role?: string | null, denied: readonly string[] = []): Permissions {
  const base = role === 'super_admin' || role === 'admin' ? ADMIN
    : role === 'group_leader' ? GROUP_LEADER : role === 'member' ? MEMBER : NONE;
  const result = { ...base };
  for (const right of CREATION_RIGHTS) {
    if (denied.includes(right.id)) result[right.field] = false;
  }
  return result;
}

export function hasRole(
  role: ChurchRole | string | null | undefined,
  allowed: ChurchRole[],
): boolean {
  if (!role) return false;
  const normalized = normalizeRole(role);
  return allowed.includes(normalized);
}

export const CHURCH_ADMIN_ROLES: ChurchRole[] = ['admin', 'super_admin'];

export function canManageChurch(role?: ChurchRole | string | null): boolean {
  return hasRole(role, CHURCH_ADMIN_ROLES);
}

export function canPublishPublicContent(role?: ChurchRole | string | null): boolean {
  return hasRole(role, ['admin', 'super_admin']);
}

export function canPublishChurchContent(role?: ChurchRole | string | null): boolean {
  return hasRole(role, ['admin', 'super_admin', 'group_leader']);
}

export function canModerateContent(role?: ChurchRole | string | null): boolean {
  return hasRole(role, ['admin', 'super_admin']);
}

export function canExportData(role?: ChurchRole | string | null): boolean {
  return hasRole(role, ['admin', 'super_admin']);
}

export function normalizeRole(role?: string | null): ChurchRole {
  if (role && (CHURCH_ROLES as string[]).includes(role)) {
    return role as ChurchRole;
  }
  return DEFAULT_CHURCH_ROLE;
}

export function getRoleLabel(role?: ChurchRole | string | null): string {
  return ROLE_LABELS[normalizeRole(role)];
}
