import { entityBBox, insertCopies, mergeBBox } from './parse';
import type { CadBBox, CadDocument, CadEntity, CadPt } from './types';

type Insert = Extract<CadEntity, { kind: 'insert' }>;

/** An affine map of the plane: p ↦ (a·x + c·y + e, b·x + d·y + f). */
export interface Affine { a: number; b: number; c: number; d: number; e: number; f: number }

export const IDENTITY: Affine = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

export const apply = (m: Affine, p: CadPt): CadPt => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });

/** m ∘ n: n first. */
export const compose = (m: Affine, n: Affine): Affine => ({
  a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b,
  c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d,
  e: m.a * n.e + m.c * n.f + m.e, f: m.b * n.e + m.d * n.f + m.f,
});

/** Where one copy of an insert puts its block: `at + R(rotation)·diag(xScale, yScale)·(p − base)`. */
export function insertMap(e: Insert, base: CadPt, at: CadPt = e.at): Affine {
  const th = ((e.rotationDeg ?? 0) * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
  const sx = e.xScale ?? 1, sy = e.yScale ?? 1;
  const a = cos * sx, b = sin * sx, c = -sin * sy, d = cos * sy;
  return { a, b, c, d, e: at.x - a * base.x - c * base.y, f: at.y - b * base.x - d * base.y };
}

/** The map's scale when it keeps shapes (a rotation, possibly mirrored, times one factor), else null. */
export function similarityScale(m: Affine): number | null {
  const s1 = Math.hypot(m.a, m.b), s2 = Math.hypot(m.c, m.d);
  const dot = m.a * m.c + m.b * m.d;
  if (!(s1 > 0) || Math.abs(s1 - s2) > 1e-9 * Math.max(s1, s2) || Math.abs(dot) > 1e-9 * s1 * s2) return null;
  return s1;
}

const det = (m: Affine) => m.a * m.d - m.b * m.c;
const finite = (p: CadPt) => Number.isFinite(p.x) && Number.isFinite(p.y);

/** Where an entity came from when it was drawn inside a block. */
export interface FlatOrigin {
  /** Index of the model-space entity the chain of inserts starts at. */
  top: number;
  /** The instance, unique in the drawing: model-space index, then each insert's place in its block and its array copy. */
  instance: string;
  /** Block names from the outermost insert in. */
  blocks: string[];
}

export interface Flattened {
  /** The drawing's entities in its own coordinates, blocks drawn through, each on the layer it shows on. */
  entities: CadEntity[];
  /** For each entity that came out of a block, where from. */
  origin: Map<CadEntity, FlatOrigin>;
  /** Inserts drawn through, by block, model-space ones and nested ones, each array copy once. */
  instances: Map<string, number>;
  /** Stopped at `maxEntities`. */
  truncated: boolean;
  /** Inserts not drawn: nested deeper than `maxDepth`, closing a loop of blocks, or scaled to nothing. */
  cut: { depth: number; cycle: number; degenerate: number };
}

export interface FlattenOptions {
  /** An insert to keep as one symbol rather than draw its block through, by the layer it shows on. */
  keep?: (insert: Insert, layer: string) => boolean;
  maxEntities?: number;
  maxDepth?: number;
  /** Draw entities on hidden layers too. */
  includeHidden?: boolean;
}

export const FLATTEN_MAX_ENTITIES = 400_000;
export const FLATTEN_MAX_DEPTH = 16;
const ARC_STEP = Math.PI / 18;

function arcPoints(c: CadPt, r: number, a0: number, a1: number): CadPt[] {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / ARC_STEP));
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }; });
}

/** A bulged polyline segment's points along its arc, end points included. */
export function bulgePoints(a: CadPt, b: CadPt, bulge: number): CadPt[] {
  const th = 4 * Math.atan(bulge), chord = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(chord > 0)) return [a, b];
  const r = chord / (2 * Math.sin(Math.abs(th) / 2));
  const h = r * Math.cos(th / 2) * Math.sign(bulge);
  const c = { x: (a.x + b.x) / 2 - ((b.y - a.y) / chord) * h, y: (a.y + b.y) / 2 + ((b.x - a.x) / chord) * h };
  const a0 = Math.atan2(a.y - c.y, a.x - c.x);
  const pts = arcPoints(c, r, a0, a0 + th);
  pts[0] = a; pts[pts.length - 1] = b;
  return pts;
}

/**
 * An entity of a block carried by `m` into the drawing. A circle or arc stays one while `m` keeps
 * shapes and becomes the polyline of its points when `m` stretches it, since it is no longer circular;
 * a mirroring map turns an arc and a bulge the other way round.
 */
export function transformEntity(e: Exclude<CadEntity, Insert>, m: Affine, layer: string): CadEntity | null {
  const s = similarityScale(m);
  const flip = det(m) < 0;
  const turn = Math.atan2(m.b, m.a);
  let out: CadEntity;
  switch (e.kind) {
    case 'line': out = { kind: 'line', layer, a: apply(m, e.a), b: apply(m, e.b) }; break;
    case 'text': out = { kind: 'text', layer, at: apply(m, e.at), value: e.value }; break;
    case 'polyline': {
      if (s !== null || !e.bulges?.some((v) => v)) {
        const bulges = e.bulges && (flip ? e.bulges.map((v) => -v) : e.bulges);
        out = { kind: 'polyline', layer, pts: e.pts.map((p) => apply(m, p)), closed: e.closed, ...(bulges ? { bulges } : {}) };
        break;
      }
      const pts: CadPt[] = [];
      const n = e.pts.length, last = e.closed ? n : n - 1;
      for (let i = 0; i < last; i++) {
        const seg = e.bulges?.[i] ? bulgePoints(e.pts[i]!, e.pts[(i + 1) % n]!, e.bulges[i]!) : [e.pts[i]!, e.pts[(i + 1) % n]!];
        pts.push(...(i === 0 ? seg : seg.slice(1)));
      }
      if (e.closed) pts.pop();
      out = { kind: 'polyline', layer, pts: pts.map((p) => apply(m, p)), closed: e.closed };
      break;
    }
    case 'circle':
      out = s !== null
        ? { kind: 'circle', layer, center: apply(m, e.center), r: e.r * s }
        : { kind: 'polyline', layer, pts: arcPoints(e.center, e.r, 0, 2 * Math.PI).slice(0, -1).map((p) => apply(m, p)), closed: true };
      break;
    case 'arc': {
      let a1 = e.endAngle;
      if (a1 <= e.startAngle) a1 += 2 * Math.PI;
      if (s === null) { out = { kind: 'polyline', layer, pts: arcPoints(e.center, e.r, e.startAngle, a1).map((p) => apply(m, p)), closed: false }; break; }
      const start = flip ? turn - e.endAngle : turn + e.startAngle;
      const end = flip ? turn - e.startAngle : turn + e.endAngle;
      out = { kind: 'arc', layer, center: apply(m, e.center), r: e.r * s, startAngle: norm(start), endAngle: norm(end) };
      break;
    }
  }
  return entityFinite(out) ? out : null;
}

const norm = (a: number) => { const t = a % (2 * Math.PI); return t < 0 ? t + 2 * Math.PI : t; };

function entityFinite(e: CadEntity): boolean {
  switch (e.kind) {
    case 'line': return finite(e.a) && finite(e.b);
    case 'polyline': return e.pts.every(finite);
    case 'arc': case 'circle': return finite(e.center) && Number.isFinite(e.r) && e.r > 0;
    case 'text': return finite(e.at);
    case 'insert': return finite(e.at);
  }
}

function boxOf(pts: CadPt[]): CadBBox | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) { if (!finite(p)) return null; minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
  return pts.length ? { minX, minY, maxX, maxY } : null;
}

/**
 * The drawing as one flat list: every insert's block drawn through where it lands, nested ones
 * too, each array copy once, at most `maxEntities` and `maxDepth` deep. An entity in a block shows
 * on its own layer, or, on layer 0, on the layer of the insert that placed it. It is left out where
 * that layer is hidden, and a whole insert on a frozen layer is left out. A kept insert stays one
 * entity, placed and sized in the drawing's coordinates.
 */
export function flattenCad(doc: CadDocument, opts: FlattenOptions = {}): Flattened {
  const maxEntities = opts.maxEntities ?? FLATTEN_MAX_ENTITIES;
  const maxDepth = opts.maxDepth ?? FLATTEN_MAX_DEPTH;
  const hidden = new Map(doc.layers.flatMap((l) => (l.hidden ? [[l.name, l.hidden] as const] : [])));
  const shows = (layer: string) => opts.includeHidden || !hidden.has(layer);
  const out: Flattened = { entities: [], origin: new Map(), instances: new Map(), truncated: false, cut: { depth: 0, cycle: 0, degenerate: 0 } };
  const push = (e: CadEntity, origin: FlatOrigin | null) => {
    if (out.entities.length >= maxEntities) { out.truncated = true; return false; }
    out.entities.push(e);
    if (origin) out.origin.set(e, origin);
    return true;
  };
  const visit = (e: Insert, m: Affine, layer: string, top: number, instance: string, chain: string[], depth: number): void => {
    const block = doc.blocks?.[e.blockName];
    if (!block) return;
    if (chain.includes(e.blockName)) { out.cut.cycle++; return; }
    if (depth >= maxDepth) { out.cut.depth++; return; }
    const blocks = [...chain, e.blockName];
    const copies = insertCopies(e);
    const keep = opts.keep?.(e, layer) ?? false;
    copies.forEach((at, k) => {
      const here = `${instance}${copies.length > 1 ? `#${k}` : ''}`;
      out.instances.set(e.blockName, (out.instances.get(e.blockName) ?? 0) + 1);
      if (keep) {
        const placed = keptInsert({ ...e, at }, m, layer, doc);
        if (placed) push(placed, { top, instance: here, blocks });
        return;
      }
      const mm = compose(m, insertMap(e, block.base, at));
      // A scale of zero squashes the block to nothing, as CAD programs draw it.
      if (!(Math.abs(det(mm)) > 1e-18)) { out.cut.degenerate++; return; }
      block.entities.forEach((child, i) => {
        if (out.truncated) return;
        const childLayer = child.layer === '0' ? layer : child.layer;
        if (child.kind === 'insert') {
          if (hidden.get(childLayer) === 'frozen' && !opts.includeHidden) return;
          visit(child, mm, childLayer, top, `${here}/${i}`, blocks, depth + 1);
          return;
        }
        if (!shows(childLayer)) return;
        const placed = transformEntity(child, mm, childLayer);
        if (placed) push(placed, { top, instance: here, blocks });
      });
    });
  };
  doc.entities.forEach((e, top) => {
    if (out.truncated) return;
    if (e.kind !== 'insert') { if (shows(e.layer)) push(e, null); return; }
    if (hidden.get(e.layer) === 'frozen' && !opts.includeHidden) return;
    visit(e, IDENTITY, e.layer, top, String(top), [], 0);
  });
  return out;
}

/** A kept insert in the drawing's coordinates: where it lands, how it is turned and scaled, and its box. */
function keptInsert(e: Insert, m: Affine, layer: string, doc: CadDocument): Insert | null {
  if (e.bbox && m === IDENTITY && !e.columns && !e.rows) return { ...e, layer };
  const block = doc.blocks?.[e.blockName];
  const local = insertMap(e, block?.base ?? { x: 0, y: 0 });
  const full = compose(m, local);
  const at = apply(m, e.at);
  if (!finite(at)) return null;
  const xs = Math.hypot(full.a, full.b) * Math.sign(det(full) || 1), ys = Math.hypot(full.c, full.d);
  const rotationDeg = (Math.atan2(full.b, full.a) * 180) / Math.PI;
  const placed: Insert = { kind: 'insert', layer, at, blockName: e.blockName, xScale: xs, yScale: ys, rotationDeg };
  const lb = block ? blockBox(block.entities) : null;
  if (!lb) return placed;
  const corners = [{ x: lb.minX, y: lb.minY }, { x: lb.maxX, y: lb.minY }, { x: lb.maxX, y: lb.maxY }, { x: lb.minX, y: lb.maxY }];
  const bbox = boxOf(corners.map((p) => apply(full, p)));
  return bbox ? { ...placed, bbox } : placed;
}

function blockBox(entities: readonly CadEntity[]): CadBBox | null {
  const pts: CadPt[] = [];
  for (const e of entities) {
    if (e.kind === 'line') pts.push(e.a, e.b);
    else if (e.kind === 'polyline') pts.push(...e.pts);
    else if (e.kind === 'arc' || e.kind === 'circle') pts.push({ x: e.center.x - e.r, y: e.center.y - e.r }, { x: e.center.x + e.r, y: e.center.y + e.r });
    else if (e.kind === 'insert' && e.bbox) pts.push({ x: e.bbox.minX, y: e.bbox.minY }, { x: e.bbox.maxX, y: e.bbox.maxY });
  }
  return boxOf(pts);
}

const cache = new WeakMap<CadDocument, { shown?: Flattened; all?: Flattened }>();

/** `flattenCad` with its defaults, once per document and visibility: drawn again and again by previews and reads. */
export function flattenCached(doc: CadDocument, includeHidden = false): Flattened {
  const slot = cache.get(doc) ?? {};
  cache.set(doc, slot);
  const key = includeHidden ? 'all' : 'shown';
  return (slot[key] ??= flattenCad(doc, { includeHidden }));
}

/** How many entities land on each layer, blocks drawn through, hidden layers included. */
export function drawnCounts(doc: CadDocument): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of flattenCached(doc, true).entities) counts.set(e.layer, (counts.get(e.layer) ?? 0) + 1);
  return counts;
}

/** The layers with something drawn on them, blocks drawn through, none hidden: what a template shows by default. */
export function drawnLayers(doc: CadDocument): string[] {
  const hidden = new Set(doc.layers.filter((l) => l.hidden).map((l) => l.name));
  return [...drawnCounts(doc).keys()].filter((l) => !hidden.has(l)).sort((a, b) => a.localeCompare(b));
}

const flatDocs = new WeakMap<CadDocument, Map<string, CadDocument>>();

/**
 * The document with its blocks drawn through (`flattenCad`), every insert on a layer of `keepLayers`
 * kept as one symbol, and the extent of what it draws: what a reader of the drawing's elements works on.
 * Once per document and set of layers.
 */
export function flatDocument(doc: CadDocument, keepLayers: ReadonlySet<string> = new Set()): CadDocument {
  const key = [...keepLayers].sort().join('\u0000');
  const byKey = flatDocs.get(doc) ?? new Map<string, CadDocument>();
  flatDocs.set(doc, byKey);
  const known = byKey.get(key);
  if (known) return known;
  const flat = flattenCad(doc, { keep: (_insert, layer) => keepLayers.has(layer) });
  let bbox: CadBBox | null = null;
  for (const e of flat.entities) bbox = mergeBBox(bbox, entityBBox(e));
  const out: CadDocument = { ...doc, entities: flat.entities, bbox: bbox ?? doc.bbox, ...(flat.truncated ? { warnings: [...doc.warnings, `flattenTruncated:${flat.entities.length}`] } : {}) };
  byKey.set(key, out);
  return out;
}
