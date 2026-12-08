import { expect, it } from 'vitest';
import { translations as strip } from '../../../components/research/feher2026/strings';
import { translations as riser } from '../../../components/research/gayNeto2014/strings';
import { strings as elastica } from '../../../components/research/mattiasson1981/i18n';
import { describeCase } from '../../../components/research/mattiasson1981/text';
import { cases, tolerance, meshErrorCeilings, axialExtensionBound } from '../../../components/research/mattiasson1981/cases';
import { findPost } from '../../blog';
import { unfinishedProClaims } from '../pro-copy';
import { allDictFor } from '../locales/all';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';

const reports = readRegistry().changes;
const locales = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl'] as const;

it.each(locales)('known wrong result: #2595 — %s distinguishes the riser friction tangent from elastic stiffness', locale => {
  expect(riser[locale].method).toContain('Coulomb');
});

it.each(locales)('known wrong result: #2595 — %s scopes the elastica criterion to the reference cases', locale => {
  const force = cases.filter(c => c.kind === 'force');
  const text = describeCase(elastica[locale], locale, { tolerance, meshErrorCeilings, axialExtensionBound, momentArea: cases.at(-1)!.input.sections['1'].a, first: force[0].parameter, last: force.at(-1)!.parameter });
  expect(text.solverDescription).toMatch(/checked cases|casos (?:comprobados|verificados)|Referenzfälle|cas vérifiés|kontrol edilen|ellenőrzött|casi verificati|gecontroleerde gevallen|核验算例/i);
  const limit = new Intl.NumberFormat(locale, { style: 'percent', maximumSignificantDigits: 3 }).format(tolerance);
  expect(text.solverDescription).toContain('<' + limit);
});

it.each(Object.entries(strip))('known wrong result: #2595 — %s reports the sampled equilibria and qualifies the fold', (_, words) => {
  expect(words.runText).toMatch(/sampled|muestread|amostrad|mintavét|campionat|abgetastet|échantillonn|örneklenen|bemonsterd|采样|выборочн|disampel|サンプル|lấy mẫu|표본|próbkowan/i);
  for (const text of [words.cusp, words.interactive]) expect(text).toMatch(/possible fold|posible pliegue|possível dobra|lehetséges redő|possibile piega|mögliche Falte|pli possible|olası bir kıvrım|mogelijke vouw|возможная складка|可能.*折点|lipatan yang mungkin|折り返し点がある可能性|điểm gập có thể|접힘 가능성|możliwa fałda/i);
});

it.each(locales)('known wrong result: #2595 — %s identifies both deep-beam cases in the comparison', locale => {
  const excerpt = findPost('bars-or-finite-elements')!.i18n[locale]!.excerpt;
  expect(excerpt).toMatch(/L\/h = 3.*L\/h = 2/);
  expect(excerpt).toMatch(/shell|lámina|casca|Schale|coque|kabuk|héj|guscio|schaal|壳/i);
});

it.each(locales)('known wrong result: #2595 — %s identifies reverse-curvature restraint and torsion scope', locale => {
  expect(allDictFor(locale)['steelSheet.bracing.hint']).toContain('F.1(4)');
  const notice = reports.find(report => report.id === 'rc-other-codes-torsion-unchecked')!;
  expect(notice.explanation[locale]).toMatch(/N[uᵤ] = 0/);
});

it.each([
  ['Stiamo ancora sviluppando Stabileo PRO.', true],
  ['L’IA (come l’intero piano PRO) è ancora in beta.', true],
  ['Il dimensionamento dell’acciaio è ancora in beta.', false],
  ['L’IA è ancora in beta.', false],
] as const)('known wrong result: #2595 — classify the Italian subject in %s', (sentence, blocked) => {
  expect(unfinishedProClaims(sentence, 'it', { aboutPro: true })).toEqual(blocked ? [sentence] : []);
});

it.each(Object.entries(strip))('known wrong result: #2595 — %s qualifies the fold on the interactive research control', (_, words) => {
  expect(words.runNote).toMatch(/possible fold|posible pliegue|possível dobra|lehetséges redő|possibile piega|mögliche Falte|pli possible|olası bir kıvrım|mogelijke vouw|возможная складка|可能.*折点|lipatan yang mungkin|折り返し点がある可能性|điểm gập có thể|접힘 가능성|możliwa fałda/i);
});
