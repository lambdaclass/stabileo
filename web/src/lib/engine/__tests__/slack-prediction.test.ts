import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { predictSlack, worthPredicting } from '../slack-prediction';
import { oneWayPairs } from '../one-way-members';
import { solveNonlinear3D } from '../member-behaviour';
import { buildSolverInput3D, type ModelData } from '../solver-service';
import { initSolver, solve3D } from '../wasm-solver';
import type { SolverInput3D } from '../types-3d';
import { modelStore, uiStore } from '../../store';

const of = (...x: number[]) => Float64Array.from(x);
const bits = (v: unknown) => JSON.stringify(v, (key, x) => (key === 'timings' ? undefined : x instanceof Map ? [...x] : x));
const model = (): ModelData => ({ nodes: modelStore.nodes, elements: modelStore.elements, supports: modelStore.supports, loads: modelStore.loads, materials: modelStore.materials, sections: modelStore.sections, constraints: modelStore.model.constraints } as ModelData);

function seeded(seed: number) {
  let h = seed >>> 0;
  return () => { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return h / 2 ** 32; };
}

/** A pinned frame of several bays, storeys and frames, braced by crossed one-way diagonals in both directions. */
function braced(seed: number, constrained: boolean) {
  const r = seeded(seed), bays = 1 + Math.floor(r() * 3), storeys = 1 + Math.floor(r() * 2);
  modelStore.clear();
  const at = [0, 5].map((y) => Array.from({ length: bays + 1 }, (_, i) => Array.from({ length: storeys + 1 }, (_, k) => modelStore.addNode(i * 4, y, k * 3))));
  const behaviour = () => ({ behaviour: r() < 0.8 ? 'tensionOnly' : 'compressionOnly' } as const);
  const cross = (a: number, b: number, c: number, d: number) => { for (const [i, j] of [[a, d], [c, b]]) modelStore.updateElement(modelStore.addElement(i!, j!, 'truss'), behaviour()); };
  for (const [y, frame] of at.entries()) for (let i = 0; i <= bays; i++) for (let k = 0; k <= storeys; k++) {
    if (k === 0) { modelStore.addSupport(frame[i]![0]!, 'fixed3d'); continue; }
    modelStore.addElement(frame[i]![k - 1]!, frame[i]![k]!, 'frame');
    if (i > 0) { modelStore.addElement(frame[i - 1]![k]!, frame[i]![k]!, 'frame'); if (r() < 0.7) cross(frame[i - 1]![k - 1]!, frame[i - 1]![k]!, frame[i]![k - 1]!, frame[i]![k]!); }
    if (y === 1) { modelStore.addElement(at[0]![i]![k]!, frame[i]![k]!, 'frame'); if (r() < 0.6) cross(at[0]![i]![k - 1]!, at[0]![i]![k]!, frame[i]![k - 1]!, frame[i]![k]!); }
    const push = () => (r() - 0.5) * 60;
    modelStore.addNodalLoad3D(frame[i]![k]!, push(), push(), push(), 0, 0, 0, 1);
  }
  if (constrained) modelStore.model.constraints = [{ type: 'rigidLink', masterNode: at[0]![0]![storeys]!, slaveNode: at[1]![bays]![storeys]! }] as never;
}

describe('the slack set foreseen from the unit answers', () => {
  it('follows the loop on a structure worked by hand: two springs side by side, one of them one-way', () => {
    const answers = { ids: [7], pairs: [{ force: of(0.75), stretch: of(0.25) }] };
    const pushed = { force: of(-30), stretch: of(-10), forceTolerance: 1e-6, stretchTolerance: 1e-6 };
    expect(predictSlack(['tension'], answers, pushed, 30)).toEqual({ out: new Set([7]), passes: 2 });
    expect(predictSlack(['compression'], answers, pushed, 30)).toEqual({ out: new Set(), passes: 1 });
    expect(predictSlack(['tension'], answers, { ...pushed, force: of(30), stretch: of(10) }, 30)).toEqual({ out: new Set(), passes: 1 });
  });

  it('says nothing of a structure that does not stand without the member, of a cycle, or past the passes allowed', () => {
    const first = { force: of(-1), stretch: of(-1), forceTolerance: 0, stretchTolerance: 0 };
    expect(predictSlack(['tension'], { ids: [1], pairs: [{ force: of(1), stretch: of(1) }] }, first, 30)).toBeNull();
    expect(predictSlack(['tension'], { ids: [1], pairs: [{ force: of(0.5), stretch: of(-9) }] }, first, 30)).toBeNull();
    expect(predictSlack(['tension'], { ids: [1], pairs: [{ force: of(0.5), stretch: of(0.1) }] }, first, 1)).toBeNull();
  });

  it('is asked for only where the load sets repay a unit solve per member', () => {
    expect([[94, 60], [94, 10], [94, 9], [0, 60], [601, 5000]].map(([m, n]) => worthPredicting(m!, n!))).toEqual([true, true, false, false, false]);
  });
});

describe('a combination solved from the foreseen set', () => {
  beforeAll(initSolver);
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => modelStore.clear());

  it.each([false, true])('gives the bits, the slack members and the passes of solving every pass, on seeded braced frames (rigid link: %s)', (constrained) => {
    let saved = 0, foreseen = 0;
    for (let seed = 1; seed <= 24; seed++) {
      braced(seed * 7919, constrained);
      const input = buildSolverInput3D(model(), false, false)!;
      const pairs = oneWayPairs(model(), input);
      if (!pairs) continue;
      const answers = pairs.read(pairs.steps.map((s) => solve3D(s.input as SolverInput3D)))!;
      const count = (a?: typeof answers) => { let n = 0; const r = solveNonlinear3D(model(), input, (i) => { n++; return solve3D(i); }, a); return { r, n }; };
      const alone = count(), quick = count(answers);
      expect(bits(quick.r), `seed ${seed}`).toBe(bits(alone.r));
      expect(quick.n, `seed ${seed}`).toBeLessThanOrEqual(alone.n + 2);
      saved += alone.n - quick.n;
      if (alone.r.report.iterations > 2) foreseen++;
    }
    expect(foreseen).toBeGreaterThan(5);
    expect(saved).toBeGreaterThan(5);
  });

  it('solves pass by pass when the answers are of another structure, and gives the same', () => {
    braced(7919 * 3, false);
    const input = buildSolverInput3D(model(), false, false)!, pairs = oneWayPairs(model(), input)!;
    const wrong = { ids: pairs.ids, pairs: pairs.ids.map((_, k) => ({ force: Float64Array.from(pairs.ids, (_, i) => (i === k ? 0.2 : ((i * 13 + k * 7) % 5) / 6)), stretch: Float64Array.from(pairs.ids, () => 0.01) })) };
    expect(bits(solveNonlinear3D(model(), input, solve3D, wrong))).toBe(bits(solveNonlinear3D(model(), input)));
  });

  it('is not asked of a model with a cable, a spring curve or a support that lifts', () => {
    braced(7919, false);
    const ask = () => oneWayPairs(model(), buildSolverInput3D(model(), false, false)!);
    expect(ask()).not.toBeNull();
    const [support] = [...modelStore.supports.keys()];
    modelStore.updateSupport(support!, { uplift: true });
    expect(ask()).toBeNull();
    modelStore.updateSupport(support!, { uplift: false });
    modelStore.updateElement([...modelStore.elements.values()].find((e) => (e as { behaviour?: string }).behaviour)!.id, { behaviour: 'cable' });
    expect(ask()).toBeNull();
  });
});
