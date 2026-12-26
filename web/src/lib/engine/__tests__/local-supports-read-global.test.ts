import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { localSupportsReadGlobal } from '../local-supports';
import { checkModel } from '../model-diagnostics';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../wasm-solver';
import { runGlobalSolve, runLiveCalc } from '../live-calc';
import { solveForDesign } from '../../store/design-resize';
import { deserializeProject, serializeProject } from '../../store/file';
import { tp } from '../../i18n';
import type { Support } from '../../store/model.svelte';

type Flags = Partial<Record<'tx' | 'ty' | 'tz' | 'rx' | 'ry' | 'rz', boolean>>;
const r = (held: Flags) => ({ tx: false, ty: false, tz: false, rx: false, ry: false, rz: false, ...held });

/** One member from the origin to (x, y, z) and a local support at its far end. */
function structure(to: [number, number, number], held: Flags, rollAngle = 0) {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: to[0], y: to[1], z: to[2] }]]);
  const elements = new Map([[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, rollAngle }]]);
  const supports = new Map([[1, { id: 1, nodeId: 2, type: 'custom3d', dofRestraints: r(held), dofFrame: 'local', dofLocalElementId: 1 } as Support]]);
  return { nodes, elements, supports, sections: new Map() } as never;
}
const refused = (to: [number, number, number], held: Flags, roll = 0) => localSupportsReadGlobal(structure(to, held, roll)).length > 0;
const S = Math.SQRT1_2;

describe('which local supports the solve would read as another support (#2949)', () => {
  it('refuses a held direction whose local axis is not the global axis of the same name', () => {
    expect(refused([S, 0, S], { tx: true })).toBe(true);          // 45° in XZ: local x is not X
    expect(refused([S, S, 0], { tx: true })).toBe(true);          // +45° in XY
    expect(refused([S, -S, 0], { tx: true })).toBe(true);         // −45° in XY
    expect(refused([0, 0, 1], { tx: true })).toBe(true);          // a column: local x is Z
    expect(refused([S, 0, S], { rx: true })).toBe(true);          // a rotation alone
    expect(refused([S, 0, S], { tx: true, ry: true })).toBe(true); // translation and rotation together
  });

  it('passes what any frame reads alike: three translations held and three rotations free, rotations alone, all or nothing', () => {
    for (const to of [[S, 0, S], [S, S, 0], [S, -S, 0], [0, 0, 1]] as Array<[number, number, number]>) {
      expect(refused(to, { tx: true, ty: true, tz: true })).toBe(false);
      expect(refused(to, { rx: true, ry: true, rz: true })).toBe(false);
      expect(refused(to, { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true })).toBe(false);
      expect(refused(to, {})).toBe(false);
    }
  });

  it('passes a member whose local axes are the global ones, and a plane held whole however it is turned in it', () => {
    expect(refused([1, 0, 0], { tx: true })).toBe(false);                 // along X: local x is X
    expect(refused([1, 0, 0], { ty: true, rz: true })).toBe(false);       // its local y is ±Y, its local z is Z
    expect(refused([S, S, 0], { tx: true, ty: true })).toBe(false);       // turned about Z: x and y still span X and Y
    expect(refused([1, 0, 0], { ty: true }, 30)).toBe(true);              // rolled 30°: local y leaves Y
  });

  it('refuses a mixed local support whose member is missing or has no length, since its frame is unknown; all or nothing still passes', () => {
    const missing = { ...(structure([S, 0, S], { tx: true }) as Record<string, unknown>), elements: new Map() };
    expect(localSupportsReadGlobal(missing as never)).toEqual([2]);
    const pinnedMissing = { ...(structure([S, 0, S], { tx: true, ty: true, tz: true }) as Record<string, unknown>), elements: new Map() };
    expect(localSupportsReadGlobal(pinnedMissing as never)).toEqual([]);
    expect(refused([0, 0, 0], { tx: true })).toBe(true);
    const noRef = structure([1, 0, 0], { tx: true }) as { supports: Map<number, Support> };
    const s = noRef.supports.get(1)!;
    noRef.supports.set(1, { ...s, dofLocalElementId: undefined } as Support);
    expect(localSupportsReadGlobal(noRef as never)).toEqual([2]);
  });

  it('names it in the model checks as an error', () => {
    const m = { ...(structure([S, 0, S], { tx: true }) as object), loads: [], loadCases: [], combinations: [], materials: new Map(), plates: new Map(), quads: new Map(), constraints: [], connectors: new Map() };
    expect(checkModel(m as never).find((d) => d.code === 'MODEL_LOCAL_SUPPORT_UNSUPPORTED')).toMatchObject({ severity: 'error', nodeIds: [2] });
  });
});

describe('a model with such a support is not solved by any path, and nothing earlier stays shown as its results', () => {
  beforeAll(async () => { await initSolver(); });
  let tip = 0;
  beforeEach(() => {
    modelStore.clear();
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(1, 0, 1);
    modelStore.addElement(a, b);
    modelStore.addSupport(a, 'fixed3d');
    tip = b;
    modelStore.addNodalLoad3D(b, 0, 0, -10, 0, 0, 0);
  });
  const makeLocal = () => {
    const el = [...modelStore.elements.keys()][0]!;
    modelStore.addSupportEntry({ nodeId: tip, type: 'custom3d', dofRestraints: r({ tx: true }), dofFrame: 'local', dofLocalElementId: el } as never);
  };
  const message = () => tp('svc.localSupportRefused', { nodes: String(tip) });

  for (const mode of ['pro', '3d'] as const) {
    it(`${mode}: the solve refuses with what to do, earlier results are cleared and the model is kept`, async () => {
      uiStore.analysisMode = mode;
      expect((await runGlobalSolve()).ok).toBe(true);
      expect(resultsStore.results3D).not.toBeNull();
      makeLocal();
      const out = await runGlobalSolve();
      expect(out.ok).toBe(false);
      expect(out.ok ? '' : out.error).toContain(message());
      expect(resultsStore.results3D).toBeNull();
      expect(resultsStore.perCombo3D.size).toBe(0);
      expect([...modelStore.supports.values()].find((s) => s.nodeId === tip)).toMatchObject({ dofFrame: 'local' });
      expect(modelStore.nodes.size).toBe(2);
    }, 60_000);
  }

  it('the live calc refuses it and says why', async () => {
    uiStore.analysisMode = 'pro';
    makeLocal();
    await runLiveCalc('pro', uiStore.axisConvention3D);
    expect(resultsStore.results3D).toBeNull();
    expect(uiStore.liveCalcError ?? '').toContain(message());
  }, 60_000);

  it('the design\'s solve refuses it', () => {
    uiStore.analysisMode = 'pro';
    makeLocal();
    expect(solveForDesign()).toBe(false);
    expect(resultsStore.results3D).toBeNull();
  });

  it('a saved file with it opens whole, and is refused when solved', async () => {
    uiStore.analysisMode = 'pro';
    makeLocal();
    const ded = serializeProject();
    modelStore.clear();
    expect(deserializeProject(ded)).toBe(true);
    expect([...modelStore.supports.values()].some((s) => s.dofFrame === 'local')).toBe(true);
    expect((await runGlobalSolve()).ok).toBe(false);
  }, 60_000);
});
