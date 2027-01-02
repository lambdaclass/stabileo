/**
 * The ribs of a slab that is solid over its beams and walls (`solid-strips.ts`): a rib's members stop
 * at the side of a strip, and the rib goes on inside it to what the strip rests on, and past it into
 * the rib across. Here each rib is laid out whole again, from support to support.
 */
import { shellLocalAxes } from '../engine/shell-results';
import { woodArmer } from '../engine/wood-armer';
import { shellRowsIn, type DemandGroup, type DemandInput, type El } from './demands';
import type { RibSystemInput } from './rib-demands';

type Pt2 = { x: number; y: number };
export interface RibRun { run: Array<{ e: El; forward: boolean }>; nodes: number[]; length: number }
/** One rib from end to end: where it lies, `off` across its way and from `start` along it; its runs, each from `from` m along it and read `forward` or backwards; where it bears; and the stretches of it inside a strip. */
export interface LaidRib { off: number; start: number; runs: Array<RibRun & { from: number; forward: boolean }>; length: number; supports: number[]; over: Array<[number, number]> }

const TOL = 1e-3, STEP = 0.05;

function insideAny(p: Pt2, rings: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): boolean {
  return rings.some((ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
      if ((yi > p.y) !== (yj > p.y) && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  });
}

/** The lines on a slab's level that ribs bear on: its beams, and the tops and feet of its walls. */
function bearingLines(m: DemandInput, z: number): Array<[Pt2, Pt2]> {
  const at = (n: number) => { const p = m.nodes.get(n); return p && Math.abs((p.z ?? 0) - z) < TOL ? p : null; };
  const out: Array<[Pt2, Pt2]> = [];
  for (const e of m.elements.values()) { const a = at(e.nodeI), b = at(e.nodeJ); if (a && b && e.slabRib === undefined) out.push([a, b]); }
  for (const s of [...(m.shells.quads?.values() ?? []), ...(m.shells.plates?.values() ?? [])]) {
    const zs = s.nodes.map((n) => m.nodes.get(n)?.z ?? 0);
    if (Math.max(...zs) - Math.min(...zs) < 0.5) continue;
    s.nodes.forEach((n, k) => { const a = at(n), b = at(s.nodes[(k + 1) % s.nodes.length]!); if (a && b) out.push([a, b]); });
  }
  return out;
}

/** The ribs along `u` of a slab with strips, laid out from their members' runs. */
export function laidAcrossStrips(m: DemandInput, s: RibSystemInput, u: Pt2, runs: readonly RibRun[], bears: (n: number) => boolean): LaidRib[] {
  const solids = [...(s.strips ?? []), ...(s.heads ?? [])], v = { x: -u.y, y: u.x };
  const placed = runs.map((r) => {
    const a = m.nodes.get(r.nodes[0]!)!, b = m.nodes.get(r.nodes[r.nodes.length - 1]!)!;
    const pa = a.x * u.x + a.y * u.y, pb = b.x * u.x + b.y * u.y;
    return { ...r, forward: pb >= pa, lo: Math.min(pa, pb), hi: Math.max(pa, pb), off: a.x * v.x + a.y * v.y };
  }).sort((p, q) => (Math.abs(p.off - q.off) > TOL ? p.off - q.off : p.lo - q.lo));
  if (!placed.length) return [];
  const lines = bearingLines(m, m.nodes.get(placed[0]!.nodes[0]!)!.z ?? 0);
  const point = (t: number, off: number): Pt2 => ({ x: u.x * t + v.x * off, y: u.y * t + v.y * off });
  /** How far from `t` towards `dir` the slab stays solid, m. */
  const solid = (t: number, off: number, dir: 1 | -1, most = Infinity): number => {
    let d = 0;
    while (d < most && insideAny(point(t + dir * (d + STEP / 2), off), solids)) d += STEP;
    return Math.min(d, most);
  };
  /** Where the rib's line crosses what bears it between `from` and `to`, in order. */
  const crossings = (from: number, to: number, off: number): number[] => lines.flatMap(([a, b]) => {
    const oa = a.x * v.x + a.y * v.y - off, ob = b.x * v.x + b.y * v.y - off;
    if (Math.min(oa, ob) > TOL || Math.max(oa, ob) < -TOL || Math.abs(oa - ob) < TOL) return [];
    const k = Math.min(1, Math.max(0, oa / (oa - ob))), t = (a.x + (b.x - a.x) * k) * u.x + (a.y + (b.y - a.y) * k) * u.y;
    return t > from - TOL && t < to + TOL ? [t] : [];
  }).sort((x, y) => x - y).filter((t, i, list) => i === 0 || t - list[i - 1]! > TOL);

  const out: LaidRib[] = [];
  for (let i = 0; i < placed.length;) {
    const first = placed[i]!, off = first.off, group = [first];
    while (i + group.length < placed.length) {
      const last = group[group.length - 1]!, next = placed[i + group.length]!, gap = next.lo - last.hi;
      if (Math.abs(next.off - off) > TOL || gap < TOL || solid(last.hi, off, 1, gap) < gap - TOL || !crossings(last.hi, next.lo, off).length) break;
      group.push(next);
    }
    i += group.length;
    const last = group[group.length - 1]!;
    const before = crossings(first.lo - solid(first.lo, off, -1), first.lo, off).pop(), after = crossings(last.hi, last.hi + solid(last.hi, off, 1), off)[0];
    const start = Math.min(first.lo, before ?? Infinity), end = Math.max(last.hi, after ?? -Infinity);
    const own = group.flatMap((g) => { let at = g.forward ? g.lo : g.hi; return g.nodes.flatMap((n, k) => { if (k > 0) { const a = m.nodes.get(g.nodes[k - 1]!)!, b = m.nodes.get(n)!; at += (g.forward ? 1 : -1) * Math.hypot(b.x - a.x, b.y - a.y); } return bears(n) ? [at] : []; }); });
    const over: Array<[number, number]> = [[start, first.lo], ...group.slice(1).map((g, k): [number, number] => [group[k]!.hi, g.lo]), [last.hi, end]];
    const supports = [...own, ...over.flatMap(([a, b]) => (b - a > TOL ? crossings(a, b, off) : []))].sort((x, y) => x - y).filter((t, k, list) => k === 0 || t - list[k - 1]! > TOL);
    out.push({
      off, start, runs: group.map(({ run, nodes, length, lo, forward }) => ({ run, nodes, length, forward, from: lo - start })),
      length: end - start, supports: supports.map((t) => t - start), over: over.filter(([a, b]) => b - a > TOL).map(([a, b]) => [a - start, b - start]),
    });
  }
  return out;
}

/** A station of a rib laid out whole: m along it, the T's moment (sagging positive) and the rib's shear. */
export interface RibStation { x: number; m: number; v: number }

/** What a strip weighs over the ribbed section, per metre of one rib and factored by the most any code asks of dead load, kN/m. */
const extraWeight = (s: RibSystemInput): number => 1.4 * 25 * (s.h - s.hf) * (s.spacing - s.bw);

/**
 * The hogging one rib's width of a strip takes over its support, kN·m, by statics from a rib's end
 * at the strip's side: the moment there and its shear at the arm to the support, with the load on
 * the strip itself as heavy as the rib's (its end shear over the length that gathers it) and its own weight.
 */
export function hoggingOver(s: RibSystemInput, run: readonly RibStation[], end: 'start' | 'end', arm: number): number {
  const list = end === 'end' ? [...run].reverse() : run, last = list[0];
  if (!last) return 0;
  const inner = list.find((p) => Math.abs(p.x - last.x) > 1e-6);
  const towards = inner && inner.m < last.m ? -1 : 1, V = towards * Math.abs(last.v);
  const turned = list.findIndex((p) => p.v * last.v < 0), before = list[turned - 1], turn = list[turned];
  const zero = turn && before ? before.x + ((turn.x - before.x) * before.v) / (before.v - turn.v) : list[list.length - 1]!.x, gather = Math.abs(zero - last.x);
  const q = V > 0 && gather > 1e-6 ? V / gather : 0;
  return Math.max(0, -last.m + V * arm + ((q + extraWeight(s)) * arm * arm) / 2);
}

/** A laid rib's stations with the moment over each support inside a strip in its place among them. */
export function throughStrips(s: RibSystemInput, rib: LaidRib, runs: ReadonlyArray<readonly RibStation[]>): { list: RibStation[]; over: number } {
  let most = 0;
  const added: RibStation[] = [];
  for (const [a, b] of rib.over) {
    const inside = rib.supports.filter((t) => t > a - TOL && t < b + TOL);
    if (!inside.length) continue;
    const before = rib.runs.findIndex((r) => Math.abs(r.from + r.length - a) < TOL), after = rib.runs.findIndex((r) => Math.abs(r.from - b) < TOL);
    const h = Math.max(
      before < 0 ? 0 : hoggingOver(s, runs[before]!, 'end', inside[0]! - a),
      after < 0 ? 0 : hoggingOver(s, runs[after]!, 'start', b - inside[inside.length - 1]!));
    most = Math.max(most, h);
    for (const x of inside) added.push({ x, m: -h, v: 0 });
  }
  return { list: [...runs.flat(), ...added].sort((p, q) => p.x - q.x), over: most };
}

/** A stretch of a rib's top bars inside a solid strip, in its way's own axes: `off` across it, from `from` to `to` along it, m. */
export interface BarStretch { off: number; from: number; to: number }

/** Where a laid rib's top bars cross the strips it runs into: where it hogs inside them. */
export function barsAcross(rib: LaidRib, hog: ReadonlyArray<readonly [number, number]>): BarStretch[] {
  return rib.over.flatMap(([a, b]) => hog.flatMap(([p, q]) => (Math.min(b, q) - Math.max(a, p) > TOL ? [{ off: rib.off, from: rib.start + Math.max(a, p), to: rib.start + Math.min(b, q) }] : [])));
}

/**
 * The most a ribbed slab's shells bend, kN·m/m, by what bars them: the topping between its ribs; its
 * solid heads at the top; in its strips, the hogging the top bars of each way of ribs cross
 * (`across`, by way), and all the rest, which their mesh takes at either face.
 */
export function momentsByZone(m: DemandInput, g: Pick<DemandGroup, 'quads' | 'plates'>, s: RibSystemInput, across: ReadonlyArray<readonly BarStretch[]>): { topping: number; heads: number; strips: number; across: number[] } {
  const out = { topping: 0, heads: 0, strips: 0, across: across.map(() => 0) };
  const rad = ((s.angles[0] ?? 0) * Math.PI) / 180, co = Math.cos(rad), si = Math.sin(rad);
  const where = new Map<string, { zone: 'topping' | 'heads' | 'strip'; up: number; barred: boolean[] }>();
  for (const [kind, ids, shells] of [['quad', g.quads, m.shells.quads], ['plate', g.plates, m.shells.plates]] as const) for (const id of ids) {
    const sh = shells?.get(id), pts = sh?.nodes.map((n) => m.nodes.get(n)!).filter(Boolean) ?? [], ax = pts.length > 2 ? shellLocalAxes(kind, pts) : null;
    if (!sh || !ax) continue;
    const at = { x: pts.reduce((t, p) => t + p.x, 0) / pts.length, y: pts.reduce((t, p) => t + p.y, 0) / pts.length };
    const zone = sh.thickness < s.h - TOL ? 'topping' : insideAny(at, s.strips ?? []) ? 'strip' : 'heads';
    const barred = across.map((list, way) => {
      const r = ((s.angles[way] ?? 0) * Math.PI) / 180, u = { x: Math.cos(r), y: Math.sin(r) }, t = at.x * u.x + at.y * u.y, o = at.y * u.x - at.x * u.y;
      return zone === 'strip' && list.some((b) => Math.abs(o - b.off) < s.spacing / 2 + TOL && t > b.from - TOL && t < b.to + TOL);
    });
    where.set(`${kind === 'quad' ? 'q' : 'p'}${id}`, { zone, up: ax.ez[2] >= 0 ? 1 : -1, barred });
  }
  const keys = new Set(where.keys());
  for (const set of m.sets) for (const row of shellRowsIn(set, m.shells, keys)) {
    const w = where.get(`${row.kind === 'quad' ? 'q' : 'p'}${row.id}`), mo = row.global?.moment;
    if (!w || !mo) continue;
    const [xx, yy, xy] = [w.up * mo.xx, w.up * mo.yy, w.up * mo.xy];
    const wa = woodArmer(xx * co * co + yy * si * si + 2 * xy * co * si, xx * si * si + yy * co * co - 2 * xy * co * si, (yy - xx) * co * si + xy * (co * co - si * si));
    const tops = [Math.max(wa.topX, 0), Math.max(wa.topY, 0)], bottom = Math.max(wa.bottomX, wa.bottomY, 0);
    if (w.zone === 'heads') out.heads = Math.max(out.heads, ...tops);
    else if (w.zone === 'topping') out.topping = Math.max(out.topping, bottom, ...tops);
    else {
      out.strips = Math.max(out.strips, bottom);
      tops.forEach((t, way) => { if (w.barred[way]) out.across[way] = Math.max(out.across[way]!, t); else out.strips = Math.max(out.strips, t); });
    }
  }
  return out;
}
