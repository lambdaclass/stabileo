/**
 * A member drawn as one element, solved by P-Delta: its own deflection is in the moment the sheet
 * checks, whatever code reads it and however many elements it is drawn with.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { coldFormedSizing } from '../../store/cold-formed-sizing.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { checkerFor } from '../checkers';
import { computeStationDemands } from '../../engine/verification-service';
import { runMaterialChecks, materialCheckState } from '../../store/material-check.svelte';
import { memberContexts, runOtherCode } from '../../engine/design/other-codes/run';
import { AISC360 } from '../../engine/design/other-codes/steel-codes';
import { AISI_S100 } from '../../engine/design/other-codes/cfs-code';
import type { SteelSheetCode } from '../codes';

const L = 8, N = 450, M1 = 95.1;
const TUBE = 'HF SHS 200x200x10';

interface Case { elements?: number; loading?: 'span' | 'ends'; axial?: number; fy?: number; profile?: string; length?: number; m1?: number; props?: object }

function solve(): void {
  modelStore.model.combinations = [];
  modelStore.addCombination('U1', [{ caseId: 1, factor: 1 }]);
  modelStore.setAnalysis({ perCombination: 'pdelta' } as never);
  const run = modelStore.solveCombinations3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(String(run));
  resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
}

function solved({ elements = 1, loading = 'span', axial = N, fy = 355, profile = TUBE, length = L, m1 = M1, props = {} }: Case): number[] {
  const q = (8 * m1) / length ** 2;
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  uiStore.analysisMode = 'pro';
  const p = profileByName(profile)!;
  const mat = modelStore.addMaterial({ name: `S${fy}`, e: 200000, nu: 0.3, rho: 0, fy, fu: Math.round(fy * 1.4) } as never);
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p), fabrication: 'rolled' } as never);
  const nodes = Array.from({ length: elements + 1 }, (_, i) => modelStore.addNode((length * i) / elements, 0, 0));
  const a = nodes[0]!, b = nodes[elements]!;
  modelStore.addSupport(a, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
  modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } } as never);
  const ids = nodes.slice(0, -1).map((n, i) => {
    const e = modelStore.addElement(n, nodes[i + 1]!, 'frame');
    modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
    modelStore.updateElement(e, { steelLoadHeight: 'web', ...props } as never);
    if (loading === 'span') modelStore.addDistributedLoad3D(e, 0, 0, -q, -q, undefined, undefined, 1);
    return e;
  });
  if (axial) modelStore.addNodalLoad3D(b, -axial, 0, 0, 0, 0, 0, 1);
  if (loading === 'ends') { modelStore.addNodalLoad3D(a, 0, 0, 0, 0, m1, 0, 1); modelStore.addNodalLoad3D(b, 0, 0, 0, 0, -m1, 0, 1); }
  solve();
  return ids;
}

function sheet(code: SteelSheetCode, c: Case) {
  const ids = solved(c), read = checkerFor(code).check(ids), members = ids.map((e) => read.get(e)!);
  const interactions = members.flatMap((m) => m.rows).filter((r) => /interaction$|check\.steel\.H1$/.test(String(r.titleKey)) && typeof r.ratio === 'number').map((r) => r.ratio as number);
  return { verdicts: members.map((m) => m.verdict), reasons: members.flatMap((m) => m.reasonKeys), interaction: interactions.length ? Math.max(...interactions) : null };
}

function readings(code: SteelSheetCode, c: Case) {
  const [id] = solved(c), m = checkerFor(code).check([id!]).get(id!)!;
  return { m, steps: m.rows.flatMap((r) => r.derivationMessages ?? []).filter((d) => /^(c301|a360)\.memberDeflection$/.test(d.key)) };
}

const moment = (code: SteelSheetCode, c: Case) => readings(code, c).m.rows.find((r) => /flexureStrong$/.test(String(r.titleKey)))!.demand as number;

/** A fixed column under its load and a push at the free top, and the moment the design stations read at its base. */
function cantilever(down: boolean): { id: number; base: number } {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  uiStore.analysisMode = 'pro';
  const p = profileByName('HEB 200')!;
  const mat = modelStore.addMaterial({ name: 'S275', e: 200000, nu: 0.3, rho: 0, fy: 275, fu: 385 } as never);
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p), fabrication: 'rolled' } as never);
  const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 5);
  modelStore.addSupport(base, 'fixed3d' as never);
  const id = down ? modelStore.addElement(top, base, 'frame') : modelStore.addElement(base, top, 'frame');
  modelStore.updateElementMaterial(id, mat); modelStore.updateElementSection(id, sec);
  modelStore.updateElement(id, { kStrong: 2, kWeak: 2 } as never);
  modelStore.addNodalLoad3D(top, 12, 0, -300, 0, 0, 0, 1);
  solve();
  const stations = computeStationDemands(resultsStore.perCombo3D as never, modelStore.model.combinations as never, modelStore.model as never).stations.get(id)!.comboResults[0]!.stations;
  return { id, base: Math.abs((down ? stations.at(-1)! : stations[0]!).my) };
}

const SECOND_ORDER_CODES: SteelSheetCode[] = ['cirsoc301-2018', 'aisc360-22', 'nsr10-f2', 'nch427-2016', 'bnbc2020-steel', 'nec15-steel', 'cythye-2018', 'sni1729-2020', 'e090-2006', 'nbr8800-2024', 'nbr8800-2008', 'ntc-acero-2023'];
const OWN_FACTOR_CODES: SteelSheetCode[] = ['en1993-1-1', 'is800-2007', 'ce2021-steel', 'ntc2018-steel'];

/** The interaction of the tube by AISC H1-1 on the closed-form moment of the deflected member: `testing/code-differential/reference/steel.py`. */
const REFERENCE = { span: 1.169, ends: 1.221 } as const;

beforeAll(async () => { await initSolver(); });
afterAll(() => { uiStore.analysisMode = '3d'; modelStore.clear(); });

describe('a compressed and bent member, solved by P-Delta', () => {
  it.each(['span', 'ends'] as const)('drawn as one element fails on the moment of its deflected axis, under a %s load', (loading) => {
    const r = sheet('aisc360-22', { loading });
    expect(r.verdicts).toEqual(['fail']);
    expect(r.interaction).toBeCloseTo(REFERENCE[loading], 2);
  });

  it.each(SECOND_ORDER_CODES)('%s: reads the same interaction however many elements it is drawn with', (code) => {
    for (const loading of ['span', 'ends'] as const) {
      const [whole, ...split] = [1, 2, 4, 8].map((elements) => sheet(code, { elements, loading }));
      expect(whole!.verdicts).toEqual(['fail']);
      for (const s of split) {
        expect(s.verdicts).toContain('fail');
        expect(Math.abs(s.interaction! / whole!.interaction! - 1)).toBeLessThan(0.004);
      }
    }
  });

  it.each(OWN_FACTOR_CODES)('%s: keeps its own factor, and is not amplified twice', (code) => {
    const { steps } = readings(code, {});
    expect(steps).toEqual([]);
  });

  it('says how much the deflection added, and nothing without compression or in tension', () => {
    const [step] = readings('aisc360-22', {}).steps;
    expect(step).toMatchObject({ key: 'a360.memberDeflection', params: { ratio: '0.326', first: '95.1', second: '142.5' } });
    expect(readings('cirsoc301-2018', {}).steps[0]!.key).toBe('c301.memberDeflection');
    for (const axial of [0, -N]) expect(readings('aisc360-22', { axial }).steps).toEqual([]);
  });

  it('grows with the compression, and is the straight moment without any', () => {
    const at = [0, 50, 150, 300, 450].map((axial) => moment('aisc360-22', { axial }));
    expect(at[0]).toBeCloseTo(M1, 6);
    for (let i = 1; i < at.length; i++) expect(at[i]!).toBeGreaterThan(at[i - 1]!);
    expect(moment('aisc360-22', { axial: -N })).toBeCloseTo(M1, 6);
  });
});

describe('a column whose top moves, solved by P-Delta', () => {
  it.each(SECOND_ORDER_CODES)('%s: is the same drawn upwards and downwards', (code) => {
    const [up, down] = [false, true].map((d) => { const { id, base } = cantilever(d); return { base, m: checkerFor(code).check([id]).get(id)! }; });
    expect(up!.base).toBeCloseTo(77.88, 1);
    expect(down!.base).toBeCloseTo(up!.base, 6);
    expect(down!.m.verdict).toBe(up!.m.verdict);
    expect(down!.m.ratio).toBeCloseTo(up!.m.ratio!, 6);
  });
});

describe('the same moment where the other checks read it', () => {
  const COLD: Case = { profile: 'Pentaka C 180x100x30x3.2', length: 3, axial: 15, m1: 3, fy: 240 };
  const strongest = (rows: ReadonlyArray<{ titleKey?: string; ratio?: number | null }>) => Math.max(...rows.filter((r) => typeof r.ratio === 'number' && r.titleKey !== 'steelSheet.check.deflection').map((r) => r.ratio as number));

  it('a cold-formed member, in the sheet', () => {
    const whole = readings('cirsoc301-2018', COLD), straight = readings('cirsoc301-2018', { ...COLD, axial: 0 });
    expect(whole.steps.length).toBeGreaterThan(0);
    expect(straight.steps).toEqual([]);
    const ids = solved({ ...COLD, elements: 4 }), split = checkerFor('cirsoc301-2018').check(ids);
    expect(strongest(ids.flatMap((id) => split.get(id)!.rows)) / strongest(whole.m.rows)).toBeCloseTo(1, 2);
  });

  it('a cold-formed member, sized: the choice does not depend on the profile it is drawn with', async () => {
    const size = async (profile: string) => {
      const ids = solved({ ...COLD, profile, axial: 9, m1: 1.2 });
      modelStore.setSteelCheckData('coldFormed', new Map([[ids[0]!, { torsionRestrained: true }]]));
      steelSheets.clear(); coldFormedSizing.clear(); coldFormedSizing.setCriteria({ deflection: false, rankBy: 'weight', target: undefined });
      const r = (await coldFormedSizing.run('p', ids))!, drawn = checkerFor('cirsoc301-2018').check(ids).get(ids[0]!)!;
      return { drawn, chosen: r.chosen, passing: r.alternatives.filter((a) => a.status === 'passes').map((a) => [a.name, a.ratio!.toFixed(3)]) };
    };
    const slender = await size('Pentaka C 60x40x15x2'), stocky = await size('Pentaka C 180x100x30x3.2');
    expect(slender.drawn.verdict).toBe('fail');
    expect(stocky.chosen).toBeDefined();
    expect(slender.chosen).toBe(stocky.chosen);
    expect(slender.passing).toEqual(stocky.passing);
  });

  it('a composite column', () => {
    const composite: Case = { props: { composite: { kind: 'filled', fc: 30 } }, axial: 900, m1: 60 };
    const read = (elements: number) => {
      const ids = solved({ ...composite, elements });
      expect(runMaterialChecks()).toEqual({ checked: elements });
      return strongest(ids.flatMap((id) => materialCheckState.results.get(id)!.rows));
    };
    // SHS 200x10 filled with 30 MPa concrete, (I2-12): the model bends the steel alone, so the split member is no reference.
    const steel = (0.2 ** 4 - 0.18 ** 4) / 12, concrete = 0.18 ** 4 / 12, As = 0.2 ** 2 - 0.18 ** 2, c3 = Math.min(0.9, 0.45 + 3 * As / 0.2 ** 2);
    const ei = 1000 * (200000 * steel + c3 * 4700 * Math.sqrt(30) * concrete), k = Math.sqrt(900 / ei), q = (8 * 60) / L ** 2;
    const second = q * (1 / Math.cos((k * L) / 2) - 1) / k ** 2;
    const bending = (moment: number, axial: number) => { solved({ ...composite, axial, m1: moment }); runMaterialChecks(); return [...materialCheckState.results.values()][0]!.rows.find((r) => r.clause === 'I5')!.ratio!; };
    const whole = bending(60, 900), alone = bending(60, 0), pressed = bending(0.001, 900);
    expect((whole - pressed) / alone).toBeCloseTo((8 / 9) * second / 60, 1);
    expect(second / 60).toBeGreaterThan(1.5);
    expect(read(3)).toBeGreaterThan(1);
  });

  it.each([['AISC 360', AISC360, {}], ['AISI S100', AISI_S100, COLD]] as const)('%s, in the panel of other codes', (_name, code, c) => {
    const read = (o: Case) => {
      const ids = solved({ ...c, ...o });
      const rows = runOtherCode(code, memberContexts(modelStore.model as never, resultsStore.perCombo3D as never, modelStore.model.combinations as never, ids), { memberIds: ids }).rows;
      return Math.max(...rows.map((row) => (row.status === 'checked' ? row.reading.ratio : NaN)));
    };
    const whole = read({}), split = read({ elements: 4 });
    expect(whole).toBeGreaterThan(0);
    expect(Math.abs(split / whole - 1)).toBeLessThan(0.01);
  });

  it('a member of variable section, solved in pieces: its moment has it from the analysis, once', () => {
    const taper = (axial: number) => {
      solved({ profile: 'IPE 300', length: 6, axial, m1: 40, fy: 275 });
      const id = [...modelStore.elements.keys()][0]!, deep = profileByName('IPE 400')!;
      const end = modelStore.addSection({ name: deep.name, profileFamily: deep.family, ...profileToSectionFull(deep), fabrication: 'rolled' } as never);
      modelStore.updateElement(id, { variableSection: { sectionJ: end } } as never);
      solve();
      return checkerFor('aisc360-22').check([id]).get(id)!.rows;
    };
    const strong = (axial: number) => taper(axial).find((r) => /flexureStrong$/.test(String(r.titleKey)))!.demand as number;
    const amplified = (profile: string) => 1 / (1 - (120 * 6 ** 2) / (Math.PI ** 2 * 200e6 * profileToSectionFull(profileByName(profile)!).iy!));
    const grown = strong(120) / strong(0);
    expect(grown).toBeGreaterThan(amplified('IPE 400') - 0.001);
    expect(grown).toBeLessThan(amplified('IPE 300') + 0.001);
  });
});
