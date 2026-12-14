// ====================================================================
// Matrice granulaire des permissions (src/lib/permissions.ts) et menus
// par rôle (src/lib/menuConfig.ts) — alignées sur les politiques RLS.
// ====================================================================
import {
  assertCan,
  can,
  canAny,
  CHURCH_ROLES,
  ChurchRole,
  followUpsScope,
  getPermissions,
  getRoleBadge,
  NO_CHURCH_PERMISSIONS,
  peopleScope,
  Permission,
  PermissionDeniedError,
  PERMISSIONS,
  permissionsFor,
  ROLE_PERMISSIONS,
} from '../src/lib/permissions';
import { buildMenuSections, menuRoutes, MenuSection } from '../src/lib/menuConfig';
import { toUserMessage } from '../src/lib/errors';

const ADMINS: ChurchRole[] = ['admin', 'super_admin'];

/** Matrice attendue rôle × permissions clés (✓ = accordé). */
const EXPECTED: Array<[Permission, Record<ChurchRole, boolean>]> = [
  ['people.view_own', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['people.view_group', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['people.view_all', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['people.create', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['people.anonymize', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['people.export', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['consent.grant', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['consent.revoke', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['followups.view_own', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['followups.view_group', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['followups.view_all', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['followups.assign', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['groups.view', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['groups.create', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['groups.manage_members', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['groups.manage_all', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['campaigns.view', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['campaigns.create', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['campaigns.report', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['campaigns.review', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['attendance.record', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['events.view', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['events.create', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['media.view', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['media.manage', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['media.moderate_chat', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['announcements.view', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['announcements.publish_group', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['announcements.publish', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['announcements.publish_public', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['messages.broadcast', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['pastoral.request', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['pastoral.view_team', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['pastoral.view_all', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['members.view', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['members.invite', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['members.manage_roles', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['members.suspend', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['church.settings', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['dashboard.stats_team', { member: false, group_leader: true, admin: true, super_admin: true }],
  ['dashboard.stats_church', { member: false, group_leader: false, admin: true, super_admin: true }],
  ['bible.share_church', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['feed.post', { member: true, group_leader: true, admin: true, super_admin: true }],
  ['feed.moderate', { member: false, group_leader: false, admin: true, super_admin: true }],
];

describe('Matrice rôles × permissions', () => {
  it.each(EXPECTED)('%s', (permission, byRole) => {
    for (const role of CHURCH_ROLES) {
      expect({ role, permission, granted: can(role, permission) }).toEqual({ role, permission, granted: byRole[role] });
    }
  });

  it('chaque rôle supérieur inclut les droits du rôle inférieur (hiérarchie monotone)', () => {
    const order: ChurchRole[] = ['member', 'group_leader', 'admin', 'super_admin'];
    for (let i = 1; i < order.length; i++) {
      const lower = ROLE_PERMISSIONS[order[i - 1]];
      const upper = ROLE_PERMISSIONS[order[i]];
      lower.forEach((p) => expect(upper.has(p)).toBe(true));
    }
  });

  it('toutes les permissions déclarées sont valides et accordées au moins à l’admin', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
    ROLE_PERMISSIONS.admin.forEach((p) => expect(PERMISSIONS).toContain(p));
    PERMISSIONS.forEach((p) => expect(can('admin', p)).toBe(true));
  });

  it('un membre simple ne peut ni gérer les rôles, ni inviter, ni configurer l’église', () => {
    expect(can('member', 'members.manage_roles')).toBe(false);
    expect(can('member', 'members.invite')).toBe(false);
    expect(can('member', 'members.suspend')).toBe(false);
    expect(can('member', 'church.settings')).toBe(false);
    expect(can('member', 'dashboard.stats_church')).toBe(false);
  });

  it('un responsable d’équipe n’administre pas l’église et ne modère pas le chat des directs', () => {
    expect(can('group_leader', 'members.manage_roles')).toBe(false);
    expect(can('group_leader', 'church.settings')).toBe(false);
    expect(can('group_leader', 'media.moderate_chat')).toBe(false);
    expect(can('group_leader', 'announcements.publish')).toBe(false);
    expect(can('group_leader', 'announcements.publish_group')).toBe(true);
  });

  it('rôle inconnu ou falsifié => droits de membre uniquement', () => {
    for (const forged of ['hacker', 'owner', 'pasteur', '', null, undefined]) {
      expect(can(forged as any, 'members.manage_roles')).toBe(false);
      expect(can(forged as any, 'people.view_all')).toBe(false);
      expect(can(forged as any, 'people.view_own')).toBe(true);
    }
    // Alias historiques : pastor => admin, leader => group_leader
    expect(can('pastor', 'church.settings')).toBe(true);
    expect(can('leader', 'groups.create')).toBe(true);
  });

  it('sans église active : uniquement les droits personnels', () => {
    for (const role of CHURCH_ROLES) {
      expect(can(role, 'bible.read', { hasChurch: false })).toBe(true);
      expect(can(role, 'media.view', { hasChurch: false })).toBe(true);
      expect(can(role, 'people.view_own', { hasChurch: false })).toBe(false);
      expect(can(role, 'church.settings', { hasChurch: false })).toBe(false);
      expect(can(role, 'groups.view', { hasChurch: false })).toBe(false);
    }
    expect(permissionsFor('admin', { hasChurch: false })).toEqual(PERMISSIONS.filter((p) => NO_CHURCH_PERMISSIONS.has(p)));
  });

  it('périmètres de visibilité alignés sur la RLS (own / group / all)', () => {
    expect(peopleScope('member')).toBe('own');
    expect(peopleScope('group_leader')).toBe('group');
    ADMINS.forEach((r) => expect(peopleScope(r)).toBe('all'));
    expect(peopleScope('admin', { hasChurch: false })).toBe('none');
    expect(followUpsScope('member')).toBe('own');
    expect(followUpsScope('group_leader')).toBe('group');
    expect(followUpsScope('super_admin')).toBe('all');
  });

  it('canAny accorde si au moins une permission est présente', () => {
    expect(canAny('group_leader', ['dashboard.stats_church', 'dashboard.stats_team'])).toBe(true);
    expect(canAny('member', ['dashboard.stats_church', 'dashboard.stats_team'])).toBe(false);
  });

  it('assertCan bloque la mutation avant tout appel réseau avec un message compréhensible', () => {
    expect(() => assertCan('admin', 'members.manage_roles')).not.toThrow();
    let error: unknown;
    try {
      assertCan('member', 'members.manage_roles');
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(PermissionDeniedError);
    expect((error as PermissionDeniedError).permission).toBe('members.manage_roles');
    expect(toUserMessage(error)).toMatch(/droits/);
  });

  it('API historique dérivée de la matrice (rétrocompatibilité)', () => {
    expect(getPermissions('member').recordEncounter).toBe(true);
    expect(getPermissions('member').manageMembers).toBe(false);
    expect(getPermissions('group_leader').createCampaign).toBe(true);
    expect(getPermissions('group_leader').publishChurchContent).toBe(true);
    expect(getPermissions('admin').publishPublicContent).toBe(true);
    expect(getPermissions('admin', { hasChurch: false }).manageChurch).toBe(false);
    expect(getRoleBadge('admin')).toBe('Pasteur · Admin');
    expect(getRoleBadge('inconnu')).toBe('Membre');
  });
});

describe('Menus personnalisés par rôle', () => {
  const ctxFor = (role: ChurchRole | null) => {
    const hasChurch = role !== null;
    const r = role ?? 'member';
    return {
      can: (p: Permission) => can(r, p, { hasChurch }),
      hasChurch,
      peopleScope: peopleScope(r, { hasChurch }),
      followUpsScope: followUpsScope(r, { hasChurch }),
    };
  };
  const sectionIds = (sections: MenuSection[]) => sections.map((s) => s.id);
  const entryIds = (sections: MenuSection[]) => sections.flatMap((s) => s.entries.map((e) => e.id));

  it('membre simple : Mon espace, Vie de l’église, Évangélisation — sans communication ni administration', () => {
    const sections = buildMenuSections(ctxFor('member'));
    expect(sectionIds(sections)).toEqual(['mine', 'church-life', 'evangelism']);
    const ids = entryIds(sections);
    expect(ids).toEqual(expect.arrayContaining(['profile', 'my-followups', 'favorites', 'notifications', 'people', 'groups', 'campaigns']));
    expect(ids).not.toContain('team-followups');
    expect(ids).not.toContain('members');
    expect(ids).not.toContain('settings');
    expect(ids).not.toContain('team-stats');
  });

  it('responsable : suivis d’équipe, statistiques d’équipe et communication, sans administration', () => {
    const sections = buildMenuSections(ctxFor('group_leader'));
    expect(sectionIds(sections)).toEqual(['mine', 'church-life', 'evangelism', 'communication']);
    const ids = entryIds(sections);
    expect(ids).toEqual(expect.arrayContaining(['team-followups', 'team-stats', 'publish', 'broadcast']));
    expect(ids).not.toContain('media-admin');
    expect(ids).not.toContain('dashboard');
  });

  it('admin / pasteur : toutes les sections dont l’administration de l’église', () => {
    for (const role of ADMINS) {
      const sections = buildMenuSections(ctxFor(role));
      expect(sectionIds(sections)).toEqual(['mine', 'church-life', 'evangelism', 'communication', 'administration']);
      const ids = entryIds(sections);
      expect(ids).toEqual(expect.arrayContaining(['members', 'invitations', 'settings', 'dashboard', 'media-admin']));
      // Le tableau d'équipe est remplacé par le tableau de bord d'église.
      expect(ids).not.toContain('team-stats');
    }
  });

  it('fidèle sans église : Mon espace et prédications publiques uniquement', () => {
    const sections = buildMenuSections(ctxFor(null));
    expect(sectionIds(sections)).toEqual(['mine', 'church-life']);
    expect(sections[1].entries.map((e) => e.id)).toEqual(['sermons']);
    expect(entryIds(sections)).not.toContain('my-followups');
  });

  it('chaque entrée du menu est accessible au rôle qui la voit (aucun bouton mort)', () => {
    for (const role of CHURCH_ROLES) {
      const ctx = ctxFor(role);
      for (const section of buildMenuSections(ctx)) {
        for (const entry of section.entries) {
          expect(entry.href || entry.action).toBeTruthy();
          if (entry.requires?.length) expect(entry.requires.some((p) => ctx.can(p))).toBe(true);
        }
      }
    }
  });

  it('l’admin atteint tous les écrans de gestion depuis le menu', () => {
    const routes = menuRoutes(buildMenuSections(ctxFor('admin')));
    for (const route of [
      '/(app)/(tabs)/people',
      '/(app)/follow-ups',
      '/(app)/(tabs)/groups',
      '/(app)/(tabs)/campaigns',
      '/(app)/(tabs)/activities',
      '/(app)/(tabs)/dashboard',
      '/(app)/(tabs)/profile',
      '/(app)/church/members',
      '/(app)/church/settings',
      '/(app)/announcements',
      '/(app)/calendar',
      '/(app)/pastoral-care',
      '/(app)/resources-giving',
      '/(app)/notifications',
      '/(app)/evangelized-messages',
    ]) {
      expect(routes.some((r) => r === route || r.startsWith(route + '?'))).toBe(true);
    }
  });
});

describe('Restrictions individuelles par adhésion', () => {
  const rights: Permission[] = ['people.create', 'followups.create', 'groups.create', 'campaigns.create', 'campaigns.report'];
  it.each(rights)('retire uniquement %s sans changer le rôle', (right) => {
    const ctx = { hasChurch: true, denied: [right] };
    for (const role of CHURCH_ROLES) {
      expect(permissionsFor(role, ctx)).toEqual(permissionsFor(role).filter(p => p !== right));
      expect(() => assertCan(role, right, ctx)).toThrow(PermissionDeniedError);
    }
    expect(can('group_leader', right, { hasChurch: true })).toBe(true);
  });
  it('conserve la lecture et le retrait de consentement même sans droit de création', () => {
    const ctx = { hasChurch: true, denied: rights };
    expect(getPermissions('admin', ctx)).toMatchObject({ recordEncounter: false, createCampaign: false, createGroup: false, viewPeople: true });
    expect(can('member', 'consent.revoke', ctx)).toBe(true);
    expect(can('member', 'members.manage_roles', ctx)).toBe(false);
  });
});
