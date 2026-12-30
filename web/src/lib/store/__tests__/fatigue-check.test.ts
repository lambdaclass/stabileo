import fc from 'fast-check';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { admissibleRange } from '../../engine/codes/brazil/nbr8800/fatigue';
import { initSolver } from '../../engine/wasm-solver';
import { fatigueOf, MEMBER_DETAILS, detailId } from '../../model/fatigue';
import { fatigueTable } from '../../steel-sheets/fatigue-table';
import { steelPieces } from '../../steel-sheets/pieces';
import type { SheetPiece } from '../../steel-sheets/sheet';
import { failingApart } from '../steel-sheets-failing.svelte';
import { fatigueRows, fatigueSettings, setFatigue, setFatigueDetail } from '../fatigue-check';
import { hoggingFields, hoggingOf } from '../composite-hogging-fields';
import { deserializeProject, serializeProject } from '../file';
import { modelStore } from '../model.svelte';
import { regulationsStore } from '../regulations.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';

const W = 2.313e-4 / 0.2, L = 6;

describe('fatigue read from the model', () => {
  let beam: number, dead: number, up: number, down: number;
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { modelStore.clear(); uiStore.analysisMode = '3d'; });

  /** A beam of 6 m with fixed ends: D 5 kN/m, one case of 10 kN/m down and one of 4 kN/m up. */
  function runway(): void {
    modelStore.clear();
    for (const c of modelStore.loadCases.slice(1)) modelStore.removeLoadCase(c.id);
    dead = modelStore.loadCases[0]!.id; down = modelStore.addLoadCase('Down', 'L'); up = modelStore.addLoadCase('Up', 'W');
    const steel = modelStore.addMaterial({ name: 'A572', e: 200000, nu: 0.3, rho: 0, fy: 345 } as never);
    const section = modelStore.addSection({ name: 'IPE 400', a: 8.45e-3, iy: 2.313e-4, iz: 1.3e-5, j: 5e-7, b: 0.18, h: 0.4, tw: 0.0086, tf: 0.0135, shape: 'I' } as never);
    const a = modelStore.addNode(0, 0, 4), b = modelStore.addNode(L, 0, 4);
    beam = modelStore.addElement(a, b, 'frame');
    modelStore.updateElementMaterial(beam, steel); modelStore.updateElementSection(beam, section);
    modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(b, 'fixed3d');
    for (const [q, c] of [[-5, dead], [-10, down], [4, up]] as const) modelStore.addDistributedLoad3D(beam, 0, 0, q, q, undefined, undefined, c);
    modelStore.addCombination('U', [{ caseId: dead, factor: 1.25 }, { caseId: down, factor: 1.5 }]);
    const r = modelStore.solveCombinations3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  }
  const pieces = () => steelPieces(modelStore.model as never, [beam], () => 'g').map((p) => ({ ...p, sectionName: 'IPE 400' })) as unknown as SheetPiece[];
  const bending = (q: number, k: number) => q * L * L / k / W / 1e3;

  it('adds the swings of cases that may meet and takes the widest of those that may not', () => {
    runway();
    const k = 12;
    setFatigue({ cases: [down, up], cycles: 2e6 }); setFatigueDetail([beam], { detail: '3.1' });
    const [row] = fatigueRows(pieces());
    expect(row!.range! / bending(14, k)).toBeCloseTo(1, 3);
    expect(row!.peak! / bending(15, k)).toBeCloseTo(1, 3);
    expect(row!.shear!).toBeCloseTo(15 * L / 2 / (0.4 * 0.0086) / 1e3, 3);
    expect(row!.admissible).toBe(admissibleRange('B', 2e6));
    expect(row!.ratio!).toBeCloseTo(Math.max(row!.range! / row!.admissible!, row!.peak! / (0.66 * 345), row!.shear! / (0.4 * 345)), 12);
    setFatigue({ cases: [down], exclusive: true });
    expect(fatigueRows(pieces())[0]!.range! / bending(10, k)).toBeCloseTo(1, 3);
    setFatigue({ cases: [down, up], exclusive: true });
    expect(fatigueRows(pieces())[0]!.range! / bending(14, k)).toBeCloseTo(1, 3);
    const same = modelStore.loadCases.map((c) => c.id);
    setFatigue({ cases: same, exclusive: true });
    const apart = fatigueRows(pieces())[0]!.range!;
    setFatigue({ exclusive: false });
    expect(fatigueRows(pieces())[0]!.range!).toBeGreaterThan(apart);
  });

  it('a worse detail or more cycles never helps, and the net area raises the stress', () => {
    runway();
    setFatigue({ cases: [down] });
    fc.assert(fc.property(fc.constantFrom(...MEMBER_DETAILS), fc.double({ min: 1, max: 1e9, noNaN: true }), fc.double({ min: 1, max: 100, noNaN: true }), (d, n, k) => {
      const extra = { net: 0.8, weld: { tp: 20, w: 8, root: 5 } };
      setFatigueDetail([beam], { detail: detailId(d), ...extra });
      setFatigue({ cycles: n }); const a = fatigueRows(pieces())[0]!;
      setFatigue({ cycles: Math.min(1e10, n * k) }); const b = fatigueRows(pieces())[0]!;
      expect(b.ratio!).toBeGreaterThanOrEqual(a.ratio! - 1e-12);
      expect(a.verdict).toBe(a.ratio! <= 1 ? 'ok' : 'fail');
    }), { numRuns: 60 });
    setFatigue({ cycles: 2e6 });
    setFatigueDetail([beam], { detail: '2.3', net: 1 }); const full = fatigueRows(pieces())[0]!.range!;
    setFatigueDetail([beam], { detail: '2.3', net: 0.5 });
    expect(fatigueRows(pieces())[0]!.range! / full).toBeCloseTo(2, 9);
  });

  it('says what it is missing instead of passing', () => {
    runway();
    setFatigueDetail([beam], { detail: '3.1' });
    expect(fatigueRows(pieces())[0]).toMatchObject({ verdict: 'missing', missing: 'cases' });
    setFatigue({ cases: [down] });
    setFatigueDetail([beam], { detail: '2.3' });
    expect(fatigueRows(pieces())[0]).toMatchObject({ verdict: 'missing', missing: 'net' });
    setFatigueDetail([beam], { detail: '5.7' });
    expect(fatigueRows(pieces())[0]).toMatchObject({ verdict: 'missing', missing: 'weld' });
    setFatigueDetail([beam], { detail: '5.6', weld: { tp: 20, w: 8 } });
    expect(fatigueRows(pieces())[0]).toMatchObject({ verdict: 'missing', missing: 'weld' });
    setFatigueDetail([beam], { detail: '3.1' });
    modelStore.updateSection(modelStore.elements.get(beam)!.sectionId, { shape: 'L' } as never);
    expect(fatigueRows(pieces())[0]).toMatchObject({ verdict: 'missing' });
    resultsStore.clear3D();
    expect(fatigueRows(pieces())[0]).toMatchObject({ verdict: 'missing' });
    const table = fatigueTable(fatigueRows(pieces()), 2e6, (k) => k, (v) => v);
    for (const line of table.rows) expect(line).toHaveLength(table.header.length);
    setFatigueDetail([beam], undefined);
    expect(fatigueRows(pieces())).toEqual([]);
  });

  it('a piece that fails is counted at the foot of the sheets, only under the code that checks it', () => {
    const useSteel = (id: string) => { regulationsStore.requestChange('steel', id); regulationsStore.applyPending('designRegulation'); };
    const before = regulationsStore.roles.steel.adapterId!, failing = () => failingApart(pieces()).find((f) => f.tab === 'fatigue')!.fail;
    runway();
    setFatigue({ cases: [down], cycles: 1e9 }); setFatigueDetail([beam], { detail: '3.7' });
    expect(fatigueRows(pieces())[0]!.verdict).toBe('fail');
    try {
      expect(failing()).toBe(0);
      useSteel('nbr8800-2024');
      expect(failing()).toBe(1);
      setFatigue({ cycles: 10000 });
      expect(failing()).toBe(0);
    } finally { useSteel(before); }
  });

  it('few cycles need no check', () => {
    runway();
    setFatigue({ cases: [down], cycles: 19999 }); setFatigueDetail([beam], { detail: "3.7" });
    expect(fatigueRows(pieces())[0]).toMatchObject({ verdict: 'ok', reason: 'few', ratio: 0 });
  });

  it('travels with the project and forgets what it cannot read', () => {
    runway();
    setFatigue({ cases: [down], cycles: 5e5, exclusive: true }); setFatigueDetail([beam], { detail: '2.3', net: 0.85 });
    const saved = fatigueSettings(), text = serializeProject();
    modelStore.clear();
    deserializeProject(text);
    expect(fatigueSettings()).toEqual(saved);
    expect(fatigueOf({ cycles: -1, cases: ['x', 1.5], members: { 3: { detail: '9.9' }, x: { detail: '3.1' }, 4: { detail: '5.7', weld: { tp: 0, w: 5 }, net: 3 } } })).toEqual({ members: { 4: { detail: '5.7' } } });
    expect(fatigueOf('no')).toBeUndefined();
  });
});

describe('the fields of the bars over a support', () => {
  it('come back as they were written', () => {
    const joint = { kind: 'seat', ha: 0.3, betaVm: 0.9, loading: 'thirds', bolts: { d: 0.022, grade: '10.9', rows: 3, s: 0.08 }, seat: { t: 0.016, b: 0.2, fy: 345, fu: 450 } } as const;
    const h = { as: 12.5e-4, d: 0.016, y: 0.115, studs: 14, wk: 0.2, joint };
    expect(hoggingOf(hoggingFields(h)).hogging).toEqual(h);
    const end = { ...h, joint: { kind: 'endPlate', ha: 0.3, betaVm: 0.85, loading: 'uniform' } as const };
    expect(hoggingOf(hoggingFields(end)).hogging).toEqual(end);
    expect(hoggingOf(hoggingFields(undefined))).toEqual({});
    expect(hoggingOf({ ...hoggingFields(h), hAs: '0' })).toEqual({});
    expect(hoggingOf({ ...hoggingFields(h), hAs: '7,5' }).hogging!.as).toBeCloseTo(7.5e-4, 12);
  });
});
