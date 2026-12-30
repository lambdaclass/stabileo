/** A member the app can solve is solved, whichever way it points: rounding alone never refuses it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { modelStore } from '../../store';
import { initSolver } from '../wasm-solver';
import { computeDiagram3D } from '../diagrams-3d';
import { generatedMemberBounds } from '../member-span-loads';
import { agreesAtScale, LoadVector } from '../accounting-math';
import type { AnalysisResults3D } from '../types-3d';
import { addPalette, frame, resetModel3D, Rng } from './helpers/random-models-3d';
import { norm, place, pullsOn, unbalanced, type V } from '../../axes/__tests__/helpers/structures';

beforeAll(async () => { await initSolver(); });

const cent = (v: number) => Math.round(v * 100) / 100;

/** A sloping member held at one end or both, with coordinates to the centimetre. */
function member(r: Rng, held: 'one' | 'both', dress: (id: number, L: number) => void): number {
  resetModel3D();
  let id = 0;
  modelStore.bulkMutate(() => {
    const P = addPalette(), a = [cent(r.uni(0, 9)), cent(r.uni(0, 9)), 3], d = [cent(r.uni(1, 5)), cent(r.uni(-5, 5)), cent(r.uni(-3, 3))];
    const i = modelStore.addNode(a[0]!, a[1]!, a[2]!), j = modelStore.addNode(a[0]! + d[0]!, a[1]! + d[1]!, a[2]! + d[2]!);
    id = frame(i, j, P.ipn);
    modelStore.addSupport(i, 'fixed3d');
    if (held === 'both') modelStore.addSupport(j, 'fixed3d');
    dress(id, Math.hypot(...d));
  });
  return id;
}

function answer(what: string): AnalysisResults3D {
  const r = modelStore.solve3D(false);
  if (!r || typeof r === 'string') throw new Error(`${what}: ${r}`);
  const held = r.reactions.map((x) => ({ at: place(x.nodeId), f: [x.fx, x.fy, x.fz] as V, m: [x.mx, x.my, x.mz] as V }));
  const loads = [...modelStore.elements.values()].flatMap((e) => pullsOn(e)), largest = Math.max(...held.map((p) => norm(p.f)));
  const ballast = [1, -1].map((s) => ({ at: held[0]!.at, f: [s * largest * 1e-3, 0, 0] as V, m: [0, 0, 0] as V }));
  expect(unbalanced([...held, ...loads, ...ballast], held[0]!.at), what).toBeLessThan(1e-9);
  return r;
}

const moment = (id: number) => modelStore.addPointLoadOnElement3D(id, 0.5, 0, 0, 1, { mz: 5, frame: 'global' });

describe('a member the app can solve is solved', () => {
  it.each([0, 30, 90, 180, 270])('turned %i° about its axis, with a load across it and a couple on it', (roll) => {
    for (let k = 1; k <= 150; k++) {
      const id = member(new Rng(k * 7 + 3), 'both', (e) => { modelStore.updateElement(e, { rollAngle: roll }); modelStore.addDistributedLoad3D(e, 0, 0, -5, -5); moment(e); });
      const r = answer(`member ${k}`), f = r.elementForces.find((x) => x.elementId === id)!;
      expect(f.vzEnd - f.vzStart, `member ${k}`).toBeCloseTo(-5 * f.length, 8);
    }
  });

  it.each(['local', 'global'] as const)('set off its nodes in %s axes, with a couple on it', (axes) => {
    for (let k = 1; k <= 150; k++) {
      member(new Rng(k * 7 + 3), 'both', (e) => { moment(e); modelStore.updateElement(e, { offset: { frame: axes, i: { x: 0, y: 0.1, z: -0.2 }, j: { x: 0, y: 0, z: -0.2 } } } as never); });
      const r = answer(`member ${k}`);
      const total = r.reactions.reduce((s, x) => [s[0]! + x.fx, s[1]! + x.fy, s[2]! + x.fz], [0, 0, 0]);
      expect(Math.hypot(...total)).toBeLessThan(1e-8);
    }
  });

  it('and has its largest moment, where a load dies out at the end or the free end is the peak', () => {
    const r = new Rng(77);
    for (let k = 0; k < 600; k++) {
      const q = r.uni(-9, 9), to = r.pick([q, 0, -q]), first = r.chance(0.5), part = r.chance(0.4), at = [r.uni(0, 0.4), r.uni(0.5, 1)];
      const id = member(r, r.chance(0.3) ? 'both' : 'one', (e, L) => {
        modelStore.addDistributedLoad3D(e, first ? q : 0, first ? to : 0, first ? q : to, first ? to : q, part ? at[0]! * L : undefined, part ? at[1]! * L : undefined);
        if (r.chance(0.3)) modelStore.addPointLoadOnElement3D(e, r.uni(0.1, 0.9) * L, r.uni(-5, 5), r.uni(-5, 5), 1, { mz: r.chance(0.5) ? 3 : 0 });
      });
      const f = answer(`member ${k}`).elementForces.find((x) => x.elementId === id)!;
      for (const kind of ['momentY', 'momentZ'] as const) {
        const d = computeDiagram3D(f, kind), seen = Math.max(...d.points.map((p) => Math.abs(p.value)));
        expect(Math.abs(d.maxAbsValue)).toBe(seen);
        expect(seen).toBeGreaterThanOrEqual(Math.max(Math.abs(kind === 'momentY' ? f.myStart : f.mzStart), Math.abs(kind === 'momentY' ? f.myEnd : f.mzEnd)) * (1 - 1e-12));
      }
    }
  });
});

describe('what the checks are for they still catch', () => {
  it('pieces out of order by more than rounding', () => {
    expect(generatedMemberBounds(2, [1, 1], [[0, 0], [1, 0], [1 - 2e-16, 0], [2, 0]])).toEqual([0, 1, 2]);
    expect(() => generatedMemberBounds(2, [1, 1], [[0, 0], [1, 0], [1 - 1e-12, 0], [2, 0]])).toThrow();
    expect(() => generatedMemberBounds(2, [1, 1], [[0, 0], [1, 0], [2 + 1e-12, 0], [2, 0]])).toThrow();
  });
  it('though not a start beside the origin that differs in its last digits only', () => {
    const a = [4.3010965201565075, 4.211665396291528, 0.028996253451854304], b = [4.012134967094226, 5.0380651429161505, 3.7238181873988156], L = Math.hypot(...a.map((x, k) => b[k]! - x));
    expect(generatedMemberBounds(L, [L], [a, [a[0]!, a[1]!, 0.028996253451854043], b])).toEqual([0, L]);
  });
  it('a load that differs from the one entered in the twelfth figure', () => {
    const along = LoadVector.from([0, 0, 5]).componentAlong(2, [0.6, 0.8, 1e-16]);
    expect(along.value).toEqual([3, 4, 5e-16]);
    expect(agreesAtScale(along.value[2], 6e-16, along.magnitude[2])).toBe(true);
    expect(agreesAtScale(along.value[2], 5e-12, along.magnitude[2])).toBe(false);
  });
});
