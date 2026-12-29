import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import '../index';
import { initSolver, solve3D, combineResults3D } from '../../engine/wasm-solver';
import type { AnalysisResults3D, SolverInput3D } from '../../engine/types-3d';
import { sumCases, caseSumRefusalText } from '../case-sum';
import { serviceGroups, attachService, roofServiceGroups } from '../rc-sheets-service';
import { serviceSets } from '../service-deflection';
import { aciDeflection, ts500Deflection, DEFAULT_SUSTAINED, type DeflectionInput, type Serviceable } from '../../rc-sheets/deflection';
import { crackedInertia, effectiveInertia } from '../../codes/cirsoc201/effective-inertia';
import { makeFmt } from '../../rc-sheets/format';
import { engineText, localizeCriterion, nameText } from '../../rc-sheets/criteria';
import { activeTranslator, localizeEngineText, translatorAt, type LocaleTranslate } from '../../i18n/engine-text';
import { tAt, i18n } from '../../i18n/store.svelte';
import type { Locale } from '../../i18n/offered';

const DISTORTED = { code: 'known_issue', severity: 'warning', phase: 'SH-MITC4-DISTORTION', message: 'distorted quadrilaterals within bounds' };
const WITHHELD = { code: 'known_issue', severity: 'error', phase: 'BU-BOUND', value: 741, message: 'ENGINE WITHHELD THIS CASE' };
const withheld = (locale: Locale = i18n.locale as Locale) => `${tAt('knownIssue.BU-BOUND', locale)} (#741)`;

function solved(fz: number): AnalysisResults3D {
  const model: SolverInput3D = {
    nodes: new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 5, y: 0, z: 0 }]]),
    elements: new Map([[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1,
      releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false }]]),
    materials: new Map([[1, { id: 1, e: 200000, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: 0.01, iy: 1e-4, iz: 1e-4, j: 2e-4 }]]),
    supports: new Map([[1, { nodeId: 1, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true }]]),
    loads: [{ type: 'nodal', data: { nodeId: 2, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0 } }],
  } as unknown as SolverInput3D;
  return solve3D(model) as AnalysisResults3D;
}
const flagged = (r: AnalysisResults3D, d: object) => ({ ...r, structuredDiagnostics: [...(r.structuredDiagnostics ?? []), d] }) as AnalysisResults3D;
const engineError = (f: () => unknown) => { try { f(); } catch (e) { return String(e instanceof Error ? e.message : e); } return null; };

const f = makeFmt('.');
const shown = (m: string | undefined, tr: LocaleTranslate = activeTranslator) => localizeCriterion(m, tr, (d) => localizeEngineText(d, tr));
const MECH = { crackedInertia, effectiveInertia };
const deepEnough = (o: Partial<DeflectionInput>): DeflectionInput => ({
  member: 'beam', section: { b: 0.3, h: 0.3, d: 0.25, dPrime: 0.05, As: 10e-4, AsPrime: 0, AsReq: 9e-4 }, L: 8, ends: 'simple', fc: 25, fy: 420, settings: { supports: 'fragile' }, ...o,
});
const emptyInput = { nodes: new Map(), elements: new Map(), sections: new Map(), supportNodes: new Set(), shells: { nodes: new Map() }, groups: [], sets: [] } as never;

beforeAll(async () => { await initSolver(); });

describe('#2670 every engine refusal to sum the service groups is a visible refusal naming its cases, never a throw', () => {
  let l2: number;
  let perCase: Map<number, AnalysisResults3D>;
  beforeEach(() => {
    modelStore.clear();
    l2 = modelStore.addLoadCase('L2', 'L');
    perCase = new Map([[1, solved(-10)], [2, solved(-4)], [l2, solved(-6)]]);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => perCase);
  });
  afterEach(() => vi.restoreAllMocks());

  const liveNames = () => [modelStore.loadCases.find((c) => c.id === 2)!.name, 'L2'];

  it('two live cases with distorted shells at Σ|factor| = 2: the engine throws, the sum refuses with its reason', () => {
    perCase.set(2, flagged(perCase.get(2)!, DISTORTED));
    perCase.set(l2, flagged(perCase.get(l2)!, DISTORTED));
    const thrown = engineError(() => combineResults3D([{ caseId: 2, factor: 1 }, { caseId: l2, factor: 1 }], perCase, modelStore.plates));
    expect(thrown).toContain('SH-MITC4-DISTORTION');
    const sum = sumCases([{ caseId: 2, factor: 1 }, { caseId: l2, factor: 1 }], perCase);
    expect(sum.result).toBeUndefined();
    expect(sum.refusal).toEqual({ kind: 'engine', cases: liveNames(), detail: expect.stringContaining('distorted MITC4') });
    expect(caseSumRefusalText(sum.refusal!)).toContain('distorted MITC4');
    expect(sumCases([{ caseId: 2, factor: 0.5 }, { caseId: l2, factor: 0.5 }], perCase).result!.displacements.length).toBeGreaterThan(0);
  });

  it('a case the engine withholds: the sum refuses with the engine message', () => {
    perCase.set(l2, flagged(perCase.get(l2)!, WITHHELD));
    expect(engineError(() => combineResults3D([{ caseId: 2, factor: 1 }, { caseId: l2, factor: 1 }], perCase, modelStore.plates))).toContain('ENGINE WITHHELD THIS CASE');
    const refusal = sumCases([{ caseId: 2, factor: 1 }, { caseId: l2, factor: 1 }], perCase).refusal!;
    expect(refusal).toEqual({ kind: 'engine', cases: liveNames(), detail: expect.stringContaining('"phase":"BU-BOUND"') });
    expect(caseSumRefusalText(refusal, translatorAt('es'))).toContain(withheld('es'));
    expect(caseSumRefusalText(refusal, translatorAt('en'))).toContain(withheld('en'));
  });

  it('attachService gives every beam and slab no service state and the engine reason, instead of throwing', () => {
    perCase.set(2, flagged(perCase.get(2)!, DISTORTED));
    perCase.set(l2, flagged(perCase.get(l2)!, DISTORTED));
    expect(serviceGroups()).toBeNull();
    const beam = { key: 'beam:1:0', service: { stale: true } } as never as Serviceable;
    const slab = { key: 'slab:1', h: 0.25, service: { stale: true } } as never as Serviceable;
    expect(() => attachService(emptyInput, [beam as never], [slab as never], [], () => 0.25)).not.toThrow();
    for (const m of [beam, slab]) {
      expect(m.service).toBeUndefined();
      expect(m.serviceRefusal).toEqual({ cases: liveNames(), message: expect.stringMatching(/^\{e:/) });
      expect(shown(m.serviceRefusal!.message)).toContain('distorted MITC4');
    }
  });

  it('names the live case without a result of its own', () => {
    perCase.delete(l2);
    const beam = { key: 'beam:1:0' } as never as Serviceable;
    attachService(emptyInput, [beam as never], [], [], () => 0.25);
    expect(beam.service).toBeUndefined();
    expect(beam.serviceRefusal).toEqual({ cases: ['L2'] });
  });

  it('clears the reason once the groups sum again', () => {
    const beam = { key: 'beam:1:0', serviceRefusal: { cases: ['L2'] } } as never as Serviceable;
    attachService(emptyInput, [beam as never], [], [], () => 0.25);
    expect(beam.serviceRefusal).toBeUndefined();
    expect(serviceGroups()!.results.live!.displacements.length).toBeGreaterThan(0);
  });

  it('the service deflection panel refuses visibly instead of throwing or dropping the gravity sum', () => {
    vi.spyOn(modelStore, 'loads', 'get').mockImplementation(() => [1, 2, l2].map((caseId) => ({ type: 'nodal3d', data: { caseId } })) as never);
    perCase.set(2, flagged(perCase.get(2)!, DISTORTED));
    perCase.set(l2, flagged(perCase.get(l2)!, DISTORTED));
    let svc: ReturnType<typeof serviceSets> | undefined;
    expect(() => { svc = serviceSets(); }).not.toThrow();
    expect(svc!.basis).toBe('refused');
    expect(svc!.sets).toEqual([]);
    expect(svc!.names).toEqual([modelStore.loadCases.find((c) => c.id === 1)!.name, ...liveNames()]);
    expect(svc!.refusal).toEqual({ kind: 'engine', cases: svc!.names, detail: expect.stringContaining('distorted MITC4') });
    expect(caseSumRefusalText(svc!.refusal!)).toContain('distorted MITC4');
  });

  it('the service deflection panel still sums the gravity cases when the engine accepts them', () => {
    vi.spyOn(modelStore, 'loads', 'get').mockImplementation(() => [1, 2, l2].map((caseId) => ({ type: 'nodal3d', data: { caseId } })) as never);
    const svc = serviceSets();
    expect(svc.basis).toBe('gravity');
    const uz = svc.sets[0]!.results.displacements.find((d) => d.nodeId === 2)!.uz;
    const each = [1, 2, l2].map((id) => perCase.get(id)!.displacements.find((d) => d.nodeId === 2)!.uz);
    expect(uz).toBeCloseTo(each[0]! + each[1]! + each[2]!, 12);
  });
});

describe('#2670 the roof plans sum their cases through sumCases', () => {
  let lr: number;
  let perCase: Map<number, AnalysisResults3D>;
  beforeEach(() => {
    modelStore.clear();
    lr = modelStore.addLoadCase('Lr', 'Lr');
    modelStore.addCombination('D + L + Lr', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }, { caseId: lr, factor: 1 }], { code: 'asce7', family: 'asce', edition: '2022', rule: 'service', purpose: 'service' } as never);
    perCase = new Map([[1, solved(-10)], [2, solved(-4)], [lr, solved(-6)]]);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => perCase);
    vi.spyOn(resultsStore, 'perCombo3D', 'get').mockImplementation(() => new Map());
  });
  afterEach(() => vi.restoreAllMocks());

  const uz = (r: AnalysisResults3D | undefined) => r!.displacements.find((d) => d.nodeId === 2)!.uz;
  const names = () => [1, 2, lr].map((id) => modelStore.loadCases.find((c) => c.id === id)!.name);

  it('sums the dead, the sustained and the total service load to the per-case values', () => {
    expect([1, 2, lr].map((id) => modelStore.loadCases.find((c) => c.id === id)!.type)).toEqual(['D', 'L', 'Lr']);
    const { sets, refusal } = roofServiceGroups(false);
    expect(refusal).toBeUndefined();
    expect(sets).toHaveLength(1);
    const [d, l, r] = [1, 2, lr].map((id) => uz(perCase.get(id)));
    expect(d).not.toBe(0);
    expect(uz(sets[0]!.results.dead)).toBeCloseTo(d!, 12);
    expect(uz(sets[0]!.results.live)).toBeCloseTo(d! + DEFAULT_SUSTAINED * l!, 12);
    expect(uz(sets[0]!.results.roof)).toBeCloseTo(d! + l! + r!, 12);
    expect(sets[0]!.names).toEqual({ dead: names()[0], live: '', roof: 'D + L + Lr' });
    expect(sets[0]!.generatedShare).toBe(DEFAULT_SUSTAINED);
  });

  it('names the generated sustained group in the step with the reader\'s decimal separator, a combination\'s name as written', () => {
    const { sets } = roofServiceGroups(false);
    const load = { k: -1e-3, m: 10 };
    const service = { dead: load, live: load, roof: load, states: { sustained: load, total: load }, names: sets[0]!.names, generatedShare: sets[0]!.generatedShare };
    const step = (sv: object, fmt: ReturnType<typeof makeFmt>) => aciDeflection(MECH, 'aci').check(deepEnough({ service: sv as never }), fmt).group.steps.find((x) => x.label === 'rcSheets.s.defl.loads.combination')!;
    const comma = step(service, makeFmt(','));
    expect(comma.formula).toContain(`S = D + ${makeFmt(',')(DEFAULT_SUSTAINED, 2)} L;`);
    expect(comma.formula).toContain(',');
    expect(comma.formula).not.toContain(`${DEFAULT_SUSTAINED} L`);
    expect(step(service, makeFmt('.')).formula).toContain(`S = D + ${makeFmt('.')(DEFAULT_SUSTAINED, 2)} L;`);
    const named = step({ ...service, names: { ...service.names, live: '6.16b D + 0.3 L' }, generatedShare: undefined }, makeFmt(','));
    expect(named.formula).toContain(`S = ${nameText('6.16b D + 0.3 L')};`);
  });

  it('refuses, naming the total\'s cases and the engine reason, where the engine withholds the roof case, and attachService passes the refusal on', () => {
    perCase.set(lr, flagged(perCase.get(lr)!, WITHHELD));
    expect(engineError(() => combineResults3D([{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }, { caseId: lr, factor: 1 }], perCase, modelStore.plates))).toContain('ENGINE WITHHELD THIS CASE');
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: names(), message: expect.stringMatching(/^\{e:/) } });
    expect(shown(roofServiceGroups(false).refusal!.message)).toBe(withheld());
    const beam = { key: 'beam:1:0' } as never as Serviceable;
    expect(() => attachService(emptyInput, [beam as never], [], [], () => 0.25)).not.toThrow();
    expect(beam.service?.unsolved).toBe(true);
    expect(beam.serviceRefusal).toEqual({ cases: names(), message: expect.stringMatching(/^\{e:/) });
    expect(shown(beam.serviceRefusal!.message)).toBe(withheld());
    expect(shown(beam.serviceRefusal!.message, translatorAt('es'))).toBe(withheld('es'));
  });
});

describe('#2670 the roof plans pick their cases through gravityTerms, a load carried only through a composite included', () => {
  let lr: number, ref: number, comp: number;
  let perCase: Map<number, AnalysisResults3D>;
  const uz = (r: AnalysisResults3D | undefined) => r!.displacements.find((d) => d.nodeId === 2)!.uz;
  beforeEach(() => {
    modelStore.clear();
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(5, 0, 0);
    const e = modelStore.addElement(a, b, 'frame');
    lr = modelStore.addLoadCase('Lr', 'Lr');
    ref = modelStore.addLoadCase('L ref', 'L');
    modelStore.addDistributedLoad3D(e, 0, 0, -3, -3, undefined, undefined, ref);
    modelStore.updateLoadCaseFields(ref, { reference: true });
    comp = modelStore.addLoadCase('L comp', 'L');
    modelStore.updateLoadCaseFields(comp, { includes: [{ caseId: ref, factor: 1 }] });
    modelStore.addCombination('D + L + L comp + Lr', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }, { caseId: comp, factor: 1 }, { caseId: lr, factor: 1 }], { code: 'asce7', family: 'asce', edition: '2022', rule: 'service', purpose: 'service' } as never);
    perCase = new Map([[1, solved(-10)], [2, solved(-4)], [comp, solved(-3)], [lr, solved(-6)]]);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => perCase);
    vi.spyOn(resultsStore, 'perCombo3D', 'get').mockImplementation(() => new Map());
  });
  afterEach(() => vi.restoreAllMocks());

  it('reads the composite\'s live load in the sustained and the total service sums', () => {
    const { sets, refusal } = roofServiceGroups(false);
    expect(refusal).toBeUndefined();
    expect(sets).toHaveLength(1);
    const [d, l, c, r] = [1, 2, comp, lr].map((id) => uz(perCase.get(id)));
    expect(c).not.toBe(0);
    expect(uz(sets[0]!.results.dead)).toBeCloseTo(d!, 12);
    expect(uz(sets[0]!.results.live)).toBeCloseTo(d! + DEFAULT_SUSTAINED * (l! + c!), 12);
    expect(uz(sets[0]!.results.roof)).toBeCloseTo(d! + l! + c! + r!, 12);
    expect(sets[0]!.names.roof).toBe('D + L + L comp + Lr');
  });

  it('reads the reference once where a second composite takes exactly the same loads at factor 1', () => {
    const once = roofServiceGroups(false);
    const twice = modelStore.addLoadCase('L twice', 'L');
    modelStore.updateLoadCaseFields(twice, { includes: [{ caseId: ref, factor: 1 }] });
    perCase.set(twice, solved(-3));
    const { sets, refusal } = roofServiceGroups(false);
    expect(refusal).toBeUndefined();
    expect(sets).toEqual(once.sets);
    const [d, l, c, r, t] = [1, 2, comp, lr, twice].map((id) => uz(perCase.get(id)));
    expect(t).not.toBe(0);
    expect(uz(sets[0]!.results.live)).toBeCloseTo(d! + DEFAULT_SUSTAINED * (l! + c!), 12);
    expect(uz(sets[0]!.results.live)).not.toBeCloseTo(d! + DEFAULT_SUSTAINED * (l! + c! + t!), 6);
    expect(uz(sets[0]!.results.roof)).toBeCloseTo(d! + l! + c! + r!, 12);
  });

  it('refuses, naming the reference case, where a second composite takes it with other loads', () => {
    const other = modelStore.addLoadCase('L other', 'L');
    modelStore.addDistributedLoad3D(modelStore.elements.values().next().value!.id, 0, 0, -1, -1, undefined, undefined, other);
    modelStore.updateLoadCaseFields(other, { reference: true });
    const twice = modelStore.addLoadCase('L twice', 'L');
    modelStore.updateLoadCaseFields(twice, { includes: [{ caseId: ref, factor: 1 }, { caseId: other, factor: 1 }] });
    perCase.set(twice, solved(-4));
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['L ref'], composite: true } });
  });

  it('refuses, naming the reference case, where a second composite takes it at another factor', () => {
    const half = modelStore.addLoadCase('L half', 'L');
    modelStore.updateLoadCaseFields(half, { includes: [{ caseId: ref, factor: 0.5 }] });
    perCase.set(half, solved(-1.5));
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['L ref'], composite: true } });
  });

  const restore = (name: string, factors: Array<{ caseId: number; factor: number }>) => {
    const id = modelStore.combinations.find((c) => c.origin?.purpose === 'service')!.id;
    modelStore.updateCombination(id, { name, factors });
  };

  it('refuses by name a stored service combination that leaves out a live composite while taking the live case', () => {
    restore('D + L + Lr', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }, { caseId: lr, factor: 1 }]);
    const out = roofServiceGroups(false);
    expect(out).toEqual({ sets: [], refusal: { cases: ['L comp'], combination: 'D + L + Lr' } });
    for (const code of [aciDeflection(MECH, 'aci'), aciDeflection(MECH, 'cirsoc'), ts500Deflection(MECH)]) {
      const step = code.check(deepEnough({ refusal: out.refusal }), f).group.steps.at(-1);
      expect(step).toEqual({ label: 'rcSheets.s.defl.staleCombination', formula: nameText('D + L + Lr'), value: nameText('L comp'), ok: false });
    }
  });

  it('refuses a stored service combination that leaves out a loaded dead composite, live cases taken or not', () => {
    const dref = modelStore.addLoadCase('D ref', 'D');
    modelStore.addDistributedLoad3D(modelStore.elements.values().next().value!.id, 0, 0, -2, -2, undefined, undefined, dref);
    modelStore.updateLoadCaseFields(dref, { reference: true });
    const dcomp = modelStore.addLoadCase('D comp', 'D');
    modelStore.updateLoadCaseFields(dcomp, { includes: [{ caseId: dref, factor: 1 }] });
    perCase.set(dcomp, solved(-2));
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['D comp'], combination: 'D + L + L comp + Lr' } });
    restore('D + Lr', [{ caseId: 1, factor: 1 }, { caseId: lr, factor: 1 }]);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['D comp'], combination: 'D + Lr' } });
    restore('D + D comp + L + L comp + Lr', [{ caseId: 1, factor: 1 }, { caseId: dcomp, factor: 1 }, { caseId: 2, factor: 1 }, { caseId: comp, factor: 1 }, { caseId: lr, factor: 1 }]);
    const { sets, refusal } = roofServiceGroups(false);
    expect(refusal).toBeUndefined();
    const [d, dc, l, c, r] = [1, dcomp, 2, comp, lr].map((id) => uz(perCase.get(id)));
    expect(uz(sets[0]!.results.roof)).toBeCloseTo(d! + dc! + l! + c! + r!, 12);
  });

  it('still reads a stored combination that takes no live case, the composite left out with its whole type', () => {
    restore('D + Lr', [{ caseId: 1, factor: 1 }, { caseId: lr, factor: 1 }]);
    const { sets, refusal } = roofServiceGroups(false);
    expect(refusal).toBeUndefined();
    const [d, l, c, r] = [1, 2, comp, lr].map((id) => uz(perCase.get(id)));
    expect(uz(sets[0]!.results.roof)).toBeCloseTo(d! + r!, 12);
    expect(uz(sets[0]!.results.live)).toBeCloseTo(d! + DEFAULT_SUSTAINED * (l! + c!), 12);
  });

  it('does not refuse for an unloaded live case the combination leaves out', () => {
    perCase.set(modelStore.addLoadCase('L empty', 'L'), solved(0));
    expect(roofServiceGroups(false).refusal).toBeUndefined();
    expect(roofServiceGroups(false).sets).toHaveLength(1);
  });

  it('refuses, naming it, a loaded live case the solve does not cover', () => {
    modelStore.updateLoadCaseFields(comp, { includes: [] });
    modelStore.updateLoadCaseFields(ref, { reference: false, solve: false } as never);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['L ref'] } });
  });
});

describe('#2670 the deflection refusal step names why the member has no service state', () => {
  const steps = (o: Partial<DeflectionInput>) => [aciDeflection(MECH, 'aci'), aciDeflection(MECH, 'cirsoc'), ts500Deflection(MECH)].map((code) => code.check(deepEnough(o), f));

  it('names the load case without a result', () => {
    for (const out of steps({ refusal: { cases: ['L2'] } })) {
      expect(out.ok).toBe(false);
      expect(out.group.steps.at(-1)).toEqual({ label: 'rcSheets.s.defl.caseUnsolved', value: nameText('L2'), ok: false });
    }
  });

  it('names the cases and the engine reason when the engine refused the sum', () => {
    for (const out of steps({ refusal: { cases: ['L1', 'L2'], message: 'withheld' } })) {
      expect(out.ok).toBe(false);
      expect(out.group.steps.at(-1)).toEqual({ label: 'rcSheets.s.defl.notSummed', formula: `${nameText('L1')} + ${nameText('L2')}`, value: 'withheld', ok: false });
    }
  });

  it('keeps the generic step without a refusal', () => {
    for (const out of steps({})) expect(out.group.steps.at(-1)).toEqual({ label: 'rcSheets.s.defl.noService', value: '', ok: false });
  });
});

describe('#2670 serviceGroups reads every group through the engine combiner, a group of one case too', () => {
  let l2: number;
  let perCase: Map<number, AnalysisResults3D>;
  beforeEach(() => {
    modelStore.clear();
    l2 = modelStore.addLoadCase('L2', 'L');
    perCase = new Map([[1, solved(-10)], [2, solved(-4)], [l2, solved(-6)]]);
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => perCase);
  });
  afterEach(() => vi.restoreAllMocks());
  const nameOf = (id: number) => modelStore.loadCases.find((c) => c.id === id)!.name;
  const uz = (r: AnalysisResults3D | undefined) => r!.displacements.find((d) => d.nodeId === 2)!.uz;
  const quad = (elementId: number, mx: number) => ({ elementId, sigmaXx: 0, sigmaYy: 0, tauXy: 0, mx, my: 0, mxy: 0, vonMises: 0 });
  it('keeps the engine reason as the engine said it, and the step shows it in the reader\'s language', () => {
    perCase.set(2, flagged(perCase.get(2)!, DISTORTED));
    perCase.set(l2, flagged(perCase.get(l2)!, DISTORTED));
    const sum = sumCases([{ caseId: 2, factor: 1 }, { caseId: l2, factor: 1 }], perCase).refusal as { detail: string };
    const beam = { key: 'beam:1:0' } as never as Serviceable;
    attachService(emptyInput, [beam as never], [], [], () => 0.25);
    expect(beam.serviceRefusal).toEqual({ cases: [nameOf(2), 'L2'], message: engineText(sum.detail) });
    const mechanism = 'Singular stiffness matrix — structure is a mechanism';
    const refusal = { cases: ['L1', 'L2'], message: engineText(mechanism) };
    const step = aciDeflection(MECH, 'cirsoc').check(deepEnough({ refusal }), f).group.steps.at(-1)!;
    expect(step).toEqual({ label: 'rcSheets.s.defl.notSummed', formula: `${nameText('L1')} + ${nameText('L2')}`, value: refusal.message, ok: false });
    expect(tAt('svc.engine.mechanism', 'es')).not.toBe(tAt('svc.engine.mechanism', 'en'));
    expect(shown(step.value, translatorAt('es'))).toBe(tAt('svc.engine.mechanism', 'es'));
    expect(shown(step.value, translatorAt('en'))).toBe(tAt('svc.engine.mechanism', 'en'));
  });

  const withQuads = (r: AnalysisResults3D, quads: ReturnType<typeof quad>[]) => ({ ...r, quadStresses: quads }) as AnalysisResults3D;

  it('refuses a single live case the engine withholds, naming it and the engine reason', () => {
    modelStore.removeLoadCase(l2);
    perCase.delete(l2);
    perCase.set(2, flagged(perCase.get(2)!, WITHHELD));
    expect(serviceGroups()).toBeNull();
    const beam = { key: 'beam:1:0' } as never as Serviceable;
    attachService(emptyInput, [beam as never], [], [], () => 0.25);
    expect(beam.service).toBeUndefined();
    expect(beam.serviceRefusal).toEqual({ cases: [nameOf(2)], message: expect.stringMatching(/^\{e:/) });
    expect(shown(beam.serviceRefusal!.message)).toBe(withheld());
  });

  it('refuses a single dead case the engine withholds', () => {
    perCase.set(1, flagged(perCase.get(1)!, WITHHELD));
    const beam = { key: 'beam:1:0' } as never as Serviceable;
    attachService(emptyInput, [beam as never], [], [], () => 0.25);
    expect(beam.service).toBeUndefined();
    expect(beam.serviceRefusal).toEqual({ cases: [nameOf(1)], message: expect.stringMatching(/^\{e:/) });
    expect(shown(beam.serviceRefusal!.message)).toBe(withheld());
  });

  it('still reads a single live case the engine accepts, at its own value', () => {
    modelStore.removeLoadCase(l2);
    const s = serviceGroups()!;
    expect(uz(s.results.dead)).toBeCloseTo(uz(perCase.get(1)), 12);
    expect(uz(s.results.live)).toBeCloseTo(uz(perCase.get(2)), 12);
  });

  it('refuses live cases whose results list different quads, through the real combiner, naming the engine reason', () => {
    perCase.set(2, withQuads(perCase.get(2)!, [quad(7, 3)]));
    perCase.set(l2, withQuads(perCase.get(l2)!, [quad(8, 5)]));
    perCase.set(1, withQuads(perCase.get(1)!, [quad(7, 1)]));
    expect(serviceGroups()).toBeNull();
    const beam = { key: 'beam:1:0' } as never as Serviceable;
    attachService(emptyInput, [beam as never], [], [], () => 0.25);
    expect(beam.serviceRefusal).toEqual({ cases: [nameOf(2), 'L2'], message: expect.stringMatching(/^\{e:/) });
    expect(shown(beam.serviceRefusal!.message)).toContain('lists its quads differently');
  });

  it('sums live cases whose results list the same quads, shell by shell', () => {
    perCase.set(1, withQuads(perCase.get(1)!, [quad(7, 1)]));
    perCase.set(2, withQuads(perCase.get(2)!, [quad(7, 3)]));
    perCase.set(l2, withQuads(perCase.get(l2)!, [quad(7, 5)]));
    const s = serviceGroups()!;
    expect(s.results.live!.quadStresses!.find((q) => q.elementId === 7)!.mx).toBeCloseTo(8, 12);
    expect(uz(s.results.live)).toBeCloseTo(uz(perCase.get(2)) + uz(perCase.get(l2)), 12);
  });
});

describe('#2670 a roof plan the engine refuses shows the engine reason in the deflection step', () => {
  it('names the cases and the engine reason beside the roof cases, for every code', () => {
    const service = { dead: { k: 0, m: 0 }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: '', live: '', roof: 'Lr' }, unsolved: true } as const;
    for (const code of [aciDeflection(MECH, 'aci'), aciDeflection(MECH, 'cirsoc'), ts500Deflection(MECH)]) {
      const out = code.check(deepEnough({ service: service as never, refusal: { cases: ['D', 'L', 'Lr'], message: 'ENGINE WITHHELD THIS CASE' } }), f);
      expect(out.ok).toBe(false);
      expect(out.group.steps).toContainEqual({ label: 'rcSheets.s.defl.notSummed', formula: ['D', 'L', 'Lr'].map(nameText).join(' + '), value: 'ENGINE WITHHELD THIS CASE', ok: false });
      expect(out.group.steps.at(-1)).toEqual({ label: 'rcSheets.s.defl.roofCases', value: nameText('Lr'), ok: false });
    }
  });
});

describe('#2670 every service combination the roof plans sum is checked for the cases it leaves out, alternative roof patterns read', () => {
  let lr: number, ref: number, comp: number, el: number;
  let perCase: Map<number, AnalysisResults3D>;
  const uz = (r: AnalysisResults3D | undefined) => r!.displacements.find((d) => d.nodeId === 2)!.uz;
  const EC = (rule: string) => ({ code: 'en1990', family: 'eurocode', edition: '2002', rule, purpose: 'service' }) as never;
  const ASCE = { code: 'asce7', family: 'asce', edition: '2022', rule: 'service', purpose: 'service' } as never;
  const roofCase = (name: string, q: number, type: 'Lr' | 'S' | 'R' = 'Lr', alternatives?: string) => {
    const id = modelStore.addLoadCase(name, type, alternatives ? { alternatives } : {});
    modelStore.addDistributedLoad3D(el, 0, 0, q, q, undefined, undefined, id);
    perCase.set(id, solved(q));
    return id;
  };
  beforeEach(() => {
    modelStore.clear();
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(5, 0, 0);
    el = modelStore.addElement(a, b, 'frame');
    perCase = new Map([[1, solved(-10)], [2, solved(-4)]]);
    lr = roofCase('Lr', -6);
    ref = modelStore.addLoadCase('L ref', 'L');
    modelStore.addDistributedLoad3D(el, 0, 0, -3, -3, undefined, undefined, ref);
    modelStore.updateLoadCaseFields(ref, { reference: true });
    comp = modelStore.addLoadCase('L comp', 'L');
    modelStore.updateLoadCaseFields(comp, { includes: [{ caseId: ref, factor: 1 }] });
    perCase.set(comp, solved(-3));
    vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => perCase);
    vi.spyOn(resultsStore, 'perCombo3D', 'get').mockImplementation(() => new Map());
  });
  afterEach(() => vi.restoreAllMocks());

  const full = (roof: number) => [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }, { caseId: comp, factor: 1 }, { caseId: roof, factor: 1 }];

  it('refuses a stale quasi-permanent 6.16b combination beside a complete 6.14b one, naming the live composite it leaves out', () => {
    modelStore.addCombination('6.14b D + L + L comp + Lr', full(lr), EC('6.14b'));
    modelStore.addCombination('6.16b D + 0.3 L', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 0.3 }], EC('6.16b'));
    expect(roofServiceGroups(true)).toEqual({ sets: [], refusal: { cases: ['L comp'], combination: '6.16b D + 0.3 L' } });
    expect(roofServiceGroups(true, 0.3)).toEqual({ sets: [], refusal: { cases: ['L comp'], combination: '6.16b D + 0.3 L' } });
  });

  it('refuses a 6.16b combination that leaves out a loaded dead composite the 6.14b one takes', () => {
    const dref = modelStore.addLoadCase('D ref', 'D');
    modelStore.addDistributedLoad3D(el, 0, 0, -2, -2, undefined, undefined, dref);
    modelStore.updateLoadCaseFields(dref, { reference: true });
    const dcomp = modelStore.addLoadCase('D comp', 'D');
    modelStore.updateLoadCaseFields(dcomp, { includes: [{ caseId: dref, factor: 1 }] });
    perCase.set(dcomp, solved(-2));
    modelStore.addCombination('6.14b all', [...full(lr), { caseId: dcomp, factor: 1 }], EC('6.14b'));
    modelStore.addCombination('6.16b D + 0.3 L', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 0.3 }, { caseId: comp, factor: 0.3 }], EC('6.16b'));
    expect(roofServiceGroups(true)).toEqual({ sets: [], refusal: { cases: ['D comp'], combination: '6.16b D + 0.3 L' } });
  });

  it('sums a complete 6.16b combination at its own factors', () => {
    modelStore.addCombination('6.14b D + L + L comp + Lr', full(lr), EC('6.14b'));
    modelStore.addCombination('6.16b D + 0.3 L', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 0.3 }, { caseId: comp, factor: 0.3 }], EC('6.16b'));
    const { sets, refusal } = roofServiceGroups(true);
    expect(refusal).toBeUndefined();
    expect(sets).toHaveLength(1);
    const [d, l, c, r] = [1, 2, comp, lr].map((id) => uz(perCase.get(id)));
    expect(uz(sets[0]!.results.live)).toBeCloseTo(d! + 0.3 * (l! + c!), 12);
    expect(uz(sets[0]!.results.roof)).toBeCloseTo(d! + l! + c! + r!, 12);
  });

  it('reads alternative roof patterns D + Lr-A and D + Lr-B, each at its own total', () => {
    modelStore.updateLoadCaseFields(lr, { alternatives: 'lr' });
    const lrb = roofCase('Lr-B', -7, 'Lr', 'lr');
    modelStore.addCombination('D + L + Lr-A', full(lr), ASCE);
    modelStore.addCombination('D + L + Lr-B', full(lrb), ASCE);
    const { sets, refusal } = roofServiceGroups(false);
    expect(refusal).toBeUndefined();
    const [d, l, c, r, rb] = [1, 2, comp, lr, lrb].map((id) => uz(perCase.get(id)));
    expect(sets.map((s) => s.names.roof)).toEqual(['D + L + Lr-A', 'D + L + Lr-B']);
    expect(uz(sets[0]!.results.roof)).toBeCloseTo(d! + l! + c! + r!, 12);
    expect(uz(sets[1]!.results.roof)).toBeCloseTo(d! + l! + c! + rb!, 12);
  });

  it('reports a refused sustained sum before a later total that also needs the withheld case', () => {
    modelStore.addCombination('D + Lr', [{ caseId: 1, factor: 1 }, { caseId: lr, factor: 1 }], EC('6.14b'));
    modelStore.addCombination('D + L + L comp + Lr', full(lr), EC('6.14b'));
    modelStore.addCombination('Sustained', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 0.3 }, { caseId: comp, factor: 0.3 }], EC('6.16b'));
    perCase.set(2, flagged(perCase.get(2)!, WITHHELD));
    const { sets, refusal } = roofServiceGroups(true);
    expect(sets).toEqual([]);
    expect(refusal?.cases).toEqual([1, 2, comp].map(id => modelStore.loadCases.find(c => c.id === id)!.name));
    expect(shown(refusal?.message)).toBe(withheld());
  });

  it('shares a sustained sum across snow layouts only within one read and rejects a withheld layout', () => {
    const su = roofCase('S uniform', -4, 'S', 'snow'), sb = roofCase('S drift', -5, 'S', 'snow');
    modelStore.addCombination('6.14b Lr', full(lr), EC('6.14b'));
    modelStore.addCombination('6.14b S uniform', full(su), EC('6.14b'));
    modelStore.addCombination('6.14b S drift', full(sb), EC('6.14b'));
    modelStore.addCombination('6.16b', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 0.3 }, { caseId: comp, factor: 0.3 }], EC('6.16b'));
    const { sets, refusal } = roofServiceGroups(true);
    expect(refusal).toBeUndefined();
    expect(sets.map((s) => s.names.roof)).toEqual(['6.14b Lr', '6.14b S uniform', '6.14b S drift']);
    expect(sets[1]!.results.live).toBe(sets[0]!.results.live);
    expect(sets[2]!.results.live).toBe(sets[0]!.results.live);

    const changed = roofServiceGroups(true, 0.5);
    expect(uz(changed.sets[0]!.results.live)).toBeCloseTo(uz(perCase.get(1)) + 0.5 * (uz(perCase.get(2)) + uz(perCase.get(comp))), 12);

    perCase.set(sb, flagged(perCase.get(sb)!, WITHHELD));
    const failed = roofServiceGroups(true);
    expect(failed.sets).toEqual([]);
    expect(failed.refusal?.cases).toContain('S drift');
    expect(shown(failed.refusal?.message)).toBe(withheld());
  });

  it('names a newly added roof case every combination leaves out, though each takes another roof case', () => {
    modelStore.updateLoadCaseFields(lr, { alternatives: 'lr' });
    const lrb = roofCase('Lr-B', -7, 'Lr', 'lr');
    modelStore.addCombination('D + L + Lr-A', full(lr), ASCE);
    modelStore.addCombination('D + L + Lr-B', full(lrb), ASCE);
    roofCase('Lr new', -8);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['Lr new'], combination: 'D + L + Lr-A' } });
  });

  it('refuses two concurrent roof cases of one type taken in separate combinations, no alternatives group declared', () => {
    const lrb = roofCase('Lr-B', -7);
    modelStore.addCombination('D + L + Lr-A', full(lr), ASCE);
    modelStore.addCombination('D + L + Lr-B', full(lrb), ASCE);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['Lr-B'], combination: 'D + L + Lr-A' } });
  });

  it('refuses a hand-made D + S-canopy beside the generated D + L + S-roof: no total sums the two snow cases', () => {
    const sr = roofCase('S-roof', -4, 'S'), sc = roofCase('S-canopy', -5, 'S');
    modelStore.addCombination('D + L + Lr', full(lr), ASCE);
    modelStore.addCombination('D + L + S-roof', full(sr), ASCE);
    modelStore.addCombination('D + S-canopy', [{ caseId: 1, factor: 1 }, { caseId: sc, factor: 1 }], ASCE);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['S-canopy'], combination: 'D + L + S-roof' } });
  });

  it('refuses roof cases of two different alternatives groups taken apart', () => {
    modelStore.updateLoadCaseFields(lr, { alternatives: 'roof A' });
    const lrb = roofCase('Lr-B', -7, 'Lr', 'roof B');
    modelStore.addCombination('D + L + Lr-A', full(lr), ASCE);
    modelStore.addCombination('D + L + Lr-B', full(lrb), ASCE);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['Lr-B'], combination: 'D + L + Lr-A' } });
  });

  it('names the first loaded snow case added where the service combinations take only roof live', () => {
    modelStore.addCombination('D + L + Lr', full(lr), ASCE);
    roofCase('S new', -4, 'S');
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['S new'], uncovered: true } });
    expect(roofServiceGroups(true, 0.3)).toEqual({ sets: [], refusal: { cases: ['Lr', 'S new'], uncovered: true } });
  });

  it('names an omitted case of a represented roof type as a stale combination', () => {
    modelStore.addCombination('D + L + Lr', full(lr), ASCE);
    roofCase('Lr new', -8);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['Lr new'], combination: 'D + L + Lr' } });
  });

  it('refuses a stale 6.16b holding no live case where the live share is positive and the 6.14b takes live loads', () => {
    modelStore.addCombination('6.14b D + L + L comp + Lr', full(lr), EC('6.14b'));
    modelStore.addCombination('6.16b D', [{ caseId: 1, factor: 1 }], EC('6.16b'));
    expect(roofServiceGroups(true, 0.3)).toEqual({ sets: [], refusal: { cases: ['L comp'], combination: '6.16b D', liveShare: true } });
  });

  it('reads a 6.16b holding no live case at an intentional zero live share', () => {
    modelStore.addCombination('6.14b D + L + L comp + Lr', full(lr), EC('6.14b'));
    modelStore.addCombination('6.16b D', [{ caseId: 1, factor: 1 }], EC('6.16b'));
    const { sets, refusal } = roofServiceGroups(true, 0);
    expect(refusal).toBeUndefined();
    expect(sets).toHaveLength(1);
    expect(uz(sets[0]!.results.live)).toBeCloseTo(uz(perCase.get(1))!, 12);
  });

  it('the deflection step names the uncovered roof cases and the live share refusal', () => {
    for (const code of [aciDeflection(MECH, 'aci'), aciDeflection(MECH, 'cirsoc'), ts500Deflection(MECH)]) {
      const step = (refusal: DeflectionInput['refusal']) => code.check(deepEnough({ refusal }), f).group.steps.at(-1);
      expect(step({ cases: ['S new'], uncovered: true })).toEqual({ label: 'rcSheets.s.defl.roofUncovered', value: nameText('S new'), ok: false });
      expect(step({ cases: ['L'], combination: '6.16b D', liveShare: true })).toEqual({ label: 'rcSheets.s.defl.staleShare', formula: nameText('6.16b D'), value: nameText('L'), ok: false });
      expect(step({ cases: ['L'], combination: '6.16b D' })).toEqual({ label: 'rcSheets.s.defl.staleCombination', formula: nameText('6.16b D'), value: nameText('L'), ok: false });
    }
  });

  const twoGroups = () => {
    modelStore.updateLoadCaseFields(lr, { alternatives: 'roof A' });
    const a2 = roofCase('Lr-A2', -7, 'Lr', 'roof A');
    const b1 = roofCase('S-B1', -4, 'S', 'roof B'), b2 = roofCase('S-B2', -9, 'S', 'roof B');
    const with2 = (a: number, b: number) => [...full(a), { caseId: b, factor: 1 }];
    return { a2, b1, b2, with2 };
  };

  it('refuses two alternatives groups whose totals leave out a selection of one member per group, naming it', () => {
    const { a2, b1, b2, with2 } = twoGroups();
    modelStore.addCombination('D + L + Lr + S-B2', with2(lr, b2), ASCE);
    modelStore.addCombination('D + L + Lr-A2 + S-B1', with2(a2, b1), ASCE);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['Lr', 'S-B1'], selection: true } });
    modelStore.addCombination('D + L + Lr + S-B1', with2(lr, b1), ASCE);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['Lr-A2', 'S-B2'], selection: true } });
    modelStore.addCombination('6.14b Lr + S-B2', with2(lr, b2), EC('6.14b'));
    modelStore.addCombination('6.14b Lr-A2 + S-B1', with2(a2, b1), EC('6.14b'));
    modelStore.addCombination('6.16b', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 0.3 }, { caseId: comp, factor: 0.3 }], EC('6.16b'));
    expect(roofServiceGroups(true)).toEqual({ sets: [], refusal: { cases: ['Lr', 'S-B1'], selection: true } });
  });

  it('reads two alternatives groups whose totals take every selection of one member per group', () => {
    const { a2, b1, b2, with2 } = twoGroups();
    for (const [a, b] of [[lr, b1], [lr, b2], [a2, b1], [a2, b2]] as const) modelStore.addCombination(`D + L + ${a}/${b}`, with2(a, b), ASCE);
    const { sets, refusal } = roofServiceGroups(false);
    expect(refusal).toBeUndefined();
    expect(sets).toHaveLength(4);
    const [d, l, c, r, ra, s1, s2] = [1, 2, comp, lr, a2, b1, b2].map((id) => uz(perCase.get(id)));
    expect(sets.map((x) => uz(x.results.roof))).toEqual([r! + s1!, r! + s2!, ra! + s1!, ra! + s2!].map((v) => expect.closeTo(d! + l! + c! + v, 12)));
  });

  it('refuses a missing selection of two groups, though totals taking a third group with them cover it', () => {
    const { a2, b1, b2, with2 } = twoGroups();
    const c1 = roofCase('R-C1', -2, 'R', 'roof C'), c2 = roofCase('R-C2', -5, 'R', 'roof C');
    for (const a of [lr, a2]) for (const b of [b1, b2]) for (const c of [c1, c2]) modelStore.addCombination(`D + L + ${a}/${b}/${c}`, [...with2(a, b), { caseId: c, factor: 1 }], ASCE);
    expect(roofServiceGroups(false).refusal).toBeUndefined();
    for (const [a, b] of [[lr, b1], [lr, b2], [a2, b1]] as const) modelStore.addCombination(`D + L + ${a}/${b}`, with2(a, b), ASCE);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['Lr-A2', 'S-B2'], selection: true } });
    modelStore.addCombination('D + L + Lr-A2 + S-B2', with2(a2, b2), ASCE);
    expect(roofServiceGroups(false).refusal).toBeUndefined();
  });

  it('refuses a missing selection with an unloaded alternative that the stored totals take', () => {
    modelStore.updateLoadCaseFields(lr, { alternatives: 'roof A' });
    const a2 = modelStore.addLoadCase('Lr-A2', 'Lr', { alternatives: 'roof A' });
    perCase.set(a2, solved(0));
    const b1 = roofCase('S-B1', -4, 'S', 'roof B'), b2 = roofCase('S-B2', -9, 'S', 'roof B');
    const with2 = (a: number, b: number) => [...full(a), { caseId: b, factor: 1 }];
    for (const [a, b] of [[lr, b1], [lr, b2], [a2, b2]] as const) modelStore.addCombination(`D + L + ${a}/${b}`, with2(a, b), ASCE);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['Lr-A2', 'S-B1'], selection: true } });
  });

  it('finds the missing selection of 25 two-member groups without listing their 2^25 selections', () => {
    const groups = Array.from({ length: 25 }, (_, i) => `g${String(i).padStart(2, '0')}`);
    const first = groups.map((g) => roofCase(`${g}-1`, -1, 'Lr', g));
    const second = groups.map((g) => roofCase(`${g}-2`, -2, 'Lr', g));
    modelStore.removeLoadCase(lr);
    const take = (ids: number[]) => [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }, { caseId: comp, factor: 1 }, ...ids.map((caseId) => ({ caseId, factor: 1 }))];
    modelStore.addCombination('first', take(first), ASCE);
    modelStore.addCombination('second', take(second), ASCE);
    const started = performance.now();
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: [...groups.slice(0, -1).map((g) => `${g}-1`), 'g24-2'], selection: true } });
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('refuses a total that sums two members of one alternatives group, naming them and the combination', () => {
    modelStore.updateLoadCaseFields(lr, { alternatives: 'lr' });
    const lrb = roofCase('Lr-B', -7, 'Lr', 'lr');
    modelStore.addCombination('D + L + Lr-A', full(lr), ASCE);
    modelStore.addCombination('D + L + Lr-A + Lr-B', [...full(lr), { caseId: lrb, factor: 1 }], ASCE);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['Lr', 'Lr-B'], combination: 'D + L + Lr-A + Lr-B', exclusive: true } });
    modelStore.addCombination('6.14b Lr-A + Lr-B', [...full(lr), { caseId: lrb, factor: 1 }], EC('6.14b'));
    expect(roofServiceGroups(true)).toEqual({ sets: [], refusal: { cases: ['Lr', 'Lr-B'], combination: '6.14b Lr-A + Lr-B', exclusive: true } });
  });

  it('the deflection step names the summed exclusive cases and the missing selection, for every code', () => {
    for (const code of [aciDeflection(MECH, 'aci'), aciDeflection(MECH, 'cirsoc'), ts500Deflection(MECH)]) {
      const step = (refusal: DeflectionInput['refusal']) => code.check(deepEnough({ refusal }), f).group.steps.at(-1);
      expect(step({ cases: ['Lr', 'Lr-B'], combination: 'D + Lr + Lr-B', exclusive: true })).toEqual({ label: 'rcSheets.s.defl.roofExclusive', formula: nameText('D + Lr + Lr-B'), value: `${nameText('Lr')}, ${nameText('Lr-B')}`, ok: false });
      expect(step({ cases: ['Lr', 'S-B1'], selection: true })).toEqual({ label: 'rcSheets.s.defl.roofSelection', value: `${nameText('Lr')} + ${nameText('S-B1')}`, ok: false });
    }
    for (const locale of ['es', 'en'] as const) for (const k of ['roofExclusive', 'roofSelection']) expect(tAt(`rcSheets.s.defl.${k}`, locale)).not.toBe(`rcSheets.s.defl.${k}`);
  });

  it('still refuses a live case one combination leaves out, though another takes it', () => {
    modelStore.addCombination('D + L + L comp + Lr', full(lr), ASCE);
    modelStore.addCombination('D + L + Lr', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }, { caseId: lr, factor: 1 }], ASCE);
    expect(roofServiceGroups(false)).toEqual({ sets: [], refusal: { cases: ['L comp'], combination: 'D + L + Lr' } });
  });
});
