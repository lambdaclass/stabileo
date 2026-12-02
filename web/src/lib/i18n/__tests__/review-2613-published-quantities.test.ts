import { buildPublicLocales } from '../offered-research';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { exampleStrings } from '../../../components/examples/strings';
import { topoptStrings } from '../../../components/research/andreassen2011/i18n';
import summary from '../../../components/research/feher2026/main-copy.json';
import { translations as strip } from '../../../components/research/feher2026/strings';
import { it as archIt } from '../../../components/research/heyman1966/strings-it';
import { nl as archNl } from '../../../components/research/heyman1966/strings-nl';
import { articleStrings as grossmanArticle } from '../../../components/research/grossman2026/article';
import { STRINGS } from '../../../components/research/i18n';
import { articleStrings } from '../../../components/research/riksCrisfield/article';
import { toolTranslations } from '../../../components/tools/translations';
import { CHANGELOG } from '../../changelog';
import { allDictFor } from '../locales/all';
import { unfinishedProClaims } from '../pro-copy';

it.each([
  [exampleStrings.de['rc-column.p.mu'], 'Bemessungsbiegemoment Mu'],
  [exampleStrings.fr['rc-column.p.mu'], 'Moment fléchissant de calcul Mu'],
  [topoptStrings('it').checkNames[4], 'differenza assoluta'],
  [topoptStrings('nl').checkNames[4], 'absolute verschil'],
  [summary.nl.openNote, 'eerste helft van de booglengte'],
  [summary.it.openNote, 'prima metà della lunghezza d’arco'],
  [strip.nl.why.items[1].title, 'paragraaf 3.2 en tabel 1'],
  [archIt.summary.load, 'λmax × P'],
  [archNl.summary.load, 'λmax × P'],
  [STRINGS.nl.springsRigidity, 'max |G|/k ≤ 10⁻⁶'],
  [STRINGS.it.springsRigidity, 'max |G|/k ≤ 10⁻⁶'],
  [grossmanArticle(STRINGS.nl, 'nl').springsFoamComparison, '±0,002'],
  [grossmanArticle(STRINGS.it, 'it').springsFoamComparison, '±0,002'],
  [STRINGS.en.researchLanguages, 'This page'],
  [STRINGS.es.researchLanguages, 'Esta página'],
  [STRINGS.pt.researchLanguages, 'Esta página'],
  [STRINGS.zh.researchLanguages, '本页'],
  [STRINGS.hu?.researchLanguages, 'Ez az oldal'],
  [articleStrings('nl').methodText, 'eenheidsgewicht voor de belastingterm'],
  [toolTranslations.nl['tools.uniform'], 'Gelijkmatig verdeelde belasting'],
  [CHANGELOG.flatMap(entry => entry.i18n.nl.items).join('\n'), 'vereiste verankeringslengte van de omtrekstaven'],
])('known wrong result: #2613 — the displayed quantity includes %s / %s', (value, expected) => {
  expect(value).toContain(expected);
});

it.each([
  ['en', 'bending axis', 'provisional'], ['es', 'eje de flexión', 'provisional'],
  ['pt', 'eixo de flexão', 'provisória'], ['de', 'Biegeachse', 'vorläufig'],
  ['fr', 'axe de flexion', 'provisoire'], ['tr', 'eğilme eksenine', 'geçici'],
  ['hu', 'hajlítási tengelyre', 'ideiglenes'], ['it', 'asse di flessione', 'provvisoria'],
  ['zh', '弯曲轴', '暂定'], ['nl', 'buigas', 'voorlopig'],
] as const)('known wrong result: #2613 — %s qualifies F.4 symmetry and case 17 classification', (locale, axis, classification) => {
  const dict = allDictFor(locale);
  expect.soft(dict['c301.f.f4Rpc']).toContain(axis);
  expect(dict['steel.b41.c17']).toContain(classification);
});

it.each([
  ['nl', 'PRO is beschikbaar in ontwikkelingslanden', false],
  ['nl', 'PRO is een bètaproduct.', true],
  ['it', 'IL MODULO AI DI PRO È IN BETA', false],
  ['it', 'PRO È IN BETA AI FINI DELLA PROVA', true],
] as const)('known wrong result: #2613 — %s evaluates %s', (locale, text, flagged) => {
  expect(unfinishedProClaims(text, locale, { aboutPro: true })).toEqual(flagged ? [text] : []);
});

it.each([
  ['1', 'nl', 'en-US', 'Klaar.'], ['1', 'en', 'nl-BE', 'Done.'],
  ['0', 'nl', 'en-US', 'Done.'], ['1', 'unknown', 'nl-BE', 'Klaar.'],
])('known wrong result: #2613 — OAuth completion uses manual preference %s %s with browser %s', (manual, stored, language, expected) => {
  const html = readFileSync(new URL('../../../../../web/oauth-callback.html', import.meta.url), 'utf8').replace('%STABILEO_OAUTH_LOCALES%', buildPublicLocales(true).join(','));
  const message = { textContent: '' };
  runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)![1], {
    document: { documentElement: {}, getElementById: () => message }, navigator: { language },
    localStorage: { getItem: (key: string) => key === 'stabileo-lang-manual' ? manual : stored },
    history: { replaceState() {} }, location: { search: '', pathname: '/' }, URLSearchParams, setTimeout() {},
  });
  expect(message.textContent).toContain(expected);
});

it.each(['compatibility-lesson-force-balance', 'compatibility-lesson-moment-balance', 'f62-channel-minimum-modulus', 'gallery-column-tie-spacing'])(
  'known wrong result: #2613 — %s identifies both delivering PRs', id => {
    const notice = JSON.parse(readFileSync(new URL('../../provenance/result-changes/' + id + '.json', import.meta.url), 'utf8'));
    expect(notice.prs).toEqual(expect.arrayContaining([2595, 2613]));
  },
);

it.each([
  ['steel.assume.torsionalLengthIsMemberLength', 'Lz = L'],
  ['steel.e4.evaluatedI', 'Lz = L'],
  ['steel.e4.gap.torsionalUnbracedLength', 'Lz = L'],
] as const)('known wrong result: #2613 — %s states the engine fallback for torsion', (key, expected) => {
  expect(allDictFor('it')[key]).toContain(expected);
});

it('known wrong result: #2613 — the moment notice identifies global equilibrium', () => {
  const notice = JSON.parse(readFileSync(new URL('../../provenance/result-changes/compatibility-lesson-moment-balance.json', import.meta.url), 'utf8'));
  expect(notice.title.en).toBe('Compatibility worksheets check global moment balance');
});
