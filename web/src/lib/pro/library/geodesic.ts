import { FrameBuilder } from './frame-builder';
import { translation } from '../../model/edit/affine';
import { roofLiveLoad } from '../../codes/cirsoc101/roof-live';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];

/**
 * A geodesic dome: an icosahedron, its faces split `frequency` times and every point pushed out to
 * a sphere of `radius`, the half above the equator kept and lifted to stand at `base`. Every member
 * pin-ended, the nodes of the cut edge pinned. Roof dead load on the triangles around each node and
 * the CIRSOC 101-2025 light-roof live load on their plan, reduced for the local slope; no wind,
 * since CIRSOC 102 gives dome coefficients only as curves.
 */
export function geodesicDome(radius: number, frequency: number, base: number, dead: number, profile: string) {
  return (o: RecipeOptions): RecipeModel => {
    const t = (1 + Math.sqrt(5)) / 2;
    const raw: P[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const up = (p: P): P => [p[0], p[2], p[1]];
    const ico = raw.map(up);
    const faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const onSphere = (p: P): P => { const n = Math.hypot(...p); return [(p[0] * radius) / n, (p[1] * radius) / n, (p[2] * radius) / n]; };
    const tris: Array<[P, P, P]> = [];
    for (const [a, b, c] of faces) {
      const [A, B, C] = [ico[a]!, ico[b]!, ico[c]!];
      const at = (i: number, j: number): P => { const k = frequency - i - j; return onSphere([(A[0] * k + B[0] * i + C[0] * j) / frequency, (A[1] * k + B[1] * i + C[1] * j) / frequency, (A[2] * k + B[2] * i + C[2] * j) / frequency]); };
      for (let i = 0; i < frequency; i++) for (let j = 0; i + j < frequency; j++) {
        tris.push([at(i, j), at(i + 1, j), at(i, j + 1)]);
        if (i + j + 1 < frequency) tris.push([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
      }
    }
    const kept = tris.filter((tr) => tr.every((p) => p[2] >= -1e-6));
    const lift = (p: P): P => [p[0], p[1], p[2] + base];
    const key = (p: P) => p.map((v) => v.toFixed(4)).join(',');
    const b = new FrameBuilder();
    const D = b.loadCase('D', o.names.dead);
    const Lr = b.loadCase('Lr', o.names.roofLive ?? 'Lr');
    const edges = new Map<string, { p: P; q: P; n: number }>();
    const area = new Map<string, { p: P; real: number; plan: number; slope: number }>();
    for (const tr of kept) {
      const [p, q, r] = tr.map(lift) as [P, P, P];
      for (const [u, v] of [[p, q], [q, r], [r, p]] as const) {
        const k = [key(u), key(v)].sort().join('|');
        const e = edges.get(k);
        if (e) e.n++; else edges.set(k, { p: u, q: v, n: 1 });
      }
      const d1 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], d2 = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const n = [d1[1]! * d2[2]! - d1[2]! * d2[1]!, d1[2]! * d2[0]! - d1[0]! * d2[2]!, d1[0]! * d2[1]! - d1[1]! * d2[0]!];
      const real = Math.hypot(n[0]!, n[1]!, n[2]!) / 2, plan = Math.abs(n[2]!) / 2;
      for (const v of [p, q, r]) {
        const s = area.get(key(v)) ?? { p: v, real: 0, plan: 0, slope: 0 };
        s.real += real / 3; s.plan += plan / 3; s.slope = Math.max(s.slope, plan > 0 ? Math.sqrt(Math.max(real * real - plan * plan, 0)) / plan : 0);
        area.set(key(v), s);
      }
    }
    for (const e of edges.values()) b.member(e.p, e.q, 'chord', true);
    for (const e of edges.values()) if (e.n === 1) for (const v of [e.p, e.q]) if (Math.abs(v[2] - base) < radius * 0.2) b.support(v, 'pinned');
    const cell = Math.max(...[...area.values()].map((s) => s.real)) * 3;
    for (const s of area.values()) {
      b.nodal(s.p, D, { z: -dead * s.real });
      b.nodal(s.p, Lr, { z: -roofLiveLoad({ weight: 'light', atM2: cell, slopePercent: 100 * s.slope }).lr * s.plan });
    }
    return [{ fragment: b.fragment({ chord: profile }), at: [translation([0, 0, 0])] }];
  };
}
