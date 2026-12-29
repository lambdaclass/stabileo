import type { SolverInput } from '../../../../lib/engine/types';
import type { ArchState } from './state';

/** What a solution of the arch gives: tension and shear of each piece, moment and movement of each joint, and what the ground returns. */
export type ArchForces = { n: number[]; v: number[]; m: number[]; moved: { ux: number; uz: number }[]; horizontal: number; vertical: [number, number]; tie: number };

type Piece = { l: number; c: number; s: number };
type Field = { m: number[]; n: number[]; v: number[] };

/** Solves a small symmetric system by elimination with pivoting. */
function eliminate(a: number[][], b: number[]): number[] {
  const n = b.length, rows = a.map((row, k) => [...row, b[k]]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(rows[i][k]) > Math.abs(rows[p][k])) p = i;
    [rows[k], rows[p]] = [rows[p], rows[k]];
    for (let i = k + 1; i < n; i++) { const f = rows[i][k] / rows[k][k]; for (let j = k; j <= n; j++) rows[i][j] -= f * rows[k][j]; }
  }
  const x = b.map(() => 0);
  for (let k = n - 1; k >= 0; k--) x[k] = (rows[k][n] - rows[k].slice(k + 1, n).reduce((t, v, j) => t + v * x[k + 1 + j], 0)) / rows[k][k];
  return x;
}

/**
 * The arch by the force method, in well under a millisecond: what follows the pointer while a dragged
 * arch changes shape. The primary structure is the same arch on a pin and a roller; its redundants are
 * the thrust and, when fixed, the end moments. The engine solves the same model when the arch rests.
 */
export function forcesOf(s: ArchState, model: SolverInput, down: readonly number[]): ArchForces {
  const nodes = [...model.nodes.values()], last = nodes.length - 1, L = s.span;
  const x = nodes.map(p => p.x), z = nodes.map(p => p.z ?? 0);
  const { a, iz } = model.sections.get(1)!, e = model.materials.get(1)!.e * 1000, tie = model.sections.get(2)!, tieE = model.materials.get(2)!.e * 1000;
  const pieces = x.slice(1).map((_, k): Piece => { const l = Math.hypot(x[k + 1] - x[k], z[k + 1] - z[k]); return { l, c: (x[k + 1] - x[k]) / l, s: (z[k + 1] - z[k]) / l }; });
  /** Moments and forces from the vertical force left of each piece, its horizontal force and the moment on the left end. */
  const field = (up: (k: number) => number, push: (k: number) => number, start = 0): Field => {
    const m = [start], n: number[] = [], v: number[] = [];
    pieces.forEach((p, k) => { const V = up(k), H = push(k); m.push(m[k] + p.l * (V * p.c - H * p.s)); n.push(-(H * p.c + V * p.s)); v.push(V * p.c - H * p.s); });
    return { m, n, v };
  };
  const pinned = (load: readonly number[], along = 0, at = 0): Field => {
    const left = load.reduce((t, p, k) => t + p * (L - x[k]) / L, 0) - along * z[at] / L, passed: number[] = [];
    load.reduce((t, p, k) => (passed[k] = t + p), 0);
    return field(k => left - passed[k], k => (k < at ? -along : 0));
  };
  const work = (f: Field, g: Field) => pieces.reduce((t, p, k) => t
    + p.l / (6 * e * iz) * (2 * f.m[k] * g.m[k] + 2 * f.m[k + 1] * g.m[k + 1] + f.m[k] * g.m[k + 1] + f.m[k + 1] * g.m[k])
    + p.l * f.n[k] * g.n[k] / (e * a), 0);
  const add = (f: Field, parts: readonly Field[], by: readonly number[]): Field => {
    const mix = (key: keyof Field) => f[key].map((v, k) => parts.reduce((t, p, j) => t + by[j] * p[key][k], v));
    return { m: mix('m'), n: mix('n'), v: mix('v') };
  };

  const thrust = field(() => 0, () => 1), crown = last / 2;
  const closed = (f: Field): Field => (s.ends === 'three' ? add(f, [thrust], [f.m[crown] / z[crown]]) : f);
  const free = pinned(down);
  let solved: Field, horizontal: number, turn = 0;
  if (s.ends === 'three') { solved = closed(free); horizontal = free.m[crown] / z[crown]; }
  else {
    const parts = s.ends === 'fixed' ? [thrust, field(() => -1 / L, () => 0, 1), field(() => 1 / L, () => 0)] : [thrust];
    const matrix = parts.map(p => parts.map(q => work(p, q)));
    if (s.ends === 'tied') matrix[0][0] += L / (tieE * tie.a);
    const by = eliminate(matrix, parts.map(p => -work(free, p)));
    solved = add(free, parts, by); horizontal = by[0];
    if (s.ends === 'fixed') turn = (by[2] - by[1]) / L;
  }
  const one = x.map(() => 0);
  const moved = x.map((_, k) => {
    if (k === 0 || (k === last && s.ends !== 'tied')) return { ux: 0, uz: 0 };
    one[k] = 1;
    const uz = k === last ? 0 : -work(solved, closed(pinned(one)));
    one[k] = 0;
    return { ux: work(solved, closed(pinned(one, 1, k))), uz };
  });
  const left = down.reduce((t, p, k) => t + p * (L - x[k]) / L, 0);
  return { ...solved, moved, horizontal, vertical: [left + turn, down.reduce((t, p) => t + p, 0) - left - turn], tie: s.ends === 'tied' ? horizontal : 0 };
}
