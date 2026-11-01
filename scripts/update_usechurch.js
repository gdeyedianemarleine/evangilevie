const fs = require('fs');
let content = fs.readFileSync('apps/mobile/src/hooks/useChurch.ts', 'utf8');

// 1. ChurchContextType isLambdaUser
content = content.replace(
  /activeRole:\s*ChurchRole;/,
  `activeRole: ChurchRole;\r\n  /** Vrai si l'utilisateur n'est rattaché à aucune église (utilisateur lambda). */\r\n  isLambdaUser: boolean;`
);

// 2. ChurchContextType joinChurch / leaveChurch
content = content.replace(
  /switchChurch:\s*\(church:\s*Church\)\s*=>\s*void;/,
  `switchChurch: (church: Church) => void;\r\n  joinChurch: (church: Church, role?: ChurchRole) => Promise<void>;\r\n  leaveChurch: () => Promise<void>;`
);

// 3. ChurchContext defaults
content = content.replace(
  /activeRole:\s*DEFAULT_CHURCH_ROLE,/,
  `activeRole: DEFAULT_CHURCH_ROLE,\r\n  isLambdaUser: true,`
);

content = content.replace(
  /switchChurch:\s*\(\)\s*=>\s*\{\},/,
  `switchChurch: () => {},\r\n  joinChurch: async () => {},\r\n  leaveChurch: async () => {},`
);

// 4. Fallback removal
content = content.replace(
  /const next = pickActiveChurch\(typed, storedId\)[^;]+;/,
  'const next = pickActiveChurch(typed, storedId);'
);
content = content.replace(
  /const next = pickActiveChurch\(cached, storedId\)[^;]+;/,
  'const next = pickActiveChurch(cached, storedId);'
);

// 5. activeMembership and activeRole
content = content.replace(
  /const activeMembership =\s*memberships\.find\(\(m\) => m\.church_id === activeChurch\?\.id && m\.status === 'active'\)\s*\?\?\s*DEFAULT_COMMUNITY_MEMBERSHIP;\s*const activeRole:\s*ChurchRole\s*=\s*normalizeRole\(activeMembership\?\.role\);/,
  `const activeMembership =\r\n    memberships.find((m) => m.church_id === activeChurch?.id && m.status === 'active') ?? null;\r\n  const activeRole: ChurchRole = normalizeRole(activeMembership?.role ?? DEFAULT_CHURCH_ROLE);\r\n  const isLambdaUser = !activeChurch;`
);

// 6. Add joinChurch and leaveChurch before createChurch
const joinLeaveCode = `  const joinChurch = useCallback(
    async (church: Church, role: ChurchRole = 'member') => {
      const newMembership: ChurchMember = {
        id: 'mem-' + Date.now(),
        church_id: church.id,
        user_id: user?.id || 'user-local',
        role: role,
        status: 'active',
        created_at: new Date().toISOString(),
        church,
      };
      const updated = [newMembership, ...memberships.filter((m) => m.church_id !== church.id)];
      setMemberships(updated);
      activeIdRef.current = church.id;
      setActiveChurch(church);
      if (user) {
        await writeJson(membershipsCacheKey(user.id), updated);
        await writeStoredValue(storageKeys.activeChurch, church.id);
      }
    },
    [user, memberships],
  );

  const leaveChurch = useCallback(async () => {
    setMemberships([]);
    activeIdRef.current = null;
    setActiveChurch(null);
    if (user) {
      await writeJson(membershipsCacheKey(user.id), []);
      await writeStoredValue(storageKeys.activeChurch, '');
    }
  }, [user]);

  const createChurch = useCallback(`;

content = content.replace('  const createChurch = useCallback(', joinLeaveCode);

// 7. Return object
content = content.replace(
  /activeRole,\s*memberships,/,
  'activeRole,\r\n    isLambdaUser,\r\n    memberships,'
);

content = content.replace(
  /switchChurch,\s*refreshChurches:\s*fetchChurches,/,
  'switchChurch,\r\n    joinChurch,\r\n    leaveChurch,\r\n    refreshChurches: fetchChurches,'
);

fs.writeFileSync('apps/mobile/src/hooks/useChurch.ts', content, 'utf8');
console.log('useChurch.ts updated successfully!');
