export interface PreviewSource {
  nodes: { id: number; x: number; y: number; z?: number }[];
  elements: { nodeI: number; nodeJ: number }[];
  supports: { nodeId: number; type?: string }[];
  shells: number[][];
  /** Footings and pile caps, drawn as their block under the column and their piles. */
  footings?: { nodeId: number; B: number; L: number; thickness: number; rotationDeg?: number; piles?: { count: number; spacing: number; length: number } }[];
}

/** Members by role, as the PRO generator previews colour them (`ROLE_COLOUR`). */
export type PreviewRole = 'column' | 'beam' | 'diagonal';

export interface ExamplePreview {
  /** viewBox width and height. */
  w: number;
  h: number;
  /** One SVG path of straight segments per role. */
  c: string;
  b: string;
  d: string;
  /** Shells, filled as one surface, without the mesh between them: those lying flat. */
  s: string;
  /** Shells standing across X and across Y, shaded apart so a wall reads against a slab. */
  sx?: string;
  sy?: string;
  /** The shells' outer edges (edges no two shells share): slab and wall outlines, openings. */
  o?: string;
  /** Supports as flat [x, y, fixed, …] (fixed is 1 or 0); empty when there are too many to draw. */
  p: number[];
  /** Soil springs as flat [x, y, …]: the ground a wall or a pile is bedded in, drawn as ticks. */
  k?: number[];
  /** Nodes as flat [x, y, …]; empty on models too dense for dots to read. */
  n: number[];
  /** A dense model's members in one colour, back to front in three depth bands (then c, b, d are empty). */
  z?: string[];
}

export const PREVIEW_W = 240;
export const PREVIEW_H = 150;
const MARGIN = 0.1;
const MAX_SEGMENTS = 6000;
/** Above this many members a preview is drawn in depth bands, not by role. */
const DENSE_SEGMENTS = 320;
/** Segments shorter than this, in preview units, add noise and no shape. */
const MIN_DENSE_SEGMENT = 1.2;
const MAX_SHELLS = 4000;
const MAX_SUPPORTS = 28;
const MAX_SPRINGS = 60;
const MAX_NODES = 40;
/** A member within this angle of the vertical is a column, and of the horizontal a beam. */
const ROLE_DEGREES = 15;

const COS30 = Math.cos(Math.PI / 6);
const SIN30 = 0.5;

type Projected = { x: number; y: number; depth: number };

/** A plane model is drawn as it is; a space one in isometric, Z up. */
export function project(x: number, y: number, z: number, planar: boolean): Projected {
  if (planar) return { x, y: -y, depth: 0 };
  return { x: (x - y) * COS30, y: -z + (x + y) * SIN30, depth: x + y };
}

/** By the member's own direction, so a beam stays a beam whatever the view does to it. */
export function roleOf(dx: number, dy: number, dz: number, planar: boolean): PreviewRole {
  const len = Math.hypot(dx, dy, dz);
  if (len === 0) return 'beam';
  const fromHorizontal = (Math.asin(Math.min(1, Math.abs(planar ? dy : dz) / len)) * 180) / Math.PI;
  if (fromHorizontal >= 90 - ROLE_DEGREES) return 'column';
  if (fromHorizontal <= ROLE_DEGREES) return 'beam';
  return 'diagonal';
}

function thin<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  if (max <= 0) return [];
  const step = items.length / max;
  return Array.from({ length: max }, (_, i) => items[Math.floor(i * step)]);
}

const r1 = (v: number) => Math.round(v);
/** Depths a millionth apart are a tie, kept in input order: the last bit of a sine differs between processors. */
const byDepth = (s: { depth: number }, t: { depth: number }) => Math.round((s.depth - t.depth) * 1e6);

/** A shell by the axis its normal lies along: flat, or standing across X or across Y. */
function faceOf(pts: { x: number; y: number; z: number }[]): 's' | 'sx' | 'sy' {
  let nx = 0, ny = 0, nz = 0;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length]!;
    nx += (a.y - b.y) * (a.z + b.z); ny += (a.z - b.z) * (a.x + b.x); nz += (a.x - b.x) * (a.y + b.y);
  });
  const [ax, ay, az] = [Math.abs(nx), Math.abs(ny), Math.abs(nz)];
  return az >= ax && az >= ay ? 's' : ax >= ay ? 'sx' : 'sy';
}

/** Each footing as the block under its node and its piles below, in nodes numbered below zero so no model's id is taken. */
function footingSolids(footings: NonNullable<PreviewSource['footings']>, world: Map<number, { x: number; y: number; z: number }>): { shells: number[][]; elements: PreviewSource['elements'] } {
  const shells: number[][] = [], elements: PreviewSource['elements'] = [];
  let next = -1;
  const add = (x: number, y: number, z: number) => { const id = next--; world.set(id, { x, y, z }); return id; };
  for (const f of footings) {
    const at = world.get(f.nodeId);
    if (!at || !(f.B > 0) || !(f.L > 0) || !(f.thickness > 0)) continue;
    const r = ((f.rotationDeg ?? 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    const place = (u: number, v: number): [number, number] => [at.x + u * c - v * s, at.y + u * s + v * c];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => place((u! * f.B) / 2, (v! * f.L) / 2));
    const top = corners.map(([x, y]) => add(x, y, at.z)), bottom = corners.map(([x, y]) => add(x, y, at.z - f.thickness));
    shells.push(top, bottom, ...top.map((t, i) => [t, top[(i + 1) % 4]!, bottom[(i + 1) % 4]!, bottom[i]!]));
    const p = f.piles;
    if (!p || p.count < 1 || !(p.length > 0)) continue;
    const across = Math.ceil(Math.sqrt(p.count)), rows = Math.ceil(p.count / across);
    for (let k = 0; k < p.count; k++) {
      const [x, y] = place(((k % across) - (across - 1) / 2) * p.spacing, (Math.floor(k / across) - (rows - 1) / 2) * p.spacing);
      elements.push({ nodeI: add(x, y, at.z - f.thickness), nodeJ: add(x, y, at.z - f.thickness - p.length) });
    }
  }
  return { shells, elements };
}

/** `denseAbove`: how many members a model may have and still be drawn by role (a building's frame reads better coloured). */
export function buildPreview(src: PreviewSource, planar: boolean, denseAbove = DENSE_SEGMENTS): ExamplePreview {
  const empty: ExamplePreview = { w: PREVIEW_W, h: PREVIEW_H, c: '', b: '', d: '', s: '', p: [], n: [] };
  const world = new Map<number, { x: number; y: number; z: number }>();
  for (const n of src.nodes) world.set(n.id, { x: n.x, y: n.y, z: n.z ?? 0 });
  const { shells: footingShells, elements: footingMembers } = footingSolids(src.footings ?? [], world);
  src = { ...src, elements: [...src.elements, ...footingMembers], shells: [...src.shells, ...footingShells] };
  const ys = [...world.values()].map((v) => v.y);
  // A strip model (a wall a metre wide, drawn in its own plane) reads as a section, not as a line in isometric.
  const inPlane = !planar && ys.length > 1 && Math.max(...ys) - Math.min(...ys) < 1e-9;
  const at = new Map<number, Projected>();
  for (const [id, v] of world) at.set(id, inPlane ? project(v.x, v.z, 0, true) : project(v.x, v.y, v.z, planar));
  if (at.size === 0) return empty;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const { x, y } of at.values()) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const spanX = maxX - minX, spanY = maxY - minY;
  const room = (dim: number) => dim * (1 - 2 * MARGIN);
  const k = Math.min(
    spanX > 0 ? room(PREVIEW_W) / spanX : Infinity,
    spanY > 0 ? room(PREVIEW_H) / spanY : Infinity,
  );
  const scale = Number.isFinite(k) ? k : 1;
  const offX = (PREVIEW_W - spanX * scale) / 2, offY = (PREVIEW_H - spanY * scale) / 2;
  const q = (id: number): [number, number] | null => {
    const v = at.get(id);
    return v ? [r1(offX + (v.x - minX) * scale), r1(offY + (v.y - minY) * scale)] : null;
  };

  type Seg = { role: PreviewRole; depth: number; a: [number, number]; b: [number, number] };
  const seen = new Set<string>();
  const segs: Seg[] = [];
  for (const e of src.elements) {
    const a = q(e.nodeI), b = q(e.nodeJ);
    const wa = world.get(e.nodeI), wb = world.get(e.nodeJ);
    if (!a || !b || !wa || !wb || (a[0] === b[0] && a[1] === b[1])) continue;
    const key = a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? `${a}|${b}` : `${b}|${a}`;
    if (seen.has(key)) continue;
    seen.add(key);
    segs.push({
      role: roleOf(wb.x - wa.x, wb.y - wa.y, wb.z - wa.z, planar),
      depth: (at.get(e.nodeI)!.depth + at.get(e.nodeJ)!.depth) / 2,
      a, b,
    });
  }
  segs.sort(byDepth);
  const dense = segs.length > denseAbove;
  const kept = thin(dense ? segs.filter((s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) >= MIN_DENSE_SEGMENT) : segs, MAX_SEGMENTS);
  const draw = (list: Seg[]) => list.map((s) => `M${s.a[0]} ${s.a[1]}l${r1(s.b[0] - s.a[0])} ${r1(s.b[1] - s.a[1])}`).join('');
  const path = (role: PreviewRole) => (dense ? '' : draw(kept.filter((s) => s.role === role)));
  const third = Math.ceil(kept.length / 3);
  const bands: string[] | undefined = dense
    ? [draw(kept.slice(0, third)), draw(kept.slice(third, 2 * third)), draw(kept.slice(2 * third))]
    : undefined;

  const rings: { pts: [number, number][]; depth: number; face: 's' | 'sx' | 'sy' }[] = [];
  const edgeUse = new Map<string, { n: number; a: [number, number]; b: [number, number] }>();
  for (const ring of src.shells) {
    const pts = ring.map(q);
    if (pts.length < 3 || pts.some((v) => v === null)) continue;
    const depth = ring.reduce((d, id) => d + (at.get(id)?.depth ?? 0), 0) / ring.length;
    rings.push({ pts: pts as [number, number][], depth, face: planar ? 's' : faceOf(ring.map((id) => world.get(id)!)) });
    ring.forEach((id, i) => {
      const j = ring[(i + 1) % ring.length];
      const k = id < j ? `${id}-${j}` : `${j}-${id}`;
      const e = edgeUse.get(k);
      if (e) e.n++;
      else edgeUse.set(k, { n: 1, a: pts[i]!, b: pts[(i + 1) % ring.length]! });
    });
  }
  rings.sort(byDepth);
  const keptRings = thin(rings, MAX_SHELLS);
  const shellPath = (face: 's' | 'sx' | 'sy') => keptRings.filter((r) => r.face === face)
    .map((r) => `M${r.pts.map((v) => `${v[0]} ${v[1]}`).join('L')}Z`).join('');
  const shells = shellPath('s'), shellsX = shellPath('sx'), shellsY = shellPath('sy');
  const outline = [...edgeUse.values()].filter((e) => e.n === 1 && (e.a[0] !== e.b[0] || e.a[1] !== e.b[1]))
    .map((e) => `M${e.a[0]} ${e.a[1]}l${r1(e.b[0] - e.a[0])} ${r1(e.b[1] - e.a[1])}`).join('');

  const seenP = new Set<string>();
  const p: number[] = [];
  const springs: number[] = [];
  for (const s of src.supports) {
    if (s.type?.startsWith('spring')) { const v = q(s.nodeId); if (v) springs.push(v[0], v[1]); continue; }
    const v = q(s.nodeId);
    if (!v || seenP.has(`${v[0]},${v[1]}`)) continue;
    seenP.add(`${v[0]},${v[1]}`);
    p.push(v[0], v[1], s.type === 'fixed' || s.type === 'fixed3d' ? 1 : 0);
  }

  const n: number[] = [];
  const own = [...at.keys()].filter((id) => id > 0);
  if (own.length <= MAX_NODES) for (const id of own) { const v = q(id)!; n.push(v[0], v[1]); }

  return {
    w: PREVIEW_W, h: PREVIEW_H,
    c: path('column'), b: path('beam'), d: path('diagonal'),
    s: shells,
    p: p.length / 3 <= MAX_SUPPORTS ? p : [],
    n,
    ...(springs.length && springs.length / 2 <= MAX_SPRINGS ? { k: springs } : {}),
    ...(shellsX ? { sx: shellsX } : {}),
    ...(shellsY ? { sy: shellsY } : {}),
    ...(outline ? { o: outline } : {}),
    ...(bands ? { z: bands } : {}),
  };
}
