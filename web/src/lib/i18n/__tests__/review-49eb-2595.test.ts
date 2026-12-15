import { articleStrings } from '../../../components/research/grossman2026/article';
import { expect, it } from 'vitest';
import { hubTranslations } from '../../../components/tools/hub-i18n';
import { RESEARCH_DICTIONARIES, STRINGS } from '../../../components/research/i18n';
import { translations as feher } from '../../../components/research/feher2026/strings';
import { translations as cqc } from '../../../components/research/cqc1981/strings';
import { findPost } from '../../blog';
import { findStandingPage } from '../../blog/pages';
import notices from '../../provenance/result-change-translations/it.json';
import channel from '../../provenance/result-changes/f62-channel-minimum-modulus.json';
import { allDictFor } from '../locales/all';
import { unfinishedProClaims } from '../pro-copy';

it.each([
  ['course.kinematics.gic.transRigid', /αΔTL.*incrementi indipendenti.*null/],
  ['course.dynamics.mass.guyan.why', /inerzia nulla.*assemblat/],
  ['course.dynamics.ui.explain.gamma', /massa efficace misura la partecipazione.*direzione/],
  ['course.dynamics.ui.mass.tableCaption', /massa concentrata.*svincoli/],
  ['course.second-order.refuse.trussCouple', /punto di applicazione.*collegamento/],
  ['course.plastic.mech.vwAgree', /stima incrementale.*λ ≈ \{lambda\}/i],
  ['course.plastic.user.compare', /stima incrementale.*λ ≈ \{lambda\}/i],
  ['course.plastic.trace.noMechanism', /modello discretizzato.*flessione.*assiale/],
  ['steel.assume.noSectionClassification', /classificazione.*§B\.4.*ala.*F\.6\.2/],
  ['generator.builtUp.torsion.partHasNoJ', /generatore.*calcolare J/],
  ['steel.tc.calc.weldNoHoles', /ipotesi.*senza fori.*An = Ag/i],
  ['c301.refuse.qNonPositive', /rapporto.*Qa = Aeff\/Ag/],
  ['c301.refuse.e6Connector', /bulloni.*E\.6\.1.*(?:saldature.*precaricati|precaricati.*saldature).*E\.6\.2/],
  ['steps.trusses.compat.KWhy', /P − P⁰ = k p.*Q = Qj \+ Qe.*K q = Q/],
  ['steps.deformation.axialLeftOut', /aste di telaio.*∫N\(x\)n\(x\)/],
  ['steps.m.virtualWork.opt.axial.label', /aste di telaio.*∫N\(x\)n\(x\)/],
  ['steps.m.joints.help', /reazioni.*equilibrio.*nodi.*equilibrio globale/i],
  ['steps.m.compatibility.requires', /aste reticolari.*campata.*carichi assiali distribuiti/],
  ['steps.m.castigliano.help', /minimo lavoro.*secondo.*δ = ∂U\/∂P/],
  ['steps.m.castigliano.whatFirst', /secondo teorema/],
  ['steps.m.castigliano.whatSecond', /minimo lavoro/],
  ['steps.m.castigliano.subtitleFirst', /secondo teorema/],
  ['steps.m.castigliano.subtitleSecond', /minimo lavoro/],
  ['steps.m.castigliano.s3', /minimo lavoro/],
  ['steps.m.castigliano.f2', /secondo teorema/],
  ['course.dynamics.mdof.err.shear.otherParts', /usa solo le aste del telaio/],
  ['pro.shellInfoSlab', /stessi ID dei nodi\)\. Nodi condivisi = collegati/],
] as const)('known wrong result: #2595 — %s qualifies the worksheet or design assumption', (key, condition) => {
  expect(allDictFor('it')[key]).toMatch(condition);
});

it.each([
  ['it', feher.it.halfShort, /prima metà della lunghezza d’arco/i],
  ['it', feher.it.startLost, /solutore.*ramo iniziale.*possibile.*scatto/i],
  ['it', articleStrings(STRINGS.it, 'it').springsFoamComparison, /margine di confronto di 0,003.*incertezza di digitalizzazione ±0,002/],
  ['it', STRINGS.it.formMethod, /forza assiale di trazione divisa per la lunghezza/],
  ['it', hubTranslations.it['tools.topic.beams.lead'], /travature reticolari.*sforzi assiali.*spostamenti nodali/],
] as const)('known wrong result: #2595 — %s describes the tool output %s', (_, text, condition) => {
  expect(text).toMatch(condition);
});

it.each(Object.entries(RESEARCH_DICTIONARIES))('known wrong result: #2595 — %s distinguishes the Fig. 5 comparison margin and reading uncertainty', (locale, copy) => {
  const text = articleStrings(copy, locale).springsFoamComparison;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const margin = number.format(0.003);
  const uncertainty = '±' + number.format(0.002);
  expect(text).toContain(margin);
  expect(text.slice(text.indexOf(margin) + margin.length)).toContain(uncertainty);
  expect(copy.springsNoReference).toContain(uncertainty);
});

it.each(Object.entries(RESEARCH_DICTIONARIES))('known wrong result: #2613 — %s publishes the comparison allowance alongside the Fig. 5 reading uncertainty', (locale, copy) => {
  const fmt = new Intl.NumberFormat(locale);
  expect(copy.springsNoReference).toContain('±' + fmt.format(0.002));
  expect(copy.springsNoReference).toContain('±' + fmt.format(0.003));
});

it.each(Object.entries(cqc))('known wrong result: #2595 — %s includes the native acceptance boundary', (_, strings) => {
  expect(strings.tolerance).toMatch(/≤ 1 × 10⁻⁸/);
});

it.each([
  ['end-to-end-certificates', /gradi di libertà determinati.*soluzione unica.*limita/],
  ['page-privacy', /calcolo.*cloud.*invia.*dati.*analisi/i],
  ['safety-advisories', /SA-2026-082[^\]]*base della neve.*pesi sismici.*casi di carico sismici.*analisi/],
  ['stabileo-0-3-0', /app web.*7 ottobre 2026.*sollecitazioni termiche/],
  ['safety-advisories', /tagli modali alla base lungo la direzione di eccitazione.*19 %/],
  ['stabileo-0-6-1', /posizione.*controventi.*diagramma dei momenti.*combinazione/],
  ['when-results-change', /angolo principale.*0,9π.*orientamenti.*giri/],
  ['torsion-bredt-saint-venant', /due delle tre.*picco sulla faccia esterna/],
  ['torsion-bredt-saint-venant', /È circolare.*picco sulla faccia esterna/],
  ['verificacion-flexion-cirsoc-201', /As,min = \(1,4\/fy\)·bw·d/],
] as const)('known wrong result: #2595 — %s publishes the applicable condition %s', (slug, condition) => {
  const post = slug.startsWith('page-') ? findStandingPage('/' + slug.slice(5)) : findPost(slug);
  expect(post?.i18n.it?.blocks.some(block => condition.test(JSON.stringify(block)))).toBe(true);
});

it('known wrong result: #2595 — certificate excerpt limits reconstruction to supported frames', () => {
  expect(findPost('end-to-end-certificates')!.i18n.it!.excerpt).toContain('i modelli supportati di telai e reticoli');
});

it.each([
  ['cirsoc301-member-checks', 'aste compresse con elementi di sezione snelli'],
  ['plastic-collapse-corrected', 'la plastica 3D rifiuta vincoli interni'],
  ['provided-torsion-stirrups', 'providedDepth riporta l’altezza utile calcolata dalle posizioni'],
  ['snow-companion-basis', 'quando la neve è l’azione di accompagnamento'],
  ['snow-combination-validation', 'neve è un’azione di accompagnamento'],
] as const)('known wrong result: #2595 — %s identifies the affected input', (id, expected) => {
  expect(notices[id].explanation).toContain(expected);
  if (id === 'snow-companion-basis') expect(notices[id].title).toContain(expected);
});

it.each([
  ['pt', 'sentido horário', 'sentido anti-horário'],
  ['ja', '時計回り', '反時計回り'],
  ['ru', 'по часовой стрелке', 'против часовой стрелки'],
] as const)('known wrong result: #2595 — %s names both rotations without relying on glyphs', (locale, cw, ccw) => {
  const dictionary = allDictFor(locale);
  expect(dictionary['ctx.rotate90cw']).toContain(cw);
  expect(dictionary['ctx.rotate90cw']).not.toContain(ccw);
  expect(dictionary['ctx.rotate90ccw']).toContain(ccw);
});

it.each(Object.entries(channel.explanation))('known wrong result: #2595 — %s defines the weak-axis section modulus', (_, text) => {
  expect(text).toContain('Sy,min = Iy/cmax');
});

it.each([
  ['Il piano PRO con strumenti di progettazione è ancora in beta', true],
  ['PRO e l’IA sono in beta', true],
  ['L’assistente IA di PRO è in versione beta', false],
] as const)('known wrong result: #2595 — evaluates the subject of “%s”', (sentence, flagged) => {
  expect(unfinishedProClaims(sentence, 'it', { aboutPro: true })).toEqual(flagged ? [sentence] : []);
});
