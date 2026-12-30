import { describe, it, expect, beforeAll } from 'vitest';
import { yieldToEventLoop } from '../../../__tests__/worker-yield';
import { aciDeflection, ts500Deflection, type DeflectionInput } from '../deflection';
import { crackedInertia, effectiveInertia } from '../../codes/cirsoc201/effective-inertia';
import { makeFmt } from '../format';
import { nameText } from '../criteria';
import { DEFLECTION_ROOF_SERVICE, DEFLECTION_ROOF_SERVICE_TS500, missingInput } from '../missing-input';
import { WALL_MESH_CHECK } from '../wall-mesh-notice';
import { noArrangement, rowNeeds } from '../../store/rc-sheets-resize';
import type { SheetRow } from '../../store/rc-sheets.svelte';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore, resultsStore } from '../../store';
import { ensurePhysicalModel } from '../../store/plates-from-shells';
import { preparePlatesForAnalysis } from '../../store/physical-plates';
import { meshBeforeAnalysis } from '../../store/mesh-policy.svelte';
import { syncDefinedLoadsForAnalysis } from '../../store/defined-loads';
import { publishCombinations3D } from '../../store/active-results';
import { recognizePhysicalElements } from '../../store/physical';
import { buildSheetRows } from '../../store/rc-sheets.svelte';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import { expandCombinations, modelCombinationCases, presentSymbols } from '../../engine/loads/combination-cases';
import { activeCombinationFactors, addGeneratedCombinations, templateCombinationSpecs } from '../../store/generated-combinations';
import en from '../../i18n/locales/en';
import es from '../../i18n/locales/es';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import itDict from '../../i18n/locales/it';
import zh from '../../i18n/locales/zh';

const f = makeFmt('.');
const MECH = { crackedInertia, effectiveInertia };
const zero = { k: 0, m: 0 };
const beam = (o: Partial<DeflectionInput> = {}): DeflectionInput => ({
  member: 'beam', section: { b: 0.3, h: 0.6, d: 0.55, dPrime: 0.05, As: 10e-4, AsPrime: 0, AsReq: 9e-4 }, L: 14, ends: 'both', fc: 25, fy: 420,
  service: undefined, settings: {}, ...o,
});
const roofOnly = { dead: zero, live: zero, roof: zero, names: { dead: '', live: '', roof: 'Roof' } };
const NO_SERVICE = 'rcSheets.v.deflectionNoService';
const line = (label: string, ok: boolean) => ({ label, ok });
const slabRow = (verifications: Array<{ label: string; ok: boolean }>, status: 'ok' | 'fail' = 'fail') =>
  ({ family: 'slab', key: 'slab:1', status, isAdopted: false, verifications }) as unknown as SheetRow;

describe('a deflection the sheets cannot read', () => {
  for (const [name, code, roofLabel] of [['CIRSOC', aciDeflection(MECH, 'cirsoc'), DEFLECTION_ROOF_SERVICE], ['ACI', aciDeflection(MECH, 'aci'), DEFLECTION_ROOF_SERVICE], ['TS 500', ts500Deflection(MECH), DEFLECTION_ROOF_SERVICE_TS500]] as const) {
    it(`${name}: refused for the roof live load is named as that, not as cases missing`, () => {
      const o = code.check(beam({ service: roofOnly }), f);
      expect(o.ok).toBe(false);
      expect(o.computed).toBe(false);
      expect(o.line.label).toBe(roofLabel);
      expect(missingInput({ status: 'fail', verifications: [o.line] })).toBe('rcSheets.status.needsRoofService');
      expect(o.group.steps.map((s) => s.label)).not.toContain('rcSheets.s.defl.noService');
      expect(o.group.steps.at(-1)).toEqual({ label: 'rcSheets.s.defl.roofCases', value: nameText('Roof'), ok: false });
    });
    it(`${name}: refused without the cases solved apart keeps its own label`, () => {
      const o = code.check(beam(), f);
      expect(o.ok).toBe(false);
      expect(o.line.label).not.toBe(roofLabel);
      expect(o.group.steps.at(-1)!.label).toBe('rcSheets.s.defl.noService');
    });
  }
  it('is calculated, not refused, with a service reading and no roof load', () => {
    const o = aciDeflection(MECH, 'cirsoc').check(beam({ L: 6, settings: { supports: 'fragile' }, service: { dead: { k: 400, m: 80 }, live: { k: 200, m: 40 }, roof: zero, names: { dead: 'D', live: 'L', roof: '' } } }), f);
    expect(o.computed).toBe(true);
    expect(missingInput({ status: 'fail', verifications: [o.line] })).toBeNull();
  });
});

describe('a row that fails only for missing input', () => {
  it('names the missing input and is not a row with no reinforcement possible', () => {
    for (const [label, key] of [[NO_SERVICE, 'rcSheets.status.needsCases'], ['rcSheets.ts500.u.deflectionNoService', 'rcSheets.status.needsCases'], [DEFLECTION_ROOF_SERVICE, 'rcSheets.status.needsRoofService']] as const) {
      const row = slabRow([line('rcSheets.v.flexure', true), line(label, false)]);
      expect(rowNeeds(row), label).toBe(key);
      expect(noArrangement(row), label).toBe(false);
    }
  });
  it('names the service state a crack check could not read, by the roof live load where that is what left it unread', () => {
    const cracks = [line('rcSheets.v.flexure', true), line('rcSheets.ec2.v.crackNoService', false)];
    const row = slabRow(cracks);
    expect(rowNeeds(row)).toBe('rcSheets.status.needsCases');
    expect(noArrangement(row)).toBe(false);
    const roof = { ...row, demand: { service: { unsolved: true, ...roofOnly } } } as unknown as SheetRow;
    expect(rowNeeds(roof)).toBe('rcSheets.status.needsRoofService');
    expect(noArrangement(roof)).toBe(false);
    const strength = slabRow([line('rcSheets.v.flexure', false), line('rcSheets.ec2.v.crackNoService', false)]);
    expect(noArrangement(strength)).toBe(true);
  });
  it('asks for no case to be solved where the service state is solved or not read on the ground', () => {
    const crack = (demand: object) => ({ status: 'fail' as const, verifications: [line('rcSheets.ec2.v.crackNoService', false)], demand });
    const FACE = 'rcSheets.ec2.v.crackNoService';
    expect(missingInput(crack({ service: { ...roofOnly } }))).toBe(FACE);
    expect(missingInput(crack({ serviceOff: true }))).toBe(FACE);
    expect(missingInput(crack({ serviceOff: true, service: { unsolved: true, ...roofOnly } }))).toBe(FACE);
    expect(missingInput(crack({ serviceRefusal: { cases: [], uncovered: true }, service: { unsolved: true, ...roofOnly } }))).toBe('rcSheets.status.needsRoofService');
    expect(missingInput(crack({ service: { ...roofOnly, alternatives: [{ unsolved: true, names: { roof: '' } }] } }))).toBe('rcSheets.status.needsCases');
    expect(missingInput(crack({ service: { ...roofOnly } }), [crack({})])).toBe('rcSheets.status.needsCases');
  });
  it('reads each span of a line with its own service state, whatever their order', () => {
    const crack = [line('rcSheets.ec2.v.crackNoService', false)];
    const roof = { verifications: crack, demand: { service: { unsolved: true, ...roofOnly } } };
    const cases = { verifications: crack, demand: {} };
    const passes = { verifications: [line('rcSheets.v.flexure', true)], demand: {} };
    const own = { status: 'fail' as const, verifications: [line('rcSheets.v.lineFit', true)] };
    expect(missingInput(own, [passes, roof])).toBe('rcSheets.status.needsRoofService');
    expect(missingInput(own, [roof, passes])).toBe('rcSheets.status.needsRoofService');
    expect(missingInput(own, [roof, cases])).toBe('rcSheets.status.needsCases');
    expect(missingInput(own, [cases, roof])).toBe('rcSheets.status.needsCases');
    expect(missingInput(own, [roof, { verifications: [line('rcSheets.v.shear', false)] }])).toBeNull();
    expect(missingInput({ status: 'fail', verifications: [line('rcSheets.v.lineFit', false)] }, [roof])).toBeNull();
  });
  it('names a wall that fails only its mesh check as needing a finer mesh, and not one whose base also fails', () => {
    const wall = (verifications: Array<{ label: string; ok: boolean }>) => ({ family: 'wall', key: 'wall:1:0', status: 'fail', isAdopted: false, verifications }) as unknown as SheetRow;
    const meshOnly = wall([line('rcSheets.v.wallFlexure', true), line(WALL_MESH_CHECK, false)]);
    expect(rowNeeds(meshOnly)).toBe('rcSheets.status.needsMesh');
    expect(noArrangement(meshOnly)).toBe(false);
    const alsoBase = wall([line(WALL_MESH_CHECK, false), line('rcSheets.v.wallBase', false)]);
    expect(rowNeeds(alsoBase)).toBeNull();
    expect(noArrangement(alsoBase)).toBe(true);
  });
  it('still has no reinforcement possible when a strength check fails too', () => {
    const row = slabRow([line('rcSheets.v.flexure', false), line(NO_SERVICE, false)]);
    expect(rowNeeds(row)).toBeNull();
    expect(noArrangement(row)).toBe(true);
  });
  it('needs nothing when it verifies or fails nothing', () => {
    expect(missingInput({ status: 'ok', verifications: [line('rcSheets.v.flexure', true)] })).toBeNull();
    expect(missingInput({ status: 'fail', verifications: [] })).toBeNull();
  });
  it('keeps TS 500\'s qualification that the check is still to be confirmed against its text', () => {
    for (const [code, dict] of Object.entries({ en, es, pt, de, fr, tr, hu, it: itDict, zh })) {
      const d = dict as Record<string, string>;
      expect(d[DEFLECTION_ROOF_SERVICE_TS500], code).not.toBe(d[DEFLECTION_ROOF_SERVICE]);
      expect(d[DEFLECTION_ROOF_SERVICE_TS500]!.startsWith(d[DEFLECTION_ROOF_SERVICE]!), code).toBe(true);
      expect(d[DEFLECTION_ROOF_SERVICE_TS500], code).toContain('TS 500');
    }
    expect(en[DEFLECTION_ROOF_SERVICE_TS500]).toBe('Deflection: cannot be read from the service combinations with the roof live load (to be confirmed against the text of TS 500)');
  });

  it('has its status in every sheet language', () => {
    for (const [code, dict] of Object.entries({ en, es, pt, de, fr, tr, hu, it: itDict, zh })) {
      for (const k of [DEFLECTION_ROOF_SERVICE, DEFLECTION_ROOF_SERVICE_TS500, 'rcSheets.status.needsCases', 'rcSheets.status.needsRoofService', 'rcSheets.status.needsMesh']) expect((dict as Record<string, string>)[k], `${code} ${k}`).toMatch(/\S/);
    }
  });
});

describe('the seven-storey balconies with the service combinations generated', () => {
  beforeAll(async () => { await wasmSolver.initSolver(); });
  it('fail only on the roof service reading and say so, not that no reinforcement is possible', async () => {
    modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
    await galleryExample('pro-edificio-7p').load();
    const cases = modelCombinationCases(modelStore.model);
    const specs = templateCombinationSpecs('service', presentSymbols(cases), modelStore.combinationRules);
    const expanded = expandCombinations(specs, cases, { bothSenses: { W: false, E: false }, reversible: () => true });
    let n = 0;
    addGeneratedCombinations(expanded.map((c) => ({ ...c, factors: activeCombinationFactors(c.factors) })), () => `S${++n}: `);
    expect(modelStore.combinations.filter((c) => c.origin?.purpose === 'service').length).toBeGreaterThan(0);
    ensurePhysicalModel();
    meshBeforeAnalysis.value = false;
    await yieldToEventLoop();
    preparePlatesForAnalysis();
    await yieldToEventLoop();
    syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
    await yieldToEventLoop();
    resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
    await yieldToEventLoop();
    publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
    await yieldToEventLoop();
    const balcony = buildSheetRows().slab.find((r) => r.name === 'L4')!;
    expect(balcony.status).toBe('fail');
    expect(balcony.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([DEFLECTION_ROOF_SERVICE]);
    expect(rowNeeds(balcony)).toBe('rcSheets.status.needsRoofService');
    expect(noArrangement(balcony)).toBe(false);
  }, 600_000);
});
