import type { SlabFace, SlabRow } from '../slab-row';
import type { BeamDemand } from '../beam-row';
import { barArea } from '../bars';
import type { MeshBars } from '../types';
import type { SlabSteel } from './types';

type P = { x: number; y: number; z?: number };

/** The least a slab carries each way, over its thickness. */
const LEAST = 0.0018;
/** How far past the web's face the panel beside it is looked for, m. */
const STEP = 0.3;

const perMetre = (m: MeshBars | undefined): number => (m && m.dia > 0 && m.spacing > 0 ? barArea(m.dia) / m.spacing : 0);

export interface SlabPlace { slabs: readonly SlabRow[]; nodes: ReadonlyMap<number, P>; cover: number; /** The faces whose base mat runs over the beams without a break. */ through?: Partial<Record<SlabFace, MeshBars>> }

/** The bars of the slabs beside a span, along it: their top mesh, and the bottom one where it runs through. */
export function slabSteel103(d: BeamDemand, o: SlabPlace): SlabSteel[] {
  const a = d.line && o.nodes.get(d.line.startNode), b = d.line && o.nodes.get(d.line.endNode);
  if (!a || !b || !d.slabs?.length) return [];
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l < 1e-6) return [];
  const way = [(b.x - a.x) / l, (b.y - a.y) / l] as const, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 };
  return d.slabs.map((beside) => {
    const off = beside.side * (d.b / 2 + STEP), at = { x: mid.x - way[1] * off, y: mid.y + way[0] * off };
    const over = o.slabs.filter(({ demand: { bounds: q } }) => q && at.x >= q.x0 - 1e-6 && at.x <= q.x1 + 1e-6 && at.y >= q.y0 - 1e-6 && at.y <= q.y1 + 1e-6 && Math.abs(q.z - mid.z) <= d.h);
    const area = (r: SlabRow) => { const q = r.demand.bounds!; return (q.x1 - q.x0) * (q.y1 - q.y0); };
    const row = over.length ? over.reduce((w, r) => (area(r) < area(w) ? r : w)) : undefined, hs = beside.hf;
    const along = (x: MeshBars | undefined, y: MeshBars | undefined) => perMetre(x) * way[0] ** 2 + perMetre(y) * way[1] ** 2;
    const least = LEAST * hs * 1e4;
    const own = row ? along(row.adopted.topX, row.adopted.topY) + along(o.through?.bottomX, o.through?.bottomY) : least;
    const dia = row ? Math.max(row.adopted.topX?.dia ?? 0, row.adopted.topY?.dia ?? 0) : 8;
    const q = row?.demand.bounds, wide = q && (Math.abs(way[0]) > 0.99 ? q.y1 - q.y0 : Math.abs(way[1]) > 0.99 ? q.x1 - q.x0 : undefined);
    return { side: beside.side, perMetre: Math.max(own, least), hs, depth: Math.max(0, -beside.top) + o.cover + dia / 2000, ...(wide === undefined ? {} : { clear: Math.max(0, wide - d.b) }) };
  });
}
