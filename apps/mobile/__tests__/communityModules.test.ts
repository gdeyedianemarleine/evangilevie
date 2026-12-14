const mockStore: any = {};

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
jest.mock('../src/lib/supabase', () => ({
  supabase: {
    from: jest.fn(() => ({
      insert: jest.fn().mockResolvedValue({ data: null, error: null }),
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue({ data: [], error: null }),
    })),
  },
}));

import {
  createSupportTicket,
  getDefaultChurchResources,
  getNotificationPreferences,
  submitPastoralRequest,
} from '../src/lib/communityModules';
import { createAnnouncementSchema } from '../src/lib/schemas';

describe('Modules communautaires (Écrans 9 à 42)', () => {
  describe('createAnnouncementSchema', () => {
    it('valide une annonce d’assemblée correctement formatée', () => {
      const parsed = createAnnouncementSchema.safeParse({
        title: 'Culte spécial de louange et d’actions de grâce',
        body: 'Rendez-vous ce dimanche à 09h00 pour célébrer le Seigneur.',
        audience: 'church',
        is_pinned: true,
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.title).toBe('Culte spécial de louange et d’actions de grâce');
        expect(parsed.data.audience).toBe('church');
        expect(parsed.data.is_pinned).toBe(true);
      }
    });

    it('refuse une annonce avec un titre vide ou trop court', () => {
      const parsed = createAnnouncementSchema.safeParse({
        title: 'A',
        body: 'Contenu valide ici',
        audience: 'church',
        is_pinned: false,
      });
      expect(parsed.success).toBe(false);
    });

    it('refuse une audience non reconnue', () => {
      const parsed = createAnnouncementSchema.safeParse({
        title: 'Titre correct',
        body: 'Contenu valide',
        audience: 'invalid_audience' as any,
        is_pinned: false,
      });
      expect(parsed.success).toBe(false);
    });
  });

  describe('getDefaultChurchResources', () => {
    it('retourne les 4 ressources et guides clés pour une église', () => {
      const docs = getDefaultChurchResources('church-test-123');
      expect(docs.length).toBe(4);
      expect(docs[0].church_id).toBe('church-test-123');
      expect(docs[0].category).toBe('formation');
      expect(docs.some((d) => d.category === 'guide')).toBe(true);
      expect(docs.some((d) => d.category === 'etude_biblique')).toBe(true);
      expect(docs.some((d) => d.category === 'liturgie')).toBe(true);
    });
  });

  describe('createSupportTicket', () => {
    it('génère un ticket avec référence EC-, statut open et horodatage ISO', async () => {
      const ticket = await createSupportTicket({
        userId: 'user-456',
        churchId: 'church-test-123',
        category: 'technique',
        subject: 'Écran de calendrier non rafraîchi',
        description: 'Vérification du cache après reconnexion.',
      });

      expect(ticket.reference).toMatch(/^EC-\d{6}$/);
      expect(ticket.status).toBe('open');
      expect(ticket.category).toBe('technique');
      expect(ticket.subject).toBe('Écran de calendrier non rafraîchi');
      expect(ticket.created_at).toBeDefined();
    });
  });

  describe('submitPastoralRequest', () => {
    it('enregistre une requête de prière avec consentement explicite', async () => {
      const request = jest.spyOn(globalThis, 'fetch').mockImplementation(async (_, init) => ({
        ok: true, status: 201, headers: { get: () => null },
        text: async () => JSON.stringify([{ ...JSON.parse(String(init?.body)), id: 'server-id', status: 'submitted' }]),
      } as unknown as Response));
      const req = await submitPastoralRequest({
        churchId: 'church-test-123',
        userId: 'user-789',
        requesterName: 'Marc Yao',
        category: 'prayer',
        subject: 'Prière pour le repos et la paix dans ma famille',
        details: 'Merci de porter ce sujet dans l’intercession fraternelle.',
        preferredChannel: 'whatsapp',
        confidentiality: 'prayer_team',
        consentGiven: true,
      });

      expect(request.mock.calls[0][0]).toContain('/rest/v1/pastoral_requests');
      request.mockRestore();
      expect(req.id).toBe('server-id');
      expect(req.requester_name).toBe('Marc Yao');
      expect(req.status).toBe('submitted');
      expect(req.consent_given).toBe(true);
      expect(req.confidentiality).toBe('prayer_team');
    });
  });

  describe('getNotificationPreferences', () => {
    it('fournit les canaux par défaut lorsque aucune préférence n’est personnalisée', async () => {
      const prefs = await getNotificationPreferences(null, null);
      expect(prefs.in_app_enabled).toBe(true);
      expect(prefs.push_enabled).toBe(true);
      expect(prefs.announcements).toBe(true);
      expect(prefs.campaign_updates).toBe(true);
      expect(prefs.timezone).toBe('Africa/Abidjan');
    });
  });
});
