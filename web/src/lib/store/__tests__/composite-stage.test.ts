import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { regulationsStore } from '../regulations.svelte';
import { patchDesignData } from '../design-data';
import { castingCases } from '../composite-stage';
import { deflectionChecks } from '../serviceability';
import { deflectionCheckRows } from '../memoria-inputs';
import { materialCheckState, runMaterialChecks } from '../material-check.svelte';
import { serializeProject, deserializeProject } from '../file';
import { beamStrength, type BeamSpec } from '../../engine/codes/brazil/nbr8800/composite-beam';
import { deflectionShares, homogenised } from '../../engine/codes/brazil/nbr8800/composite-service';

const L = 8, D = 6, Q = 10, h = 0.3, b = 0.15, tw = 0.0071, tf = 0.0107, a = 2 * b * tf + tw * (h - 2 * tf), iy = (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12;
const shape = { kind: 'I' as const, b, h, tw, tf, a, iy, iz: 6e-6, fy: 250, rolled: true };
const slab: BeamSpec = { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.12, asT: 4e-4 };
const useSteel = (id: string) => { regulationsStore.requestChange('steel', id); regulationsStore.applyPending('designRegulation'); };

describe('a composite beam through its construction stages', () => {
  let before: string, dead: number, live: number;
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; before = regulationsStore.roles.steel.adapterId!; });
  afterEach(() => { useSteel(before); modelStore.clear(); uiStore.analysisMode = '3d'; });

  function beam(composite: BeamSpec, parts = 1, end: 'pinned3d' | 'fixed3d' = 'pinned3d'): number[] {
    modelStore.clear();
    useSteel('nbr8800-2024');
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    for (const c of modelStore.loadCases.slice(1)) modelStore.removeLoadCase(c.id);
    dead = modelStore.loadCases[0]!.id;
    expect(modelStore.loadCases[0]!.type).toBe('D');
    live = modelStore.addLoadCase('L', 'L');
    const steel = modelStore.addMaterial({ name: 'A36', e: 200000, nu: 0.3, rho: 0, fy: 250 } as never);
    const section = modelStore.addSection({ name: 'I 300', a, iy, iz: 6e-6, j: 2e-7, b, h, tw, tf, shape: 'I', fabrication: 'rolled' } as never);
    const nodes = Array.from({ length: parts + 1 }, (_, k) => modelStore.addNode(k * L / parts, 0, 3));
    const ids = nodes.slice(1).map((n, k) => {
      const id = modelStore.addElement(nodes[k]!, n, 'frame');
      modelStore.updateElementMaterial(id, steel); modelStore.updateElementSection(id, section);
      modelStore.setElementDesign(id, { composite } as never);
      modelStore.addDistributedLoad3D(id, 0, 0, -D, -D, undefined, undefined, dead);
      modelStore.addDistributedLoad3D(id, 0, 0, -Q, -Q, undefined, undefined, live);
      return id;
    });
    for (const n of [nodes[0]!, nodes.at(-1)!]) modelStore.addSupport(n, end === 'fixed3d' ? end : 'custom3d', undefined, end === 'fixed3d' ? {} : { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
    modelStore.addCombination('1.35 D + 1.5 L', [{ caseId: dead, factor: 1.35 }, { caseId: live, factor: 1.5 }]);
    return ids;
  }
  function solve(): void {
    const r = modelStore.solveCombinations3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  }
  const row = (id: number, key: string) => materialCheckState.results.get(id)!.rows.find((r) => r.titleKey === `check.composite.${key}`);
  const bent = (w: number) => 5 * w * L ** 4 / (384 * 2e8 * iy);
  const share = deflectionShares(shape, slab, beamStrength(shape, slab));

  it('unshored: the dead load on the steel, the live load on both, by the closed forms', () => {
    const [id] = beam({ ...slab, construction: 'unshored' });
    patchDesignData({ composite: { beforeHardening: [dead] } });
    solve();
    runMaterialChecks();
    expect(row(id!, 'stageSteel')!.demand).toBeCloseTo(1.35 * D * L ** 2 / 8, 2);
    const W = homogenised(shape, slab, 3);
    expect(row(id!, 'serviceStress')!.demand).toBeCloseTo((D * L ** 2 / 8 / (2 * iy / h) + Q * L ** 2 / 8 * W.bottom / W.I) / 1e3, 1);
    const live3 = 0.6 * share.long + 0.4 * share.short;
    expect(deflectionChecks().rows.get(id!)!.check.deltaTotal / (bent(D) + bent(Q) * live3)).toBeCloseTo(1, 3);
    expect(deflectionCheckRows().get(id!)).toMatchObject({ code: 'nbr-8800', clause: 'Tabela B.1' });
  });

  it('reads the same rows with the member drawn backwards or turned half a turn about its axis', () => {
    const rows = (change: (id: number) => void) => {
      const [id] = beam({ ...slab, construction: 'unshored' });
      patchDesignData({ composite: { beforeHardening: [dead] } });
      change(id!);
      solve(); runMaterialChecks();
      return row(id!, 'serviceStress')?.demand;
    };
    const straight = rows(() => {});
    expect(rows((id) => { const e = modelStore.elements.get(id)!; modelStore.updateElement(id, { nodeI: e.nodeJ, nodeJ: e.nodeI } as never); })).toBeCloseTo(straight!, 3);
    expect(rows((id) => modelStore.updateElement(id, { rollAngle: 180 } as never))).toBeCloseTo(straight!, 3);
  });

  it('shored: every action on the composite section, one member or cut in four', () => {
    for (const parts of [1, 4]) {
      const ids = beam({ ...slab, construction: 'shored' }, parts);
      patchDesignData({ composite: { beforeHardening: [dead] } });
      solve();
      const expected = bent(D) * share.long + bent(Q) * (0.6 * share.long + 0.4 * share.short);
      for (const id of ids) expect(deflectionChecks().rows.get(id)!.check.deltaTotal / expected).toBeCloseTo(1, 2);
    }
  });

  it('keeps the stiffness of the steel when the construction is not stated, no case is marked or the ends hog', () => {
    const steel = bent(D) + bent(Q);
    let [id] = beam(slab); solve();
    expect(deflectionChecks().rows.get(id!)!.check.deltaTotal / steel).toBeCloseTo(1, 3);
    [id] = beam({ ...slab, construction: 'unshored' }); solve();
    expect(deflectionChecks().rows.get(id!)!.check.deltaTotal / steel).toBeCloseTo(1, 3);
    runMaterialChecks();
    expect(row(id!, 'stageSteel')!.status).toBe('notVerified');
    [id] = beam({ ...slab, construction: 'shored' }, 1, 'fixed3d'); solve();
    expect(deflectionChecks().rows.get(id!)!.check.deltaTotal / (steel / 5)).toBeCloseTo(1, 2);
  });

  it('the marked cases are saved with the project, and a removed case is no longer one', () => {
    beam({ ...slab, construction: 'unshored' });
    patchDesignData({ composite: { beforeHardening: [dead, live] } });
    deserializeProject(serializeProject());
    expect([...castingCases()]).toEqual([dead, live]);
    modelStore.removeLoadCase(live);
    expect([...castingCases()]).toEqual([dead]);
  });
});
