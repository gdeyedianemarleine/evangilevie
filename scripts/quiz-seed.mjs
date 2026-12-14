// Un verset par chapitre pour les parties en ligne. Le mode solo utilise tout le corpus.
import { buildSync } from 'esbuild';
import fs from 'node:fs';
const bundle = buildSync({
  entryPoints: ['apps/mobile/src/lib/quiz.ts'],
  platform: 'node',
  bundle: true,
  format: 'cjs',
  write: false,
});
const target = { exports: {} };
new Function('module', 'exports', bundle.outputFiles[0].text)(target, target.exports);
const quiz = target.exports;
const rows = quiz.corpus();
const ids = new Set();
let seed = 51173;
Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const bank = [];
const prompts = new Set();
for (const v of quiz.shuffle([...rows])) {
  const chapter = v.ref.slice(0, v.ref.lastIndexOf('.'));
  if (ids.has(chapter) || !v.words.length || v.text.length > 340) continue;
  ids.add(chapter);
  const { prompt, choices, correct } = quiz.question(
    v,
    v.unique && Math.random() < 0.35 ? v.words.length + 1 : 1,
  );
  bank.push({ prompt, choices, correct });
}
for (const v of rows)
  for (let k = 0; k <= v.words.length + Number(v.unique); k++) {
    const q = quiz.question(v, k);
    if (q.choices.length !== 4 || q.correct < 0 || !q.choices[q.correct] || prompts.has(q.prompt))
      throw Error(q.prompt);
    prompts.add(q.prompt);
  }
console.log(prompts.size, 'questions distinctes', bank.length, 'questions en ligne');
if (prompts.size < 100001 || bank.length < 1000) throw Error('Corpus insuffisant');
fs.writeFileSync(
  'supabase/migrations/20261214000008_quiz_bank.sql',
  `-- Généré par scripts/quiz-seed.mjs, Louis Segond 1910.
INSERT INTO public.quiz_bank(id,question) VALUES
` +
    bank
      .map((x, i) => '(' + (i + 1) + ",'" + JSON.stringify(x).replaceAll("'", "''") + "'::jsonb)")
      .join(',\n') +
    '\nON CONFLICT(id) DO UPDATE SET question=excluded.question;\n',
);
