import { add, cross, sub, triangulate, unit, type Vec3 } from '../solids';
import { along, k3, solidOf, sweptRings, wallsOfBar, type FabBar, type Plate } from './fab';
import type { SteelJoint, SteelModel, Weld } from './types';

/** Triangles of many pieces in one piece, each corner with its normal and its colour, and which of them are whose. */
export interface SteelMesh { position: Float32Array; normal: Float32Array; colour: Uint8Array; edges: Float32Array; owners: Array<{ id: string; from: number; /** Painted always the same. */ own?: true }> }
/** What is only worth drawing from near: fillets, and bolts with their heads and nuts, by the cube of space they are in. */
export interface SteelCell { at: Vec3; welds: Float32Array; weldNormals: Float32Array; hex: Float32Array; shank: Float32Array; owners: string[] }
export type Rgb = [number, number, number];
export interface SteelLook { bar: (b: FabBar) => Rgb | null; joint: (j: SteelJoint) => Rgb | null }

const GROUT: Rgb = [128, 125, 118];

class Soup {
  p: number[] = []; n: number[] = []; c: number[] = []; e: number[] = []; owners: SteelMesh['owners'] = [];
  own(id: string, own?: true): void { this.owners.push({ id, from: this.p.length / 9, ...(own ? { own } : {}) }); }
  tri(a: Vec3, b: Vec3, d: Vec3, n: Vec3, c: Rgb): void { this.p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) { this.n.push(...n); this.c.push(...c); } }
  line(a: Vec3, b: Vec3): void { this.e.push(...a, ...b); }
}
const isConvex = (r: Plate['outline']): boolean => { let s = 0; return r.every((a, i) => { const b = r[(i + 1) % r.length]!, c = r[(i + 2) % r.length]!, k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(k) < 1e-12) return true; if (!s) { s = Math.sign(k); return true; } return Math.sign(k) === s; }); };

function plateInto(s: Soup, p: Plate, c: Rgb): void {
  const r = p.outline;
  if (r.length < 3) return;
  const turns = r.reduce((t, a, i) => { const b = r[(i + 1) % r.length]!; return t + a[0] * b[1] - b[0] * a[1]; }, 0) > 0, ring = turns ? r : [...r].reverse();
  const at = ([a, b]: readonly [number, number], h: number): Vec3 => along(p.o, [p.u, a], [p.v, b], [p.n, h]), low = ring.map((q) => at(q, -p.t / 2)), top = ring.map((q) => at(q, p.t / 2)), down = k3(p.n, -1);
  const faces = isConvex(ring) ? ring.slice(2).map((_, i) => [0, i + 1, i + 2]) : triangulate(solidOf({ ...p, outline: ring })).triangles;
  for (const [i, j, k] of faces as Array<[number, number, number]>) { s.tri(top[i]!, top[j]!, top[k]!, p.n, c); s.tri(low[i]!, low[k]!, low[j]!, down, c); }
  ring.forEach((a, i) => {
    const j = (i + 1) % ring.length, b = ring[j]!, d = unit([b[0] - a[0], b[1] - a[1], 0]), n = add(k3(p.u, d[1]), k3(p.v, -d[0]));
    s.tri(low[i]!, low[j]!, top[j]!, n, c); s.tri(low[i]!, top[j]!, top[i]!, n, c);
    s.line(top[i]!, top[j]!); s.line(low[i]!, low[j]!); s.line(low[i]!, top[i]!);
  });
}
function sweptInto(s: Soup, b: FabBar, c: Rgb): void {
  const rings = sweptRings(b);
  let k = 0;
  for (const r of b.profile.rings) {
    const sets = [r.outer, ...r.holes].map(() => rings[k++]!), caps = triangulate({ base: sets[0]!.near, holes: sets.slice(1).map((q) => q.near), extrude: b.x }).triangles, near = sets.flatMap((q) => q.near), far = sets.flatMap((q) => q.far);
    for (const [i, j, l] of caps as Array<[number, number, number]>) { s.tri(near[i]!, near[l]!, near[j]!, k3(b.x, -1), c); s.tri(far[i]!, far[j]!, far[l]!, b.x, c); }
    sets.forEach(({ near: a, far: z }, h) => a.forEach((_, i) => {
      const j = (i + 1) % a.length, side = k3(unit(cross(sub(a[j]!, a[i]!), b.x)), h ? -1 : 1);
      s.tri(a[i]!, a[j]!, z[j]!, side, c); s.tri(a[i]!, z[j]!, z[i]!, side, c);
      s.line(a[i]!, a[j]!); s.line(z[i]!, z[j]!);
    }));
  }
}

export function steelMesh(m: SteelModel, look: SteelLook): SteelMesh {
  const s = new Soup();
  for (const b of m.bars.values()) { const c = look.bar(b); if (!c) continue; s.own(b.id); const walls = wallsOfBar(b); if (walls.length) for (const w of walls) plateInto(s, w, c); else sweptInto(s, b, c); }
  for (const j of m.joints) { const c = look.joint(j); if (!c || !j.parts.length) continue; const grout = j.parts.filter((p) => p.kind === 'grout'); s.own(j.id); for (const p of j.parts) if (p.kind !== 'grout') plateInto(s, p, c); if (grout.length) { s.own(j.id, true); for (const p of grout) plateInto(s, p, GROUT); } }
  return { position: new Float32Array(s.p), normal: new Float32Array(s.n), colour: new Uint8Array(s.c), edges: new Float32Array(s.e), owners: s.owners };
}
/** Whose a triangle is. */
export function ownerOf(m: Pick<SteelMesh, 'owners'>, triangle: number): string | null { let lo = 0, hi = m.owners.length - 1; if (hi < 0) return null; while (lo < hi) { const k = (lo + hi + 1) >> 1; if (m.owners[k]!.from <= triangle) lo = k; else hi = k - 1; } return m.owners[lo]!.id; }

function weldInto(p: number[], n: number[], w: Weld): void {
  const a = [w.a, along(w.a, [w.p, w.leg]), along(w.a, [w.q, w.leg])], d = sub(w.b, w.a), b = a.map((q) => add(q, d)), face = unit(add(w.p, w.q)), x = unit(d), t = (i: Vec3, j: Vec3, k: Vec3, m: Vec3) => { p.push(...i, ...j, ...k); n.push(...m, ...m, ...m); };
  t(a[1]!, a[2]!, b[2]!, face); t(a[1]!, b[2]!, b[1]!, face); t(a[0]!, a[1]!, a[2]!, k3(x, -1)); t(b[0]!, b[2]!, b[1]!, x);
}
/** A unit prism or cylinder along z, moved to `at`, `d` wide and `h` high along `n`: the columns of its matrix. */
function matrix(at: Vec3, n: Vec3, d: number, h: number): number[] {
  const x = unit(cross(Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], n)), y = cross(n, x);
  return [x[0] * d, x[1] * d, x[2] * d, 0, y[0] * d, y[1] * d, y[2] * d, 0, n[0] * h, n[1] * h, n[2] * h, 0, at[0], at[1], at[2], 1];
}
/** At least this wide, and no more of them than this, m. */
const CELL = 8, CELLS = 90;
function cellSize(m: SteelModel): number {
  const at = m.joints.map((j) => j.at), size = [0, 1, 2].map((k) => Math.max(CELL, at.reduce((t, p) => Math.max(t, p[k]!), -Infinity) - at.reduce((t, p) => Math.min(t, p[k]!), Infinity)));
  let c = CELL;
  while (size.reduce((t, s) => t * Math.ceil(s / c + 0.5), 1) > CELLS) c *= 1.15;
  return c;
}
export function steelCells(m: SteelModel, shown: (j: SteelJoint) => boolean): SteelCell[] {
  const wide = cellSize(m), cells = new Map<string, { sum: Vec3; count: number; w: number[]; wn: number[]; hex: number[]; shank: number[]; owners: string[] }>();
  for (const j of m.joints) {
    if (!shown(j) || !(j.bolts.length || j.welds.length)) continue;
    const key = j.at.map((v) => Math.floor(v / wide)).join(','), c = cells.get(key) ?? { sum: [0, 0, 0] as Vec3, count: 0, w: [], wn: [], hex: [], shank: [], owners: [] };
    cells.set(key, c); c.sum = add(c.sum, j.at); c.count++;
    for (const w of j.welds) weldInto(c.w, c.wn, w);
    for (const b of j.bolts) {
      const { at, n, d, grip, anchor } = b, half = grip / 2, washer = d * 0.16;
      if (anchor) { c.hex.push(...matrix(along(at, [n, half + washer]), n, d * 1.6, d * 0.8)); c.shank.push(...matrix(along(at, [n, half + d * 1.8 - (anchor + grip + d * 1.8)]), n, d, anchor + grip + d * 1.8)); c.owners.push(j.id); continue; }
      c.hex.push(...matrix(along(at, [n, half]), n, d * 1.65, d * 0.65), ...matrix(along(at, [n, -half - d * 0.8]), n, d * 1.65, d * 0.8));
      c.shank.push(...matrix(along(at, [n, -half - d * 1.25]), n, d, grip + d * 1.25)); c.owners.push(j.id);
    }
  }
  return [...cells.values()].map((c) => ({ at: k3(c.sum, 1 / c.count), welds: new Float32Array(c.w), weldNormals: new Float32Array(c.wn), hex: new Float32Array(c.hex), shank: new Float32Array(c.shank), owners: c.owners }));
}
