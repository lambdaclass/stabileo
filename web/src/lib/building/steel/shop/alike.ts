import type { XY } from '../../../engine/physical/physical-frame';
import { dot, sub, type Vec3 } from '../../solids';
import { fromPlate, standsAt, sweptRings, wallsOfBar, type FabBar, type Plate } from '../fab';

/** A length in half millimetres, off the round figures that drawings are made of, for two pieces that are the same to read the same. */
const half = (v: number): number => Math.round(v * 2000 + 0.137);
/** A short name for a long description. */
export function named(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** A plate laid flat in the smallest box that takes it, the long side across, from the box's corner. */
export interface Flat { w: number; h: number; t: number; outline: XY[]; bores: Array<{ at: XY; d: number }>; /** From the flat to the plate as it stands. */ from: { u: XY; v: XY; o: XY } }
const area2 = (r: readonly XY[]) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
const straightened = (r: readonly XY[]): XY[] => r.filter((b, i) => { const a = r[(i + r.length - 1) % r.length]!, c = r[(i + 1) % r.length]!, u = [b[0] - a[0], b[1] - a[1]] as const, v = [c[0] - b[0], c[1] - b[1]] as const; return Math.hypot(...u) > 1e-5 && Math.abs(u[0] * v[1] - u[1] * v[0]) > 1e-6 * Math.max(1e-3, Math.hypot(...u) * Math.hypot(...v)); });
const firstOf = (r: readonly string[]): number => r.reduce((m, s, i) => (s < r[m]! ? i : m), 0);

/** The same plate reads the same lying either way up and whichever way round: one key for all of them, and how it lies then. */
export function flatPlate(p: Pick<Plate, 'outline' | 'bores' | 't'>): { key: string; flat: Flat } {
  const ring = straightened(p.outline), lie = (u: XY, v: XY) => {
    const put = (q: XY): XY => [q[0] * u[0] + q[1] * u[1], q[0] * v[0] + q[1] * v[1]], r = ring.map(put), x0 = Math.min(...r.map((q) => q[0])), y0 = Math.min(...r.map((q) => q[1])), w = Math.max(...r.map((q) => q[0])) - x0, h = Math.max(...r.map((q) => q[1])) - y0;
    const at = (q: XY): XY => [q[0] - x0, q[1] - y0], turned = area2(r) < 0 ? [...r].reverse().map(at) : r.map(at), texts = turned.map((q) => `${half(q[0])},${half(q[1])}`), k = firstOf(texts), outline = [...turned.slice(k), ...turned.slice(0, k)];
    const bores = p.bores.map((b) => ({ at: at(put(b.at)), d: b.d })).map((b) => ({ b, s: `${half(b.at[0])},${half(b.at[1])},${half(b.d)}` })).sort((a, b) => (a.s < b.s ? -1 : 1));
    return { size: half(w) * half(h), key: `${[...texts.slice(k), ...texts.slice(0, k)].join(' ')}|${bores.map((b) => b.s).join(' ')}`, flat: { w, h, t: p.t, outline, bores: bores.map((b) => b.b), from: { u, v, o: [x0, y0] as XY } } };
  };
  const ways = new Map<string, XY>();
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: XY = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; for (const d of [u, [-u[1], u[0]]] as XY[]) for (const s of [1, -1]) ways.set(`${(d[0] * s).toFixed(6)},${(d[1] * s).toFixed(6)}`, [d[0] * s, d[1] * s]); });
  const all = [...ways.values()].flatMap((u) => [lie(u, [-u[1], u[0]]), lie(u, [u[1], -u[0]])]).filter((l) => l.flat.w >= l.flat.h - 1e-6);
  const best = all.reduce((m, l) => (l.size < m.size || (l.size === m.size && l.key < m.key) ? l : m));
  return { key: `${half(p.t)}|${best.key}`, flat: best.flat };
}

/** The ways a piece can be turned about without becoming its own mirror. */
export const TURNS: ReadonlyArray<Vec3> = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
/** The points of something read in the axes of a bar, turned every way, the one that reads first: two of them are the same piece if they read the same. */
export function keyInAxes(b: Pick<FabBar, 'x' | 'y' | 'z'>, o: Vec3, sets: ReadonlyArray<{ name: string; points: readonly Vec3[] }>): { key: string; turn: Vec3 } {
  const local = sets.map((s) => ({ name: s.name, points: s.points.map((q): Vec3 => { const d = sub(q, o); return [dot(d, b.x), dot(d, b.y), dot(d, b.z)]; }) }));
  return TURNS.map((turn) => {
    const from = Math.min(...local.flatMap((s) => s.points.map((q) => q[0] * turn[0])));
    return { turn, key: local.map((s) => `${s.name}:${s.points.map((q) => [half(q[0] * turn[0] - from), half(q[1] * turn[1]), half(q[2] * turn[2])].join()).sort().join(' ')}`).sort().join('|') };
  }).reduce((m, k) => (k.key < m.key ? k : m));
}
const bored = (w: Plate): Array<{ name: string; points: Vec3[] }> => w.bores.map((h) => ({ name: `o${half(h.d)}`, points: [fromPlate(w, h.at)] }));
export const pointsOfPlate = (p: Plate, name: string): Array<{ name: string; points: Vec3[] }> => [{ name: `${name}${half(p.t)}`, points: p.outline.map((q) => fromPlate(p, q)) }, ...bored(p)];
/** What a bar is as it is cut, notched and drilled. */
export function pointsOfBar(b: FabBar): Array<{ name: string; points: Vec3[] }> {
  const walls = wallsOfBar(b), names = [...new Set([b.profile.name, b.end.name])].sort().join('>');
  return walls.length ? walls.flatMap((w) => pointsOfPlate(w, `${names}#`)) : [{ name: names, points: sweptRings(b).flatMap((r) => [...r.near, ...r.far]) }];
}
export const keyOfBar = (b: FabBar): { key: string; turn: Vec3 } => keyInAxes(b, standsAt(b), pointsOfBar(b));
