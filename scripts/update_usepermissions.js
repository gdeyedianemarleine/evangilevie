const fs = require('fs');
let content = fs.readFileSync('apps/mobile/src/hooks/usePermissions.ts', 'utf8');

content = content.replace(
  'const { activeRole, activeMembership, loading } = useChurch();',
  'const { activeRole, activeMembership, activeChurch, isLambdaUser, loading } = useChurch();'
);

content = content.replace(
  `    const permissions = getPermissions(activeRole);
    const isAdmin = canManageChurch(activeRole);

    return {
      role: activeRole,
      roleLabel: getRoleLabel(activeRole),
      roleDescription: ROLE_DESCRIPTIONS[activeRole],
      permissions,
      isAdmin,
      isSuperAdmin: activeRole === 'super_admin',
      isGroupLeader: activeRole === 'group_leader',
      isMember: activeRole === 'member',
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
  }, [activeRole, loading, user, activeMembership]);`,
  `    const permissions = getPermissions(activeRole);
    const hasChurch = Boolean(activeChurch);
    const isAdmin = hasChurch && canManageChurch(activeRole);

    return {
      role: activeRole,
      roleLabel: !hasChurch ? 'Fidèle indépendant' : getRoleLabel(activeRole),
      roleDescription: !hasChurch
        ? 'Utilisateur sans église locale rattachée'
        : ROLE_DESCRIPTIONS[activeRole],
      permissions: !hasChurch
        ? {
            ...permissions,
            manageChurch: false,
            manageMembers: false,
            manageMedia: false,
            viewReports: false,
            createCampaign: false,
            createGroup: false,
            publishChurchContent: false,
          }
        : permissions,
      isAdmin,
      isSuperAdmin: hasChurch && activeRole === 'super_admin',
      isGroupLeader: hasChurch && activeRole === 'group_leader',
      isMember: !hasChurch || activeRole === 'member',
      canConfigureChurch: hasChurch && permissions.manageChurch,
      canManageMembers: hasChurch && permissions.manageMembers,
      canManageMedia: hasChurch && permissions.manageMedia,
      canViewReports: hasChurch && permissions.viewReports,
      canCreateCampaign: hasChurch && permissions.createCampaign,
      canCreateGroup: hasChurch && permissions.createGroup,
      canRecordEncounter: permissions.recordEncounter,
      canViewPeople: permissions.viewPeople,
      loading: loading || !user,
    };
  }, [activeRole, loading, user, activeMembership, activeChurch, isLambdaUser]);`
);

fs.writeFileSync('apps/mobile/src/hooks/usePermissions.ts', content, 'utf8');
console.log('usePermissions.ts updated successfully!');
