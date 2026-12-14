import { z } from 'zod';

export function contactFields(channels: string[]) {
  return {
    phone: channels.some((c) => ['call', 'sms', 'whatsapp'].includes(c)),
    email: channels.includes('email'),
  };
}

export const personSchema = z
  .object({
    first_name: z.string().trim().min(1, 'Un prénom ou surnom est requis.').max(100),
    last_name: z.string().trim().max(100).optional(),
    phone: z
      .string()
      .trim()
      .max(50)
      .regex(/^[+0-9 ().-]*$/, 'Numéro invalide.')
      .optional(),
    email: z.string().trim().email('E-mail invalide.').max(255).optional().or(z.literal('')),
    general_area: z.string().trim().max(255).optional(),
    campaign_id: z.string().optional(),
    assigned_to: z.string().optional(),
    follow_up_status: z.string().optional(),
    notes: z.string().trim().max(1000).optional(),
    consent_given: z.boolean(),
    channels: z.array(z.string().refine((c) => ['call', 'sms', 'whatsapp', 'email', 'visit'].includes(c))),
  })
  .refine((v) => !v.consent_given || v.channels.length > 0, {
    path: ['channels'],
    message: 'Sélectionnez au moins un canal autorisé.',
  })
  .refine((v) => v.consent_given || (!v.phone && !v.email), {
    path: ['consent_given'],
    message: 'Sans consentement, aucune coordonnée ne doit être enregistrée (minimisation).',
  })
  .superRefine((v, ctx) => {
    if (!v.consent_given) return;
    const { phone, email } = contactFields(v.channels);
    if (phone !== Boolean(v.phone)) {
      ctx.addIssue({ code: 'custom', path: ['phone'], message: phone ? 'Numéro requis pour ce canal.' : 'Canal téléphonique non autorisé.' });
    }
    if (email !== Boolean(v.email)) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: email ? 'Adresse e-mail requise.' : 'Canal e-mail non autorisé.' });
    }
  });
