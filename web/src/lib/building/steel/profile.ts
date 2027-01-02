import type { Section } from '../../store/model.svelte';
import { createSectionShapes } from '../../three/section-profiles';
import type { XY } from '../../engine/physical/physical-frame';

export type WallRole = 'web' | 'top' | 'bottom' | 'left' | 'right' | 'lipTop' | 'lipBottom';
/** One flat wall of a profile in its section: its middle, the way it runs across, how wide it is and how thick. */
export interface Wall { role: WallRole; c: XY; along: 'y' | 'z'; w: number; t: number }
export type SteelShape = 'i' | 'channel' | 'angle' | 'tee' | 'box' | 'tube' | 'bar' | 'zed' | 'other';
export interface Profile {
  name: string;
  shape: SteelShape;
  /** What it reaches in its own axes, `y` across and `z` up, m. */
  y0: number; y1: number; z0: number; z1: number;
  tw: number; tf: number;
  /** Its flat walls; none for a round or an unknown one, which is cut square. */
  walls: Wall[];
  rings: Array<{ outer: XY[]; holes: XY[][] }>;
  area: number;
}

const SEGMENTS = 3, ROUND = 12;
const ringArea = (r: readonly XY[]) => r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]!; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const open = (r: Array<{ x: number; y: number }>): XY[] => { const p = r.map(({ x, y }): XY => [x, y]), a = p[0]!, b = p[p.length - 1]!; return p.length > 1 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9 ? p.slice(0, -1) : p; };
const ccw = (r: XY[]): XY[] => (ringArea(r) < 0 ? [...r].reverse() : r);

const SHAPES: Partial<Record<NonNullable<Section['shape']>, SteelShape>> = { I: 'i', H: 'i', U: 'channel', C: 'channel', L: 'angle', T: 'tee', RHS: 'box', CHS: 'tube', Z: 'zed', rect: 'bar' };

/** How thick the material is where a line across the outline passes, the first stretch from `from`. */
function thicknessAt(ring: readonly XY[], axis: 0 | 1, at: number): Array<[number, number]> {
  const hits: number[] = [], k = axis === 0 ? 1 : 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]!, a = p[axis] - at, b = q[axis] - at; if ((a > 0) !== (b > 0)) hits.push(p[k] + ((q[k] - p[k]) * a) / (a - b)); });
  hits.sort((a, b) => a - b);
  return hits.flatMap((h, i) => (i % 2 ? [] : [[h, hits[i + 1] ?? h] as [number, number]]));
}

function wallsOf(shape: SteelShape, r: Pick<Profile, 'y0' | 'y1' | 'z0' | 'z1' | 'tw' | 'tf'>, ring: readonly XY[]): Wall[] {
  const { y0, y1, z0, z1, tw, tf } = r, b = y1 - y0, h = z1 - z0, y = (y0 + y1) / 2, z = (z0 + z1) / 2;
  const flange = (role: WallRole, at: number, a = y0, c = y1): Wall => ({ role, c: [(a + c) / 2, at], along: 'y', w: c - a, t: tf });
  const web = (at: number, a = z0 + tf, c = z1 - tf, role: WallRole = 'web', t = tw): Wall => ({ role, c: [at, (a + c) / 2], along: 'z', w: c - a, t });
  if (!(tw > 0 && tf > 0 && b > 0 && h > 0)) return [];
  if (shape === 'i') return [web(y), flange('top', z1 - tf / 2), flange('bottom', z0 + tf / 2)];
  if (shape === 'tee') { const top = (thicknessAt(ring, 1, z1 - tf / 2)[0] ?? [0, 0])[1] - (thicknessAt(ring, 1, z1 - tf / 2)[0] ?? [0, 0])[0] > 1.5 * tw; return top ? [web(y, z0, z1 - tf), flange('top', z1 - tf / 2)] : [web(y, z0 + tf, z1), flange('bottom', z0 + tf / 2)]; }
  if (shape === 'box') return [web(y0 + tw / 2, z0 + tf, z1 - tf, 'left'), web(y1 - tw / 2, z0 + tf, z1 - tf, 'right'), flange('top', z1 - tf / 2), flange('bottom', z0 + tf / 2)];
  const mid = thicknessAt(ring, 1, z)[0];
  const back = mid && mid[0] - y0 < y1 - mid[1] ? y0 + tw / 2 : y1 - tw / 2, tip = (e: number) => (Math.abs(back - y0) < Math.abs(back - y1) ? y1 - e / 2 : y0 + e / 2);
  if (shape === 'angle') { const foot = (thicknessAt(ring, 0, tip(2 * tw))[0] ?? [z0, z0])[0] - z0 < h / 2; return foot ? [web(back, z0 + tf, z1), flange('bottom', z0 + tf / 2)] : [web(back, z0, z1 - tf), flange('top', z1 - tf / 2)]; }
  const lips = thicknessAt(ring, 0, tip(tw)), lip = lips[0] && lips[0][1] - lips[0][0] > 1.5 * tf ? lips[0][1] - lips[0][0] : 0;
  const ends: Wall[] = lip ? [web(tip(tw), z0 + tf, z0 + lip, 'lipBottom'), web(tip(tw), z1 - lip, z1 - tf, 'lipTop')] : [];
  if (shape === 'channel') return [web(back), flange('top', z1 - tf / 2), flange('bottom', z0 + tf / 2), ...ends];
  if (shape === 'zed') {
    const wy = mid ? (mid[0] + mid[1]) / 2 : y, top = thicknessAt(ring, 1, z1 - tf / 2)[0] ?? [wy, y1], low = thicknessAt(ring, 1, z0 + tf / 2)[0] ?? [y0, wy], right = top[1] > wy + tw;
    const t = flange('top', z1 - tf / 2, top[0], top[1]), l = flange('bottom', z0 + tf / 2, low[0], low[1]), deep = thicknessAt(ring, 0, y1 - tw / 2)[0], reach = deep ? deep[1] - deep[0] : 0;
    return [web(wy), t, l, ...(reach > 1.5 * tf ? [web(right ? y1 - tw / 2 : y0 + tw / 2, z1 - reach, z1 - tf, 'lipTop'), web(right ? y0 + tw / 2 : y1 - tw / 2, z0 + tf, z0 + reach, 'lipBottom')] : [])];
  }
  return [];
}

const made = new WeakMap<Section, Profile | null>();

/** The profile of a section as it is rolled, welded or bent: its outline, and the flat walls that are cut, notched and bolted. */
export function profileOf(s: Section): Profile | null {
  if (made.has(s)) return made.get(s)!;
  const rings = createSectionShapes(s).map((x) => { const o = x.extractPoints(s.shape === 'CHS' ? ROUND : SEGMENTS); return { outer: ccw(open(o.shape)), holes: o.holes.map((h) => ccw(open(h))) }; }).filter((r) => r.outer.length >= 3);
  let out: Profile | null = null;
  if (rings.length) {
    const all = rings.flatMap((r) => r.outer), ys = all.map((p) => p[0]), zs = all.map((p) => p[1]);
    const shape = rings.length === 1 && (!s.composition || s.composition.arrangement === 'single') ? SHAPES[s.shape ?? 'generic'] ?? 'other' : 'other', ring = rings[0]!.outer;
    const box = { y0: Math.min(...ys), y1: Math.max(...ys), z0: Math.min(...zs), z1: Math.max(...zs) };
    const across = thicknessAt(ring, 1, (box.z0 + box.z1) / 2)[0], wall = shape === 'box' || shape === 'tube' ? s.t : undefined;
    const tw = wall ?? s.tw ?? (shape === 'angle' ? s.t : undefined) ?? (across ? across[1] - across[0] : 0), tf = wall ?? s.tf ?? (shape === 'angle' ? s.t : undefined) ?? tw;
    out = { name: s.name, shape, ...box, tw, tf, walls: wallsOf(shape, { ...box, tw, tf }, ring), rings, area: rings.reduce((t, r) => t + Math.abs(ringArea(r.outer)) - r.holes.reduce((q, h) => q + Math.abs(ringArea(h)), 0), 0) };
  }
  made.set(s, out);
  return out;
}

export const depthOf = (p: Profile): number => p.z1 - p.z0;
export const widthOf = (p: Profile): number => p.y1 - p.y0;
/** How far the profile reaches from its axis towards a direction given in its own axes. */
export const reachOf = (p: Profile, y: number, z: number): number => Math.max(...p.rings.flatMap((r) => r.outer.map((q) => q[0] * y + q[1] * z)));

/** A flat side of a profile that can lie on a plate: the way it looks, how far it is from the axis, and where its middle is along it. */
export interface Flat { n: XY; d: number; mid: XY; w: number; t: number }
export function flatsOf(p: Profile): Flat[] {
  const out: Flat[] = [], of = (role: WallRole, sign?: number) => { const w = p.walls.find((q) => q.role === role); if (!w) return; const k = w.along === 'z' ? 0 : 1, s = sign ?? Math.sign(w.c[k] || 1), d = s * w.c[k] + w.t / 2; out.push({ n: k ? [0, s] : [s, 0], d, mid: k ? [w.c[0], s * d] : [s * d, w.c[1]], w: w.w, t: w.t }); };
  if (p.shape === 'angle') { of('web'); of('top'); of('bottom'); }
  if (p.shape === 'channel') of('web');
  if (p.shape === 'zed') of('web', 1);
  if (p.shape === 'tee') { of('top'); of('bottom'); }
  return out;
}
