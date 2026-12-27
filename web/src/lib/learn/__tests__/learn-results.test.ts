import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../../store';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { solverProperties } from '../../section/state';
import { computeInfluenceLine } from '../../engine/influence-service';
import { getPredefinedTrains, solveMovingLoadsAsync } from '../../engine/moving-loads';
import { basicModal2D } from '../../engine/eigen-mesh';
import { codeToModel, modelToCode } from '../../model/code/format';
import type { AnalysisResults } from '../../engine/types';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { EXPECTED as E } from '../expected';
import { LEARN_MODELS, isLearnModelId, learnModelCode, loadLearnModel, type LearnModelId } from '..';

const EI = 200e6 * 9800e-8;

async function plane(id: LearnModelId): Promise<AnalysisResults> {
  await loadLearnModel(id);
  const solved = modelStore.solve();
  if (!solved || typeof solved === 'string') throw new Error(`${id}: ${solved}`);
  return solved;
}

const reaction = (r: AnalysisResults, node: number) => r.reactions.find((x) => x.nodeId === node)!;
const member = (r: AnalysisResults, id: number) => r.elementForces.find((x) => x.elementId === id)!;

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); resultsStore.clear(); });

describe('the workbook models', () => {
  for (const id of Object.keys(LEARN_MODELS) as LearnModelId[]) {
    it(`${id} parses, writes back the same and opens in its workspace`, async () => {
      const read = codeToModel(await learnModelCode(id));
      expect(read.errors).toEqual([]);
      await loadLearnModel(id);
      expect(uiStore.analysisMode as string).toBe({ plane: '2d', space: '3d', pro: 'pro' }[LEARN_MODELS[id].workspace]);
      const written = modelToCode(modelStore.snapshot());
      expect(modelToCode(codeToModel(written).snapshot! as never)).toBe(written);
      expect(modelStore.nodes.size === 0).toBe(id.startsWith('learn-start-'));
    });
  }

  it('are only what the address names', () => {
    expect(isLearnModelId('learn-truss')).toBe(true);
    expect(isLearnModelId('toString')).toBe(false);
    expect(isLearnModelId('truss')).toBe(false);
  });

  it('shows results by case only for the exercise that reads them so', async () => {
    await loadLearnModel('learn-continuous-beam');
    expect(uiStore.loadCasesEnabled).toBe(true);
    await loadLearnModel('learn-truss');
    expect(uiStore.loadCasesEnabled).toBe(false);
  });
});

describe('the printed results are the engine’s, and hand formulas agree', () => {
  it('simple beam', async () => {
    const r = await plane('learn-simple-beam');
    expect(reaction(r, 1).rz).toBeCloseTo(E.simpleBeam.r1, 4);
    expect(reaction(r, 3).rz).toBeCloseTo(E.simpleBeam.r3, 4);
    expect(Math.abs(member(r, 1).mEnd)).toBeCloseTo(E.simpleBeam.mLoad, 4);
    const uz = -r.displacements.find((d) => d.nodeId === 2)!.uz * 1000;
    expect(uz).toBeCloseTo(E.simpleBeam.uzLoad, 4);

    expect(E.simpleBeam.r1).toBeCloseTo((10 * 6) / 2 + (20 * 4) / 6, 4);
    expect(E.simpleBeam.mLoad).toBeCloseTo((10 * 2 * 4) / 2 + (20 * 2 * 4) / 6, 4);
    const byHand = ((10 * 2 * (6 ** 3 - 2 * 6 * 2 ** 2 + 2 ** 3)) / (24 * EI) + (20 * 2 ** 2 * 4 ** 2) / (3 * EI * 6)) * 1000;
    expect(byHand).toBeCloseTo(11.11, 2);
    const outline = solverProperties([...modelStore.sections.values()][0]!).iy;
    expect(outline * 1e8).toBeCloseTo(9786, 0);
    expect(uz).toBeCloseTo((byHand * 9800e-8) / outline, 3);
  });

  it('continuous beam, by case and combined', async () => {
    await loadLearnModel('learn-continuous-beam');
    const solved = modelStore.solveCombinations();
    if (!solved || typeof solved === 'string') throw new Error(String(solved));
    const support = (r: AnalysisResults) => Math.abs(member(r, 1).mEnd);
    expect(support(solved.perCase.get(1)!)).toBeCloseTo(E.continuousBeam.mDead, 4);
    expect(support(solved.perCase.get(2)!)).toBeCloseTo(E.continuousBeam.mLive, 4);
    expect(support(solved.perCombo.get(1)!)).toBeCloseTo(E.continuousBeam.mCombined, 4);
    expect(Math.abs(member(solved.perCombo.get(1)!, 1).vEnd)).toBeCloseTo(E.continuousBeam.vCombined, 4);

    expect((10 * 6 ** 2) / 8).toBe(E.continuousBeam.mDead);
    expect((15 * 6 ** 2) / 8).toBe(E.continuousBeam.mLive);
    expect(1.2 * E.continuousBeam.mDead + 1.6 * E.continuousBeam.mLive).toBeCloseTo(E.continuousBeam.mCombined, 9);
    expect((5 / 8) * (1.2 * 10 + 1.6 * 15) * 6).toBeCloseTo(E.continuousBeam.vCombined, 9);
  });

  it('truss, member by member', async () => {
    const r = await plane('learn-truss');
    const t = E.truss;
    const n = [t.bottom, t.bottom, t.bottom, t.bottom, -t.top, -t.top, -t.endDiagonal, -t.endDiagonal, t.hanger, 0, t.hanger, t.innerDiagonal, t.innerDiagonal];
    for (const [i, force] of n.entries()) expect(member(r, i + 1).nStart, `member ${i + 1}`).toBeCloseTo(force, 4);
    for (const node of [1, 5]) expect(reaction(r, node).rz).toBeCloseTo(t.r, 4);
    expect(t.endDiagonal).toBeCloseTo(30 * Math.SQRT2, 4);
    expect(t.innerDiagonal).toBeCloseTo(10 * Math.SQRT2, 4);
    expect((30 * 6 - 20 * 3) / 3).toBe(t.top);
  });

  it('portal frame, next to Kleinlogel’s formulas', async () => {
    const r = await plane('learn-portal-frame');
    const p = E.portal;
    expect(Math.abs(reaction(r, 1).rx)).toBeCloseTo(p.rx1, 4);
    expect(reaction(r, 1).rz).toBeCloseTo(p.rz1, 4);
    expect(Math.abs(reaction(r, 1).my)).toBeCloseTo(p.my1, 4);
    expect(Math.abs(reaction(r, 4).rx)).toBeCloseTo(p.rx4, 4);
    expect(reaction(r, 4).rz).toBeCloseTo(p.rz4, 4);
    expect(Math.abs(reaction(r, 4).my)).toBeCloseTo(p.my4, 4);

    const k = 4 / 6;
    const gravity = (15 * 6 ** 2) / (12 * (k + 2));
    const sway = ((20 * 4) / 2) * ((3 * k + 1) / (6 * k + 1));
    expect([gravity, sway]).toEqual([expect.closeTo(16.875, 6), expect.closeTo(24, 6)]);
    expect(Math.abs(sway - gravity - p.my1)).toBeLessThan(0.3);
    expect(Math.abs(sway + gravity - p.my4)).toBeLessThan(0.3);
  });

  it('settlement and temperature', async () => {
    const r = await plane('learn-settlement-temperature');
    const s = E.settlement;
    expect(reaction(r, 1).rz).toBeCloseTo(s.rEnd, 4);
    expect(-reaction(r, 2).rz).toBeCloseTo(s.rMiddle, 4);
    expect(Math.abs(member(r, 1).mEnd)).toBeCloseTo(s.m, 4);
    expect(-member(r, 1).nStart).toBeCloseTo(s.n, 4);
    expect((3 * EI * 0.01) / 6 ** 2).toBeCloseTo(16.33, 2);
    expect(200e6 * 69e-4 * 1.2e-5 * 30).toBeCloseTo(496.8, 6);
  });

  it('influence line and moving tandem', async () => {
    await plane('learn-influence-lines');
    const line = computeInfluenceLine(modelStore.model as never, 'M', undefined, 1, 0.5);
    if (typeof line === 'string') throw new Error(line);
    expect(Math.max(...line.points.map((p) => p.value))).toBeCloseTo(E.influence.ordinate, 6);
    expect(10 / 4).toBe(E.influence.ordinate);

    const train = getPredefinedTrains().find((t) => t.axles.length === 2 && t.axles[0]!.weight === 110)!;
    const swept = await solveMovingLoadsAsync(modelStore.buildSolverInput(false)!, { train, step: 0.25 });
    if (typeof swept === 'string') throw new Error(swept);
    const largest = Math.max(...[...swept.elements.values()].flatMap((e) => [e.mMaxPos, e.mMaxNeg]).map(Math.abs));
    expect(Math.round(largest)).toBe(E.influence.tandem);
    const exact = (220 / 10) * (5 - 1.2 / 4) ** 2;
    expect(exact).toBeCloseTo(485.98, 2);
    expect(largest).toBeLessThanOrEqual(exact + 1e-9);
  });

  it('cantilever with an elbow, in space', async () => {
    await loadLearnModel('learn-space-frame');
    const r = modelStore.solve3D() as AnalysisResults3D;
    const base = r.reactions[0]!;
    const s = E.spaceFrame;
    expect([base.fz, base.mx, Math.abs(base.my)]).toEqual([expect.closeTo(s.fz, 4), expect.closeTo(s.torsion, 4), expect.closeTo(s.my, 4)]);
    expect(-r.displacements.find((d) => d.nodeId === 3)!.uz * 1000).toBeCloseTo(s.uz, 4);
    const inertia = 200e6 * 1170.18e-8, torsional = (200e6 / 2.6) * 2340.35e-8;
    const parts = [(10 * 3 ** 3) / (3 * inertia), (10 * 2 ** 3) / (3 * inertia), ((20 * 3) / torsional) * 2].map((x) => x * 1000);
    expect(parts).toEqual([expect.closeTo(38.46, 2), expect.closeTo(11.39, 2), expect.closeTo(66.66, 2)]);
    expect(Math.abs(parts.reduce((a, b) => a + b) - s.uz)).toBeLessThan(0.05);
  });

  it('first frequency of a simply supported beam', async () => {
    await plane('learn-vibration');
    const modal = basicModal2D(modelStore.buildSolverInput(false)!, modelStore.model as never);
    if (typeof modal === 'string') throw new Error(modal);
    expect(modal.modes[0]!.frequency).toBeCloseTo(E.vibration.f1, 2);
    expect(modal.modes[0]!.period).toBeCloseTo(E.vibration.period, 3);
    const mass = (78.5 * 69e-4) / 9.81;
    const f1 = (Math.PI / (2 * 6 ** 2)) * Math.sqrt(EI / mass);
    expect(f1).toBeCloseTo(26, 1);
    expect(Math.abs(f1 - E.vibration.f1) / f1).toBeLessThan(0.002);
    expect(1 / E.vibration.f1).toBeCloseTo(E.vibration.period, 3);
  });
});

describe('the PRO totals follow from the loads typed', () => {
  it('steel shed: rafters’ load over their length, and the weight of the steel', async () => {
    await loadLearnModel('learn-steel-shed');
    const byName = (name: string) => [...modelStore.elements.values()].filter((e) => modelStore.sections.get(e.sectionId)!.name === name);
    const length = (id: number) => { const e = modelStore.elements.get(id)!; const [a, b] = [e.nodeI, e.nodeJ].map((n) => modelStore.nodes.get(n)!); return Math.hypot(a!.x - b!.x, a!.y - b!.y, (a!.z ?? 0) - (b!.z ?? 0)); };
    const rafters = byName('IPE 200').reduce((s, e) => s + length(e.id), 0);
    const steel = [...modelStore.elements.values()].reduce((s, e) => s + length(e.id) * modelStore.sections.get(e.sectionId)!.a * modelStore.materials.get(e.materialId)!.rho, 0);
    expect(rafters).toBeCloseTo(12 * Math.sqrt(26), 6);
    expect(steel).toBeCloseTo(55.7, 1);
    expect(rafters * 6.3 + steel).toBeCloseTo(E.shed.vertical, 1);
    expect(modelStore.analysis?.perCombination).toBe('pdelta');
  });

  it('concrete building: finishes, live load and the weight of slabs, beams and columns', () => {
    const slabs = 3 * 50 * 0.15 * 24, beams = 3 * 35 * 0.2 * 0.5 * 24, columns = 6 * 9.5 * 0.3 * 0.3 * 24;
    const total = slabs + beams + columns + 3 * 50 * 1.5 + 50 * (2 + 2 + 1);
    expect(total).toBeCloseTo(E.building.vertical, 2);
    expect(4 * E.building.corner + 2 * E.building.middle).toBeCloseTo(E.building.vertical, 0);
  });
});
