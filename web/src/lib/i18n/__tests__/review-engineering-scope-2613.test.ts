import { expect, it } from 'vitest';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';
import { allDictFor } from '../locales/all';
import { PUBLIC_LOCALES } from '../offered';

for (const locale of PUBLIC_LOCALES) {
  const dictionary = allDictFor(locale);
  it.each([
    ['course.plastic.trace.help', /Np/],
    ['course.plastic.trace.noMechanism', /Np/],
    ['course.plastic.trace.collapse', /λ ≈ \{lambda\}/],
    ['course.kinematics.req.imposedRigid', /αΔTL/],
    ['course.kinematics.dsm.rigid.reduce', /δu/],
    ['course.second-order.doc.intro.so-buckling-kg', /λ₁/],
    ['steps.trusses.compat.KWhy', /P⁰/],
  ] as const)(`known wrong result: #2613 — ${locale} states the condition on %s`, (key, condition) => {
    expect(dictionary[key]).toMatch(condition);
  });
}
const torsion = readRegistry().changes.find(row => row.id === 'rc-other-codes-torsion-unchecked')!;
it.each(Object.entries(torsion.explanation))('known wrong result: #2613 — %s distinguishes solid and hollow thresholds', (_, explanation) => {
  expect(explanation).toContain('Acp²');
  expect(explanation).toContain('Ag²');
});

for (const locale of PUBLIC_LOCALES) {
  const dictionary = allDictFor(locale);
  it.each([
    ['course.plastic.user.compare', /λ ≈ \{lambda\}/],
    ['course.plastic.mech.vwAgree', /λ ≈ \{lambda\}/],
    ['course.dynamics.ui.points.help', /W\s*\[kN\]/],
    ['course.dynamics.sdof.dataCaption', /Ω = 2π f_exc/],
    ['course.plastic.st.elasticLead', /\|M\| ≤ Mp/],
    ['steps.m.virtualWork.opt.axial.label', /∫/],
  ] as const)(`known wrong result: #2613 — ${locale} qualifies %s`, (key, condition) => {
    expect(dictionary[key]).toMatch(condition);
  });
}

it.each([
  ['steel.tc.calc.an', /nettoaftrek/],
  ['steel.e4.evaluatedI', /dubbel symmetrisch I-profiel/i],
  ['c301.refuse.e6Connector', /voorgespannen bouten/],
  ['steel.panel.codeExperimental', /Met deze normbinding zijn geen staaltoetsresultaten beschikbaar/],
  ['steps.m.sections.help', /loodrecht/],
  ['steps.trusses.req.axialDistributedCompat', /lineaire analyse/],
  ['course.second-order.doc.bk.keff.why', /deelname.*knikvorm/],
  ['course.second-order.doc.bk.compare.why', /beperkt aantal.*hogere/],
])('known wrong result: #2613 — Dutch %s gives the applicable condition', (key, condition) => {
  expect(allDictFor('nl')[key]).toMatch(condition);
});

for (const locale of PUBLIC_LOCALES) {
  const dict = allDictFor(locale);
  it(`known wrong result: #2613 — ${locale} uses the full flange width convention for both shapes`, () => {
    expect(dict['steel.f62.lambdaLabel']).toContain('b/(2·tf)');
    expect(dict['steel.f62.lambdaLabel']).toContain('b/tf');
  });
  it(`known wrong result: #2613 — ${locale} limits the missing J/Cw comparison to I/H profiles`, () => {
    expect(dict['c301.e.e4NotApplicable']).toMatch(/I\/H.*kz·Lz ≤ ky·L/);
  });
  it(`known wrong result: #2613 — ${locale} retains stagger corrections in the net-area trace`, () => {
    expect(dict['steel.tc.calc.an']).not.toMatch(/Ag − Σ/);
    expect(dict['steel.tc.calc.an']).toContain('{Ag} − {deduct} = {An}');
  });
}

it.each([
  ['en', /free joint/i, /loop/i, /perpendicular/i],
  ['es', /nudos? libres?/i, /cerrad/i, /perpendicular/i],
  ['pt', /nós? livres?/i, /fechad/i, /perpendicular/i],
  ['de', /freien Knoten/i, /geschlossenen/i, /senkrecht/i],
  ['fr', /nœuds libres/i, /fermée/i, /perpendiculaire/i],
  ['tr', /serbest düğüm/i, /kapalı/i, /dik/i],
  ['hu', /szabad csomópont/i, /zárt/i, /merőleges/i],
  ['zh', /自由节点/, /闭环/, /垂直/],
  ['it', /nodi liberi/i, /chius/i, /perpendicolare/i],
  ['nl', /vrije knopen/i, /gesloten/i, /loodrecht/i],
] as const)('known wrong result: #2613 — %s explains joint couples, closed loops and parallel cuts', (locale, couple, loop, projection) => {
  const copy = allDictFor(locale);
  expect.soft(copy['steps.m.crossBeams.converged']).toMatch(couple);
  expect.soft(copy['steps.m.cuts.help']).toMatch(loop);
  expect.soft(copy['steps.m.sections.help']).toMatch(projection);
});

it.each(Object.entries(readRegistry().changes.find(row => row.id === 'column-capacity-both-signs')!.explanation))(
  'known wrong result: #2613 — %s supplies the dimensions and bar diameters of the asymmetric column', (_, text) => {
    expect(text).toMatch(/30\s*×\s*30\s*cm/);
    expect(text).toMatch(/20\s*mm/);
  },
);

it.each(PUBLIC_LOCALES)('known wrong result: #2613 — %s reports the measured fast-release amplification criterion', async locale => {
  const { SUMMARIES } = await import('../../../components/research/summaries');
  expect(SUMMARIES['wang-2024'][locale]).toContain('A < 2');
});

it.each([
  ['it', /rigidezza antisimmetrica negativa/],
  ['nl', /gebied[^.]*stijfheid negatief/],
] as const)('known wrong result: #2613 — %s Wang summary names the negative-stiffness region the fast trajectories skip', async (locale, region) => {
  const { SUMMARIES } = await import('../../../components/research/summaries');
  expect(SUMMARIES['wang-2024'][locale]).toMatch(region);
});
