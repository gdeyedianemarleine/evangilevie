// ====================================================================
// ÉVANGILE CONNECT — SCHÉMAS DE VALIDATION DES FORMULAIRES (ZOD)
// Centralisés pour être partagés par les écrans et testés unitairement.
// Principe de minimisation : aucune donnée sensible obligatoire.
// ====================================================================

import { z } from 'zod';
import { isValidDateInput, TIME_INPUT_REGEX } from './dates';
import { allowsPhone, CONTACT_CHANNELS } from './consent';

const PHONE_REGEX = /^\+?[0-9\s().-]{8,20}$/;

const optionalText = (max: number, label = 'Ce champ') =>
  z
    .string()
    .trim()
    .max(max, `${label} ne doit pas dépasser ${max} caractères`)
    .optional()
    .or(z.literal(''));

const optionalEmail = z
  .string()
  .trim()
  .email('Adresse e-mail invalide')
  .optional()
  .or(z.literal(''));

const optionalPhone = z
  .string()
  .trim()
  .regex(PHONE_REGEX, 'Numéro de téléphone invalide')
  .optional()
  .or(z.literal(''));

const dateInput = z
  .string()
  .trim()
  .refine(isValidDateInput, 'Date invalide (format AAAA-MM-JJ)');

const timeInput = z.string().trim().regex(TIME_INPUT_REGEX, 'Heure invalide (format HH:MM)');

const nonNegativeIntString = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,5}$/, `${label} : nombre entier positif attendu`);

// --------------------------------------------------------------------
// AUTHENTIFICATION
// --------------------------------------------------------------------
export const emailLoginSchema = z.object({
  identifier: z.string().trim().email('Adresse e-mail invalide'),
  password: z.string().min(6, 'Le mot de passe doit comporter au moins 6 caractères'),
});

export const phoneLoginSchema = z.object({
  identifier: z.string().trim().regex(PHONE_REGEX, 'Numéro de téléphone invalide (au moins 8 chiffres)'),
  password: z.string().min(6, 'Le mot de passe doit comporter au moins 6 caractères'),
});

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Veuillez saisir votre nom et prénom').max(120, 'Nom trop long'),
    identifier: z
      .string()
      .trim()
      .min(5, 'Veuillez renseigner un e-mail ou un numéro de téléphone valide')
      .refine(
        (v) => (v.includes('@') ? z.string().email().safeParse(v).success : PHONE_REGEX.test(v)),
        'E-mail ou numéro de téléphone invalide',
      ),
    password: z.string().min(8, 'Le mot de passe doit comporter au moins 8 caractères'),
    confirmPassword: z.string(),
    termsAccepted: z.literal(true, {
      errorMap: () => ({ message: "Veuillez accepter les conditions d'utilisation et la politique de confidentialité" }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Les mots de passe ne correspondent pas',
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Veuillez saisir une adresse e-mail valide'),
});

export const verifyCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Le code comporte 6 chiffres'),
});

export const changePasswordSchema = z
  .object({
    password: z.string().min(8, 'Au moins 8 caractères'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Les mots de passe ne correspondent pas',
    path: ['confirmPassword'],
  });

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Veuillez saisir votre nom').max(120, 'Nom trop long'),
  phone: optionalPhone,
});

// --------------------------------------------------------------------
// ÉGLISE
// --------------------------------------------------------------------
export const churchBaseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Le nom de l'église doit comporter au moins 3 caractères")
    .max(120, 'Nom trop long'),
  denomination: optionalText(150, 'La dénomination'),
  country: z.string().trim().min(2, 'Veuillez choisir le pays').max(100, 'Nom de pays trop long'),
  city: z.string().trim().min(2, 'Veuillez choisir ou saisir la ville / commune').max(100, 'Nom de ville trop long'),
  address: optionalText(255, "L'adresse"),
  phone: optionalPhone,
  email: optionalEmail,
  description: optionalText(1000, 'La description'),
  logo_url: optionalText(500, "L'identité visuelle"),
});

export const createChurchSchema = churchBaseSchema.extend({
  termsAccepted: z.literal(true, {
    errorMap: () => ({ message: "Veuillez accepter les conditions d'utilisation" }),
  }),
});

/**
 * Paramètres d'une église existante (écran d'administration).
 * `country` / `city` sont des colonnes TEXTE : le sélecteur enregistre le nom
 * français du pays et accepte toute ville saisie librement (≤ 100 caractères).
 */
export const churchSettingsSchema = z.object({
  name: z.string().trim().min(2, 'Le nom de l’église est obligatoire').max(120, 'Nom trop long'),
  city: z.string().trim().min(2, 'La ville est obligatoire').max(100, 'Nom de ville trop long'),
  country: z.string().trim().min(2, 'Le pays est obligatoire').max(100, 'Nom de pays trop long'),
  contact_email: z.string().trim().email('Adresse e-mail invalide').or(z.literal('')),
  phone: z.string().trim().max(30, 'Numéro trop long').optional().or(z.literal('')),
  denomination: optionalText(150, 'La dénomination'),
  address: optionalText(255, "L'adresse"),
  description: z.string().max(500, 'Description trop longue').optional().or(z.literal('')),
  logo_url: optionalText(500, "L'identité visuelle"),
  display_name: optionalText(120, "Le nom d'affichage"),
  welcome_message: optionalText(600, 'Le message de bienvenue'),
  service_times: optionalText(300, 'Les horaires des cultes'),
  join_policy: z.enum(['invitation', 'approval', 'open']).optional(),
});

export const joinCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, "Le code d'invitation comporte au moins 6 caractères")
    .max(64, 'Code trop long')
    .regex(/^[A-Za-z0-9-]+$/, 'Le code ne contient que des lettres et des chiffres'),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email('Adresse e-mail invalide'),
  role: z.enum(['member', 'group_leader', 'admin']),
});

// --------------------------------------------------------------------
// GROUPES / ÉQUIPES
// --------------------------------------------------------------------
export const groupSchema = z.object({
  name: z.string().trim().min(2, "Le nom de l'équipe est requis").max(100, 'Nom trop long'),
  description: optionalText(500, 'La description'),
  targetArea: optionalText(150, 'La zone'),
});

// --------------------------------------------------------------------
// CAMPAGNES & SORTIES
// --------------------------------------------------------------------
export const campaignSchema = z
  .object({
    title: z.string().trim().min(3, 'Le titre doit comporter au moins 3 caractères').max(150, 'Titre trop long'),
    description: optionalText(1000, 'La description'),
    activityType: z.string().min(1, "Choisissez un type d'activité"),
    startDate: dateInput,
    startTime: timeInput,
    endDate: z
      .string()
      .trim()
      .optional()
      .or(z.literal(''))
      .refine((v) => !v || isValidDateInput(v), 'Date de fin invalide (format AAAA-MM-JJ)'),
    location: optionalText(200, 'Le lieu'),
    status: z.enum(['draft', 'scheduled']),
    targetEncounters: z
      .string()
      .trim()
      .optional()
      .or(z.literal(''))
      .refine((v) => !v || /^\d{1,5}$/.test(v), 'Objectif : nombre entier positif attendu'),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    message: 'La date de fin doit être postérieure au début',
    path: ['endDate'],
  });

export const reportSchema = z.object({
  participantsCount: nonNegativeIntString('Participants'),
  encountersCount: nonNegativeIntString('Rencontres'),
  summary: z
    .string()
    .trim()
    .min(10, 'Décrivez brièvement les activités réalisées (10 caractères minimum)')
    .max(2000, 'Résumé trop long'),
  challenges: optionalText(1000, 'Les difficultés'),
  needsForNext: optionalText(1000, 'Les besoins'),
  status: z.enum(['draft', 'submitted']),
});

// --------------------------------------------------------------------
// PERSONNES RENCONTRÉES & CONSENTEMENT
// --------------------------------------------------------------------
const channelEnum = z.enum(CONTACT_CHANNELS as [string, ...string[]]);

export const personSchema = z
  .object({
    firstName: optionalText(100, 'Le prénom'),
    lastName: optionalText(100, 'Le nom'),
    phone: optionalPhone,
    email: optionalEmail,
    generalArea: optionalText(150, 'La zone'),
    notes: optionalText(500, 'Les notes'),
    campaignId: z.string().optional().or(z.literal('')),
    groupId: z.string().optional().or(z.literal('')),
    consentGiven: z.boolean(),
    channels: z.array(channelEnum),
  })
  .superRefine((d, ctx) => {
    const hasContact = Boolean(d.phone?.trim()) || Boolean(d.email?.trim());
    if (!d.consentGiven && hasContact) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'Sans accord de suivi, aucune coordonnée ne doit être conservée.',
      });
    }
    if (d.consentGiven && d.channels.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['channels'],
        message: 'Sélectionnez au moins un canal de contact accepté par la personne.',
      });
    }
    const needsPhone = allowsPhone(d.channels);
    if (d.consentGiven && !needsPhone && d.phone?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Aucun canal téléphonique autorisé.' });
    }
    if (d.consentGiven && !d.channels.includes('email') && d.email?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: 'Canal e-mail non autorisé.' });
    }
    if (d.consentGiven && needsPhone && !d.phone?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'Un numéro est nécessaire pour les canaux téléphone, SMS ou WhatsApp.',
      });
    }
    if (d.consentGiven && d.channels.includes('email') && !d.email?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: "Une adresse e-mail est nécessaire pour le canal e-mail.",
      });
    }
  });

export const personEditSchema = z.object({
  firstName: optionalText(100, 'Le prénom'),
  lastName: optionalText(100, 'Le nom'),
  phone: optionalPhone,
  email: optionalEmail,
  generalArea: optionalText(150, 'La zone'),
  notes: optionalText(500, 'Les notes'),
});

export const giveConsentSchema = z.object({
  channels: z.array(channelEnum).min(1, 'Sélectionnez au moins un canal de contact'),
  confirmed: z.literal(true, {
    errorMap: () => ({ message: "Confirmez que la personne a donné son accord explicite" }),
  }),
});

export const revokeConsentSchema = z.object({
  reason: optionalText(300, 'Le motif'),
});

// --------------------------------------------------------------------
// SUIVIS
// --------------------------------------------------------------------
export const followUpSchema = z.object({
  actionType: z.enum(['call', 'message', 'visit', 'prayer', 'bible_study']),
  scheduledDate: dateInput,
  scheduledTime: timeInput,
  notes: optionalText(500, 'Les notes'),
});

export const completeFollowUpSchema = z.object({
  resultNotes: z
    .string()
    .trim()
    .min(3, 'Indiquez un résultat factuel (3 caractères minimum)')
    .max(500, 'Résultat trop long'),
});

// --------------------------------------------------------------------
// MÉDIA
// --------------------------------------------------------------------
export const chatMessageSchema = z.object({
  message: z.string().trim().min(1, 'Message vide').max(500, 'Message trop long (500 caractères max)'),
});

// --------------------------------------------------------------------
// MESSAGERIE ÉGLISE ↔ PERSONNE RENCONTRÉE
// --------------------------------------------------------------------
export const PERSON_MESSAGE_KINDS = ['message', 'exhortation', 'verse', 'teaching'] as const;

export const churchMessageSchema = z
  .object({
    kind: z.enum(PERSON_MESSAGE_KINDS),
    title: optionalText(200, 'Le titre'),
    body: z.string().trim().min(1, 'Message vide').max(4000, 'Message trop long (4000 caractères max)'),
    verseReference: optionalText(100, 'La référence'),
  })
  .refine((v) => v.kind !== 'verse' || Boolean(v.verseReference?.trim()), {
    message: 'Indiquez la référence du verset (ex. Jean 3:16)',
    path: ['verseReference'],
  });

export const personReplySchema = z.object({
  body: z.string().trim().min(1, 'Message vide').max(4000, 'Message trop long (4000 caractères max)'),
});

// --------------------------------------------------------------------
// CROISSANCE SPIRITUELLE (compagnon IA)
// --------------------------------------------------------------------
export const companionRequestSchema = z
  .object({
    emotion: z.string().nullable().optional(),
    need: z.string().trim().max(600, 'Texte trop long (600 caractères max)').optional().or(z.literal('')),
  })
  .refine((v) => Boolean(v.emotion) || Boolean(v.need?.trim()), {
    message: 'Choisissez une émotion ou décrivez ce que vous vivez',
    path: ['need'],
  });

export type CompanionRequestFormData = z.infer<typeof companionRequestSchema>;
// --------------------------------------------------------------------
// ANNONCES DE L'ÉGLISE
// --------------------------------------------------------------------
export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3, 'Titre trop court (3 caractères minimum)').max(200, 'Titre trop long (200 caractères max)'),
  body: z.string().trim().min(5, 'Message trop court').max(5000, 'Message trop long (5000 caractères max)'),
  audience: z.enum(['church', 'group', 'campaign']).default('church'),
  kind: z.enum(['message', 'teaching', 'preaching', 'exhortation', 'event']).default('message'),
  visibility: z.enum(['church', 'public']).default('church'),
  is_pinned: z.boolean().default(false),
});

export type ChurchMessageFormData = z.infer<typeof churchMessageSchema>;
export type PersonReplyFormData = z.infer<typeof personReplySchema>;
export type RegisterFormData = z.infer<typeof registerSchema>;
export type ChurchFormData = z.infer<typeof churchBaseSchema>;
export type CreateChurchFormData = z.infer<typeof createChurchSchema>;
export type ChurchSettingsFormData = z.infer<typeof churchSettingsSchema>;
export type GroupFormData = z.infer<typeof groupSchema>;
export type CampaignFormData = z.infer<typeof campaignSchema>;
export type ReportFormData = z.infer<typeof reportSchema>;
export type PersonFormData = z.infer<typeof personSchema>;
export type PersonEditFormData = z.infer<typeof personEditSchema>;
export type GiveConsentFormData = z.infer<typeof giveConsentSchema>;
export type FollowUpFormData = z.infer<typeof followUpSchema>;
export type CompleteFollowUpFormData = z.infer<typeof completeFollowUpSchema>;
export type ProfileFormData = z.infer<typeof profileSchema>;
export type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;
export type InviteMemberFormData = z.infer<typeof inviteMemberSchema>;
