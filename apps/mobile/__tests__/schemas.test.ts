import {
  personSchema,
  campaignSchema,
  reportSchema,
  followUpSchema,
  registerSchema,
  joinCodeSchema,
  giveConsentSchema,
  completeFollowUpSchema,
  createChurchSchema,
  inviteMemberSchema,
  changePasswordSchema,
} from '../src/lib/schemas';

const basePerson = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  generalArea: '',
  notes: '',
  campaignId: '',
  groupId: '',
  consentGiven: false,
  channels: [] as string[],
};

describe('Formulaire « personne rencontrée » (minimisation & consentement)', () => {
  it("n'exige aucune identité : une rencontre anonyme sans suivi est valide", () => {
    expect(personSchema.safeParse(basePerson).success).toBe(true);
  });

  it('refuse toute coordonnée sans accord de suivi', () => {
    const r = personSchema.safeParse({ ...basePerson, phone: '+225 07 00 00 00 00' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual(['phone']);
  });

  it('exige au moins un canal si le suivi est accepté', () => {
    const r = personSchema.safeParse({ ...basePerson, consentGiven: true });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path[0] === 'channels')).toBe(true);
  });

  it('exige un numéro pour les canaux téléphoniques', () => {
    const r = personSchema.safeParse({ ...basePerson, consentGiven: true, channels: ['whatsapp'] });
    expect(r.success).toBe(false);
  });

  it('exige un e-mail pour le canal e-mail', () => {
    expect(personSchema.safeParse({ ...basePerson, consentGiven: true, channels: ['email'] }).success).toBe(false);
    expect(personSchema.safeParse({ ...basePerson, consentGiven: true, channels: ['email'], email: 'a@b.fr' }).success).toBe(true);
  });

  it('accepte une visite consentie sans numéro', () => {
    expect(personSchema.safeParse({ ...basePerson, consentGiven: true, channels: ['visit'] }).success).toBe(true);
  });

  it('refuse un canal inconnu', () => {
    expect(personSchema.safeParse({ ...basePerson, consentGiven: true, channels: ['pigeon'] }).success).toBe(false);
  });
});

describe('Formulaire de campagne', () => {
  const valid = {
    title: 'Sortie au marché',
    description: '',
    activityType: 'evangelisation_rue',
    startDate: '2026-11-07',
    startTime: '09:30',
    endDate: '',
    location: '',
    status: 'scheduled' as const,
    targetEncounters: '30',
  };
  it('valide une campagne correcte', () => expect(campaignSchema.safeParse(valid).success).toBe(true));
  it('refuse une date impossible', () => expect(campaignSchema.safeParse({ ...valid, startDate: '2026-02-30' }).success).toBe(false));
  it('refuse une heure invalide', () => expect(campaignSchema.safeParse({ ...valid, startTime: '25:00' }).success).toBe(false));
  it('refuse une fin antérieure au début', () => expect(campaignSchema.safeParse({ ...valid, endDate: '2026-11-01' }).success).toBe(false));
  it('refuse un objectif non numérique', () => expect(campaignSchema.safeParse({ ...valid, targetEncounters: 'beaucoup' }).success).toBe(false));
});

describe('Compte rendu, suivis et autres formulaires', () => {
  it('compte rendu : nombres entiers et résumé obligatoires', () => {
    expect(reportSchema.safeParse({ participantsCount: '12', encountersCount: '8', summary: 'Sortie bénie au marché central', status: 'submitted' }).success).toBe(true);
    expect(reportSchema.safeParse({ participantsCount: '-1', encountersCount: '8', summary: 'Sortie bénie au marché central', status: 'submitted' }).success).toBe(false);
    expect(reportSchema.safeParse({ participantsCount: '1', encountersCount: '8', summary: 'Court', status: 'submitted' }).success).toBe(false);
  });

  it('suivi : type, date et heure valides', () => {
    expect(followUpSchema.safeParse({ actionType: 'call', scheduledDate: '2026-12-01', scheduledTime: '14:00', notes: '' }).success).toBe(true);
    expect(followUpSchema.safeParse({ actionType: 'sms', scheduledDate: '2026-12-01', scheduledTime: '14:00' }).success).toBe(false);
    expect(followUpSchema.safeParse({ actionType: 'call', scheduledDate: 'Demain à 14h', scheduledTime: '14:00' }).success).toBe(false);
  });

  it('réalisation de suivi : résultat factuel requis', () => {
    expect(completeFollowUpSchema.safeParse({ resultNotes: 'ok' }).success).toBe(false);
    expect(completeFollowUpSchema.safeParse({ resultNotes: 'Appel effectué' }).success).toBe(true);
  });

  it('consentement : canal + confirmation explicite obligatoires', () => {
    expect(giveConsentSchema.safeParse({ channels: ['call'], confirmed: true }).success).toBe(true);
    expect(giveConsentSchema.safeParse({ channels: [], confirmed: true }).success).toBe(false);
    expect(giveConsentSchema.safeParse({ channels: ['call'], confirmed: false }).success).toBe(false);
  });

  it('inscription : mots de passe identiques, CGU acceptées, identifiant valide', () => {
    const ok = { fullName: 'Jean Kouamé', identifier: 'jean@eglise.org', password: 'motdepasse1', confirmPassword: 'motdepasse1', termsAccepted: true };
    expect(registerSchema.safeParse(ok).success).toBe(true);
    expect(registerSchema.safeParse({ ...ok, confirmPassword: 'autre' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, termsAccepted: false }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, identifier: 'pas-un-email@' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, identifier: '+225 07 00 00 00 00' }).success).toBe(true);
  });

  it("code d'invitation : alphanumérique, 6 caractères minimum", () => {
    expect(joinCodeSchema.safeParse({ code: 'K7M2P9QX4T' }).success).toBe(true);
    expect(joinCodeSchema.safeParse({ code: 'abc' }).success).toBe(false);
    expect(joinCodeSchema.safeParse({ code: 'DROP TABLE;' }).success).toBe(false);
  });

  it("création d'église : CGU obligatoires, coordonnées facultatives", () => {
    const base = { name: 'Église de la Paix', denomination: '', country: "Côte d'Ivoire", city: 'Abidjan', address: '', phone: '', email: '', description: '' };
    expect(createChurchSchema.safeParse({ ...base, termsAccepted: true }).success).toBe(true);
    expect(createChurchSchema.safeParse({ ...base, termsAccepted: false }).success).toBe(false);
    expect(createChurchSchema.safeParse({ ...base, email: 'invalide', termsAccepted: true }).success).toBe(false);
  });

  it("invitation : jamais de rôle super_admin", () => {
    expect(inviteMemberSchema.safeParse({ email: 'a@b.fr', role: 'admin' }).success).toBe(true);
    expect(inviteMemberSchema.safeParse({ email: 'a@b.fr', role: 'super_admin' }).success).toBe(false);
  });

  it('changement de mot de passe : 8 caractères et confirmation', () => {
    expect(changePasswordSchema.safeParse({ password: 'abc', confirmPassword: 'abc' }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ password: 'abcdefgh', confirmPassword: 'abcdefgh' }).success).toBe(true);
  });
});

it('ne conserve pas de coordonnées en cas de visite seule', () => {
  const visit = { ...basePerson, consentGiven: true, channels: ['visit'] };
  expect(personSchema.safeParse({ ...visit, phone: '+2250700000000' }).success).toBe(false);
  expect(personSchema.safeParse({ ...visit, email: 'test@example.org' }).success).toBe(false);
});
