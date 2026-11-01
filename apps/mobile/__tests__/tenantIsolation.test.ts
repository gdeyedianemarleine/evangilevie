const mockStore: Record<string, string> = {};

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore[key] ?? null),
  setItemAsync: jest.fn(async (key: string, val: string) => {
    mockStore[key] = val;
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    delete mockStore[key];
  }),
}));

import { QueryBuilder } from '../src/lib/postgrest';
import { getPermissions, canManageChurch, normalizeRole } from '../src/lib/permissions';
import { pickActiveChurch } from '../src/hooks/useChurch';
import { getConsentState, canScheduleFollowUp, isActionAllowed } from '../src/lib/consent';

describe('Étape 5 — Tests d’isolation multi-tenant inter-églises (Tenants A & B)', () => {
  const CHURCH_A = '11111111-aaaa-4111-8111-111111111111';
  const CHURCH_B = '22222222-bbbb-4222-8222-222222222222';

  describe('Étanchéité des requêtes PostgREST par church_id', () => {
    it('construit des requêtes strictement cloisonnées à l’Église A', () => {
      const url = new QueryBuilder('evangelized_people')
        .select('*')
        .eq('church_id', CHURCH_A)
        .order('encountered_at', { ascending: false })
        .limit(20)
        .buildUrl();

      expect(url).toContain(`church_id=eq.${CHURCH_A}`);
      expect(url).not.toContain(CHURCH_B);
    });

    it('empêche la fuite de données vers l’Église B sur les campagnes', () => {
      const url = new QueryBuilder('campaigns')
        .select('id,title,activity_type,start_date')
        .eq('church_id', CHURCH_B)
        .buildUrl();

      expect(url).toContain(`church_id=eq.${CHURCH_B}`);
      expect(url).not.toContain(CHURCH_A);
    });

    it('cloisonne les groupes et équipes d’évangélisation', () => {
      const url = new QueryBuilder('evangelism_groups')
        .select('id,name,leader_id,is_active')
        .eq('church_id', CHURCH_A)
        .eq('is_active', true)
        .buildUrl();

      expect(url).toContain(`church_id=eq.${CHURCH_A}`);
      expect(url).toContain('is_active=eq.true');
    });

    it('cloisonne les suivis et accompagnements spirituels', () => {
      const url = new QueryBuilder('follow_ups')
        .select('id,person_id,action_type,scheduled_date,status')
        .eq('church_id', CHURCH_A)
        .eq('status', 'pending')
        .buildUrl();

      expect(url).toContain(`church_id=eq.${CHURCH_A}`);
      expect(url).toContain('status=eq.pending');
    });
  });

  describe('Isolation multi-adhésions et bascule d’église active', () => {
    const makeChurch = (id: string, name: string, active = true) => ({
      id,
      name,
      country: "Côte d'Ivoire",
      plan: 'decouverte' as const,
      is_active: active,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });

    const makeMembership = (churchId: string, role: 'admin' | 'member', status: 'active' | 'suspended', churchObj: any) => ({
      id: `mem-${churchId}`,
      church_id: churchId,
      user_id: 'user-pastor-1',
      role,
      status,
      created_at: '2026-01-01T00:00:00Z',
      church: churchObj,
    });

    it('un utilisateur membre de A et B ne requiert que son église sélectionnée', () => {
      const churchA = makeChurch(CHURCH_A, 'Assemblée de Cocody');
      const churchB = makeChurch(CHURCH_B, 'Centre Biblique de Yopougon');

      const memberships = [
        makeMembership(CHURCH_A, 'admin', 'active', churchA),
        makeMembership(CHURCH_B, 'member', 'active', churchB),
      ];

      // Sélection explicite de l'Église B
      const activeChurch = pickActiveChurch(memberships, CHURCH_B);
      expect(activeChurch?.id).toBe(CHURCH_B);
      expect(activeChurch?.name).toBe('Centre Biblique de Yopougon');

      // Le contexte actif est B : l'utilisateur a les droits "member" pour B
      const memberInB = memberships.find((m) => m.church_id === activeChurch?.id);
      const permsInB = getPermissions(memberInB?.role);
      expect(permsInB.manageChurch).toBe(false);
      expect(permsInB.manageMembers).toBe(false);
      expect(permsInB.recordEncounter).toBe(true);

      // Bascule vers l'Église A : l'utilisateur a les droits "admin" pour A
      const switchedChurch = pickActiveChurch(memberships, CHURCH_A);
      expect(switchedChurch?.id).toBe(CHURCH_A);
      const memberInA = memberships.find((m) => m.church_id === switchedChurch?.id);
      const permsInA = getPermissions(memberInA?.role);
      expect(permsInA.manageChurch).toBe(true);
      expect(permsInA.manageMembers).toBe(true);
    });

    it('refuse l’accès si l’église du tenant B a été suspendue par la plateforme', () => {
      const churchASuspended = makeChurch(CHURCH_A, 'Église Suspendue', false);
      const memberships = [makeMembership(CHURCH_A, 'admin', 'active', churchASuspended)];

      const picked = pickActiveChurch(memberships, CHURCH_A);
      expect(picked).toBeNull();
    });
  });

  describe('Protection stricte du consentement des personnes rencontrées', () => {
    it('bloque toute relance dès que le consentement est révoqué dans le tenant', () => {
      const revokedConsent = {
        id: 'consent-1',
        consent_given: false,
        channels_authorized: [],
        consented_at: '2026-01-01T10:00:00Z',
        revoked_at: '2026-02-01T10:00:00Z',
        created_at: '2026-02-01T10:00:00Z',
      };

      expect(getConsentState([revokedConsent])).toBe('revoked');
      expect(canScheduleFollowUp([revokedConsent])).toBe(false);
      expect(isActionAllowed([revokedConsent], 'call')).toBe(false);
      expect(isActionAllowed([revokedConsent], 'visit')).toBe(false);
      expect(isActionAllowed([revokedConsent], 'message')).toBe(false);
    });
  });

  describe('Matrice RBAC : normalisation et étanchéité des rôles', () => {
    it('normalise les rôles valides et invalides', () => {
      expect(normalizeRole('admin')).toBe('admin');
      expect(normalizeRole('super_admin')).toBe('super_admin');
      expect(normalizeRole('group_leader')).toBe('group_leader');
      expect(normalizeRole('member')).toBe('member');
      expect(normalizeRole('hacker_role')).toBe('member');
      expect(normalizeRole(null)).toBe('member');
    });

    it('vérifie canManageChurch réservé aux admins et super-admins', () => {
      expect(canManageChurch('super_admin')).toBe(true);
      expect(canManageChurch('admin')).toBe(true);
      expect(canManageChurch('group_leader')).toBe(false);
      expect(canManageChurch('member')).toBe(false);
      expect(canManageChurch(undefined)).toBe(false);
    });
  });
});
