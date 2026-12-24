import { roofLiveLoad } from '../../src/lib/codes/cirsoc101/roof-live';
import { ALL_PROFILES, profileToSectionFull } from '../../src/lib/data/steel-profiles';
import { Model, STEEL, GRAVITY, concrete, range } from './model';
import { equilibriumMatrix, formFind, nullSpace, type FormBar } from './self-stress';

/** Wind suction on the cable roofs, kPa: CIRSOC 102 gives no pressure coefficients for them. */
export const CABLE_ROOF_SUCTION = 0.9;
export const STRAND = { e: 160000, nu: 0.3, rho: 78.5, alpha: 1.2e-5 };
const LR = { light: roofLiveLoad({ weight: 'light', atM2: 100, slopePercent: 5 }).lr, heavy: roofLiveLoad({ weight: 'heavy', atM2: 100, slopePercent: 5 }).lr };

type P3 = [number, number, number];

export function strand(m: Model, a: number, bending: boolean): number {
  const r = Math.sqrt(a / Math.PI);
  const i = bending ? (Math.PI * r ** 4) / 4 : 1e-9;
  return m.declared(`Cable ${Math.round(a * 1e4)} cm²`, { a, iy: i, iz: i, j: 2 * i });
}

export const profileArea = (name: string) => profileToSectionFull(ALL_PROFILES.find((p) => p.name === name)!).a;

/** With several states of self-stress, the one nearest `target` (per class); scaled so class 0 carries `force`. */
export function classSelfStress(m: Model, bars: Array<[member: number, cls: number]>, classes: number, held: ReadonlySet<number>, force: number, target?: number[]): number[] {
  const ids = [...m.nodes.keys()];
  const index = new Map(ids.map((id, k) => [id, k]));
  const pts = ids.map((id) => { const p = m.nodes.get(id)!; return [p.x, p.y, p.z] as [number, number, number]; });
  const ends = bars.map(([el]) => { const b = m.members.get(el)!; return [index.get(b.i)!, index.get(b.j)!] as [number, number]; });
  const a = equilibriumMatrix(pts, ends, new Set([...held].map((id) => index.get(id)!)));
  const used = [...new Set(bars.map(([, k]) => k))].sort((x, y) => x - y);
  const column = new Map(used.map((k, i) => [k, i]));
  const reduced = a.map((row) => { const r = Array<number>(used.length).fill(0); row.forEach((v, k) => { r[column.get(bars[k]![1])!]! += v; }); return r; });
  const basis = nullSpace(reduced, used.length, 1e-6);
  if (!basis.length || (basis.length > 1 && !target)) throw new Error(`expected one state of self-stress, found ${basis.length}`);
  let state = basis[0]!;
  if (basis.length > 1) {
    const goal = used.map((k) => target![k]!);
    const gram = basis.map((u) => basis.map((v) => u.reduce((sum, x, i) => sum + x * v[i]!, 0)));
    const w = solveDense(gram, basis.map((u) => u.reduce((sum, x, i) => sum + x * goal[i]!, 0)));
    state = goal.map((_, i) => basis.reduce((sum, u, k) => sum + w[k]! * u[i]!, 0));
  }
  const v = Array<number>(classes).fill(0);
  used.forEach((k, i) => { v[k] = state[i]!; });
  return v.map((t) => (t * force) / v[0]!);
}

export function solveDense(a: number[][], rhs: number[]): number[] {
  const n = rhs.length, m = a.map((row, i) => [...row, rhs[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r]![c]! / m[c]![c]!;
      if (f) for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

interface Cases { D: number; Lr: number; W: number; P?: number; otherHalf?: number; L?: number; lr: number }

function roofCases(m: Model, half = false, pretension = true, live = false, lr = LR.light): Cases {
  return {
    lr,
    D: m.case('D', 'Peso propio y cubierta'),
    ...(pretension ? { P: m.case('D', 'Pretensado de los cables') } : {}),
    ...(live ? { L: m.case('L', 'Público en las tribunas') } : {}),
    Lr: m.case('Lr', half ? 'Sobrecarga de cubierta en una mitad' : 'Sobrecarga de cubierta'),
    ...(half ? { otherHalf: m.case('Lr', 'Sobrecarga de cubierta en la otra mitad') } : {}),
    W: m.case('W', 'Succión de viento'),
  };
}

function roofCombinations(m: Model, c: Cases, onPretension = false) {
  const P: Array<[number, number]> = c.P ? [[c.P, 1]] : [], tag = c.P ? ' + P' : '';
  const Lr = (f: number): Array<[number, number]> => [[c.Lr, f], ...(c.otherHalf ? [[c.otherHalf, f]] as Array<[number, number]> : [])];
  m.combination(`1.4 D${tag}`, [[c.D, 1.4], ...P]);
  if (c.L) {
    m.combination(`1.2 D + 1.6 L + 0.5 Lr${tag}`, [[c.D, 1.2], [c.L, 1.6], ...Lr(0.5), ...P]);
    m.combination(`1.2 D + 1.6 Lr + 1.0 L${tag}`, [[c.D, 1.2], ...Lr(1.6), [c.L, 1], ...P]);
    m.combination(`1.2 D + 1.0 W + 1.0 L${tag}`, [[c.D, 1.2], [c.W, 1], [c.L, 1], ...P]);
  } else {
    m.combination(`1.2 D + 1.6 Lr${tag}`, [[c.D, 1.2], ...Lr(1.6), ...P]);
    if (c.otherHalf) m.combination(`1.2 D + 1.6 Lr/2${tag}`, [[c.D, 1.2], [c.Lr, 1.6], ...P]);
  }
  m.combination(`0.9 D + 1.0 W${tag}`, [[c.D, 0.9], [c.W, 1], ...P]);
  m.combination(c.L ? `D + L + Lr${tag}` : `D + Lr${tag}`, [[c.D, 1], ...(c.L ? [[c.L, 1]] as Array<[number, number]> : []), ...Lr(1), ...P], true);
  m.setting('analysis', { selfWeight: [GRAVITY(c.D)], perCombination: 'pdelta', ...(onPretension && c.P ? { referenceCases: [c.D, c.P] } : {}) });
}

function roofNode(m: Model, c: Cases, node: number, area: number, cladding: number) {
  m.nodal(node, c.D, { fz: -cladding * area });
  m.nodal(node, c.Lr, { fz: -c.lr * area });
  m.nodal(node, c.W, { fz: CABLE_ROOF_SUCTION * area });
}

export const SADDLE = { a: 45, b: 30, h: 22, s: 3, margin: 0.8, Hhang: 350, Hstab: 300, area: 2e-3, cladding: 0.3, column: 6 };

function saddleNet(): Model {
  const o = SADDLE;
  const m = new Model('Red de cables en silla de montar', [
    `A ${2 * o.a} × ${2 * o.b} m arena roofed by an orthogonal cable net between two concrete parabolic arches in inclined planes`,
    `that cross at their springings, ${o.h} m high at the crown, on columns every ${o.column} m. Hanging cables across at ${o.Hhang} kN, stabilising ones along at ${o.Hstab} kN.`,
  ]);
  const wire = m.material('Cable de acero', STRAND);
  const conc = m.material('Hormigón H-30', concrete(30));
  const cable = strand(m, o.area, true);
  const arch = m.rect('Arco 150×200', 1.5, 2), col = m.rect('C 60×60', 0.6, 0.6);
  const c = roofCases(m);
  const edge = (x: number) => o.b * (1 - (x / o.a) ** 2);
  const archZ = (x: number) => o.h * (1 - (x / o.a) ** 2);
  const lines = (half: number) => range(2 * Math.ceil(half / o.s) + 1).map((k) => (k - Math.ceil(half / o.s)) * o.s).filter((v) => Math.abs(v) < half - o.margin);
  const xs = lines(o.a), ys = lines(o.b);
  const inside = (x: number, y: number) => Math.abs(y) < edge(x) - o.margin;
  const key = (x: number, y: number) => `${x},${y}`;
  const free = new Map<string, number>();
  for (const x of xs) for (const y of ys) if (inside(x, y)) free.set(key(x, y), free.size);
  type Pt = { x: number; y: number; fixed?: number };
  const runs: Array<{ pts: Pt[]; H: number }> = [];
  for (const x of xs) {
    const e = edge(x), inner = ys.filter((y) => inside(x, y));
    if (!inner.length) continue;
    runs.push({ H: o.Hhang, pts: [{ x, y: -e, fixed: archZ(x) }, ...inner.map((y) => ({ x, y })), { x, y: e, fixed: archZ(x) }] });
  }
  for (const y of ys) {
    const e = o.a * Math.sqrt(1 - Math.abs(y) / o.b), inner = xs.filter((x) => inside(x, y));
    if (!inner.length) continue;
    runs.push({ H: o.Hstab, pts: [{ x: -e, y, fixed: archZ(e) }, ...inner.map((x) => ({ x, y })), { x: e, y, fixed: archZ(e) }] });
  }
  const A = Array.from({ length: free.size }, () => Array<number>(free.size).fill(0)), rhs = Array<number>(free.size).fill(0);
  for (const { pts, H } of runs) {
    for (let k = 1; k < pts.length; k++) {
      const [p, q] = [pts[k - 1]!, pts[k]!];
      const q0 = H / Math.hypot(q.x - p.x, q.y - p.y);
      for (const [u, v] of [[p, q], [q, p]] as const) {
        if (u.fixed !== undefined) continue;
        const i = free.get(key(u.x, u.y))!;
        A[i]![i]! += q0;
        if (v.fixed !== undefined) rhs[i]! += q0 * v.fixed;
        else A[i]![free.get(key(v.x, v.y))!]! -= q0;
      }
    }
  }
  const z = solveDense(A, rhs);
  const at = (p: Pt) => m.node(p.x, p.y, p.fixed ?? z[free.get(key(p.x, p.y))!]!);
  for (const { pts, H } of runs) {
    for (let k = 1; k < pts.length; k++) {
      const [a, b] = [at(pts[k - 1]!), at(pts[k]!)];
      const [pa, pb] = [m.nodes.get(a)!, m.nodes.get(b)!];
      const run = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      m.strain(m.member(a, b, cable, wire), c.P!, -(H * Math.hypot(run, pb.z - pa.z)) / run / (STRAND.e * 1000 * o.area));
    }
  }
  for (const [x, y] of [...free.keys()].map((k) => k.split(',').map(Number) as [number, number])) roofNode(m, c, at({ x, y }), o.s * o.s, o.cladding);
  for (const side of [-1, 1]) {
    const stations = new Set<number>([...runs.flatMap(({ pts }) => [pts[0]!, pts[pts.length - 1]!]).filter((p) => Math.sign(p.y) === side && Math.abs(p.y) > 1e-9).map((p) => p.x), ...range(Math.floor(o.a / o.column) * 2 + 1).map((k) => (k - Math.floor(o.a / o.column)) * o.column)]);
    const sorted = [-o.a, ...[...stations].filter((x) => Math.abs(x) < o.a - 1e-6).sort((p, q) => p - q), o.a];
    const node = (x: number) => (Math.abs(x) >= o.a - 1e-9 ? m.node(Math.sign(x) * o.a, 0, 0) : m.node(x, side * edge(x), archZ(x)));
    for (let k = 1; k < sorted.length; k++) m.member(node(sorted[k - 1]!), node(sorted[k]!), arch, conc);
    for (const x of sorted) {
      if (Math.abs(x) % o.column > 1e-6 || archZ(x) < 3) continue;
      const base = m.node(x, side * edge(x), 0);
      m.support(base, 'fixed3d');
      m.member(base, node(x), col, conc);
    }
  }
  for (const x of [-o.a, o.a]) m.support(m.node(x, 0, 0), 'fixed3d');
  roofCombinations(m, c);
  return m;
}

interface WheelSpec {
  title: string; header: string[];
  radials: number; inner: number; outer: number; segments: number;
  /** Heights at the inner end, then the outer. */
  upper: [number, number]; lower: [number, number];
  /** How far each cable bows away from its chord at mid-length: upward positive. */
  bowUpper: number; bowLower: number;
  /** The outermost upper cable's pretension, kN; the rest follow from the one state of self-stress. */
  pretension: number; area: number; cladding: number;
  hub: 'drum' | 'rings';
  /** `front`: the first row's radius and height. */
  stands?: { front: [number, number]; bays: number; terraces: number; crowd: number };
}

/** CIRSOC 101-2025 Tabla 4.1, stadiums with fixed seats, times the impact factor of art. 4.6.4 for the members under the crowd. */
export const CROWD = 3 * 1.5;

const WEB_STRUT = 'CHS 127x6.35', DRUM = 'CHS 219.1x7.95', TIE = 'CHS 88.9x4', BRACE = 'CHS 76.2x3.2';

function cableWheel(o: WheelSpec): Model {
  const m = new Model(o.title, o.header);
  const wire = m.material('Cable de acero', STRAND);
  const steel = m.material('Acero F-24', STEEL);
  const conc = m.material('Hormigón H-30', concrete(30));
  const cable = strand(m, o.area, true), ringCable = strand(m, 4 * o.area, true);
  const strut = m.profile(WEB_STRUT), drum = m.profile(DRUM), tie = m.profile(TIE), brace = m.profile(BRACE);
  const ringSec = m.rect('V 150×100', 1.5, 1), col = m.rect('C 80×80', 0.8, 0.8);
  const c = roofCases(m, false, true, !!o.stands);
  const pt = (k: number, r: number, z: number) => { const t = (2 * Math.PI * k) / o.radials; return m.node(r * Math.cos(t), r * Math.sin(t), z); };
  const raker = m.rect('V 40×100', 0.4, 1), standCol = m.rect('C 50×50', 0.5, 0.5), standBeam = m.rect('V 30×70', 0.3, 0.7);
  const along = (u: number, ends: [number, number], bow: number) => ends[0] + (ends[1] - ends[0]) * u + bow * 4 * u * (1 - u);
  const stations = range(o.segments + 1).map((s) => s / o.segments);
  const radius = (u: number) => o.inner + (o.outer - o.inner) * u;
  const upperAt = (k: number, u: number) => pt(k, radius(u), along(u, o.upper, o.bowUpper));
  const lowerAt = (k: number, u: number) => pt(k, radius(u), along(u, o.lower, o.bowLower));
  const n = o.segments;
  const cls = { upper: (s: number) => n - 1 - s, lower: (s: number) => 2 * n - 1 - s, web: (s: number) => 2 * n + s, ring: 3 * n + 1, ringLower: 3 * n + 2, post: 3 * n + 3, diag: 3 * n + 4 };
  const stressed: Array<[number, number]> = [];
  const areas = new Map<number, number>();
  const bar = (el: number, k: number, ea: number) => { stressed.push([el, k]); areas.set(el, ea); return el; };
  const EA = (a: number, e = STRAND.e) => e * 1000 * a;
  const held = new Set<number>();
  for (let k = 0; k < o.radials; k++) {
    const next = (k + 1) % o.radials;
    for (let s = 0; s < n; s++) {
      bar(m.member(upperAt(k, stations[s]!), upperAt(k, stations[s + 1]!), cable, wire), cls.upper(s), EA(o.area));
      bar(m.member(lowerAt(k, stations[s]!), lowerAt(k, stations[s + 1]!), cable, wire), cls.lower(s), EA(o.area));
      m.member(upperAt(k, stations[s]!), upperAt(next, stations[s + 1]!), brace, steel, {}, 'truss');
      m.member(lowerAt(k, stations[s]!), lowerAt(next, stations[s + 1]!), brace, steel, {}, 'truss');
      const [a, b] = s % 2 ? [upperAt(k, stations[s]!), lowerAt(k, stations[s + 1]!)] : [lowerAt(k, stations[s]!), upperAt(k, stations[s + 1]!)];
      if (a !== b) m.member(a, b, tie, steel, {}, 'truss');
    }
    for (let s = 1; s < n; s++) {
      const [a, b] = [upperAt(k, stations[s]!), lowerAt(k, stations[s]!)];
      bar(m.member(a, b, strut, steel, {}, 'truss'), cls.web(s), EA(profileArea(WEB_STRUT), STEEL.e));
      m.member(a, upperAt(next, stations[s]!), tie, steel, {}, 'truss');
      m.member(b, lowerAt(next, stations[s]!), tie, steel, {}, 'truss');
    }
    const [ui, li] = [upperAt(k, 0), lowerAt(k, 0)];
    if (o.hub === 'drum') {
      bar(m.member(ui, upperAt(next, 0), drum, steel), cls.ring, EA(profileArea(DRUM), STEEL.e));
      bar(m.member(li, lowerAt(next, 0), drum, steel), cls.ringLower, EA(profileArea(DRUM), STEEL.e));
      bar(m.member(ui, li, drum, steel), cls.post, EA(profileArea(DRUM), STEEL.e));
      bar(m.member(ui, lowerAt(next, 0), tie, steel, {}, 'truss'), cls.diag, EA(profileArea(TIE), STEEL.e));
    } else {
      bar(m.member(ui, upperAt(next, 0), ringCable, wire), cls.ring, EA(4 * o.area));
      bar(m.member(li, lowerAt(next, 0), ringCable, wire), cls.ringLower, EA(4 * o.area));
      bar(m.member(ui, li, strut, steel), cls.post, EA(profileArea(WEB_STRUT), STEEL.e));
    }
    const [uo, lo] = [upperAt(k, 1), lowerAt(k, 1)];
    held.add(uo).add(lo);
    m.member(uo, upperAt(next, 1), ringSec, conc);
    m.member(lo, lowerAt(next, 1), ringSec, conc);
    const base = pt(k, o.outer, 0);
    m.support(base, 'fixed3d');
    m.member(base, lo, col, conc);
    m.member(lo, uo, col, conc);
    if (o.stands) {
      const st = o.stands, top = along(1, o.lower, o.bowLower);
      const rs = range(st.bays + 1).map((q) => st.front[0] + ((o.outer - st.front[0]) * q) / st.bays);
      const zs = rs.map((r) => st.front[1] + ((top - st.front[1]) * (r - st.front[0])) / (o.outer - st.front[0]));
      const width = (r: number) => (2 * Math.PI * r) / o.radials;
      for (let q = 0; q < rs.length; q++) {
        if (q < rs.length - 1) {
          const ground = pt(k, rs[q]!, 0);
          m.support(ground, 'fixed3d');
          m.member(ground, pt(k, rs[q]!, zs[q]!), standCol, conc);
          m.member(pt(k, rs[q]!, zs[q]!), pt(next, rs[q]!, zs[q]!), standBeam, conc);
        }
        if (q === 0) continue;
        const el = m.member(pt(k, rs[q - 1]!, zs[q - 1]!), pt(k, rs[q]!, zs[q]!), raker, conc);
        const dr = rs[q]! - rs[q - 1]!, len = Math.hypot(dr, zs[q]! - zs[q - 1]!), w = width((rs[q]! + rs[q - 1]!) / 2) * dr / len;
        m.global(el, c.D, { z: -st.terraces * w });
        m.global(el, c.L!, { z: -st.crowd * w });
      }
    }
    const du = (o.outer - o.inner) / n;
    stations.slice(0, -1).forEach((u, s) => roofNode(m, c, upperAt(k, u), (s === 0 ? du / 2 : du) * (2 * Math.PI * radius(u)) / o.radials, o.cladding));
  }
  const t = classSelfStress(m, stressed, cls.diag + 1, held, o.pretension);
  for (const [el, k] of stressed) m.strain(el, c.P!, -t[k]! / areas.get(el)!);
  roofCombinations(m, c);
  return m;
}

export const WHEEL: WheelSpec = {
  title: 'Cubierta rueda de bicicleta',
  header: [
    'An 80 m round roof on 36 radial cable trusses between two concrete compression rings on 36 columns and a steel drum',
    '10 m across. Each truss is a lens of two cables bowed 2 m apart, with steel struts and diagonals between them, braced in both surfaces.',
  ],
  radials: 36, inner: 5, outer: 40, segments: 8, upper: [23, 22], lower: [17, 18], bowUpper: 2, bowLower: -2,
  pretension: 300, area: 1.2e-3, cladding: 0.3, hub: 'drum',
};

export const STADIUM_RING: WheelSpec = {
  title: 'Estadio con cubierta de anillo de cables',
  header: [
    'Concrete stands on 48 raker frames under a roof 40 m deep around a 140 m opening: radial cable trusses between two concrete',
    'compression rings on the outer columns and two tension rings of cable at the inner edge, held 8 m apart by struts, with steel posts and diagonals between.',
  ],
  radials: 48, inner: 70, outer: 110, segments: 8, upper: [30, 34], lower: [22, 18], bowUpper: -2, bowLower: 2,
  pretension: 600, area: 2e-3, cladding: 0.3, hub: 'rings',
  stands: { front: [66, 1], bays: 5, terraces: 4, crowd: CROWD },
};

export const HANGING = { span: 60, width: 48, sag: 6, s: 3, edge: 15, bay: 6, back: 12, cladding: 1.8, beam: 'IPE 200', brace: 'CHS 76.2x3.2', area: 2.1e-3, backstay: 2.5e-3 };

function hangingRoof(): Model {
  const o = HANGING;
  const m = new Model('Cubierta colgante cilíndrica', [
    `Cables every ${o.s} m over a ${o.span} m span with a ${o.sag} m sag, between two concrete edge beams on columns every ${o.bay} m`,
    `held back by stays to ground anchors. ${o.beam} beams across the cables every ${o.s} m spread the loads; a roof of ${o.cladding} kN/m² keeps the cables taut,`,
    'and a concrete fascia along each free edge weighs as much as half a strip of roof, so the edge cables hang like the rest.',
  ]);
  const wire = m.material('Cable de acero', STRAND);
  const steel = m.material('Acero F-24', STEEL);
  const conc = m.material('Hormigón H-30', concrete(30));
  const cable = strand(m, o.area, true), stay = strand(m, o.backstay, true);
  const across = m.profile(o.beam), brace = m.profile(o.brace);
  const beam = m.rect('V 120×100', 1.2, 1), col = m.rect('C 80×80', 0.8, 0.8);
  const c = roofCases(m, true, true, false, LR.heavy);
  const z = (x: number) => o.edge - 4 * o.sag * (x / o.span) * (1 - x / o.span);
  const nx = o.span / o.s, ny = o.width / o.s;
  const beamWeight = (profileArea(o.beam) * STEEL.rho) / o.s;
  const H = ((o.cladding + beamWeight) * o.s * o.span ** 2) / (8 * o.sag);
  const at = (i: number, j: number) => m.node(i * o.s, j * o.s, z(i * o.s));
  for (const j of range(ny + 1)) {
    const edgeCable = j === 0 || j === ny, share = edgeCable ? 0.5 : 1;
    for (const i of range(nx)) {
      const el = m.member(at(i, j), at(i + 1, j), cable, wire);
      const len = Math.hypot(o.s, z((i + 1) * o.s) - z(i * o.s));
      m.strain(el, c.P!, -(H * len) / o.s / (STRAND.e * 1000 * o.area));
      if (j === 0 || j === ny - 1) m.member(at(i, j + (i % 2)), at(i + 1, j + 1 - (i % 2)), brace, steel, {}, 'truss');
    }
    for (const i of range(nx + 1).slice(1, -1)) {
      const node = at(i, j), area = o.s * o.s * share;
      m.nodal(node, c.D, { fz: -o.cladding * o.s * o.s });
      const x = i * o.s, mid = x === o.span / 2 ? 0.5 : 1;
      if (x <= o.span / 2) m.nodal(node, c.Lr, { fz: -c.lr * area * mid });
      if (x >= o.span / 2) m.nodal(node, c.otherHalf!, { fz: -c.lr * area * mid });
      m.nodal(node, c.W, { fz: CABLE_ROOF_SUCTION * area });
      if (j < ny) m.member(node, at(i, j + 1), across, steel);
    }
  }
  for (const [x, out] of [[0, -o.back], [o.span, o.span + o.back]] as const) {
    for (const j of range(ny)) m.member(m.node(x, j * o.s, o.edge), m.node(x, (j + 1) * o.s, o.edge), beam, conc);
    for (const y of range(o.width / o.bay + 1).map((k) => k * o.bay)) {
      const base = m.node(x, y, 0), anchor = m.node(out, y, 0);
      m.support(base, 'fixed3d');
      m.support(anchor, 'pinned3d');
      m.member(base, m.node(x, y, o.edge), col, conc);
      const el = m.member(m.node(x, y, o.edge), anchor, stay, wire);
      const share = (y === 0 || y === o.width ? o.bay / 2 + o.s / 2 : o.bay) / o.s;
      m.strain(el, c.P!, -(H * share * Math.hypot(o.back, o.edge)) / o.back / (STRAND.e * 1000 * o.backstay));
    }
  }
  roofCombinations(m, c, true);
  return m;
}

export const GEIGER = { radials: 16, outer: 60, ring: 20, hoops: [[45, 22, 14], [30, 24, 17], [15, 25.5, 19.5]] as Array<[number, number, number]>, hub: [6, 26.5, 21] as [number, number, number], cladding: 0.3, prestress: 3000 };
const GEIGER_POST = 'CHS 273x11.1';

function geigerDome(): Model {
  const o = GEIGER;
  const m = new Model('Cúpula tensegrity Geiger', [
    `A ${2 * o.outer} m cable dome after Geiger: ${o.radials} ridge cables from a concrete compression ring to a central tension`,
    'ring, over three rings of steel struts held by diagonal cables and hoops. A fabric roof between the ridges.',
  ]);
  const wire = m.material('Cable de acero', STRAND);
  const steel = m.material('Acero F-24', STEEL);
  const conc = m.material('Hormigón H-30', concrete(30));
  const A = { ridge: 3.5e-3, diag: 2.5e-3, hoop: 5e-3 };
  const ridge = strand(m, A.ridge, true), diag = strand(m, A.diag, true), hoop = strand(m, A.hoop, true);
  const post = m.profile(GEIGER_POST), ring = m.rect('V 150×120', 1.5, 1.2), col = m.rect('C 80×80', 0.8, 0.8);
  const c = roofCases(m);
  const pt = (k: number, r: number, z: number) => { const t = (2 * Math.PI * k) / o.radials; return m.node(r * Math.cos(t), r * Math.sin(t), z); };
  const levels = [...o.hoops, o.hub];
  const radii = [o.outer, ...levels.map(([r]) => r), 0];
  const stressed: Array<[number, number]> = [];
  const ea = new Map<number, number>();
  const bar = (el: number, k: number, e: number) => { stressed.push([el, k]); ea.set(el, e); };
  const EA = (a: number) => STRAND.e * 1000 * a;
  const held = new Set<number>();
  for (let k = 0; k < o.radials; k++) {
    const next = (k + 1) % o.radials;
    const edge = pt(k, o.outer, o.ring);
    held.add(edge);
    m.member(edge, pt(next, o.outer, o.ring), ring, conc);
    const base = pt(k, o.outer, 0);
    m.support(base, 'fixed3d');
    m.member(base, edge, col, conc);
    let above = edge;
    levels.forEach(([r, top, bot], i) => {
      const [t, b] = [pt(k, r, top), pt(k, r, bot)];
      bar(m.member(above, t, ridge, wire), 4 * i, EA(A.ridge));
      bar(m.member(above, b, diag, wire), 4 * i + 1, EA(A.diag));
      bar(m.member(t, b, post, steel), 4 * i + 2, STEEL.e * 1000 * profileArea(GEIGER_POST));
      bar(m.member(b, pt(next, r, bot), hoop, wire), 4 * i + 3, EA(A.hoop));
      if (i === levels.length - 1) bar(m.member(t, pt(next, r, top), hoop, wire), 4 * levels.length, EA(A.hoop));
      const [outer, inner] = [(radii[i]! + r) / 2, (r + radii[i + 2]!) / 2];
      roofNode(m, c, t, (Math.PI * (outer ** 2 - inner ** 2)) / o.radials, o.cladding);
      above = t;
    });
  }
  const t = classSelfStress(m, stressed, 4 * levels.length + 1, held, o.prestress);
  for (const [el, k] of stressed) m.strain(el, c.P!, -t[k]! / ea.get(el)!);
  roofCombinations(m, c);
  return m;
}

export const NEEDLE = { modules: 6, radius: 1.2, height: 3.2, rise: 2.4, shortening: 0.002, prestress: 200, pressure: 0.9, cf: 1.2, cable: 3e-4, strut: 'CHS 127x6.35' };

function tensegrityTower(): Model {
  const o = NEEDLE;
  const m = new Model('Torre tensegrity', [
    `${o.modules} triangular tensegrity prisms about ${o.height} m tall and ${2 * o.radius} m across, each starting ${o.rise} m above the one below and`,
    'turned 60° on it, tied to it by saddle cables at the top and by cables between their feet: steel struts that touch only cables.',
  ]);
  const wire = m.material('Cable de acero', STRAND);
  const steel = m.material('Acero F-24', STEEL);
  const cable = strand(m, o.cable, true), strut = m.profile(o.strut);
  const D = m.case('D', 'Peso propio');
  const P = m.case('D', 'Pretensado de los cables');
  const W = m.case('W', 'Viento X');
  const start: P3[] = [];
  const index = new Map<string, number>();
  const node = (k: number, top: boolean, i: number) => {
    const key = `${k},${top},${i}`;
    if (!index.has(key)) {
      const t = ((k * 60 + (top ? 30 : 0) + 120 * i) * Math.PI) / 180;
      index.set(key, start.length);
      start.push([o.radius * Math.cos(t), o.radius * Math.sin(t), k * o.rise + (top ? o.height : 0)]);
    }
    return index.get(key)!;
  };
  const links: Array<{ i: number; j: number; strut: boolean }> = [];
  for (let k = 0; k < o.modules; k++) {
    for (let i = 0; i < 3; i++) {
      links.push({ i: node(k, false, i), j: node(k, true, (i + 1) % 3), strut: true });
      links.push({ i: node(k, false, i), j: node(k, true, i), strut: false });
      if (k === 0) links.push({ i: node(k, false, i), j: node(k, false, (i + 1) % 3), strut: false });
      links.push({ i: node(k, true, i), j: node(k, true, (i + 1) % 3), strut: false });
      if (k + 1 < o.modules) {
        links.push({ i: node(k, true, i), j: node(k + 1, false, i), strut: false });
        links.push({ i: node(k, true, i), j: node(k + 1, false, (i + 2) % 3), strut: false });
        links.push({ i: node(k, false, i), j: node(k + 1, false, i), strut: false });
        links.push({ i: node(k, false, (i + 1) % 3), j: node(k + 1, false, i), strut: false });
      }
    }
  }
  const eaStrut = STEEL.e * 1000 * profileArea(o.strut), eaCable = STRAND.e * 1000 * o.cable;
  const length = (l: { i: number; j: number }) => Math.hypot(...[0, 1, 2].map((c) => start[l.j]![c]! - start[l.i]![c]!));
  const base = new Set([node(0, false, 0), node(0, false, 1), node(0, false, 2)]);
  let found = { nodes: start, forces: [] as number[], residual: Infinity };
  for (let pass = 0; pass < 4; pass++) {
    const bars: FormBar[] = links.map((l) => ({ i: l.i, j: l.j, ea: l.strut ? eaStrut : eaCable, rest: length(l) * (l.strut ? 1 : 1 - o.shortening) }));
    found = formFind(start, bars, base);
    const slack = links.filter((l, k) => !l.strut && found.forces[k]! <= 0);
    if (!slack.length) break;
    for (const l of slack) links.splice(links.indexOf(l), 1);
  }
  if (found.residual > 1e-6) throw new Error(`tensegrity tower: form finding left a residual of ${found.residual} kN`);
  const scale = -o.prestress / Math.min(...found.forces.filter((_, k) => links[k]!.strut).map((f) => -f)) * -1;
  const ids = found.nodes.map((p) => m.node(...p));
  for (const k of base) m.support(ids[k]!, 'pinned3d');
  links.forEach((l, k) => {
    const t = found.forces[k]! * scale;
    if (l.strut ? t >= 0 : t <= 0) throw new Error(`tensegrity tower: bar ${k} carries ${t} kN`);
    const el = l.strut ? m.member(ids[l.i]!, ids[l.j]!, strut, steel, {}, 'truss') : m.member(ids[l.i]!, ids[l.j]!, cable, wire);
    m.strain(el, P, -t / (l.strut ? eaStrut : eaCable));
    m.global(el, W, { x: o.pressure * o.cf * (l.strut ? 0.127 : 2 * Math.sqrt(o.cable / Math.PI)) });
  });
  m.combination('1.4 D + P', [[D, 1.4], [P, 1]]);
  m.combination('1.2 D + 1.0 W + P', [[D, 1.2], [W, 1], [P, 1]]);
  m.combination('0.9 D + 1.0 W + P', [[D, 0.9], [W, 1], [P, 1]]);
  m.combination('D + W + P', [[D, 1], [W, 1], [P, 1]]);
  m.setting('analysis', { selfWeight: [GRAVITY(D)], perCombination: 'pdelta', referenceCases: [P] });
  if (process.env.DEBUG_SS) console.log('tower forces', found.forces.map((f) => (f * scale).toFixed(0)).join(' '), 'residual', found.residual);
  return m;
}

export const CABLE_EXAMPLES: Record<string, () => string> = {
  'pro-cable-net-saddle': () => saddleNet().text(),
  'pro-cable-wheel': () => cableWheel(WHEEL).text(),
  'pro-stadium-cable-ring': () => cableWheel(STADIUM_RING).text(),
  'pro-hanging-roof': () => hangingRoof().text(),
  'pro-geiger-dome': () => geigerDome().text(),
  'pro-tensegrity-tower': () => tensegrityTower().text(),
};
