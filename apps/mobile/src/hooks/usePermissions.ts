import { useCallback, useMemo } from 'react';
import { useChurch } from './useChurch';
import { useAuth } from './useAuth';
import {
  assertCan,
  can as canFor,
  ChurchRole,
  DataScope,
  followUpsScope,
  getPermissions,
  getRoleBadge,
  getRoleLabel,
  peopleScope,
  Permission,
  Permissions,
  ROLE_DESCRIPTIONS,
} from '../lib/permissions';

export interface UsePermissionsResult {
  role: ChurchRole;
  roleLabel: string;
  /** Libellé court pour les badges (« Pasteur · Admin », « Responsable »…) */
  roleBadge: string;
  roleDescription: string;
  /** Une église active est sélectionnée */
  hasChurch: boolean;
  /** Vrai si la permission est accordée dans l'église active. */
  can: (permission: Permission) => boolean;
  /** Vrai si au moins une des permissions est accordée. */
  canAny: (permissions: Permission[]) => boolean;
  /** Lève une erreur « permission denied » si l'action n'est pas permise (à appeler avant toute mutation). */
  ensure: (permission: Permission) => void;
  peopleScope: DataScope;
  followUpsScope: DataScope;
  permissions: Permissions;
  /** Administrateur de l'église (admin ou super_admin) */
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isGroupLeader: boolean;
  isMember: boolean;
  canConfigureChurch: boolean;
  canManageMembers: boolean;
  canManageMedia: boolean;
  canViewReports: boolean;
  canCreateCampaign: boolean;
  canCreateGroup: boolean;
  canRecordEncounter: boolean;
  canViewPeople: boolean;
  loading: boolean;
}

/**
 * Hook de droits : expose le rôle de l'utilisateur dans l'église active,
 * `can(permission)` issu de la matrice unique (src/lib/permissions.ts)
 * et les indicateurs historiques dérivés de cette matrice.
 */
export function usePermissions(): UsePermissionsResult {
  const { activeRole, activeChurch, activeMembership, loading } = useChurch();
  const { user } = useAuth();
  const hasChurch = Boolean(activeChurch && activeMembership && activeMembership.user_id === user?.id);
  const denied = activeMembership?.denied_permissions;

  const can = useCallback((permission: Permission) => canFor(activeRole, permission, { hasChurch, denied }), [activeRole, hasChurch, denied]);
  const canAny = useCallback((list: Permission[]) => list.some((p) => canFor(activeRole, p, { hasChurch, denied })), [activeRole, hasChurch, denied]);
  const ensure = useCallback((permission: Permission) => assertCan(activeRole, permission, { hasChurch, denied }), [activeRole, hasChurch, denied]);

  return useMemo(() => {
    const permissions = getPermissions(activeRole, { hasChurch, denied });
    const isAdmin = can('church.settings');

    return {
      role: activeRole,
      roleLabel: !hasChurch ? 'Fidèle indépendant' : getRoleLabel(activeRole),
      roleBadge: !hasChurch ? 'Fidèle indépendant' : getRoleBadge(activeRole),
      roleDescription: !hasChurch ? 'Utilisateur sans église locale rattachée' : ROLE_DESCRIPTIONS[activeRole],
      hasChurch,
      can,
      canAny,
      ensure,
      peopleScope: peopleScope(activeRole, { hasChurch, denied }),
      followUpsScope: followUpsScope(activeRole, { hasChurch, denied }),
      permissions,
      isAdmin,
      isSuperAdmin: hasChurch && activeRole === 'super_admin',
      isGroupLeader: hasChurch && activeRole === 'group_leader',
      isMember: !hasChurch || activeRole === 'member',
      canConfigureChurch: permissions.manageChurch,
      canManageMembers: permissions.manageMembers,
      canManageMedia: permissions.manageMedia,
      canViewReports: permissions.viewReports,
      canCreateCampaign: permissions.createCampaign,
      canCreateGroup: permissions.createGroup,
      canRecordEncounter: permissions.recordEncounter,
      canViewPeople: permissions.viewPeople,
      loading: loading || !user,
    };
  }, [activeRole, hasChurch, denied, loading, user, can, canAny, ensure]);
}
