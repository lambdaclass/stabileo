/**
 * Background drawings: a plan read from a DXF, laid at a level as a reference to model over.
 * It is not the model and touches no result; it is saved with the project (the views channel)
 * so the plan is there when the project is opened again.
 *
 * A drawing is kept as plain segments in metres, in its own coordinates, with a shift and a turn
 * that lay it on the model; what a click can capture on it is `osnap.ts`'s.
 */
import type { CadDocument, CadPt, CadUnit } from '../cad/types';
import { CAD_UNIT_SCALE } from '../cad/types';
import { bulgePoints, flattenCached } from '../cad/flatten';
import { inRegion } from './underlay-regions';
import type { CadBBox } from '../cad/types';

export interface Underlay {
  id: string;
  name: string;
  /** The level it lies at, and that level's elevation when it was laid. */
  levelId?: string;
  z: number;
  /** Segments, m, as x1, y1, x2, y2, … in the drawing's own coordinates. */
  segments: number[];
  /** Laid on the model: turned about the drawing's origin, then shifted. */
  dx: number; dy: number; rotationDeg: number;
  visible: boolean;
  /** The layers it was read from, for the record. */
  layers?: string[];
  /** Each segment's layer, as an index into `layers` (one per segment). Absent in older files. */
  segLayer?: number[];
  /** Layers not drawn: neither seen nor captured. */
  hiddenLayers?: string[];
  /** Layers drawn but not captured by the snaps. */
  noSnapLayers?: string[];
  /** Locked: its placement cannot be changed or its file replaced until unlocked. */
  locked?: boolean;
  /** How strongly it is drawn, 0.1 to 1 (0.9 by default on its level). */
  opacity?: number;
  /** The unit the file was read in, and the part of it this template is (metres, drawing coordinates). */
  unit?: import('../cad/types').CadUnit;
  region?: { minX: number; minY: number; maxX: number; maxY: number };
  /** The drawing point it was laid by: (dx, dy) took it to the model point chosen. */
  ref?: { x: number; y: number };
  /** The entities kept for a conversion (`underlay-regions.ts`), and what the file had that is not kept. */
  shapes?: import('./underlay-regions').UnderlayShape[];
  leftOut?: Record<string, number>;
  source?: string;
}

/** More than this many segments is not a plan anyone models over: the rest is left out, and said. */
export const MAX_UNDERLAY_SEGMENTS = 200_000;

const ARC_STEP = Math.PI / 18;

/**
 * The segments of a drawing's entities on the layers chosen, blocks drawn through, each entity on
 * the layer it shows on (`flattenCad`); within `box` (metres, drawing coordinates) when given. With
 * `layerOrder`, each segment's layer as an index into it (`segLayer`).
 */
export function cadSegments(doc: CadDocument, unit: CadUnit, layers?: ReadonlySet<string>, opts: { box?: CadBBox | null; layerOrder?: readonly string[] } = {}): { segments: number[]; truncated: boolean; segLayer?: number[] } {
  const k = CAD_UNIT_SCALE[unit];
  const out: number[] = [];
  const segLayer: number[] = [];
  const order = opts.layerOrder ? new Map(opts.layerOrder.map((l, i) => [l, i])) : null;
  let current = 0;
  // Layers chosen by name are drawn even when the file hides them; with none chosen, what the file shows.
  const flat = flattenCached(doc, !!layers);
  let truncated = flat.truncated;
  const push = (a: CadPt, b: CadPt) => {
    if (out.length / 4 >= MAX_UNDERLAY_SEGMENTS) { truncated = true; return; }
    out.push(a.x * k, a.y * k, b.x * k, b.y * k);
    if (order) segLayer.push(current);
  };
  const run = (pts: CadPt[]) => { for (let i = 1; i < pts.length; i++) push(pts[i - 1]!, pts[i]!); };
  for (const e of flat.entities) {
    if (truncated && out.length / 4 >= MAX_UNDERLAY_SEGMENTS) break;
    if (layers && !layers.has(e.layer)) continue;
    if (opts.box && !inRegion(e, unit, opts.box, doc)) continue;
    current = order?.get(e.layer) ?? 0;
    switch (e.kind) {
      case 'line': push(e.a, e.b); break;
      case 'polyline': {
        const n = e.pts.length, last = e.closed ? n : n - 1;
        for (let i = 0; i < last; i++) {
          const a = e.pts[i]!, b = e.pts[(i + 1) % n]!, bulge = e.bulges?.[i] ?? 0;
          if (Math.abs(bulge) < 1e-9) push(a, b); else run(bulgePoints(a, b, bulge));
        }
        break;
      }
      case 'arc': {
        let a1 = e.endAngle;
        if (a1 <= e.startAngle) a1 += 2 * Math.PI;
        run(arcRun(e.center, e.r, e.startAngle, a1));
        break;
      }
      case 'circle': run(arcRun(e.center, e.r, 0, 2 * Math.PI)); break;
      default: break;
    }
  }
  return { segments: out, truncated, ...(order ? { segLayer } : {}) };
}

function arcRun(c: CadPt, r: number, a0: number, a1: number): CadPt[] {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / ARC_STEP));
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }; });
}

/** Whether a template's segment k is drawn, and whether it is captured by the snaps. */
export function segmentShown(u: Underlay, k: number): boolean {
  if (!u.hiddenLayers?.length || !u.segLayer || !u.layers) return true;
  return !u.hiddenLayers.includes(u.layers[u.segLayer[k] ?? 0] ?? '');
}
export function segmentSnaps(u: Underlay, k: number): boolean {
  if (!segmentShown(u, k)) return false;
  if (!u.noSnapLayers?.length || !u.segLayer || !u.layers) return true;
  return !u.noSnapLayers.includes(u.layers[u.segLayer[k] ?? 0] ?? '');
}

/** A segment's ends laid on the model. */
export function laidPoint(u: Pick<Underlay, 'dx' | 'dy' | 'rotationDeg'>, x: number, y: number): [number, number] {
  const th = (u.rotationDeg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  return [x * c - y * s + u.dx, x * s + y * c + u.dy];
}

type Extent = { minX: number; minY: number; maxX: number; maxY: number };
/** A drawing's segments are replaced, never edited in place, and read through the model's proxies: tens of thousands of reads per extent. */
const extents = new WeakMap<readonly number[], { n: number; e: Extent }>();

/** The extent of a drawing in its own coordinates. */
export function underlayExtent(segments: number[]): Extent | null {
  if (segments.length < 4) return null;
  const known = extents.get(segments);
  if (known && known.n === segments.length) return { ...known.e };
  const e = scanExtent(segments);
  extents.set(segments, { n: segments.length, e });
  return { ...e };
}

function scanExtent(segments: readonly number[]): Extent {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < segments.length; i += 2) {
    const x = segments[i]!, y = segments[i + 1]!;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

// Capturing a point on a drawing: `model/osnap.ts`, with the snaps the person chose.


/** Where the shown drawings lie in the model, or null with none. */
export function laidExtent(list: readonly Underlay[]): { x0: number; x1: number; y0: number; y1: number } | null {
  let b: { x0: number; x1: number; y0: number; y1: number } | null = null;
  for (const u of list) {
    if (!u.visible) continue;
    const e = underlayExtent(u.segments);
    if (!e) continue;
    for (const [x, y] of [[e.minX, e.minY], [e.maxX, e.minY], [e.maxX, e.maxY], [e.minX, e.maxY]] as const) {
      const [px, py] = laidPoint(u, x, y);
      b = b ? { x0: Math.min(b.x0, px), x1: Math.max(b.x1, px), y0: Math.min(b.y0, py), y1: Math.max(b.y1, py) } : { x0: px, x1: px, y0: py, y1: py };
    }
  }
  return b;
}
