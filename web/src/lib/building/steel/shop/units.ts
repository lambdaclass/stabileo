import { modelStore } from '../../../store/model.svelte';
import { add, dot, sub, type Vec3 } from '../../solids';
import { polygonOf, standsAt, wallsOfBar, type FabBar, type Plate } from '../fab';
import { barWeight, cutLength } from '../figures';
import { depthOf } from '../profile';
import type { Bolt, Part, SteelJoint, SteelModel } from '../types';
import { flatPlate, keyInAxes, keyOfBar, named, pointsOfBar, pointsOfPlate, type Flat } from './alike';

/** What a unit is for, which its mark begins with. */
export const UNIT_USES = ['column', 'beam', 'brace', 'light', 'loose'] as const;
export type UnitUse = (typeof UNIT_USES)[number];
/** A piece that is cut on its own: a length of profile, or a plate. Those that are alike are one. */
export interface Single {
  key: string; mark: string; what: 'bar' | 'plate';
  /** The profile's name; none for a plate, which goes by its size. */
  name: string; materialId: number;
  length: number; width: number; t: number;
  /** One of them, kN. */
  weight: number;
  count: number;
  bar?: FabBar; flat?: Flat;
}
/** Where a single is in a unit, as it stands in the model. */
export interface Placed { single: Single; bar?: FabBar; plate?: Plate }
/** What leaves the shop in one piece: a bar with all that is welded to it. Those that are alike are one, which stands in several places. */
export interface Unit {
  key: string; mark: string; use: UnitUse;
  main: FabBar | null;
  /** The bars of each one of them, or the joint and the place in it of a loose plate. */
  places: Array<{ ids: string[]; at: Vec3 }>;
  parts: Array<{ single: Single; count: number }>;
  placed: Placed[];
  length: number; weight: number; paint: number;
  /** Where the first one is balanced. */
  centre: Vec3;
}
export interface BoltRow { d: number; length: number; anchor: boolean; grade: string; count: number }
export interface ShopModel { units: Unit[]; singles: Single[]; bolts: BoltRow[]; /** The unit each bar and each loose plate is. */ unitOf: Map<string, Unit> }

const unitWeight = (materialId: number): number => modelStore.materials.get(materialId)?.rho || 78.5;
const tapers = (b: FabBar): boolean => b.profile !== b.end && b.profile.walls.length > 0;
const plateWeight = (p: Plate, rho: number): number => (polygonOf(p) - p.bores.reduce((s, h) => s + (Math.PI * h.d ** 2) / 4, 0)) * p.t * rho;
const perimeter = (r: readonly (readonly [number, number])[]): number => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]!; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
const paintOf = (p: Plate): number => 2 * polygonOf(p) + perimeter(p.outline) * p.t;
const useOf = (b: FabBar, lying: ReadonlySet<string>): UnitUse => (lying.has(b.id) ? 'light' : b.role === 'column' ? 'column' : b.role === 'brace' || b.pinned ? 'brace' : 'beam');

/** The bolt that is asked for: through what it holds, a washer on each side, the nut and two threads past it, to the next 5 mm. */
export const boltLength = (b: Pick<Bolt, 'd' | 'grip' | 'anchor'>): number => Math.ceil((b.grip * 1000 + (b.anchor ?? 0) * 1000 + (b.anchor ? 0.03 * 1000 : 0) + 1.2 * b.d * 1000 + 8) / 5 - 1e-6) * 5;

/** The steel of a building as a shop takes it: the pieces it cuts, the units it welds and ships, and the bolts that go with them, without marks yet. */
export function shopOf(m: SteelModel): ShopModel {
  const singles = new Map<string, Single>(), parent = new Map<string, string>(), root = (id: string): string => { let k = id; while (parent.get(k) !== undefined) k = parent.get(k)!; return k; };
  for (const j of m.joints) if (j.kind === 'butt' && j.on && m.bars.has(j.on)) for (const id of j.bars) { const a = root(j.on), b = root(id); if (a !== b) parent.set(b, a); }
  const lying = new Set(m.joints.filter((j) => j.kind === 'seat').flatMap((j) => j.bars)), own = new Map<string, Part[]>(), loose: Array<{ j: SteelJoint; p: Part; i: number }> = [], sets = new Map<string, FabBar[]>();
  for (const b of m.bars.values()) { const k = root(b.id); sets.set(k, [...(sets.get(k) ?? []), b]); }
  for (const j of m.joints) j.parts.forEach((p, i) => { if (p.kind === 'grout' || p.outline.length < 3) return; if (p.of && m.bars.has(p.of)) own.set(p.of, [...(own.get(p.of) ?? []), p]); else loose.push({ j, p, i }); });

  const single = (key: string, make: () => Omit<Single, 'key' | 'mark' | 'count'>): Single => { let s = singles.get(key); if (!s) { s = { key, mark: '', count: 0, ...make() }; singles.set(key, s); } s.count++; return s; };
  const plateSingle = (p: Plate, materialId: number): Single => { const { key, flat } = flatPlate(p); return single(named(`p|${materialId}|${key}`), () => ({ what: 'plate', name: '', materialId, length: flat.w, width: flat.h, t: p.t, weight: plateWeight(p, unitWeight(materialId)), flat })); };
  const barSingle = (b: FabBar): Single => single(named(`b|${b.materialId}|${keyOfBar(b).key}`), () => ({ what: 'bar', name: b.profile.name, materialId: b.materialId, length: cutLength(b), width: 0, t: 0, weight: barWeight(b, unitWeight(b.materialId)), bar: b }));

  const units = new Map<string, Unit>(), unitOf = new Map<string, Unit>();
  const unit = (key: string, place: Unit['places'][number], placed: Placed[], make: () => Pick<Unit, 'use' | 'main' | 'length' | 'paint' | 'centre'>): Unit => {
    let u = units.get(key);
    if (!u) {
      const parts = new Map<Single, number>();
      for (const p of placed) parts.set(p.single, (parts.get(p.single) ?? 0) + 1);
      u = { key, mark: '', places: [], parts: [...parts].map(([s, count]) => ({ single: s, count })), placed, weight: placed.reduce((w, p) => w + p.single.weight, 0), ...make() };
      units.set(key, u);
    }
    u.places.push(place);
    return u;
  };
  for (const bars of sets.values()) {
    const main = bars.reduce((a, b) => (b.length * b.profile.area > a.length * a.profile.area ? b : a)), plates = bars.flatMap((b) => (own.get(b.id) ?? []).map((p) => ({ p, b })));
    const { key } = keyInAxes(main, standsAt(main), [...bars.flatMap(pointsOfBar), ...plates.flatMap(({ p }) => pointsOfPlate(p, 'pl'))]);
    const placed: Placed[] = [...bars.flatMap((b): Placed[] => (tapers(b) ? wallsOfBar(b).map((w) => ({ single: plateSingle(w, b.materialId), plate: w })) : [{ single: barSingle(b), bar: b }])), ...plates.map(({ p, b }) => ({ single: plateSingle(p, b.materialId), plate: p }))];
    const u = unit(named(`u|${main.materialId}|${key}`), { ids: bars.map((b) => b.id), at: standsAt(main) }, placed, () => {
      const { lo, hi, centre } = reachOf(placed, main);
      return { use: useOf(main, lying), main, length: hi - lo, paint: placed.reduce((s, p) => s + paintedOf(p), 0), centre };
    });
    for (const b of bars) unitOf.set(b.id, u);
  }
  for (const { j, p, i } of loose) {
    const materialId = (m.bars.get(j.on ?? '') ?? m.bars.get(j.bars[0] ?? ''))?.materialId ?? 1, s = plateSingle(p, materialId);
    unitOf.set(`${j.id}#${i}`, unit(named(`l|${s.key}`), { ids: [`${j.id}#${i}`], at: p.o }, [{ single: s, plate: p }], () => ({ use: 'loose', main: null, length: s.length, paint: paintOf(p), centre: p.o })));
  }

  const bolts = new Map<string, BoltRow>();
  for (const j of m.joints) for (const b of j.bolts) { const r = { d: Math.round(b.d * 1000), length: boltLength(b), anchor: !!b.anchor, grade: j.grade ?? '' }, k = [r.d, r.length, r.anchor, r.grade].join('|'), had = bolts.get(k); if (had) had.count++; else bolts.set(k, { ...r, count: 1 }); }
  return { units: [...units.values()], singles: [...singles.values()], bolts: [...bolts.values()].sort((a, b) => Number(a.anchor) - Number(b.anchor) || a.d - b.d || a.length - b.length || (a.grade < b.grade ? -1 : 1)), unitOf };
}

const platesOf = (p: Placed): Plate[] => (p.plate ? [p.plate] : wallsOfBar(p.bar!));
function paintedOf(p: Placed): number {
  const plates = platesOf(p);
  return plates.length ? plates.reduce((s, w) => s + paintOf(w), 0) : p.single.length * p.bar!.profile.rings.reduce((s, r) => s + perimeter(r.outer), 0);
}
/** What a unit takes up along its main bar, and its centre of gravity. */
function reachOf(placed: readonly Placed[], main: FabBar): { lo: number; hi: number; centre: Vec3 } {
  const o = standsAt(main), xs: number[] = [];
  let sum: Vec3 = [0, 0, 0], all = 0;
  for (const p of placed) {
    const plates = platesOf(p), total = plates.reduce((s, w) => s + polygonOf(w) * w.t, 0);
    if (!plates.length) { const b = p.bar!, s = standsAt(b), c: Vec3 = [s[0] + (b.x[0] * b.length) / 2, s[1] + (b.x[1] * b.length) / 2, s[2] + (b.x[2] * b.length) / 2], at = dot(sub(c, o), main.x), half = (p.single.length * Math.abs(dot(b.x, main.x))) / 2; xs.push(at - half, at + half); sum = add(sum, c.map((v) => v * p.single.weight) as Vec3); all += p.single.weight; continue; }
    for (const w of plates) {
      const a2 = w.outline.reduce((s, a, i) => { const b = w.outline[(i + 1) % w.outline.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0) * 3, g = w.outline.reduce<[number, number]>((s, a, i) => { const b = w.outline[(i + 1) % w.outline.length]!, k = a[0] * b[1] - b[0] * a[1]; return [s[0] + ((a[0] + b[0]) * k) / a2, s[1] + ((a[1] + b[1]) * k) / a2]; }, [0, 0]);
      const at = (q: readonly [number, number]): Vec3 => [0, 1, 2].map((i) => w.o[i]! + w.u[i]! * q[0] + w.v[i]! * q[1]) as Vec3, k = (p.single.weight * polygonOf(w) * w.t) / total;
      sum = add(sum, at(g).map((v) => v * k) as Vec3); all += k;
      for (const q of w.outline) xs.push(dot(sub(at(q), o), main.x));
    }
  }
  return { lo: Math.min(...xs), hi: Math.max(...xs), centre: sum.map((v) => v / all) as Vec3 };
}
export const heaviestFirst = (a: Unit, b: Unit): number => (b.main ? depthOf(b.main.profile) : 0) - (a.main ? depthOf(a.main.profile) : 0) || Math.round((b.length - a.length) * 2000) || (a.key < b.key ? -1 : 1);
