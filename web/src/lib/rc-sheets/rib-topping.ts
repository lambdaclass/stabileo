import { shellRowsIn, type DemandInput, type DemandSet } from './demands';

/** A rib member as its way's line sees it: from `t0` to `t1` along `u`, `off` to the side of the origin. */
export interface RibStretch { id: number; t0: number; t1: number; off: number }

type P = readonly [number, number];

/** What is left of a polygon on the side of `c` where `sign` times a coordinate is less. */
function cut(poly: readonly P[], axis: 0 | 1, c: number, sign: 1 | -1): P[] {
  const side = (p: P) => sign * (p[axis] - c);
  return poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length]!, a = side(p), b = side(q), out: P[] = a <= 0 ? [p] : [];
    if (a * b < 0) { const k = a / (a - b); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
    return out;
  });
}
const areaOf = (poly: readonly P[]) => Math.abs(poly.reduce((s, [x, y], i) => { const [a, b] = poly[(i + 1) % poly.length]!; return s + x * b - a * y; }, 0)) / 2;

/** What the topping over one rib member carries along its way: its shear, kN, and its own moment at the member's middle, kN·m, sagging positive. */
export interface ToppingPart { shear: number; moment: number }

/**
 * The topping's part of each rib's T, by member, in each set of results: the shells' shear and
 * moment along `u` over the width between the ribs' middles. Rib and topping bend together, and
 * between two nodes of the mesh the shells keep a part of the T's shear that grows with their size,
 * so the rib member's alone is not the T's. A shell's shear pushes the way its normal points where a
 * member's pushes up: here it has the member's sign. A shell without shear in its results adds none.
 */
export function toppingParts(m: DemandInput, slab: number, spacing: number, u: { x: number; y: number }, ribs: readonly RibStretch[]): (set: DemandSet) => Map<number, ToppingPart> {
  const g = m.groups.find((x) => x.id === slab), cells = new Map<string, RibStretch[]>(), half = spacing / 2;
  const cell = (v: number) => Math.floor(v / spacing);
  const each = (t0: number, t1: number, o0: number, o1: number, f: (key: string) => void) => { for (let i = cell(t0); i <= cell(t1); i++) for (let j = cell(o0); j <= cell(o1); j++) f(`${i}|${j}`); };
  for (const r of ribs) each(r.t0, r.t1, r.off - half, r.off + half, (k) => { const list = cells.get(k); if (list) list.push(r); else cells.set(k, [r]); });
  const shares = new Map<string, Array<{ id: number; width: number }>>();
  for (const [kind, ids, shells] of [['q', g?.quads ?? [], m.shells.quads], ['p', g?.plates ?? [], m.shells.plates]] as const) for (const id of ids) {
    const pts = (shells?.get(id)?.nodes ?? []).flatMap((n): P[] => { const p = m.nodes.get(n); return p ? [[p.x * u.x + p.y * u.y, p.y * u.x - p.x * u.y]] : []; });
    if (pts.length < 3) continue;
    const near = new Set<RibStretch>(), t = pts.map((p) => p[0]), o = pts.map((p) => p[1]);
    each(Math.min(...t), Math.max(...t), Math.min(...o), Math.max(...o), (k) => { for (const r of cells.get(k) ?? []) near.add(r); });
    for (const r of near) {
      const width = areaOf(cut(cut(cut(cut(pts, 0, r.t0, -1), 0, r.t1, 1), 1, r.off - half, -1), 1, r.off + half, 1)) / (r.t1 - r.t0);
      if (width > 1e-6) { const key = `${kind}${id}`, list = shares.get(key); if (list) list.push({ id: r.id, width }); else shares.set(key, [{ id: r.id, width }]); }
    }
  }
  const keys = new Set(shares.keys());
  return (set) => {
    const out = new Map<number, ToppingPart>();
    for (const row of shellRowsIn(set, m.shells, keys)) {
      if (!row.global) continue;
      const { moment: mo, shear: q, normal } = row.global, up = normal[2] >= 0 ? 1 : -1;
      const v = q ? -up * (q[0] * u.x + q[1] * u.y) : 0, along = up * (mo.xx * u.x ** 2 + mo.yy * u.y ** 2 + 2 * mo.xy * u.x * u.y);
      for (const s of shares.get(`${row.kind === 'quad' ? 'q' : 'p'}${row.id}`)!) {
        const part = out.get(s.id) ?? { shear: 0, moment: 0 };
        out.set(s.id, { shear: part.shear + v * s.width, moment: part.moment + along * s.width });
      }
    }
    return out;
  };
}
