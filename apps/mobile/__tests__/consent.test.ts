import { z } from 'zod';

// Schéma de test vérifiant les lois de minimisation et de consentement
const consentValidationSchema = z.object({
  firstName: z.string().min(1, 'Le prénom ou nom usuel est obligatoire'),
  phone: z.string().optional(),
  consentGiven: z.boolean(),
  channelsAuthorized: z.array(z.enum(['call', 'sms', 'whatsapp', 'visit'])),
}).refine((data) => {
  // Si le consentement au suivi est accordé et un numéro est fourni, au moins un canal doit être précisé
  if (data.consentGiven && data.phone && data.phone.length > 0) {
    return data.channelsAuthorized.length > 0;
  }
  return true;
}, {
  message: 'Au moins un canal de communication doit être autorisé si le suivi est accepté',
  path: ['channelsAuthorized'],
});

describe('Règles Métier — Minimisation & Consentement Respectueux', () => {
  test("Doit autoriser l'enregistrement d'une personne sans numéro de téléphone (minimisation)", () => {
    const input = {
      firstName: 'David',
      consentGiven: false,
      channelsAuthorized: [],
    };

    const result = consentValidationSchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  test("Doit valider une personne avec consentement explicite et canaux choisis", () => {
    const input = {
      firstName: 'Marie',
      phone: '+22507000000',
      consentGiven: true,
      channelsAuthorized: ['call' as const, 'whatsapp' as const],
    };

    const result = consentValidationSchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.channelsAuthorized).toContain('whatsapp');
    }
  });

  test("Doit rejeter un suivi accepté avec téléphone sans aucun canal autorisé", () => {
    const input = {
      firstName: 'Paul',
      phone: '+22507000001',
      consentGiven: true,
      channelsAuthorized: [],
    };

    const result = consentValidationSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});
