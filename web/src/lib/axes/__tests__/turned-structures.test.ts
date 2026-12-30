/** A structure turned as one body, with its loads and its supports, answers turned and nothing else. */
import { beforeAll, describe, expect, it } from 'vitest';
import { modelStore } from '../../store';
import { initSolver, solveBuckling3D, solveModal3D } from '../../engine/wasm-solver';
import { computeDiagram3D } from '../../engine/diagrams-3d';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { Rng } from '../../engine/__tests__/helpers/random-models-3d';
import { transformInPlace } from '../../model/edit/transform-in-place';
import type { Affine } from '../../model/edit/affine';
import { anyRotation, difference, loadMembers, on, QUARTER_TURNS, rotation, solved, structure, turnModel, type M, type V } from './helpers/structures';

beforeAll(async () => { await initSolver(); });

/** Families whose supports hold the same thing in every direction. */
const FREE = ['space-frame', 'skew-frame', 'tower', 'cantilever-torsion', 'hinged-frame', 'mixed-frame-truss', 'pitched-nave'];
const ALL = [...FREE, 'grillage', 'space-truss', 'spring-frame'];
const offsets = (r: Rng) => {
  for (const e of [...modelStore.elements.values()]) if (e.type === 'frame' && r.chance(0.2)) {
    const v = () => ({ x: 0, y: r.uni(-0.25, 0.25), z: r.uni(-0.25, 0.25) });
    modelStore.updateElement(e.id, { offset: { frame: r.pick(['global', 'local'] as const), i: v(), j: v() } } as never);
  }
};

function bothWays(Q: M, more?: () => unknown): { before: AnalysisResults3D; after: AnalysisResults3D; extra: [unknown, unknown] } | null {
  const before = solved(), first = typeof before === 'string' ? null : more?.();
  turnModel(Q);
  const after = solved();
  if (typeof before === 'string' || typeof after === 'string') { expect(typeof after).toBe(typeof before); return null; }
  return { before, after, extra: [first, more?.()] };
}

describe('turned as one body', () => {
  for (const family of FREE) {
    it(`${family}: any turn turns displacements and reactions, and no member feels it`, () => {
      let compared = 0;
      for (let seed = 1; seed <= 12; seed++) {
        structure(family, seed, (r) => { loadMembers(r, { thermal: true }); offsets(r); });
        const Q = anyRotation(new Rng(seed * 31 + 5)), both = bothWays(Q);
        if (!both) continue;
        compared++;
        expect(difference(both.before, both.after, { Q }), `seed ${seed}`).toBeLessThan(1e-7);
      }
      expect(compared).toBeGreaterThan(8);
    });
  }

  for (const family of ALL) {
    it(`${family}: the 24 turns of the global axes, with rollers, springs and loads per metre of projection`, () => {
      let compared = 0;
      QUARTER_TURNS.forEach((Q, k) => {
        structure(family, 40 + (k % 6), (r) => loadMembers(r, { projected: true, thermal: true }));
        const both = bothWays(Q);
        if (!both) return;
        compared++;
        expect(difference(both.before, both.after, { Q }), `turn ${k}`).toBeLessThan(1e-7);
      });
      expect(compared).toBeGreaterThan(11);
    });
  }

  it('keeps the diagrams, the work of the loads, the natural frequencies and the buckling factors', () => {
    let modes = 0, factors = 0;
    for (const family of ['space-frame', 'skew-frame', 'tower', 'pitched-nave']) for (let seed = 1; seed <= 4; seed++) {
      structure(family, seed, (r) => loadMembers(r));
      const read = () => {
        const input = modelStore.buildSolverInput3D(false, false)!, density = new Map([...modelStore.materials.values()].map((m) => [m.id, m.rho]));
        const modal = solveModal3D(input, density, 6) as { modes: Array<{ frequency: number }> };
        let buckling: number[] = [];
        try { buckling = (solveBuckling3D(input, 3) as { modes: Array<{ loadFactor: number }> }).modes.map((m) => m.loadFactor); } catch { /* no member in compression */ }
        return { frequencies: modal.modes.map((m) => m.frequency), buckling };
      };
      const Q = anyRotation(new Rng(seed * 17 + family.length)), both = bothWays(Q, read)!;
      const [a, b] = both.extra as [ReturnType<typeof read>, ReturnType<typeof read>];
      expect(b.frequencies).toHaveLength(a.frequencies.length);
      a.frequencies.forEach((f, k) => { modes++; expect(Math.abs(b.frequencies[k]! / f - 1), `${family} ${seed} mode ${k}`).toBeLessThan(1e-6); });
      expect(b.buckling).toHaveLength(a.buckling.length);
      a.buckling.forEach((f, k) => { factors++; expect(Math.abs(b.buckling[k]! / f - 1), `${family} ${seed} factor ${k}`).toBeLessThan(1e-5); });
      const later = new Map(both.after.elementForces.map((f) => [f.elementId, f]));
      for (const f of both.before.elementForces) for (const kind of ['axial', 'shearY', 'shearZ', 'torsion', 'momentY', 'momentZ'] as const) {
        const x = computeDiagram3D(f, kind), y = computeDiagram3D(later.get(f.elementId)!, kind), size = Math.max(1e-3, x.maxAbsValue ?? 0, ...x.points.map((p) => Math.abs(p.value)));
        expect(y.points).toHaveLength(x.points.length);
        x.points.forEach((p, k) => expect(Math.abs(p.value - y.points[k]!.value) / size, `${family} ${seed} ${kind}@${f.elementId}`).toBeLessThan(1e-4));
      }
    }
    expect(modes).toBeGreaterThan(80);
    expect(factors).toBeGreaterThan(30);
  });
});

describe('the Move tools turn and reflect a structure as one body', () => {
  const affine = (Q: M, t: V): Affine => ({ A: Q.flat() as never, t });
  const sectionsTurned = (r: Rng) => { for (const s of [...modelStore.sections.values()]) if (r.chance(0.5)) modelStore.updateSection(s.id, { rotation: r.pick([90, 30, -45]) } as never); };
  const all = () => ({ nodes: [...modelStore.nodes.keys()], elements: [...modelStore.elements.keys()] });
  const reflected = (n: V): M => [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? 1 : 0) - 2 * n[i]! * n[j]!)) as M;

  it.each([
    ['turned about the vertical', (r: Rng) => rotation([0, 0, 1], r.uni(0.1, 6))],
    ['turned about any line', (r: Rng) => anyRotation(r)],
    ['reflected across a vertical plane', (r: Rng) => { const t = r.uni(0, Math.PI); return reflected([Math.cos(t), Math.sin(t), 0]); }],
  ])('%s', (_name, pick) => {
    let compared = 0;
    for (const family of FREE) for (let seed = 1; seed <= 5; seed++) {
      structure(family, seed, (r) => { sectionsTurned(r); loadMembers(r, { thermal: true }); offsets(r); });
      const r = new Rng(seed * 41 + family.length), Q = pick(r), t: V = [r.uni(-9, 9), r.uni(-9, 9), r.uni(-2, 2)], before = solved(), at = new Map([...modelStore.nodes.values()].map((n) => [n.id, [n.x, n.y, n.z ?? 0] as V]));
      if (typeof before === 'string') continue;
      const report = transformInPlace(all(), affine(Q, t)), after = solved();
      expect(report.refused).toBeUndefined();
      if (typeof after === 'string') throw new Error(`${family} ${seed}: ${after}`);
      compared++;
      for (const n of modelStore.nodes.values()) on(Q, at.get(n.id)!).forEach((x, k) => expect([n.x, n.y, n.z ?? 0][k]).toBeCloseTo(x + t[k]!, 9));
      const turned = Q[0][0] * (Q[1][1] * Q[2][2] - Q[1][2] * Q[2][1]) - Q[0][1] * (Q[1][0] * Q[2][2] - Q[1][2] * Q[2][0]) + Q[0][2] * (Q[1][0] * Q[2][1] - Q[1][1] * Q[2][0]) > 0;
      expect(difference(before, after, { Q, sizes: !turned }), `${family} ${seed}`).toBeLessThan(1e-7);
    }
    expect(compared).toBeGreaterThan(25);
  });

  it('keep each flange held where it was: a channel mirrored to stay open to its side exchanges their names, an I does not', () => {
    for (const [shape, told] of [['C', { bottom: [0.5, 1], Ly: 2 }], ['I', { top: [0.5, 1], Ly: 2 }]] as const) {
      structure('pitched-nave', 3);
      const e = [...modelStore.elements.values()].find((x) => x.type === 'frame')!;
      modelStore.updateSection(e.sectionId, { shape } as never);
      modelStore.updateElement(e.id, { bracing: { top: [0.5, 1], Ly: 2 } } as never);
      transformInPlace(all(), affine(reflected([1, 0, 0]), [0, 0, 0]));
      expect(modelStore.elements.get(e.id)!.bracing, shape).toEqual(told);
    }
  });
});
