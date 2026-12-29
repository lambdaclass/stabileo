/**
 * Writes the gallery's La Bombonera (`src/lib/templates/fixtures/la-bombonera.json`).
 *
 *   npx vite-node scripts/build-bombonera.ts
 *
 * Three stands of three tiers each wrap the pitch on its west, south and east sides, turning the
 * corners on radial frames; the north side has a lower tier and the boxes, a five-storey frame.
 * Every frame is the same section in its own plane: columns at fixed distances from the pitch,
 * rakers along the tiers, ring beams between frames and the tiers' slabs between rakers. The plane
 * y = 0 halves the pitch with a frame on it, so the south half mirrors onto the north
 * (`src/lib/data/bombonera.ts`). The tiers' and boxes' loads are the example's (`pro-example-fixes.ts`).
 */
import { writeFileSync } from 'node:fs';

type P = { x: number; y: number; z: number };
const r = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
const key = (v: number) => (Math.abs(v) < 1e-6 ? '0' : v.toFixed(6));

const nodes: Array<{ id: number } & P> = [];
const nodeAt = new Map<string, number>();
/** Coordinates kept whole: a corner bay is planar only to the last digit, and the solve checks its shells at that. */
const node = (p: P): number => {
  const q = { x: r(p.x), y: r(p.y), z: r(p.z) };
  const k = `${key(q.x)},${key(q.y)},${key(q.z)}`;
  let id = nodeAt.get(k);
  if (!id) { id = nodes.length + 1; nodes.push({ id, ...q }); nodeAt.set(k, id); }
  return id;
};

const sections: Array<Record<string, unknown> & { id: number; name: string }> = [];
const rect = (name: string, b: number, h: number) => {
  const [s, l] = b < h ? [b, h] : [h, b];
  const j = l * s ** 3 * (1 / 3 - 0.21 * (s / l) * (1 - s ** 4 / (12 * l ** 4)));
  const id = sections.length + 1;
  sections.push({ id, name, shape: 'rect', b, h, a: r(b * h), iy: Number((b * h ** 3 / 12).toPrecision(8)), iz: Number((h * b ** 3 / 12).toPrecision(8)), j: Number(j.toPrecision(8)) });
  return id;
};

const SEC = {
  column: rect('C 60×60', 0.6, 0.6),
  tall: rect('C 80×80', 0.8, 0.8),
  raker: rect('VR 40×100', 0.4, 1.0),
  ring: rect('V 30×70', 0.3, 0.7),
  tie: rect('V 30×60', 0.3, 0.6),
  boxColumn: rect('C 50×50', 0.5, 0.5),
  boxBeam: rect('V 25×55', 0.25, 0.55),
};
const MAT = 1;
const TIER_SLAB = 0.2, BOX_SLAB = 0.15;

const elements: Array<Record<string, unknown>> = [];
const edges = new Set<string>();
const member = (i: number, j: number, sectionId: number) => {
  if (i === j) return;
  const k = i < j ? `${i}-${j}` : `${j}-${i}`;
  if (edges.has(k)) return;
  edges.add(k);
  elements.push({ id: elements.length + 1, type: 'frame', nodeI: i, nodeJ: j, materialId: MAT, sectionId, hingeStart: false, hingeEnd: false });
};
const chain = (ids: number[], sectionId: number) => { for (let k = 1; k < ids.length; k++) member(ids[k - 1]!, ids[k]!, sectionId); };

const supports: Array<Record<string, unknown>> = [];
const fixed = new Set<number>();
const support = (n: number) => { if (fixed.has(n)) return; fixed.add(n); supports.push({ id: supports.length + 1, nodeId: n, type: 'fixed3d' }); };

const quads: Array<Record<string, unknown>> = [];
const quad = (ns: [number, number, number, number], thickness: number) => quads.push({ id: quads.length + 1, nodes: ns, materialId: MAT, thickness });

/** A tier: from (d0, z0) to (d1, z1) in the frame's plane. */
type Tier = { d0: number; z0: number; d1: number; z1: number };
const zOn = (t: Tier, d: number) => t.z0 + ((d - t.d0) * (t.z1 - t.z0)) / (t.d1 - t.d0);

const LOWER: Tier = { d0: 0, z0: 2.5, d1: 14, z1: 9 };
const MIDDLE: Tier = { d0: 10, z0: 10.5, d1: 24, z1: 18.5 };
const UPPER: Tier = { d0: 20, z0: 20.5, d1: 34, z1: 28.5 };
const STAND = {
  tiers: [LOWER, MIDDLE, UPPER],
  /** Each column line: its distance from the pitch and the tier whose raker it carries at its top. */
  columns: [[0, LOWER], [7, LOWER], [14, MIDDLE], [19, MIDDLE], [24, UPPER], [29, UPPER], [34, UPPER]] as Array<[number, Tier]>,
  /** Lines whose columns stand only on the frames that carry the lower tier. */
  sparse: [0, 7],
  /** Concourses: levels at which radial ties join the columns behind a tier. */
  ties: [[LOWER.z1, 14], [MIDDLE.z1, 24]] as Array<[number, number]>,
};

const NORTH_LOWER: Tier = { d0: 0, z0: 2.5, d1: 10, z1: 7 };
const BOX_FLOORS = [9, 12, 15, 18, 21];
const BOX_ROOF = 24;

/** The slabs' mesh: about 2 m, so a tier's span between frames has three elements and a corner two. */
const MESH = 2.4;
/**
 * In a corner a cell widens outwards with its radius, and MITC4 is withheld when its Jacobian varies more
 * than 10 % (`mitc4Distorted`): a cell starting at radius ρ is kept under 0.19 ρ deep.
 */
const CORNER_R = 8;
const radial = (d: number) => Math.min(MESH, 0.19 * (CORNER_R + d));

type Frame = { o: { x: number; y: number }; n: { x: number; y: number } };
const at = (f: Frame, d: number, z: number): P => ({ x: f.o.x + d * f.n.x, y: f.o.y + d * f.n.y, z });

/** The stations, west end to east end: the west stand north to south, the south-west corner, the south stand, and back up. */
function standFrames(): Frame[] {
  const A = 56, B = 37, R = CORNER_R;
  const frames: Frame[] = [];
  const west = Array.from({ length: 14 }, (_, k) => 46.4 - k * 5.8);
  for (const y of west) frames.push({ o: { x: -A, y }, n: { x: -1, y: 0 } });
  const cx = -(A - R), cy = -(B - R);
  for (let k = 1; k < 10; k++) {
    const a = Math.PI + (k * Math.PI) / 20;
    frames.push({ o: { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) }, n: { x: Math.cos(a), y: Math.sin(a) } });
  }
  for (let x = -48; x <= 48; x += 6) frames.push({ o: { x, y: -B }, n: { x: 0, y: -1 } });
  const east = frames.slice(0, frames.length - 17).reverse().map((f) => ({ o: { x: -f.o.x, y: f.o.y }, n: { x: -f.n.x, y: f.n.y } }));
  return [...frames, ...east];
}

/** The points, each gap cut into equal parts no longer than `step(a)`, a where the gap starts. */
function spread(points: number[], step: number | ((a: number) => number)): number[] {
  const sorted = [...new Set(points)].sort((a, b) => a - b);
  const out = [sorted[0]!];
  for (let k = 1; k < sorted.length; k++) {
    const [a, b] = [sorted[k - 1]!, sorted[k]!];
    const parts = Math.ceil((b - a) / (typeof step === 'number' ? step : step(a)) - 1e-9);
    for (let j = 1; j <= parts; j++) out.push(j === parts ? b : a + ((b - a) * j) / parts);
  }
  return out;
}

/** Nodes from a to b in `parts` equal steps, both ends included. */
function across(a: number, b: number, parts: number): number[] {
  const [p, q] = [nodes[a - 1]!, nodes[b - 1]!];
  return Array.from({ length: parts + 1 }, (_, j) => (j === 0 ? a : j === parts ? b : node({ x: p.x + ((q.x - p.x) * j) / parts, y: p.y + ((q.y - p.y) * j) / parts, z: p.z + ((q.z - p.z) * j) / parts })));
}

/** A planar panel meshed by its rows of nodes, row i beside row i + 1. */
function grid(rows: number[][], thickness: number): void {
  for (let i = 1; i < rows.length; i++) {
    for (let j = 1; j < rows[i]!.length; j++) quad([rows[i - 1]![j - 1]!, rows[i - 1]![j]!, rows[i]![j]!, rows[i]![j - 1]!], thickness);
  }
}

function stands(): void {
  const frames = standFrames();
  const turns = (j: number) => j > 0 && j < frames.length - 1 && [j - 1, j + 1].every((i) => frames[i]!.n.x !== frames[j]!.n.x || frames[i]!.n.y !== frames[j]!.n.y);
  const intoCorner = (k: number) => { let i = 0; while (turns(k - i - 1)) i++; return i; };
  /** Where the frames close in, every other one carries the lower tier on its front columns: footings 1.3 m apart would overlap. */
  const carries = (k: number) => !(turns(k) && intoCorner(k) % 2 === 0);
  const all = frames.map((_, k) => k);
  const framesOf = (t: Tier) => (t === LOWER ? all.filter(carries) : all);
  const stations = new Map(STAND.tiers.map((t) => [t, spread([t.d0, t.d1, ...STAND.columns.map(([d]) => d).filter((d) => d > t.d0 && d < t.d1)], radial)]));
  /** Ring beams only on a column line: one between rakers' tips would end on them, on beams. */
  const onColumn = (d: number) => STAND.columns.some(([c]) => c === d);
  for (const t of STAND.tiers) {
    const ds = stations.get(t)!, ks = framesOf(t);
    const rakers = new Map(ks.map((k) => {
      const ids = ds.map((d) => node(at(frames[k]!, d, zOn(t, d))));
      chain(ids, SEC.raker);
      return [k, ids] as const;
    }));
    for (let i = 1; i < ks.length; i++) {
      const [a, b] = [frames[ks[i - 1]!]!, frames[ks[i]!]!];
      const parts = a.n.x !== b.n.x || a.n.y !== b.n.y ? 2 : 3;
      const rows = rakers.get(ks[i - 1]!)!.map((id, s) => across(id, rakers.get(ks[i]!)![s]!, parts));
      rows.forEach((row, s) => { if (onColumn(ds[s]!)) chain(row, SEC.ring); });
      grid(rows, TIER_SLAB);
    }
  }
  frames.forEach((f, k) => {
    for (const [d, t] of STAND.columns) {
      if (!carries(k) && STAND.sparse.includes(d)) continue;
      const top = zOn(t, d);
      const levels = new Set<number>([0, top]);
      for (const u of STAND.tiers) if (d >= u.d0 && d <= u.d1 && (u !== LOWER || carries(k))) levels.add(zOn(u, d));
      for (const [z, from] of STAND.ties) if (d >= from && z < top) levels.add(z);
      const zs = [...levels].filter((z) => z <= top + 1e-9).sort((a, b) => a - b);
      const ids = zs.map((z) => node(at(f, d, z)));
      support(ids[0]!);
      chain(ids, d >= 24 ? SEC.tall : SEC.column);
    }
    for (const [z, from] of STAND.ties) {
      const ds = STAND.columns.filter(([d, t]) => d >= from && zOn(t, d) >= z - 1e-9).map(([d]) => d);
      chain(ds.map((d) => node(at(f, d, z))), SEC.tie);
    }
  });
  /** A tier's ring beam already runs between the two frames at (d, z): a second member would pass over its nodes. */
  const ringed = (a: number, b: number, d: number, z: number) => STAND.tiers.some((t) =>
    stations.get(t)!.includes(d) && Math.abs(zOn(t, d) - z) < 1e-9 && [a, b].every((k) => framesOf(t).includes(k)));
  for (let k = 1; k < frames.length; k++) {
    for (const [z, from] of STAND.ties) {
      for (const [d, t] of STAND.columns) {
        if (d >= from && zOn(t, d) >= z - 1e-9 && !ringed(k - 1, k, d, z)) member(node(at(frames[k - 1]!, d, z)), node(at(frames[k]!, d, z)), SEC.ring);
      }
    }
  }
}

/** The north side: a lower tier on frames every 6 m, and behind it the boxes, a frame of five floors and a roof on it. */
function boxes(): void {
  const B = 37, xs = Array.from({ length: 17 }, (_, k) => -48 + 6 * k);
  const front = B + NORTH_LOWER.d1, mid = front + 5, back = front + 10;
  const frame = (x: number): Frame => ({ o: { x, y: B }, n: { x: 0, y: 1 } });
  const ds = spread([NORTH_LOWER.d0, 5, NORTH_LOWER.d1], MESH);
  const tier = xs.map((x) => {
    const f = frame(x);
    const ids = ds.map((d) => node(at(f, d, zOn(NORTH_LOWER, d))));
    chain(ids, SEC.raker);
    for (const d of [0, 5]) { const c = [node(at(f, d, 0)), node(at(f, d, zOn(NORTH_LOWER, d)))]; support(c[0]!); chain(c, SEC.column); }
    return ids;
  });
  for (let k = 1; k < xs.length; k++) {
    const rows = tier[k - 1]!.map((id, s) => across(id, tier[k]![s]!, 3));
    rows.forEach((row, s) => { if ([0, 5, NORTH_LOWER.d1].includes(ds[s]!)) chain(row, SEC.ring); });
    grid(rows, TIER_SLAB);
  }
  const floors = [...BOX_FLOORS, BOX_ROOF];
  const ys = spread([front, mid, back], MESH);
  const xg = spread(xs, MESH);
  for (const x of xs) {
    for (const y of [front, mid, back]) {
      const ids = [0, NORTH_LOWER.z1, ...floors].map((z) => node({ x, y, z }));
      support(ids[0]!);
      chain(ids, SEC.boxColumn);
    }
    for (const z of [NORTH_LOWER.z1, ...floors]) chain(ys.map((y) => node({ x, y, z })), SEC.boxBeam);
  }
  for (const y of [mid, back]) chain(xg.map((x) => node({ x, y, z: NORTH_LOWER.z1 })), SEC.boxBeam);
  for (const z of floors) {
    for (const y of [front, mid, back]) chain(xg.map((x) => node({ x, y, z })), SEC.boxBeam);
    grid(xg.map((x) => ys.map((y) => node({ x, y, z }))), BOX_SLAB);
  }
}

stands();
boxes();

const fixture = {
  name: 'La Bombonera',
  materials: [{ id: MAT, name: 'H-30', e: Math.round(4700 * Math.sqrt(30)), nu: 0.2, rho: 25, fy: 30 }],
  sections,
  nodes,
  elements,
  supports,
  loads: [],
  plates: [],
  quads,
  constraints: [],
  loadCases: [{ id: 1, type: 'D', name: 'Dead Load' }, { id: 2, type: 'L', name: 'Live Load' }, { id: 3, type: 'W', name: 'Wind' }, { id: 4, type: 'E', name: 'Earthquake' }],
  combinations: [],
};

const out = new URL('../src/lib/templates/fixtures/la-bombonera.json', import.meta.url);
writeFileSync(out, JSON.stringify(fixture) + '\n');
console.log(`la-bombonera: ${nodes.length} nodes, ${elements.length} members, ${quads.length} shells, ${supports.length} supports`);
