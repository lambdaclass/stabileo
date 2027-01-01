/**
 * A wall's openings as its sheets read them: the piers left between them at each cut, the lintel
 * above each one, and the bars each needs round it.
 *
 * Positions run along the wall from its start (`u`, m) and up from its storey's base (`z`, m).
 */

import { momentWithinShells } from './wall-design';

/** An opening in a storey of a wall: from `u0` to `u1` along it, from `z0` to `z1` up from its base, m. */
export interface WallOpeningBox { u0: number; u1: number; z0: number; z1: number }

/** The intervals given, those that touch or overlap joined, in order. */
export function joinedIntervals(intervals: ReadonlyArray<readonly [number, number]>, tol = 1e-3): Array<[number, number]> {
  const sorted = intervals.map(([a, b]) => [Math.min(a, b), Math.max(a, b)] as [number, number]).sort((p, q) => p[0] - q[0]);
  const out: Array<[number, number]> = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + tol) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** The openings a storey's data states, measured from the wall's start: a door from the floor, a window from its sill. */
export function openingBoxes(openings: ReadonlyArray<{ offset: number; width: number; sill: number; height: number }> | undefined): WallOpeningBox[] {
  return (openings ?? []).map((o) => ({ u0: o.offset, u1: o.offset + o.width, z0: o.sill, z1: o.sill + o.height }))
    .filter((o) => o.u1 > o.u0 && o.z1 > o.z0).sort((p, q) => p.u0 - q.u0);
}

/**
 * The heights a storey is cut at to read its piers: its base, and the sill of each window, where
 * the openings narrow the wall into piers of their own. Relative to the base, m.
 */
export function pierCuts(boxes: readonly WallOpeningBox[], height: number): number[] {
  const sills = boxes.map((o) => o.z0).filter((z) => z > 1e-3 && z < height - 1e-3);
  return [0, ...[...new Set(sills.map((z) => Math.round(z * 1000) / 1000))].sort((a, b) => a - b)];
}

/** How tall the piers a cut at `z` gives stand: to the lowest head of the openings beside them, m. */
export function pierHeight(boxes: readonly WallOpeningBox[], z: number, height: number, stretch?: readonly [number, number]): number {
  const beside = (o: WallOpeningBox) => !stretch || Math.abs(o.u1 - stretch[0]) < 1e-2 || Math.abs(o.u0 - stretch[1]) < 1e-2;
  const across = boxes.filter((o) => o.z0 <= z + 1e-3 && o.z1 > z + 1e-3 && beside(o));
  return across.length ? Math.min(...across.map((o) => o.z1)) - z : height - z;
}

/** The lintel over an opening: its clear span and its depth to the storey's top, or to the next opening above it, m; null with no depth left. */
export function lintelOf(box: WallOpeningBox, boxes: readonly WallOpeningBox[], height: number): { span: number; depth: number; z0: number; z1: number } | null {
  const above = boxes.filter((o) => o !== box && o.z0 >= box.z1 - 1e-3 && o.u0 < box.u1 - 1e-3 && o.u1 > box.u0 + 1e-3).map((o) => o.z0);
  const top = Math.min(height, ...above);
  const depth = top - box.z1;
  return depth > 0.05 ? { span: box.u1 - box.u0, depth, z0: box.z1, z1: top } : null;
}

/** Resultants along a vertical cut through a lintel: shear, moment about the lintel's mid-depth and axial force (+ compression); kN, kN·m. A strip read `ds` along the wall past the cut carries its shear's moment back to it. */
export function lintelCut(strips: ReadonlyArray<{ z: number; height: number; thickness: number; sigma: number; tau: number; ds?: number }>, zc: number): { v: number; m: number; n: number } {
  let v = 0, m = 0, n = 0;
  for (const s of strips) {
    const f = -s.sigma * s.thickness * s.height;
    n += f;
    const q = s.tau * s.thickness * s.height;
    m += f * (s.z - zc) + q * (s.ds ?? 0);
    v += q;
  }
  return { v, m: m + momentWithinShells(strips.map((s) => ({ u: s.z, width: s.height, thickness: s.thickness, sigma: s.sigma }))), n };
}
