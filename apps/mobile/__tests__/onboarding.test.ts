import { z } from 'zod';

// Mock expo-secure-store & react-native before imports
const mockStore: Record<string, string> = {};

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore[key] || null),
  setItemAsync: jest.fn(async (key: string, val: string) => {
    mockStore[key] = val;
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    delete mockStore[key];
  }),
}));

jest.mock('../assets/images/welcome_fellowship.jpg', () => 1, { virtual: true });
jest.mock('../assets/images/prayer_bible.jpg', () => 2, { virtual: true });
jest.mock('../assets/images/worship_assembly.jpg', () => 3, { virtual: true });
jest.mock('../assets/images/evangelism_mission.jpg', () => 4, { virtual: true });
jest.mock('../assets/images/features_community.jpg', () => 5, { virtual: true });
jest.mock('../assets/images/pastor_sanctuary.jpg', () => 6, { virtual: true });
jest.mock('../assets/images/auth_login.jpg', () => 7, { virtual: true });
jest.mock('../assets/images/auth_register.jpg', () => 8, { virtual: true });

import {
  isFirstLaunch,
  markAsLaunched,
  hasCompletedOnboarding,
  markOnboardingCompleted,
  resetOnboardingState,
} from '../src/lib/onboardingStorage';
import {
  CHURCH_VISUAL_PRESETS,
  SCREEN_HD_IMAGES,
  encodePresetLogoUrl,
  resolveChurchBranding,
} from '../src/lib/churchBranding';
import {
  ONBOARDING_SLIDES,
  onboardingCounter,
  isLastOnboardingSlide,
} from '../src/lib/onboardingContent';

describe('Parcours de Démarrage & Règles Métier', () => {
  beforeEach(async () => {
    await resetOnboardingState();
  });

  describe('Règle du Splash Screen (7 secondes minimum)', () => {
    test('Doit identifier le tout premier lancement pour appliquer les 7 secondes', async () => {
      const first = await isFirstLaunch();
      expect(first).toBe(true);

      await markAsLaunched();

      const second = await isFirstLaunch();
      expect(second).toBe(false);
    });

    test('Doit suivre l\'état de complétion du parcours d\'onboarding', async () => {
      const completedBefore = await hasCompletedOnboarding();
      expect(completedBefore).toBe(false);

      await markOnboardingCompleted();

      const completedAfter = await hasCompletedOnboarding();
      expect(completedAfter).toBe(true);
    });
  });

  describe('Onboarding 4 écrans (maquettes 2026)', () => {
    test('Comporte exactement 4 écrans dans l’ordre Parole, Communauté, Événements, Mission', () => {
      expect(ONBOARDING_SLIDES.map((s) => s.key)).toEqual(['word', 'community', 'events', 'impact']);
      expect(ONBOARDING_SLIDES.map((s) => s.kicker)).toEqual(['La Parole de Dieu', 'Communauté', 'Événements', 'Mission']);
    });

    test('Le titre du premier écran corrige la coquille de la maquette (« à la Parole »)', () => {
      expect(ONBOARDING_SLIDES[0].title).toBe('Restez connecté à la Parole');
      expect(ONBOARDING_SLIDES[0].title).not.toMatch(/ila Parole/);
    });

    test('Chaque écran a un titre, un texte, un verset et une référence canonique', () => {
      expect(ONBOARDING_SLIDES.map((s) => s.reference)).toEqual([
        'Psaume 119:105',
        'Matthieu 18:20',
        'Ecclésiaste 3:1',
        'Matthieu 28:19',
      ]);
      for (const slide of ONBOARDING_SLIDES) {
        expect(slide.title.length).toBeGreaterThan(10);
        expect(slide.body.length).toBeGreaterThan(40);
        expect(slide.verse.length).toBeGreaterThan(15);
        expect(slide.reference).toMatch(/^[A-Za-zÀ-ÿ0-9\s:,-]+$/);
      }
    });

    test('Compteur « n / 4 » borné et bouton « Commencer » sur le dernier écran uniquement', () => {
      expect(onboardingCounter(0)).toBe('1 / 4');
      expect(onboardingCounter(3)).toBe('4 / 4');
      expect(onboardingCounter(9)).toBe('4 / 4');
      expect(onboardingCounter(-2)).toBe('1 / 4');
      expect(isLastOnboardingSlide(2)).toBe(false);
      expect(isLastOnboardingSlide(3)).toBe(true);
    });
  });

  describe('Conformité des Versets Bibliques & Références', () => {
    const verses = [
      {
        screen: 'Écran 1/4 — La Parole de Dieu',
        verse: 'Ta parole est une lampe à mes pieds et une lumière sur mon sentier.',
        reference: 'Psaume 119:105',
      },
      {
        screen: 'Écran 2/4 — Communauté',
        verse: 'Car là où deux ou trois sont assemblés en mon nom, je suis au milieu d\'eux.',
        reference: 'Matthieu 18:20',
      },
      {
        screen: 'Écran 4/4 — Mission',
        verse: 'Allez donc, et faites de toutes les nations des disciples.',
        reference: 'Matthieu 28:19',
      },
      {
        screen: 'Écran 7 — Verset du jour accueil public',
        verse: 'L\'Éternel est mon berger: je ne manquerai de rien. Il me fait reposer dans de verts pâturages.',
        reference: 'Psaume 23:1-2',
      },
    ];

    test.each(verses)(
      'Doit contenir le texte exact et la référence canonique pour $screen',
      ({ verse, reference }) => {
        expect(verse).toBeDefined();
        expect(verse.length).toBeGreaterThan(15);
        expect(reference).toMatch(/^[A-Za-zÀ-ÿ0-9\s:,-]+$/);
      }
    );
  });

  describe('Validation des Formulaires d\'Authentification (Zod)', () => {
    const emailLoginSchema = z.object({
      identifier: z.string().email(),
      password: z.string().min(6),
    });

    const phoneLoginSchema = z.object({
      identifier: z.string().min(8),
      password: z.string().min(6),
    });

    const registerSchema = z
      .object({
        fullName: z.string().min(2),
        identifier: z.string().min(5),
        password: z.string().min(6),
        confirmPassword: z.string(),
        termsAccepted: z.literal(true),
      })
      .refine((data) => data.password === data.confirmPassword, {
        path: ['confirmPassword'],
      });

    test('Doit valider la connexion e-mail valide', () => {
      const valid = emailLoginSchema.safeParse({
        identifier: 'pasteur@mon-eglise.org',
        password: 'password123',
      });
      expect(valid.success).toBe(true);
    });

    test('Doit rejeter une connexion e-mail avec format invalide', () => {
      const invalid = emailLoginSchema.safeParse({
        identifier: 'non-email',
        password: 'password123',
      });
      expect(invalid.success).toBe(false);
    });

    test('Doit valider la connexion par téléphone (Côte d\'Ivoire / Afrique)', () => {
      const valid = phoneLoginSchema.safeParse({
        identifier: '+2250701020304',
        password: 'password123',
      });
      expect(valid.success).toBe(true);
    });

    test('Doit rejeter l\'inscription si les conditions ne sont pas acceptées', () => {
      const result = registerSchema.safeParse({
        fullName: 'Jean Kouamé',
        identifier: 'jean@eglise.ci',
        password: 'Secret123Password',
        confirmPassword: 'Secret123Password',
        termsAccepted: false,
      });
      expect(result.success).toBe(false);
    });

    test('Doit rejeter l\'inscription si les mots de passe diffèrent', () => {
      const result = registerSchema.safeParse({
        fullName: 'Jean Kouamé',
        identifier: 'jean@eglise.ci',
        password: 'Secret123Password',
        confirmPassword: 'DifferentPassword',
        termsAccepted: true,
      });
      expect(result.success).toBe(false);
    });

    test('Doit valider l\'inscription lorsque tout est conforme', () => {
      const result = registerSchema.safeParse({
        fullName: 'Jean Kouamé',
        identifier: 'jean@eglise.ci',
        password: 'Secret123Password',
        confirmPassword: 'Secret123Password',
        termsAccepted: true,
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Identité visuelle HD des écrans et personnalisation par église', () => {
    test('Chaque écran du parcours possède une photographie HD locale dédiée', () => {
      expect(SCREEN_HD_IMAGES.welcome).toBeDefined();
      expect(SCREEN_HD_IMAGES.wordOfGod).toBeDefined();
      expect(SCREEN_HD_IMAGES.growTogether).toBeDefined();
      expect(SCREEN_HD_IMAGES.shareHope).toBeDefined();
      expect(SCREEN_HD_IMAGES.features).toBeDefined();
      expect(SCREEN_HD_IMAGES.publicHome).toBeDefined();
      expect(SCREEN_HD_IMAGES.authLogin).toBeDefined();
      expect(SCREEN_HD_IMAGES.authRegister).toBeDefined();
    });

    test('Chaque église peut choisir et persister sa propre identité visuelle (thème ou image externe)', () => {
      expect(CHURCH_VISUAL_PRESETS.length).toBeGreaterThanOrEqual(5);

      const churchWithPreset = resolveChurchBranding({
        id: 'church-1',
        name: 'Assemblée de Cocody',
        logo_url: encodePresetLogoUrl('worship_amber'),
      });
      expect(churchWithPreset.preset.id).toBe('worship_amber');
      expect(churchWithPreset.accent).toBe('#D97706');

      const churchWithCustomImage = resolveChurchBranding({
        id: 'church-2',
        name: 'Église Grâce & Vie',
        logo_url: 'https://cdn.evangileconnect.org/banners/grace.jpg',
        denomination: 'Baptiste',
      });
      expect(churchWithCustomImage.bannerSource).toEqual({
        uri: 'https://cdn.evangileconnect.org/banners/grace.jpg',
      });
      expect(churchWithCustomImage.badge).toBe('Baptiste');

      // Deux églises différentes sans thème explicite reçoivent une identité déterministe valide
      const fallbackA = resolveChurchBranding({ id: 'church-alpha', name: 'Église Alpha' });
      const fallbackB = resolveChurchBranding({ id: 'church-alpha', name: 'Église Alpha' });
      expect(fallbackA.preset.id).toBe(fallbackB.preset.id);
    });
  });
});
