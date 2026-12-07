/**
 * The ground studies of a project: kept on the model so they are saved, restored and shared with
 * it, made from a footing of the solved model with its size and the forces it brings down, and
 * analysed by the engine. The subgrade modulus a study finds goes back to the soil profile.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import { resultsStore } from '../results.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { compressSnapshot, decompressSnapshot } from '../../utils/url-sharing';
import { digestFooting } from '../../ground/digest';
import type { FootingStudy, SlopeStudy } from '../../ground/study';
import { footingLoads, groundStudies } from '../ground-studies.svelte';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); modelStore.setResultScopes(null); resultsStore.clear(); groundStudies.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro';
  uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.analysisMode = '3d'; });

/** A 3 m column on a footing, with a dead and a live load at its top. */
function columnOnFooting() {
  const sid = modelStore.addSection({ name: '30x30', b: 0.3, h: 0.3, a: 0.09, iy: 6.75e-4, iz: 6.75e-4, j: 1.1e-3 } as never);
  const mid = modelStore.addMaterial({ name: 'H-25', e: 25000, nu: 0.2, rho: 25, fy: 420 } as never);
  const base = modelStore.addNode(0, 0, 0), top = modelStore.addNode(0, 0, 3);
  const column = modelStore.addElement(base, top, 'frame');
  modelStore.updateElementSection(column, sid);
  modelStore.updateElementMaterial(column, mid);
  modelStore.addSupport(base, 'fixed3d');
  const D = modelStore.model.loadCases[0]!.id;
  const L = modelStore.addLoadCase('Live', 'L');
  modelStore.addNodalLoad3D(top, 0, 0, -400, 0, 0, 0, D);
  modelStore.addNodalLoad3D(top, 0, 0, -150, 0, 0, 0, L);
  modelStore.addCombination('1.2D + 1.6L', [{ caseId: D, factor: 1.2 }, { caseId: L, factor: 1.6 }]);
  const footing = modelStore.addFooting(base, 'Z1');
  modelStore.updateFooting(footing, { B: 2, L: 2, thickness: 0.5, foundingElevation: -1.2 });
  const profile = modelStore.addSoilProfile('Arena');
  modelStore.updateSoilProfile(profile, { unitWeightKNm3: 19, groundwaterDepthM: 3 });
  modelStore.updateFooting(footing, { soilProfileId: profile });
  return { base, footing, profile };
}

function solve() {
  const all = modelStore.solve3D(false, false, true);
  if (!all || typeof all === 'string') throw new Error(String(all));
  resultsStore.setResults3D(all);
  const solved = modelStore.solveCombinations3D(false, false, true);
  if (!solved || typeof solved === 'string') throw new Error(String(solved));
  publishCombinations3D(solved);
  resultsStore.activeView = 'single';
}

describe('the ground studies of a project', () => {
  it('are kept on the model, through a snapshot and through a share link', () => {
    const footing = groundStudies.add('footing', 'Zapata 1', 'Suelo');
    const slope = groundStudies.add('slope', 'Talud 1', 'Suelo');
    groundStudies.update(slope, { height: 6 } as Partial<SlopeStudy>);
    expect(groundStudies.list().map((s) => [s.id, s.kind, s.name])).toEqual([[footing, 'footing', 'Zapata 1'], [slope, 'slope', 'Talud 1']]);
    expect(groundStudies.inHand()).toBe(slope);

    const snapshot = modelStore.snapshot();
    expect(snapshot.groundStudies!.studies).toHaveLength(2);
    const shared = decompressSnapshot(compressSnapshot(snapshot))!;
    expect(shared.groundStudies).toEqual(snapshot.groundStudies);

    modelStore.clear();
    expect(groundStudies.list()).toEqual([]);
    expect(modelStore.snapshot().groundStudies).toBeUndefined();
    modelStore.restore(snapshot);
    expect((groundStudies.get(slope) as SlopeStudy).height).toBe(6);
    groundStudies.remove(footing);
    groundStudies.remove(slope);
    expect(modelStore.model.groundStudies).toBeUndefined();
  });

  it('take a footing of the solved model with its size, its depth, its soil and the forces it brings', () => {
    const { base, footing, profile } = columnOnFooting();
    expect(footingLoads(base, 0)).toEqual([]);
    solve();
    const loads = footingLoads(base, 0);
    expect(loads.map((l) => l.name)).toEqual(['D + L', '1.2D + 1.6L']);
    expect(loads[0]!.n).toBeCloseTo(550, 6);
    expect(loads[1]!.n).toBeCloseTo(720, 6);

    const id = groundStudies.addForFooting(footing, 'Suelo')!;
    const study = groundStudies.get(id) as FootingStudy;
    expect(study).toMatchObject({ kind: 'footing', name: 'Z1', shape: 'circular', depth: 1.2, thickness: 0.5, waterDepth: 3, footingId: footing, profileId: profile });
    expect(study.width).toBeCloseTo(Math.sqrt(16 / Math.PI), 9);
    expect(study.layers[0]).toMatchObject({ name: 'Arena', unitWeight: 19 });
    expect(study.loads.map((l) => l.n)).toEqual(loads.map((l) => l.n));
    expect(groundStudies.addForFooting(999, 'Suelo')).toBeNull();

    groundStudies.update(id, { loads: [{ name: 'old', n: 1, h: 0, m: 0 }] } as Partial<FootingStudy>);
    expect(groundStudies.refreshLoads(id)).toBe(true);
    expect((groundStudies.get(id) as FootingStudy).loads[0]!.n).toBeCloseTo(550, 6);
  });

  it('are analysed, know when their analysis is of the study as it stands, and write the subgrade modulus back', async () => {
    const { footing, profile } = columnOnFooting();
    solve();
    const id = groundStudies.addForFooting(footing, 'Suelo')!;
    groundStudies.update(id, { mesh: 'coarse', findLimit: false, loads: [(groundStudies.get(id) as FootingStudy).loads[0]!] } as Partial<FootingStudy>);
    expect(groundStudies.runOf(id)).toBeNull();
    await groundStudies.analyze(id);
    const run = groundStudies.runOf(id)!;
    expect(run.status).toBe('done');
    expect(groundStudies.current(id)).toBe(true);
    const study = groundStudies.get(id) as FootingStudy;
    if (run.plan?.kind !== 'footing') throw new Error('a footing plan');
    const [one] = digestFooting(study, run.plan, run.result!);
    expect(one!.held).toBe(true);
    expect(one!.settlement!).toBeGreaterThan(0.0005);
    expect(one!.safety!.factor).toBeGreaterThan(1.5);

    expect(groundStudies.applySubgradeModulus(id, one!.subgradeModulus!)).toBe(true);
    expect(modelStore.model.geotechnical!.profiles.find((p) => p.id === profile)!.subgradeModulusKNm3).toBe(Math.round(one!.subgradeModulus!));

    groundStudies.update(id, { depth: 2 } as Partial<FootingStudy>);
    expect(groundStudies.current(id)).toBe(false);
    groundStudies.update(id, { loads: [] } as Partial<FootingStudy>);
    await groundStudies.analyze(id);
    expect(groundStudies.runOf(id)!.key).toBe(run.key);
  }, 120_000);
});
