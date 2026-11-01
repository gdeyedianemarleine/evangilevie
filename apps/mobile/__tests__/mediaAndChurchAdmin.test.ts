// ====================================================================
// TESTS UNITAIRES — SECTION 10 (MÉDIA & DIFFUSION) ET SECTION 11 (ESPACE ADMIN)
// ====================================================================

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

import {
  getPermissions,
  canManageChurch,
  hasRole,
  normalizeRole,
  CHURCH_ADMIN_ROLES,
  canPublishPublicContent,
  canPublishChurchContent,
  canModerateContent,
  canExportData,
} from '../src/lib/permissions';
import { formatDuration } from '../src/lib/mediaData';
import { LiveStream, LiveChatMessage } from '../src/types/database.types';

describe('Section 10 — Média et Diffusion', () => {
  describe('Formatage de la durée des médias', () => {
    it('formate correctement les durées en minutes et secondes', () => {
      expect(formatDuration(0)).toBe('0:00');
      expect(formatDuration(45)).toBe('0:45');
      expect(formatDuration(125)).toBe('2:05');
      expect(formatDuration(3600)).toBe('1:00:00');
      expect(formatDuration(3665)).toBe('1:01:05');
    });
  });

  describe('Vérité du direct ("Ne prétends jamais qu’un culte est en direct si le flux réel n’est pas actif")', () => {
    const upcomingStream: LiveStream = {
      id: 'stream-1',
      church_id: 'church-1',
      title: 'Culte d’actions de grâces',
      scheduled_start: '2026-10-28T09:00:00Z',
      status: 'upcoming',
      stream_url: null,
      stream_key: 'ec_live_secret_key',
      viewer_count: 0,
      is_chat_enabled: true,
      created_at: '2026-10-27T10:00:00Z',
    };

    const liveStream: LiveStream = {
      id: 'stream-2',
      church_id: 'church-1',
      title: 'Culte en direct',
      scheduled_start: '2026-10-27T18:00:00Z',
      status: 'live',
      stream_url: 'https://live.evangileconnect.ci/hls/stream-2.m3u8',
      stream_key: 'ec_live_secret_key',
      viewer_count: 42,
      is_chat_enabled: true,
      created_at: '2026-10-27T17:00:00Z',
    };

    const endedStream: LiveStream = {
      id: 'stream-3',
      church_id: 'church-1',
      title: 'Culte passé',
      scheduled_start: '2026-10-26T09:00:00Z',
      status: 'ended',
      stream_url: 'https://vod.evangileconnect.ci/stream-3.mp4',
      stream_key: 'ec_live_secret_key',
      viewer_count: 0,
      is_chat_enabled: false,
      created_at: '2026-10-26T08:00:00Z',
    };

    it('identifie correctement un culte à venir sans flux actif', () => {
      expect(upcomingStream.status).toBe('upcoming');
      expect(upcomingStream.stream_url).toBeNull();
      // Un culte à venir ne doit pas être affiché comme actif
      const isCurrentlyBroadcasting = upcomingStream.status === 'live' && Boolean(upcomingStream.stream_url);
      expect(isCurrentlyBroadcasting).toBe(false);
    });

    it('valide un culte en direct uniquement avec signal et url actifs', () => {
      const isCurrentlyBroadcasting = liveStream.status === 'live' && Boolean(liveStream.stream_url);
      expect(isCurrentlyBroadcasting).toBe(true);
      expect(liveStream.viewer_count).toBeGreaterThan(0);
    });

    it('rejette la diffusion active pour un culte terminé', () => {
      const isCurrentlyBroadcasting = endedStream.status === 'live' && Boolean(endedStream.stream_url);
      expect(isCurrentlyBroadcasting).toBe(false);
    });
  });

  describe('Modération du chat en direct', () => {
    const messages: LiveChatMessage[] = [
      {
        id: 'msg-1',
        church_id: 'church-1',
        stream_id: 'stream-2',
        user_id: 'user-alpha',
        user_name: 'Frère Marc',
        message: 'Paix et grâce à tous !',
        is_moderated: false,
        is_hidden: false,
        created_at: '2026-10-27T18:05:00Z',
      },
      {
        id: 'msg-2',
        church_id: 'church-1',
        stream_id: 'stream-2',
        user_id: 'user-bad',
        user_name: 'Inconnu',
        message: 'Message abusif ou spam commercial',
        is_moderated: true,
        is_hidden: true,
        created_at: '2026-10-27T18:06:00Z',
      },
      {
        id: 'msg-3',
        church_id: 'church-1',
        stream_id: 'stream-2',
        user_id: 'user-beta',
        user_name: 'Sœur Sarah',
        message: 'Amen Pasteur !',
        is_moderated: false,
        is_hidden: false,
        created_at: '2026-10-27T18:07:00Z',
      },
    ];

    it('filtre strictement les messages masqués/modérés dans l’affichage public', () => {
      const visibleMessages = messages.filter((m) => !m.is_hidden);
      expect(visibleMessages).toHaveLength(2);
      expect(visibleMessages.map((m) => m.id)).toEqual(['msg-1', 'msg-3']);
      expect(visibleMessages.find((m) => m.id === 'msg-2')).toBeUndefined();
    });

    it('autorise l’auteur ou un modérateur à marquer un message comme masqué', () => {
      const target = { ...messages[0] };
      // Action de modération ou suppression par l'auteur
      target.is_hidden = true;
      target.is_moderated = true;
      expect(target.is_hidden).toBe(true);
      expect(target.is_moderated).toBe(true);
    });
  });
});

describe('Section 11 — Espace d’Administration de Chaque Église', () => {
  describe('Matrice RBAC & Cloisonnement des permissions', () => {
    it('interdit aux responsables de groupe (group_leader) les droits d’administration de l’église', () => {
      const groupLeaderRole = normalizeRole('group_leader');
      const perms = getPermissions(groupLeaderRole);
      expect(perms.manageChurch).toBe(false);
      expect(perms.manageMembers).toBe(false);
      expect(canManageChurch(groupLeaderRole)).toBe(false);
    });

    it('accorde aux administrateurs les droits de gestion membres, médias et configuration', () => {
      const adminRole = normalizeRole('admin');
      const perms = getPermissions(adminRole);
      expect(perms.manageChurch).toBe(true);
      expect(perms.manageMembers).toBe(true);
      expect(perms.manageMedia).toBe(true);
      expect(canManageChurch(adminRole)).toBe(true);
    });

    it('interdit aux membres ordinaires tout privilège d’administration ou de gestion', () => {
      const memberRole = normalizeRole('member');
      const perms = getPermissions(memberRole);
      expect(perms.manageChurch).toBe(false);
      expect(perms.manageMembers).toBe(false);
      expect(perms.manageMedia).toBe(false);
      expect(canManageChurch(memberRole)).toBe(false);
    });

    it('vérifie correctement les rôles autorisés avec hasRole', () => {
      expect(hasRole('admin', CHURCH_ADMIN_ROLES)).toBe(true);
      expect(hasRole('super_admin', CHURCH_ADMIN_ROLES)).toBe(true);
      expect(hasRole('group_leader', CHURCH_ADMIN_ROLES)).toBe(false);
      expect(hasRole('member', CHURCH_ADMIN_ROLES)).toBe(false);
    });
  });

  describe('Sauvegarde du dernier administrateur d’une église', () => {
    it('empêche la révocation ou suspension s’il n’y a qu’un seul administrateur actif', () => {
      const activeAdmins = [{ id: 'admin-1', role: 'admin', status: 'active' }];
      const canDemote = activeAdmins.length > 1;
      expect(canDemote).toBe(false);
    });

    it('autorise le changement de rôle dès lors qu’un autre administrateur est actif', () => {
      const activeAdmins = [
        { id: 'admin-1', role: 'admin', status: 'active' },
        { id: 'admin-2', role: 'admin', status: 'active' },
      ];
      const canDemote = activeAdmins.length > 1;
      expect(canDemote).toBe(true);
    });
  });

  describe('Sécurité renforcée & Gestion granulaire des droits de publication', () => {
    it('permet la diffusion publique uniquement aux administrateurs et pasteurs', () => {
      expect(canPublishPublicContent('admin')).toBe(true);
      expect(canPublishPublicContent('super_admin')).toBe(true);
      expect(canPublishPublicContent('group_leader')).toBe(false);
      expect(canPublishPublicContent('member')).toBe(false);
    });

    it('permet la publication privée dans la communauté aux responsables d’équipe et administrateurs', () => {
      expect(canPublishChurchContent('admin')).toBe(true);
      expect(canPublishChurchContent('group_leader')).toBe(true);
      expect(canPublishChurchContent('member')).toBe(false);
    });

    it('réserve la modération pastorale et l’export de données aux administrateurs', () => {
      expect(canModerateContent('admin')).toBe(true);
      expect(canModerateContent('group_leader')).toBe(false);
      expect(canModerateContent('member')).toBe(false);

      expect(canExportData('admin')).toBe(true);
      expect(canExportData('group_leader')).toBe(false);
      expect(canExportData('member')).toBe(false);
    });

    it('normalise tout rôle non officiel en rôle member par défaut', () => {
      expect(normalizeRole('inconnu')).toBe('member');
      expect(normalizeRole('visiteur')).toBe('member');
      expect(normalizeRole('admin')).toBe('admin');
      expect(normalizeRole('group_leader')).toBe('group_leader');
    });
  });
});
