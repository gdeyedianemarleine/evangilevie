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

import { analyzeText, analyzePost, composeCompanion, normalizeText, summarize } from '../src/lib/ai/engine';
import { EMOTION_CONTENT, LIFE_THEMES, CRISIS_ACTION } from '../src/lib/ai/knowledge';
import { getPassageText, parseReference } from '../src/lib/bible';
import { EMOTIONS } from '../src/lib/growth';

describe('IA hors ligne — compréhension du français', () => {
  it('normalise accents, majuscules et apostrophes', () => {
    expect(normalizeText("J'ai PEUR de l’Avenir !")).toBe('j ai peur de l avenir');
  });

  it("détecte l'émotion dominante et le thème de vie", () => {
    const a = analyzeText("Je suis très inquiète, j'ai perdu mon emploi et je n'arrive plus à payer le loyer");
    expect(a.emotions[0].key).toBe('anxiete');
    expect(a.themes.map((t) => t.theme.key)).toEqual(expect.arrayContaining(['travail', 'finances']));
  });

  it('gère la négation (« je ne suis pas triste »)', () => {
    expect(analyzeText('je ne suis pas triste').emotions.find((e) => e.key === 'tristesse')).toBeUndefined();
    expect(analyzeText('je suis plus triste que jamais').emotions[0]?.key).toBe('tristesse');
  });

  it('repère les signaux de détresse', () => {
    expect(analyzeText("j'ai envie de mourir").crisis).toBe(true);
    expect(analyzeText("je suis fatigué aujourd'hui").crisis).toBe(false);
  });
});

describe('IA hors ligne — compagnon', () => {
  it('répond à chaque émotion avec des versets réels', () => {
    for (const e of EMOTIONS) {
      const c = composeCompanion({ emotion: e.key });
      expect(c.verses.length).toBeGreaterThanOrEqual(2);
      expect(c.meditation).toBeTruthy();
      expect(c.prayer).toBeTruthy();
      expect(c.action).toBeTruthy();
    }
  });

  it('combine émotion déduite du texte et thème', () => {
    const c = composeCompanion({ need: "J'ai peur de rater mon examen de demain" });
    expect(c.title).toContain('Études');
    expect(c.verses.length).toBeGreaterThanOrEqual(3);
  });

  it('oriente vers une aide humaine en cas de détresse', () => {
    const c = composeCompanion({ need: 'Je veux mourir, je suis seul' });
    expect(c.action).toBe(CRISIS_ACTION);
  });

  it('propose une parole même sans signal reconnu', () => {
    expect(composeCompanion({ need: 'bonjour' }).verses.length).toBeGreaterThan(0);
  });

  it('ne cite que des passages existants de la Louis Segond 1910', () => {
    const refs = [...Object.values(EMOTION_CONTENT), ...LIFE_THEMES].flatMap((c) => c.refs);
    for (const r of refs) {
      const ref = parseReference(r);
      expect(ref).not.toBeNull();
      expect(getPassageText(ref!).length).toBeGreaterThan(0);
    }
  });
});

describe('IA hors ligne — fil d’actualité', () => {
  it('analyse une publication : thèmes, résumé, versets liés', () => {
    const body =
      'Dimanche, nous prierons pour les familles de notre quartier. Venez avec vos enfants et vos parents. ' +
      'Un temps de louange suivra, puis un repas fraternel. Chacun peut apporter un plat à partager avec les autres familles.';
    const insight = analyzePost({ id: 'p1', title: 'Culte des familles', body });
    expect(insight.themes).toContain('Famille');
    expect(insight.summary).toBeTruthy();
    expect(insight.summary!.length).toBeLessThanOrEqual(180);
    expect(insight.verses.length).toBeGreaterThan(0);
  });

  it('ne résume pas un texte déjà court', () => {
    expect(summarize('Culte à 9 h.')).toBeNull();
  });
});
