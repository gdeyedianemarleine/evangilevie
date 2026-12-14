import { bookNames, corpus, countQuestions, practice, themes, question } from '../src/lib/quiz';
import { youtubeId } from '../src/lib/review';
jest.mock('../src/lib/auth', () => ({ getValidAccessToken: jest.fn() }));
test('66 livres de la Genèse à l’Apocalypse et plus de 100 000 questions', () => {
  expect(bookNames).toHaveLength(66);
  expect(corpus()).toHaveLength(31170);
  expect(countQuestions(corpus())).toBe(154766);
  expect(question(corpus()[0], 1).source).toContain('Genèse 1.1');
  expect(corpus().slice(-1)[0].ref).toBe('Apocalypse 22.21');
});
test('chaque thème donne des réponses distinctes et une référence', () => {
  themes.forEach((_, i) => {
    const set = practice(i, 0);
    expect(set.length).toBe(10);
    for (const q of set) {
      expect(new Set(q.choices).size).toBe(4);
      expect(q.source).toContain(q.choices[q.correct]);
    }
  });
});
test('liens de diffusion limités aux vidéos YouTube', () => {
  expect(youtubeId('https://youtu.be/abcdefghijk?si=x')).toBe('abcdefghijk');
  expect(youtubeId('https://www.youtube.com/live/abcdefghijk')).toBe('abcdefghijk');
  expect(youtubeId('https://youtube.com.evil.example/watch?v=abcdefghijk')).toBeNull();
  expect(youtubeId('javascript:alert(1)')).toBeNull();
});
