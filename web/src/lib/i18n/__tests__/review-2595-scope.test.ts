import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { translations as feher } from '../../../components/research/feher2026/strings';
import summary from '../../../components/research/feher2026/main-copy.json';
import { STRINGS } from '../../../components/research/i18n';
import { findPost } from '../../blog';
import { findStandingPage } from '../../blog/pages';
import notices from '../../provenance/result-change-translations/it.json';
import { allDictFor } from '../locales/all';
import { unfinishedProClaims } from '../pro-copy';

it.each([
  ['course.influence.doc.mb.fig', /reazione.*opposto.*proiezione.*carico mobile/],
  ['course.plastic.st.elasticWhy', /sezioni campionate.*estremi continui/],
  ['course.plastic.user.ignored.zero', /estremità libera senza coppia applicata/],
  ['course.dynamics.sdof.dataCaption', /pulsazione.*rad\/s/],
  ['course.dynamics.sdof.damp.wdLabel', /[Pp]ulsazione.*rad\/s/],
  ['course.dynamics.ui.points.help', /massa.*m = W\/g.*tonnellate/],
  ['course.plastic.mech.manyDof', /norma euclidea.*rotazione/],
  ['course.second-order.doc.bk.keff.why', /partecipazione.*forma modale/],
  ['course.statics.err.count', /meno.*se.*stabile/i],
  ['course.statics.fm.fund.how', /componenti scalari.*Xᵢ/],
  ['course.statics.vw.why.relDisp', /risultante delle reazioni.*nulla.*compatibilità/],
  ['steel.assume.torsionalLengthIsMemberLength', /lunghezza torsionale indicata.*Lz = L.*lunghezza dell’asta/],
  ['steel.workflow.geometry.blocked', /posizioni.*ala.*efficacia/],
  ['steel.rows.prop.weakInertia.why', /asse debole.*KL\/r.*entrambi/],
  ['generator.notice.bracingWithoutEaveBeams', /rigidezza.*dipende/],
  ['steps.m.virtualWork.what', /reazioni virtuali.*spostamenti imposti/],
  ['steps.deformation.axialOff', /lavoro assiale meccanico.*telaio.*lavoro assiale delle aste reticolari/],
  ['steps.m.cuts.help', /agli estremi dei tratti.*entrambi i lati delle discontinuità.*zeri interni del taglio/],
] as const)('known wrong result: #2595 — %s identifies the applicable physical condition', (key, required) => {
  expect(allDictFor('it')[key]).toMatch(required);
});

it.each([
  ['bars-or-finite-elements', /primo ordine.*reazioni.*risultanti.*rotazioni/],
  ['bars-or-finite-elements', /modello a gusci prevede il 17,6%.*58% in più di quanto preveda il modello a telaio/],
  ['conceptual-side-advanced-tools', /conteggio.*stabilità/],
  ['page-cirsoc', /Flessione e taglio.*certificato del singolo risultato/],
  ['page-cirsoc', /sperimentale fino a una revisione indipendente\. Verifica il certificato del singolo risultato/],
  ['page-terms', /prima analisi.*primo salvataggio.*prima esportazione.*giorni di attività.*account/],
  ['page-privacy', /feedback.*cloud.*richiesta AI.*fornitore/],
  ['stabileo-0-3-0', /m_x nell’elemento adiacente all’incastro/],
  ['stabileo-0-5-0', /modello 3D originale.*nuovo ritaglio.*risolvi/],
  ['safety-advisories', /sforzo normale combinato con flessione.*criterio 3D corretto/],
  ['stabileo-0-5-0', /struttura espressa in unità equivalenti.*dopo la conversione in unità fisiche comuni/],
  ['when-results-change', /sovrastimava il fattore per la compressione crescente verso l’estremità libera.*sottostimava per il peso proprio con compressione maggiore presso l’incastro/],
  ['the-determinism-boundary', /bilancio delle forze verticali è esatto: ΣRz/],
  ['verificacion-flexion-cirsoc-201', /1,4\/fy.*f'c e fy in MPa/],
  ['verificacion-flexion-cirsoc-201', /forza di compressione.*braccio.*momento nominale/],
  ['the-determinism-boundary', /proprietà dimostrate.*codice verificato/],
] as const)('known wrong result: #2595 — %s scopes its published claim (%s)', (slug, required) => {
  const article = slug.startsWith('page-') ? findStandingPage('/' + slug.slice(5)) : findPost(slug);
  expect(article?.i18n.it?.blocks.some(block => required.test(JSON.stringify(block)))).toBe(true);
});

it.each([
  ['gallery-slab-hard-walls', /w = 0.*inclinazione della normale.*libera.*tangente/],
  ['harmonic-modal-or-direct-per-frequency', /sistema discretizzato completo a ogni frequenza campionata/],
  ['invalid-static-shell-density', /JSON null.*zero numerico/],
  ['rc-other-codes-torsion-unchecked', /MPa.*mm².*mm.*N·mm.*10⁶.*kN·m/],
] as const)('known wrong result: #2595 — %s gives the physical interpretation', (id, required) => {
  expect(notices[id].explanation).toMatch(required);
});

it.each([
  ['0.4.0', /taglio parallelo alle ali \(G\.6\)/],
  ['0.6.3', /limite inferiore del moltiplicatore di collasso.*storia.*cerniere.*non è certificata/],
  ['0.6.4', /limite inferiore del moltiplicatore di collasso.*storia.*cerniere.*non è certificata/],
] as const)('known wrong result: #2595 — release %s states the scope of the check', (version, required) => {
  const page = readFileSync(new URL(`../../../../../docs/releases/v${version}.it.md`, import.meta.url), 'utf8');
  expect(page).toMatch(required);
});

it('known wrong result: #2595 — both Fehér examples load half the arc', () => {
  checkArcExamples(summary.it.openNote);
});

it('known wrong result: #2595 — a jump in computed states leaves snap-through open', () => {
  expect(feher.it.jumped).toMatch(possibleSnap);
});

it('known wrong result: #2595 — the fracture history admits a new maximum', () => {
  expect(STRINGS.it.hybridModel).toMatch(/Hₙ = max\(Hₙ₋₁, ψₙ⁺\).*H₀ = 0/);
});

it.each([['L’AI di PRO è in beta', false], ['L’AI DI PRO È IN BETA', false], ['PRO È IN BETA', true]] as const)(
  'known wrong result: #2595 — distinguishes the AI article in %s', (text, flagged) => {
    expect(unfinishedProClaims(text, 'it', { aboutPro: true })).toEqual(flagged ? [text] : []);
  },
);

it.each([
  ['en', 'bending axis', 'provisional'], ['es', 'eje de flexión', 'provisional'],
  ['pt', 'eixo de flexão', 'provisória'], ['de', 'Biegeachse', 'vorläufig'],
  ['fr', 'axe de flexion', 'provisoire'], ['tr', 'eğilme eksenine', 'geçici'],
  ['hu', 'hajlítási tengelyre', 'ideiglenes'], ['it', 'asse di flessione', 'provvisoria'],
  ['zh', '弯曲轴', '暂定'], ['nl', 'buigas', 'voorlopig'],
] as const)('known wrong result: #2595 — %s identifies the F.4 symmetry axis and provisional Case 17 limit', (locale, axis, provisional) => {
  const dictionary = allDictFor(locale);
  expect(dictionary['c301.f.f4Rpc']).toContain(axis);
  expect(dictionary['steel.b41.c17']).toContain(provisional);
});

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'nl', 'zh'] as const)(
  'known wrong result: #2595 — %s converts rupture force and caps both buckling branches', locale => {
    const dictionary = allDictFor(locale);
    for (const [key, result] of [['steel.tc.calc.yield', 'phiPn'], ['steel.tc.calc.rupture', 'phiPn'],
      ['c301.d.yield', 'Pn'], ['c301.e.pn', 'Pn'], ['c301.g.vn', 'Vn']]) {
      const times = locale === 'zh' && ['c301.e.pn', 'c301.g.vn'].includes(key) ? ' × ' : '·';
      expect(dictionary[key], key).toContain(`${times}10⁻³ = {${result}} kN`);
    }
    expect(dictionary['c301.d.rupture']).toContain('{Fu}·{Ae}·10⁻³ = {Pn} kN');
    expect(dictionary['c301.f.ltbElastic']).toContain('min(Mcr, Mp) = {Mn}');
    expect(dictionary['c301.f.ltbInelastic']).toContain('min(Cb·[Mp − (Mp − Mr)·(Lb − Lp)/(Lr − Lp)], Mp) = {Mn}');
  },
);

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'nl', 'zh'] as const)(
  '%s substitutes the nominal shear with the 0.6 factor of CIRSOC 301 G.2.1', locale => {
    expect(allDictFor(locale)['c301.g.vn']).toMatch(/= 0[.,]6·\{Fy\}·\{Aw\}·\{Cv\}( × |·)10⁻³ = \{Vn\} kN/);
  },
);

it.each(['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'nl', 'zh'] as const)(
  'known wrong result: #2595 — %s reports the engine default for torsional length', locale => {
    expect(allDictFor(locale)['steel.e4.evaluatedI']).toContain('Lz = L');
  },
);

const possibleSnap = /cambia ramo\. Uno scatto fisico della lamina è una possibile interpretazione/;

function checkArcExamples(note: string) {
  expect(note).toMatch(/Con il carico sulla prima metà della lunghezza d’arco i nostri carichi limite/);
  expect(note).toMatch(/Per il carico sulla prima metà della lunghezza d’arco in \(0,96; 0\) lo scatto/);
}

it('every Italian Fehér string writes decimals with a comma and numeric pairs as (a; b)', () => {
  const text = JSON.stringify(feher.it).replace(/Sezion[ei] \d\.\d|arXiv:[\w.]+/g, '');
  expect(text).not.toMatch(/\d\.\d/);
  expect(text).not.toMatch(/\(\d[\d,]*, \d/);
});

it('the Italian Fehér open note writes decimals with a comma and pairs as (a; b)', () => {
  expect(summary.it.openNote).not.toMatch(/\d\.\d/);
  expect(summary.it.openNote).toContain('(0,64; 1,16)');
  expect(summary.it.openNote).not.toMatch(/\(\d[\d,]*, /);
});

it('known wrong result: #2595 — repeating the arc length in one example cannot qualify the other', () => {
  const phrase = 'prima metà della lunghezza d’arco';
  const wrong = summary.it.openNote.replace('Per il carico sulla ' + phrase, 'Per il carico a metà campata').replace(phrase, phrase + ', ' + phrase);
  expect(() => checkArcExamples(wrong)).toThrow();
});

it('known wrong result: #2595 — a switch of branch does not establish an impossible snap', () => {
  expect('La soluzione cambia ramo impossibile').not.toMatch(possibleSnap);
});

it('the Italian classroom post speaks of licences to manage, not of dismissing anyone', () => {
  const text = readFileSync(new URL('../../blog/translations/it/conceptual-side-advanced-tools.ts', import.meta.url), 'utf8');
  expect(text).toContain('né licenze da gestire');
  expect(text).not.toContain('licenziare');
});
