import { FrameBuilder } from './frame-builder';
import { translation } from '../../model/edit/affine';
import { roofLiveLoad } from '../../codes/cirsoc101/roof-live';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];

export interface LatticeSurface {
  /** Grid divisions; `at(i, j)` places node (i, j), 0 ≤ i ≤ nu, 0 ≤ j ≤ nv. */
  nu: number;
  nv: number;
  at: (i: number, j: number) => P;
  /** Nodes held, pinned. */
  held: (i: number, j: number) => boolean;
  /** Close the grid around in u (a ring), so node nu is node 0. */
  closed?: boolean;
  /** Extra members, such as edge arches or ties, given as node pairs. */
  extra?: Array<{ a: [number, number]; b: [number, number]; role: 'post' | 'bracing'; pinned: boolean }>;
  /** One diagonal per cell, alternating or all the same way (triangles), or both, crossed. */
  diagonals?: 'alternate' | 'same' | 'crossed' | 'none';
  /** False to leave out the members along v (a dome's meridians), as a lamella grid does. */
  meridians?: boolean;
  /** Fixed columns from the ground up to grid nodes, given by their indices. */
  columns?: Array<[number, number]>;
  /** False for an open lattice that is not itself a roof: no roof loads on its cells. */
  surfaceLoads?: boolean;
  /** A roof carried on the nodes of grid line `j`, its plan `area` shared among them. */
  ringLoad?: { j: number; area: number; dead: number };
  dead: number;
  profiles: { chord: string; purlin: string; bracing: string; post?: string; column?: string };
}

/**
 * A single-layer lattice shell: rigid members along both grid directions and a pin-ended diagonal
 * in each cell, alternating, pinned where `held` says. Roof dead load on the true area of the cells
 * around each node, and the CIRSOC 101-2025 light-roof live load on their plan area, reduced at each
 * node for the local slope. No wind: CIRSOC 102 gives no pressure coefficients for these shapes.
 */
export function latticeSurface(s: LatticeSurface) {
  return (o: RecipeOptions): RecipeModel => {
    const b = new FrameBuilder();
    const D = b.loadCase('D', o.names.dead);
    const Lr = b.loadCase('Lr', o.names.roofLive ?? 'Lr');
    const iu = (i: number) => (s.closed ? i % s.nu : i);
    const at = (i: number, j: number) => s.at(iu(i), j);
    const lastU = s.closed ? s.nu - 1 : s.nu;
    for (let j = 0; j <= s.nv; j++) for (let i = 0; i < s.nu; i++) b.member(at(i, j), at(i + 1, j), 'chord');
    if (s.meridians !== false) for (let i = 0; i <= lastU; i++) for (let j = 0; j < s.nv; j++) b.member(at(i, j), at(i, j + 1), 'purlin');
    for (let i = 0; i < s.nu; i++) for (let j = 0; j < s.nv; j++) {
      const mode = s.diagonals ?? 'alternate';
      if (mode === 'none') continue;
      const flip = mode !== 'alternate' || (i + j) % 2 === 0;
      b.member(at(i + (flip ? 0 : 1), j), at(i + (flip ? 1 : 0), j + 1), 'bracing', true);
      if (mode === 'crossed') b.member(at(i + 1, j), at(i, j + 1), 'bracing', true);
    }
    for (const e of s.extra ?? []) b.member(at(...e.a), at(...e.b), e.role, e.pinned);
    for (const [i, j] of s.columns ?? []) { const top = at(i, j); b.support([top[0], top[1], 0], 'fixed'); b.member([top[0], top[1], 0], top, 'column'); }
    for (let i = 0; i <= lastU; i++) for (let j = 0; j <= s.nv; j++) if (s.held(iu(i), j)) b.support(at(i, j), 'pinned');

    const true_ = new Map<string, number>(), plan = new Map<string, number>(), slope = new Map<string, number>();
    const key = (i: number, j: number) => `${iu(i)},${j}`;
    for (let i = 0; i < s.nu; i++) for (let j = 0; j < s.nv; j++) {
      const [p, q, r, t] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const d1 = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], d2 = [t[0] - q[0], t[1] - q[1], t[2] - q[2]];
      const n = [d1[1]! * d2[2]! - d1[2]! * d2[1]!, d1[2]! * d2[0]! - d1[0]! * d2[2]!, d1[0]! * d2[1]! - d1[1]! * d2[0]!];
      const area = Math.hypot(n[0]!, n[1]!, n[2]!) / 2, flat = Math.abs(n[2]!) / 2;
      for (const [u, v] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const) {
        const k = key(u, v);
        true_.set(k, (true_.get(k) ?? 0) + area / 4);
        plan.set(k, (plan.get(k) ?? 0) + flat / 4);
        slope.set(k, Math.max(slope.get(k) ?? 0, flat > 0 ? Math.sqrt(Math.max(area * area - flat * flat, 0)) / flat : 0));
      }
    }
    const cell = [...true_.values()].reduce((a, c) => Math.max(a, c), 0) * 4;
    if (s.ringLoad) {
      const n = lastU + 1, share = s.ringLoad.area / n;
      const lr = roofLiveLoad({ weight: 'light', atM2: s.ringLoad.area, slopePercent: 0 }).lr;
      for (let i = 0; i <= lastU; i++) { b.nodal(at(i, s.ringLoad.j), D, { z: -s.ringLoad.dead * share }); b.nodal(at(i, s.ringLoad.j), Lr, { z: -lr * share }); }
    }
    if (s.surfaceLoads !== false) for (let i = 0; i <= lastU; i++) for (let j = 0; j <= s.nv; j++) {
      const k = key(i, j), p = at(i, j);
      b.nodal(p, D, { z: -s.dead * (true_.get(k) ?? 0) });
      const lr = roofLiveLoad({ weight: 'light', atM2: cell, slopePercent: 100 * (slope.get(k) ?? 0) }).lr;
      b.nodal(p, Lr, { z: -lr * (plan.get(k) ?? 0) });
    }
    return [{ fragment: b.fragment({ chord: s.profiles.chord, purlin: s.profiles.purlin, bracing: s.profiles.bracing, post: s.profiles.post ?? s.profiles.bracing, ...(s.profiles.column ? { column: s.profiles.column } : {}) }), at: [translation([0, 0, 0])] }];
  };
}
