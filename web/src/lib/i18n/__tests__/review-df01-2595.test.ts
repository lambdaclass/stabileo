import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { translations as feher } from '../../../components/research/feher2026/strings';
import { riserHook } from '../../../components/research/gayNeto2014/card';
import { it as heyman } from '../../../components/research/heyman1966/strings-it';
import { STRINGS } from '../../../components/research/i18n';
import { findPost } from '../../blog';
import { findStandingPage } from '../../blog/pages';
import notices from '../../provenance/result-change-translations/it.json';
import { allDictFor } from '../locales/all';
import { unfinishedProClaims } from '../pro-copy';

it.each([
  ['course.plastic.trace.collapse', /stima incrementale/i],
  ['course.dynamics.mdof.part.caption', /direzionale.*rᵀM\*r del modello ridotto sulle coordinate attive/],
  ['course.dynamics.mass.lumped.why', /inerzia.*nulla.*matrice di massa assemblata/],
  ['course.second-order.doc.bk.internalMode', /una o più aste.*spostamenti nodali/i],
  ['course.second-order.bk.internalNote', /una o più aste.*spostamenti nodali/i],
  ['course.second-order.pd.ampLine', /rapporto.*secondo.*primo ordine/i],
  ['course.second-order.doc.intro.so-buckling-kg', /moltiplicatore critico.*λ₁.*carichi di riferimento/],
  ['course.second-order.doc.bk.compare.why', /numero limitato di modi.*sovrastim/],
  ['steel.assume.momentGradientIsUnity', /F\.1\.1.*doppia curvatura.*entrambe le ali/],
  ['steel.status.EXPERIMENTAL.desc', /verifiche automatiche.*validazione professionale/i],
  ['steel.assume.noTests', /benchmark.*articoli.*validazione professionale/i],
  ['steel.coldFormed.sharpCorners', /raggio.*riferimento|sovrastima.*dipende dal raggio/i],
  ['steel.e4.gap.torsionalUnbracedLength', /lunghezza efficace torsionale.*lunghezza efficace flessionale/i],
  ['material.modal.noAuthority', /qualità.*norma.*avvia/i],
  ['steps.m.crossBeams.converged', /ripartizione.*10⁻⁹.*momenti.*coppie.*nodi liberi/],
  ['steps.m.virtualWork.unitWhy', /termini di lavoro.*assiale.*stime diverse/],
  ['steps.cuts.ml.caption', /R ≠ 0.*R = 0.*coppia/],
] as const)('known wrong result: #2595 — %s states the scope of the calculation', (key, condition) => {
  expect(allDictFor('it')[key]).toMatch(condition);
});

it('known wrong result: #2595 — the next plastic event includes axial and bending yield', () => {
  const text = allDictFor('it')['course.plastic.trace.help'];
  expect(text).toMatch(/minimo.*flessione.*sforzo normale.*Np/);
});

it.each([
  ['en', 'perpendicular to tension', 'Doubly symmetric'], ['es', 'perpendicular a la tracción', 'doblemente simétrico'],
  ['pt', 'perpendicular à tração', 'duplamente simétrico'], ['fr', 'perpendiculaire à la traction', 'doublement symétrique'],
  ['de', 'senkrecht zur Zugkraft', 'Doppelsymmetrisches'], ['tr', 'çekme kuvvetine dik', 'çift simetrili'],
  ['hu', 'húzóerőre merőleges', 'kétszeresen szimmetrikus'], ['it', 'perpendicolare alla trazione', 'doppiamente simmetrico'],
  ['zh', '垂直于拉力', '双轴对称'],
] as const)('known wrong result: #2595 — %s identifies the hole dimension and E.4.4 symmetry', (locale, dimension, symmetry) => {
  const dict = allDictFor(locale);
  expect(dict['c301.d.anHoles']).toContain(dimension);
  expect(dict['steel.e4.evaluatedI']).toContain(symmetry);
});

it.each([
  ['bars-or-finite-elements', /regione.*carico concentrato.*2h/],
  ['end-to-end-certificates', /certificato.*errore.*spostamenti.*gradi di libertà determinati/i],
  ['page-cirsoc', /articoli coperti dagli esempi/],
  ['learn-structural-analysis-step-by-step', /precritica.*λ₁ > 1/],
  ['safety-advisories', /armatura effettiva.*entrambi i segni.*minore.*costruit/],
  ['safety-advisories', /SA-2026-035[^\]]*modello 3D originale/],
  ['safety-advisories', /SA-2026-039[^\]]*reimporta le sezioni/i],
  ['safety-advisories', /monoassiale[^.]*15 %.*biassiale.*direzione/],
  ['safety-advisories', /modello 2D.*piano X–Z.*solutore 3D/],
  ['the-determinism-boundary', /il bilancio delle forze verticali è esatto: ΣRz/],
  ['when-results-change', /può formare un meccanismo.*ruotare/],
  ['torsion-bredt-saint-venant', /componente parallela.*piano medio.*bordi stretti/],
  ['verificacion-flexion-cirsoc-201', /9\.6\.1\.2 della CIRSOC 201-2025/],
] as const)('known wrong result: #2595 — %s includes the applicable condition %s', (slug, scope) => {
  const post = slug.startsWith('page-') ? findStandingPage('/' + slug.slice(5)) : findPost(slug);
  expect(post?.i18n.it?.blocks.some(block => scope.test(JSON.stringify(block)))).toBe(true);
});

it('known wrong result: #2595 — the reliability lead and FAQ name the proved analyses', () => {
  const page = findStandingPage('/reliability')!.i18n.it!;
  for (const text of [page.lead, JSON.stringify(page.faq)]) expect(text).toMatch(/Lean.*lineare.*combinazioni.*modale.*collasso plastico/);
});

it.each([
  ['buckling-round-off-member-kg-omitted', /allungamento.*EA\/L.*forza/],
  ['rc-other-codes-torsion-unchecked', /storica.*sezioni piene.*non precompresse.*senza sforzo normale/],
  ['weld-groups-end-loaded', /fori adiacenti.*bordo.*dh\/2/],
] as const)('known wrong result: #2595 — %s identifies the engineering assumptions', (id, condition) => {
  expect(notices[id].explanation).toMatch(condition);
});

it.each([
  ['0.6.1', /tratto di lunghezza nota ma di posizione ignota.*posizione effettiva dei controventi.*diagramma dei momenti/],
  ['0.6.3', /correggi la cartella di lavoro.*reimportala.*verifica vincoli e carichi/i],
])('known wrong result: #2595 — release %s explains recovery', (version, condition) => {
  const page = readFileSync(new URL(`../../../../../docs/releases/v${version}.it.md`, import.meta.url), 'utf8');
  expect(page).toMatch(condition);
});

it('known wrong result: #2595 — the Fehér selector, rows and comparisons use the loaded arc', () => {
  expect(feher.it.half).toContain('prima metà della lunghezza d’arco');
  expect(feher.it.optimumRow).toContain('prima metà della lunghezza d’arco');
  expect(JSON.stringify(feher.it)).not.toContain('su metà campata');
});

it.each([['fr', 'partie suspendue'], ['tr', 'askıdaki'], ['hu', 'függő'], ['zh', '悬空段']] as const)(
  'known wrong result: #2595 — %s locates peak bending on the suspended side', (locale, suspended) => {
    expect(riserHook[locale]).toContain(suspended);
  });

it('known wrong result: #2595 — Shauer damage endpoints are reference states', () => {
  expect(STRINGS.it.shauerLead).toMatch(/stati di riferimento.*0.*1/);
});

it('known wrong result: #2595 — Heyman uses a circular arc with a half-opening angle', () => {
  expect(heyman.model).toContain('arco di circonferenza');
  expect(heyman.tableIntro).toContain('semiangolo di apertura α');
});

it.each([
  ['ASSISTENTE AI ANCORA IN BETA', false],
  ['Il piano PRO è in beta anche senza il modulo AI', true],
  ['Il piano PRO è ancora in corso di sviluppo', true],
] as const)('known wrong result: #2595 — identifies the subject of %s', (text, flagged) => {
  expect(unfinishedProClaims(text, 'it', { aboutPro: true })).toEqual(flagged ? [text] : []);
});

it.each([
  ['course.dynamics.mdof.part.caption', /rᵀM\*r del modello ridotto sulle coordinate attive/],
  ['course.dynamics.mass.lumped.why', /inerzia nulla nella matrice di massa assemblata/],
  ['course.plastic.trace.collapse', /stima incrementale/i],
] as const)('known wrong result: #2595 — %s qualifies the reported quantity', (key, condition) => {
  expect(allDictFor('it')[key]).toMatch(condition);
});

it('known wrong result: #2595 — a later unfinished PRO predicate retains its own subject', () => {
  const claim = 'L’AI è in beta e il piano PRO è in corso di sviluppo';
  expect(unfinishedProClaims(claim, 'it', { aboutPro: true })).toEqual([claim]);
});

it('known wrong result: #2595 — the published 0.6.1 article identifies an unlocated unbraced segment', () => {
  const rows = findPost('stabileo-0-6-1')!.i18n.it!.blocks.flatMap(block => block.k === 'table' ? block.rows : []);
  const row = rows.find(cells => cells.includes('SA-2026-064'));
  expect(row?.at(-1)).toMatch(/un’altra combinazione o da un tratto di lunghezza nota ma di posizione ignota.*posizione effettiva dei controventi.*diagramma dei momenti di quel tratto per la combinazione/);
});
