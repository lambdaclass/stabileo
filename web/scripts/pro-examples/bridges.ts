/**
 * The library's truss bridges: a steel truss in two planes, a concrete deck on stringers and floor
 * beams, and the loads and combinations of AASHTO LRFD: HL-93 (3.6.1.2) with its dynamic allowance
 * on the truck (3.6.2) and the multiple presence factor (3.6.1.1.2), Strength I and Service I
 * (Table 3.4.1-1).
 */
import { Model, STEEL, GRAVITY, concrete, type Vec } from './model';

export const STEEL36 = { ...STEEL, fy: 360, fu: 520, gradeId: 'iram-f36' };

type XZ = [number, number];
type Role = 'top' | 'bottom' | 'vertical' | 'diagonal' | 'post';
export interface Plane { members: Array<[XZ, XZ, Role]>; bearings: XZ[]; top: XZ[]; bottom: XZ[] }

const chord = (pts: XZ[], role: Role) => pts.slice(1).map((p, k): [XZ, XZ, Role] => [pts[k]!, p, role]);

/** A Pratt truss of n panels, its top chord at h(i): a Parker when h varies. Diagonals slope down toward midspan. */
export function pratt(n: number, p: number, h: (i: number) => number): Plane {
  const B = Array.from({ length: n + 1 }, (_, i): XZ => [i * p, 0]);
  const T = Array.from({ length: n - 1 }, (_, k): XZ => [(k + 1) * p, h(k + 1)]);
  const members = [...chord(B, 'bottom'), ...chord(T, 'top')];
  members.push([B[0]!, T[0]!, 'post'], [B[n]!, T[n - 2]!, 'post']);
  for (let i = 1; i < n; i++) members.push([B[i]!, T[i - 1]!, 'vertical']);
  for (let i = 1; i < n - 1; i++) members.push(i < n / 2 ? [T[i - 1]!, B[i + 1]!, 'diagonal'] : [T[i]!, B[i]!, 'diagonal']);
  return { members, bearings: [B[0]!, B[n]!], top: T, bottom: B };
}

/** A K truss: every interior vertical split at mid-height, its halves braced to the next vertical out. */
export function kTruss(n: number, p: number, h: number): Plane {
  const B = Array.from({ length: n + 1 }, (_, i): XZ => [i * p, 0]);
  const T = Array.from({ length: n - 1 }, (_, k): XZ => [(k + 1) * p, h]);
  const M = (i: number): XZ => [i * p, h / 2];
  const members = [...chord(B, 'bottom'), ...chord(T, 'top')];
  members.push([B[0]!, T[0]!, 'post'], [B[n]!, T[n - 2]!, 'post'], [B[1]!, T[0]!, 'vertical'], [B[n - 1]!, T[n - 2]!, 'vertical']);
  for (let i = 2; i <= n - 2; i++) {
    members.push([B[i]!, M(i), 'vertical'], [M(i), T[i - 1]!, 'vertical']);
    const out = i <= n / 2 ? i - 1 : i + 1;
    if (i === n / 2) { members.push([M(i), T[i - 2]!, 'diagonal'], [M(i), B[i - 1]!, 'diagonal'], [M(i), T[i]!, 'diagonal'], [M(i), B[i + 1]!, 'diagonal']); continue; }
    members.push([M(i), T[out - 1]!, 'diagonal'], [M(i), B[out]!, 'diagonal']);
  }
  return { members, bearings: [B[0]!, B[n]!], top: T, bottom: B };
}

/**
 * A Baltimore truss: a Pratt of n/2 main panels of 2p, each main diagonal met at mid-height by a
 * vertical from the floor beam between up to the top chord, and by a sub-strut to the next main panel point.
 */
export function baltimore(n: number, p: number, h: number): Plane {
  const B = Array.from({ length: n + 1 }, (_, i): XZ => [i * p, 0]);
  const T = (i: number): XZ => [i * p, h];
  const members = chord(B, 'bottom');
  for (let i = 2; i < n - 2; i++) members.push([T(i), T(i + 1), 'top']);
  members.push([B[0]!, T(2), 'post'], [B[n]!, T(n - 2), 'post']);
  for (let i = 2; i <= n - 2; i += 2) members.push([B[i]!, T(i), 'vertical']);
  members.push([B[1]!, [p, h / 2], 'vertical'], [B[n - 1]!, [(n - 1) * p, h / 2], 'vertical']);
  for (let i = 2; i < n - 2; i += 2) {
    const left = i < n / 2, mid: XZ = [(i + 1) * p, h / 2];
    members.push(left ? [T(i), mid, 'diagonal'] : [T(i + 2), mid, 'diagonal']);
    members.push(left ? [mid, B[i + 2]!, 'diagonal'] : [mid, B[i]!, 'diagonal']);
    members.push([B[i + 1]!, mid, 'vertical'], [mid, T(i + 1), 'vertical']);
    members.push(left ? [mid, T(i + 2), 'diagonal'] : [mid, T(i), 'diagonal']);
  }
  return { members, bearings: [B[0]!, B[n]!], top: Array.from({ length: n - 3 }, (_, k) => T(k + 2)), bottom: B };
}

/** A deck Warren: the deck on the top chord, diagonals down to a bottom chord offset half a panel, and end posts to the bearings. */
export function warrenDeck(n: number, p: number, h: number): Plane {
  const T = Array.from({ length: n + 1 }, (_, i): XZ => [i * p, h]);
  const B: XZ[] = [[0, 0], ...Array.from({ length: n }, (_, i): XZ => [(i + 0.5) * p, 0]), [n * p, 0]];
  const members = [...chord(T, 'top'), ...chord(B, 'bottom')];
  members.push([B[0]!, T[0]!, 'post'], [B[n + 1]!, T[n]!, 'post']);
  for (let i = 0; i < n; i++) members.push([T[i]!, B[i + 1]!, 'diagonal'], [B[i + 1]!, T[i + 1]!, 'diagonal']);
  return { members, bearings: [B[0]!, B[n + 1]!], top: T, bottom: B };
}

/** The plane raised by dz. */
export function raised(pl: Plane, dz: number): Plane {
  const up = ([x, z]: XZ): XZ => [x, z + dz];
  return { members: pl.members.map(([a, c, r]) => [up(a), up(c), r]), bearings: pl.bearings.map(up), top: pl.top.map(up), bottom: pl.bottom.map(up) };
}

/** A Pratt continuous over `spans` spans of n panels: verticals over the interior bearings, each diagonal's top end on the side of the nearer bearing. */
export function continuousPratt(spans: number, n: number, p: number, h: number): Plane {
  const N = spans * n;
  const B = Array.from({ length: N + 1 }, (_, i): XZ => [i * p, 0]);
  const T = (i: number): XZ => [i * p, h];
  const members = chord(B, 'bottom');
  for (let i = 1; i < N - 1; i++) members.push([T(i), T(i + 1), 'top']);
  members.push([B[0]!, T(1), 'post'], [B[N]!, T(N - 1), 'post']);
  for (let i = 1; i < N; i++) members.push([B[i]!, T(i), i % n ? 'vertical' : 'post']);
  for (let i = 1; i < N - 1; i++) {
    members.push(i % n < n / 2 ? [T(i), B[i + 1]!, 'diagonal'] : [T(i + 1), B[i]!, 'diagonal']);
  }
  const bearings = Array.from({ length: spans + 1 }, (_, s) => B[s * n]!);
  return { members, bearings, top: Array.from({ length: N - 1 }, (_, k) => T(k + 1)), bottom: B };
}

export interface Lanes { bands: Array<[number, number]>; wheels: number[][] }
/** Two 3.6 m design lanes between barriers at ±3.6: the 3 m lane load and the truck's wheel lines in each. */
export const TWO_LANES: Lanes = { bands: [[-3.6, -0.6], [0.6, 3.6]], wheels: [[-3.0, -1.2], [1.2, 3.0]] };
export const ROAD_Y = [-4, -3.6, -3.0, -1.2, -0.6, 0, 0.6, 1.2, 3.0, 3.6, 4];

/** `composite`: the slab on steel stringers, which work with it; the concrete sheets leave such a deck to its own rules. */
export interface DeckSpec { length: number; dx: number; ys: number[]; z: number; slab: number; floorBeams: number[]; floorSpan: [number, number]; stringers: number[]; stringerOffset?: number; plateOnly?: boolean; composite?: boolean }
export interface Panel { id: number; key: string; x: number; y: number; w: number }

/**
 * The deck slab as a plate a cell between floor beams and the lines its loads change on, so each
 * carries its loads whole and is meshed at the solve; stringers cut every dx, where the wheels stand.
 */
export function deck(m: Model, s: DeckSpec, mats: { concrete: number; steel: number }, secs: { stringer: number; floorBeam: number }): Panel[] {
  const xs = [...new Set([0, ...s.floorBeams, s.length])].sort((a, b) => a - b);
  const panels: Panel[] = [];
  const mesh = { size: 0.75, element: 'quad', followMembers: true, pattern: 'rect', sizeV: 0.75 };
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < s.ys.length; j++) {
    const [x0, x1, y0, y1] = [xs[i - 1]!, xs[i]!, s.ys[j - 1]!, s.ys[j]!];
    const nodes = [m.node(x0, y0, s.z), m.node(x1, y0, s.z), m.node(x1, y1, s.z), m.node(x0, y1, s.z)];
    const surface = { loops: [4], materialId: mats.concrete, thickness: s.slab, mesh, edgeSupports: [] };
    const key = `${i}.${j}`;
    const id = m.group('physicalMember', `Losa ${key}`, { nodes }, { kind: 'slab', typology: s.composite ? 'composite' : 'solid', provenance: 'declared', surface });
    panels.push({ id, key, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: y1 - y0 });
  }
  if (s.plateOnly) return panels;
  const at = (x: number, y: number): Vec => ({ x, y, z: s.z });
  const below = s.stringerOffset ? { offset: { frame: 'global', i: { x: 0, y: 0, z: -s.stringerOffset }, j: { x: 0, y: 0, z: -s.stringerOffset } } } : {};
  for (const y of s.stringers) m.line(at(0, y), at(s.length, y), secs.stringer, mats.steel, Math.round(s.length / s.dx), below);
  for (const x of s.floorBeams) m.line(at(x, s.floorSpan[0]), at(x, s.floorSpan[1]), secs.floorBeam, mats.steel, 1);
  return panels;
}

export const onPlate = (m: Model, panel: Panel, caseId: number, q: number, label: string) =>
  m.group('floorLoad', `${label} · ${panel.key}`, {}, { caseId, q: Number(q.toPrecision(10)), target: { by: 'group', groupId: panel.id }, distribution: 'slab' });

/** Load cases and combinations for a road deck: DC with self-weight and barriers, DW, and HL-93 placed for moment and for shear. */
export function roadLoads(m: Model, panels: Panel[], o: { z: number; dx: number; length: number; lanes: Lanes; barrier: number; spans?: Array<[number, number]>; halfSpan?: boolean; ps?: number }) {
  const DC = m.case('D', 'Cargas permanentes (DC)');
  const DW = m.case('D', 'Carpeta de rodamiento (DW)');
  const road = Math.max(...o.lanes.bands.map(([, b]) => b));
  for (const q of panels) {
    if (Math.abs(q.y) > road) onPlate(m, q, DC, o.barrier / q.w, 'DC');
    else onPlate(m, q, DW, 1.1, 'DW');
  }
  const spans = o.spans ?? [[0, o.length]];
  const wheel = (c: number, x: number, y: number, kN: number) => wheelLoad(m, o, c, x, y, kN);
  const truck = (c: number, lanes: number[], axles: Array<[number, number]>, factor: number) => {
    for (const l of lanes) for (const [x, kN] of axles) for (const y of o.lanes.wheels[l]!) wheel(c, x, y, (kN / 2) * 1.33 * factor);
  };
  const lane = (c: number, lanes: number[], loaded: Array<[number, number]>, factor: number, label: string) => {
    for (const q of panels) if (loaded.some(([a, b]) => q.x > a && q.x < b) && lanes.some((l) => q.y > o.lanes.bands[l]![0] && q.y < o.lanes.bands[l]![1])) onPlate(m, q, c, 3.1 * factor, label);
  };
  const [s0, s1] = spans[0]!, mid = (s0 + s1) / 2;
  const both = o.lanes.bands.map((_, k) => k);
  const centre = m.case('L', 'HL-93 a centro de luz');
  truck(centre, both, [[mid - 4.3, 145], [mid, 145], [mid + 4.3, 35]], 1);
  lane(centre, both, [spans[0]!], 1, 'LL1');
  const single = m.case('L', 'HL-93 a centro de luz, un carril');
  truck(single, [0], [[mid - 4.3, 145], [mid, 145], [mid + 4.3, 35]], 1.2);
  lane(single, [0], [spans[0]!], 1.2, 'LL2');
  const end = m.case('L', 'HL-93 junto al apoyo');
  truck(end, both, [[s0 + 1, 145], [s0 + 5.3, 145], [s0 + 9.6, 35]], 1);
  lane(end, both, [spans[0]!], 1, 'LL3');
  const live = [centre, single, end];
  if (spans.length > 1) {
    const support = m.case('L', 'HL-93 sobre el apoyo interior');
    const x = spans[0]![1];
    for (const t of [x - 15, x + 15]) truck(support, both, [[t - 4.3, 145], [t, 145], [t + 4.3, 35]], 0.9);
    lane(support, both, spans.slice(0, 2), 0.9, 'LL4');
    live.push(support);
  }
  if (o.halfSpan) {
    const half = m.case('L', 'HL-93 en media luz');
    const q = s0 + (s1 - s0) / 4;
    truck(half, both, [[q - 4.3, 145], [q, 145], [q + 4.3, 35]], 1);
    lane(half, both, [[s0, mid]], 1, `LL${live.length + 1}`);
    live.push(half);
  }
  combinations(m, DC, DW, live, 1.75, o.ps);
  return { DC };
}

/** A wheel load at (x, y) on a stringer line, shared by the two stations either side of it; none off the deck. */
export function wheelLoad(m: Model, o: { z: number; dx: number; length: number }, c: number, x: number, y: number, kN: number) {
  if (x < 0 || x > o.length) return;
  const k = Math.min(Math.floor(x / o.dx), Math.round(o.length / o.dx) - 1), t = x / o.dx - k;
  m.nodal(m.node(k * o.dx, y, o.z), c, { fz: -kN * (1 - t) });
  m.nodal(m.node((k + 1) * o.dx, y, o.z), c, { fz: -kN * t });
}

/** Strength I and Service I over each live case; a prestress case `ps` enters both at 1.0 (Table 3.4.1-2), with Service III (0.8 LL) for its tension check. */
export function combinations(m: Model, DC: number, DW: number, live: number[], factor = 1.75, ps?: number) {
  const PS: Array<[number, number]> = ps ? [[ps, 1]] : [];
  const tag = ps ? ' + PS' : '';
  live.forEach((L, k) => m.combination(`1.25 DC + 1.50 DW + ${factor.toFixed(2)} LL${k + 1}${tag}`, [[DC, 1.25], [DW, 1.5], [L, factor], ...PS]));
  live.forEach((L, k) => m.combination(`DC + DW + LL${k + 1}${tag}`, [[DC, 1], [DW, 1], [L, 1], ...PS], true));
  if (ps) live.forEach((L, k) => m.combination(`DC + DW + 0.80 LL${k + 1} + PS`, [[DC, 1], [DW, 1], [L, 0.8], ...PS], true));
}

export interface TrussSections { post: string; top: string; bottom: string; vertical: string; diagonal: string; floorBeam: string; stringer: string; strut: string; brace: string }

/**
 * A two-plane truss bridge `width` apart. Through: the deck on the bottom chords, laterals and
 * struts between the top chords and portals at the end posts. Deck: the deck on the top chords and
 * cross-frames between the planes.
 */
export function trussBridge(m: Model, plane: Plane, o: { width: number; kind: 'through' | 'deck'; secs: TrussSections; dx: number; length: number; deck?: { ys: number[]; stringers: number[]; slab: number }; onPiers?: boolean }) {
  const steel = m.material('Acero F-36', STEEL36);
  const hc = m.material('Hormigón H-30', concrete(30));
  const sec = Object.fromEntries(Object.entries(o.secs).map(([k, v]) => [k, m.profile(v)])) as Record<keyof TrussSections, number>;
  const b = o.width / 2, zDeck = o.kind === 'through' ? plane.bottom[0]![1] : Math.max(...plane.top.map(([, z]) => z));
  const deckChord = o.kind === 'through' ? plane.bottom : plane.top;
  const d = o.deck ?? { ys: ROAD_Y, stringers: [-3.0, -1.2, 1.2, 3.0], slab: 0.2 };
  const panels = deck(m, { length: o.length, dx: o.dx, ys: d.ys, z: zDeck, slab: d.slab, floorBeams: deckChord.map(([x]) => x), floorSpan: [-b, b], stringers: d.stringers, composite: true }, { concrete: hc, steel }, { stringer: sec.stringer, floorBeam: sec.floorBeam });
  const P = (x: number, y: number, z: number): Vec => ({ x, y, z });
  for (const y of [-b, b]) for (const pts of plane.members) for (const [x, z] of pts.slice(0, 2) as XZ[]) m.node(x, y, z);
  for (const y of [-b, b]) for (const [a, c, role] of plane.members) m.line(P(a[0], y, a[1]), P(c[0], y, c[1]), sec[role], steel, 1);
  const other = o.kind === 'through' ? plane.top : plane.bottom;
  for (const [x, z] of other) m.line(P(x, -b, z), P(x, b, z), sec.strut, steel, 1);
  for (let k = 1; k < other.length; k++) {
    const [x0, z0] = other[k - 1]!, [x1, z1] = other[k]!;
    m.line(P(x0, -b, z0), P(x1, b, z1), sec.brace, steel, 1, {}, 'truss');
    m.line(P(x0, b, z0), P(x1, -b, z1), sec.brace, steel, 1, {}, 'truss');
  }
  if (o.kind === 'deck') for (const [x, z] of plane.top) if (other.every(([xo]) => Math.abs(xo - x) > 1e-6)) {
    const below = other.reduce((p, c) => (Math.abs(c[0] - x) < Math.abs(p[0] - x) ? c : p));
    m.line(P(x, -b, z), P(below[0], b, below[1]), sec.brace, steel, 1, {}, 'truss');
  }
  if (!o.onPiers) plane.bearings.forEach(([x, z], k) => { for (const y of [-b, b]) m.bearing(m.node(x, y, z), { tx: k === 0, ty: y < 0 }); });
  return { panels, zDeck };
}

export function bridgeSettings(m: Model, DC: number, pdelta = true) {
  m.setting('analysis', { selfWeight: [GRAVITY(DC)], ...(pdelta ? { perCombination: 'pdelta' } : {}) });
}
