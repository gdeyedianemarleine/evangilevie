import {
  colors,
  borderRadius,
  spacing,
  gradients,
  avatarGradients,
  gradientIndexFor,
  initialsOf,
  iconStroke,
  touchTarget,
} from '../src/lib/theme';

describe('Design System — Spécifications Évangile Connect', () => {
  test('Doit respecter la palette de couleurs officielle', () => {
    expect(colors.midnight).toBe('#14213D');
    expect(colors.primary).toBe('#2563EB');
    expect(colors.gold).toBe('#D4A84F');
    expect(colors.background).toBe('#F7F8FC');
    expect(colors.surface).toBe('#FFFFFF');
  });

  test("Doit définir les tokens d'espacement et de bordure conformes à l'accessibilité", () => {
    expect(spacing.md).toBe(12);
    expect(spacing.lg).toBe(16);
    expect(borderRadius.md).toBe(10);
    expect(touchTarget).toBeGreaterThanOrEqual(44);
  });

  test('Le fond épuré est blanc et le dégradé signature part de l’or vers le bleu de la charte', () => {
    expect(colors.canvas).toBe('#FFFFFF');
    expect(gradients.story[0]).toBe(colors.gold);
    expect(gradients.story[gradients.story.length - 1]).toBe(colors.primary);
    expect(gradients.story.length).toBeGreaterThanOrEqual(3);
  });

  test('Les icônes sont fines au repos et plus marquées à l’état actif', () => {
    expect(iconStroke.regular).toBeGreaterThanOrEqual(1.75);
    expect(iconStroke.regular).toBeLessThanOrEqual(2);
    expect(iconStroke.active).toBeGreaterThan(iconStroke.regular);
  });

  test('Les avatars à initiales sont déterministes', () => {
    const a = gradientIndexFor('Marie Kouassi');
    expect(a).toBe(gradientIndexFor('marie kouassi'));
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(avatarGradients.length);
    expect(gradientIndexFor(null)).toBeGreaterThanOrEqual(0);
  });

  test('Les initiales sont limitées à deux lettres majuscules', () => {
    expect(initialsOf('jean paul kouadio')).toBe('JP');
    expect(initialsOf('  ')).toBe('?');
    expect(initialsOf(undefined)).toBe('?');
  });
});
