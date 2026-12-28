/** A panel read strip by strip: bands about a metre wide along a face's bars, each with its largest moment against what the face's mesh carries. */
import { ratioOf } from './types';
import { SLAB_FACES, type SlabFace, type SlabRow } from './slab-row';

export interface SlabStrip {
  /** Across the bars, from the panel's corner, m. */
  from: number; to: number;
  mu: number; ratio: number;
  /** Where along the bars its largest moment falls, m from the corner. */
  at: number;
}
/** The moment along a strip: the largest across its width between two places along the bars, m from the corner. */
export interface StripStep { from: number; to: number; mu: number }

const STRIP_WIDTH = 1;
const TOL = 1e-6;

type Source = { faces: Pick<SlabRow['faces'], SlabFace>; demand: Pick<SlabRow['demand'], 'faceField' | 'bounds'> };
const alongX = (face: SlabFace) => face.endsWith('X');

/** The panel's elements on a face, along and across its bars, from its corner. */
function cellsOf(row: Source, face: SlabFace) {
  const b = row.demand.bounds, i = SLAB_FACES.indexOf(face);
  if (!b) return [];
  return (row.demand.faceField ?? []).map(({ box, m }) => (alongX(face)
    ? { a0: box.x0 - b.x0, a1: box.x1 - b.x0, c0: box.y0 - b.y0, c1: box.y1 - b.y0, mu: m[i]! }
    : { a0: box.y0 - b.y0, a1: box.y1 - b.y0, c0: box.x0 - b.x0, c1: box.x1 - b.x0, mu: m[i]! }));
}

export function slabStrips(row: Source, face: SlabFace, width = STRIP_WIDTH): SlabStrip[] {
  const b = row.demand.bounds, cells = cellsOf(row, face);
  if (!b || !cells.length) return [];
  const across = alongX(face) ? b.y1 - b.y0 : b.x1 - b.x0, n = Math.max(1, Math.round(across / width));
  const out: SlabStrip[] = Array.from({ length: n }, (_, k) => ({ from: (across * k) / n, to: (across * (k + 1)) / n, mu: 0, ratio: 0, at: 0 }));
  for (const c of cells) {
    const first = Math.max(0, Math.floor(((c.c0 + TOL) / across) * n)), last = Math.min(n - 1, Math.ceil(((c.c1 - TOL) / across) * n) - 1);
    for (let k = first; k <= last; k++) if (c.mu > out[k]!.mu) { out[k]!.mu = c.mu; out[k]!.at = (c.a0 + c.a1) / 2; }
  }
  for (const s of out) s.ratio = s.mu > TOL ? ratioOf(s.mu, row.faces[face].phiMn) : 0;
  return out;
}

export function stripProfile(row: Source, face: SlabFace, strip: Pick<SlabStrip, 'from' | 'to'>): StripStep[] {
  const cells = cellsOf(row, face).filter((c) => c.c1 > strip.from + TOL && c.c0 < strip.to - TOL);
  const edges = [...new Set(cells.flatMap((c) => [c.a0, c.a1]).map((x) => Math.round(x * 1e4) / 1e4))].sort((p, q) => p - q);
  const steps: StripStep[] = edges.slice(1).map((to, i) => ({ from: edges[i]!, to, mu: 0 }));
  const index = new Map(edges.map((x, i) => [x, i]));
  for (const c of cells) {
    const i0 = index.get(Math.round(c.a0 * 1e4) / 1e4)!, i1 = index.get(Math.round(c.a1 * 1e4) / 1e4)!;
    for (let i = i0; i < i1; i++) steps[i]!.mu = Math.max(steps[i]!.mu, c.mu);
  }
  return steps;
}

/** The faces with a mesh or a moment, the most used first chosen. */
export function stripFaces(row: Pick<SlabRow, 'faces' | 'adopted'>): SlabFace[] {
  return SLAB_FACES.filter((f) => row.faces[f].mu > TOL || row.adopted[f].dia > 0);
}
export function governingFace(row: Pick<SlabRow, 'faces' | 'adopted'>): SlabFace {
  const use = (f: SlabFace) => (row.faces[f].mu > TOL ? ratioOf(row.faces[f].mu, row.faces[f].phiMn) : 0);
  return stripFaces(row).reduce((w, f) => (use(f) > use(w) ? f : w), stripFaces(row)[0] ?? 'bottomX');
}
