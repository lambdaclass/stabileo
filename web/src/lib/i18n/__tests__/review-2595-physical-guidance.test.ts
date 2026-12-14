import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { gameStrings } from '../../../components/diagram-game/strings';
import { translations as biggins } from '../../../components/research/biggins2026/strings';
import { translations as feher } from '../../../components/research/feher2026/strings';
import { STRINGS } from '../../../components/research/i18n';
import { translations as riks } from '../../../components/research/riksCrisfield/article';
import { findPost } from '../../blog';
import { findStandingPage } from '../../blog/pages';
import { ADVISORIES } from '../../provenance/advisories';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';
import { allDictFor } from '../locales/all';
import { unfinishedProClaims } from '../pro-copy';

const italian = allDictFor('it');

it.each([
  ["course.plastic.doc.sectionsLead","coppia applicata rende discontinuo"],
  ["course.plastic.sec.joint","momento continuo"],
  ["course.plastic.doc.compareNote","picco tra due sezioni"],
  ["course.plastic.trace.min","sezioni campionate"],
  ["course.plastic.kin.combineLead","rotazioni uguali e opposte"],
  ["course.plastic.trace.help","finché continua la plasticizzazione"],
  ["course.dynamics.sdof.regime.is.critical","soglia tra risposta libera"],
  ["course.second-order.opts.help.method","una volta al primo ordine"],
  ["course.second-order.doc.intro.so-buckling-phi","aumenta il conteggio dei modi"],
  ["course.second-order.doc.bk.modes.what","spostamenti nodali nulli"],
  ["steps.m.momentArea.areasWhy","wℓ³/(12EI) e w₀ℓ³/(24EI)"],
  ["steps.m.castigliano.coefCaption","M₀ danno spostamenti in m o rotazioni in rad"],
  ["steps.m.castigliano.coefCaptionOff","M₀ danno spostamenti in m o rotazioni in rad"],
  ["steps.trusses.compat.aWhy","spostamento dipende da q"],
  ["steps.cuts.end.fromRef","asta appartenente a un anello"],
  ["steel.assume.webAndFlangeThicknessInferred","snellezza delle piastre restano non valutate"],
  ["steel.assume.ultimateStrengthInferred","rottura a trazione resta non valutata"],
  ["steel.assume.torsionalConstantZeroWhenAbsent","F.2.4c resta non valutata"],
  ["steel.checker.experimentalBody","benchmark automatici"],
  ["generator.notice.roofWithoutPurlins","ogni capriata interessata"],
  ["steel.grades.note.shearModulusDerived","G = E / (2·(1 + ν))"],
  ["section.sheet.centroidUnavailable","geometria disponibile per questa sezione"],
  ["course.plastic.trace.help","si scarica, recupera rigidezza elastica"],
])('known wrong result: #2595 — %s states %s', (key, expected) => {
  expect(italian[key]).toContain(expected);
});

it.each([
  ["bars-or-finite-elements","it","massimo può trovarsi in campata"],
  ["page-cirsoc","it","singolo risultato"],
  ["safety-advisories","it","differenza di temperatura di 20 °C tra le flange"],
  ["safety-advisories","it","carico assiale uniforme coincideva con la media"],
  ["safety-advisories","it","i risultati dinamici interessati"],
  ["safety-advisories","it","disegni di armatura"],
  ["safety-advisories","it","l’area e il passo delle staffe"],
  ["page-reliability","it","SA-2026-039 reimporta le sezioni"],
  ["page-usage-data","it","prima esportazione e i giorni di attività"],
  ["stabileo-0-5-0","it","modulo del picco"],
  ["stabileo-0-5-0","it","minimo con segno può diventare più negativo"],
  ["torsion-bredt-saint-venant","it","lunghezza e al cubo dello spessore"],
  ["the-determinism-boundary","it","modelli elastici lineari conservativi"],
  ["the-determinism-boundary","it","geometria, carichi e direzioni dei vincoli"],
  ["when-results-change","it","in ciascuna lingua offerta"],
  ["safety-advisories","tr","iki istisna dışında"],
  ["safety-advisories","zh","两项例外"],
] as const)('known wrong result: #2595 — %s in %s includes %s', (slug, locale, expected) => {
  const page = slug.startsWith('page-') ? findStandingPage('/' + slug.slice(5)) : findPost(slug);
  expect(JSON.stringify(page?.i18n[locale])).toContain(expected);
});

it.each([
  ["changelog.d/italian-language.md","Switching languages"],
  ["docs/releases/v0.4.0.it.md","Rigenera i carichi interessati"],
  ["docs/releases/v0.6.2.it.md","verifica le forze delle pareti trasferite alla fondazione"],
  ["docs/releases/v0.6.2.it.md","verifica le risultanti e i momenti statici delle zone di copertura"],
  ["docs/releases/v0.6.2.it.md","pesi sismici, azioni sismiche"],
])('known wrong result: #2595 — %s includes %s', (file, expected) => {
  expect(readFileSync(new URL('../../../../../' + file, import.meta.url), 'utf8')).toContain(expected);
});

it.each([
  ["corotational-member-load-frame","explanation","it","dei carichi meccanici a direzione fissa nel riferimento globale"],
  ["corotational-member-load-frame","title","it","carichi meccanici a direzione fissa nel riferimento globale"],
  ["governing-envelope-true-peak","explanation","it","Il modulo del picco può aumentare o restare uguale. Il minimo con segno può diventare più negativo."],
  ["linear-small-displacement-warning","explanation","it","l’accorciamento relativo della proiezione della corda sull’asse originale"],
  ["rc-flanged-beams-designed-about-depth","explanation","it","con l’altezza della sezione orientata verticalmente"],
  ["gallery-column-tie-spacing","explanation","de","Der vom Längsstabdurchmesser abhängige Höchstabstand der Bügel richtete sich nach der früheren Ausgabe."],
] as const)('known wrong result: #2595 — %s %s in %s', (id, field, locale, expected) => {
  const notice = readRegistry().changes.find(change => change.id === id);
  expect(notice?.[field][locale]).toContain(expected);
});

it('known wrong result: #2595 — shell envelopes omit the displaced case', () => {
  expect(ADVISORIES.find(a => a.id === 'SA-2026-047')?.title.it).toContain('gli inviluppi tenevano conto solo delle tensioni');
});

it.each([
  ["en","assuming a symmetric section"],
  ["es","suponiendo una sección simétrica"],
  ["pt","admitindo uma seção simétrica"],
  ["de","bei angenommenem symmetrischem Querschnitt"],
  ["fr","en supposant une section symétrique"],
  ["tr","simetrik kesit varsayımıyla"],
  ["hu","szimmetrikus szelvényt feltételezve"],
  ["it","assumendo una sezione simmetrica"],
  ["zh","假定截面对称"],
  ["nl","bij symmetrie van de doorsnede om de buigas"],
] as const)('known wrong result: #2595 — %s qualifies the equal-modulus assumption', (locale, phrase) => {
  expect(allDictFor(locale)['c301.f.f4Rpc']).toContain(phrase);
});

it.each([
  ['1 remaining life', gameStrings.it.livesLeft.replace('{n}', '1'), 'Vite rimaste: 1'],
  ['first Euler error', biggins.it.checkLabels['Euler f0 relative error'], 'Errore relativo sul primo'],
  ['second Euler error', biggins.it.checkLabels['Euler f1 relative error'], 'Errore relativo sul secondo'],
  ['Fehér comparison scope', feher.it.why.items[1].title, 'Sezione 3.2 e Tabella 1'],
  ['AT2 length', STRINGS.it.lengthStrength, 'a parità di E e Gc, aumentando ℓ diminuisce la tensione di picco'],
  ['signed snap-through axes', riks.it.downwardLoadAgainstDownwardApexDisplacementOrange, 'entrambi positivi verso il basso'],
])('known wrong result: #2595 — %s', (_label, actual, expected) => {
  expect(actual).toContain(expected);
});

it.each([
  ['PRO supporta lo sviluppo di modelli.', false],
  ['Stiamo sviluppando modelli con PRO.', false],
  ['Stiamo ancora sviluppando il piano PRO.', true],
  ['L’assistente AI integrato è in beta.', false],
  ['PRO è in beta per dare accesso ai modelli.', true],
] as const)('known wrong result: #2595 — %s', (sentence, flagged) => {
  expect(unfinishedProClaims(sentence, 'it', { aboutPro: true })).toEqual(flagged ? [sentence] : []);
});

it.each(['de', 'es', 'fr', 'hu', 'it', 'pt', 'tr', 'en', 'zh', 'nl'] as const)(
  'known wrong result: #2595 — %s distinguishes the shear-lag argument separator from a decimal mark', locale => {
    const cap = ['en', 'zh'].includes(locale) ? 'min(1 − x̄/L, 0.9)' : 'min(1 − x̄/L; 0,9)';
    for (const key of ['c301.d.uShearLag', 'steel.tc.calc.u']) expect(allDictFor(locale)[key]).toContain(cap);
  },
);
