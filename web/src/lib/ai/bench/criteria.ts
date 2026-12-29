import type { BenchElement, BenchModel, BenchNode } from './model';

const TOL = 0.05;
/** The beam span a conventional reinforced-concrete building is laid out around; a reference, not a limit. */
export const REFERENCE_SPAN_M = 6;
/** Over this a span is no longer a matter of judgement for a beam-and-slab building. */
export const LONG_SPAN_M = 8;
/** A slab panel narrower than this between its beams is a strip, not a panel. */
export const NARROW_SLAB_M = 2;

export interface BuildingCriteria {
  columns: number;
  beams: number;
  /** Beam ends on a column or a wall, out of all beam ends. */
  beamEndsOnColumns: number;
  beamEnds: number;
  /** Beam ends on another beam (a beam carried by a beam) and on nothing. */
  beamOnBeam: number;
  beamFreeEnds: number;
  spans: number[];
  spansOverReference: number;
  spansOverLong: number;
  /** Columns standing on a beam, and on nothing. */
  columnsOnBeams: number;
  columnsOnNothing: number;
  slabs: number;
  narrowSlabs: number;
  /** Slab plan area at the top level over the largest below it (or the top's footprint). */
  roofCoverage: number | null;
  stairs: number;
  concreteWalls: number;
  levels: number[];
}

const len = (a: BenchNode, b: BenchNode) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
const vertical = (a: BenchNode, b: BenchNode) => Math.abs(b.z - a.z) > 0.95 * len(a, b);
const horizontal = (a: BenchNode, b: BenchNode) => Math.abs(b.z - a.z) < TOL;

function shoelace(pts: BenchNode[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i]!, b = pts[(i + 1) % pts.length]!; s += a.x * b.y - b.x * a.y; }
  return Math.abs(s) / 2;
}

/** The building's own elements by kind: its physical groups, or for a model without them, its members by direction. */
function byKind(m: BenchModel) {
  const elementOf = new Map(m.elements.map((e) => [e.id, e]));
  const kind = (k: string) => m.groups.filter((g) => g.kind === k);
  const at = (e: BenchElement) => [m.nodes.get(e.nodeI)!, m.nodes.get(e.nodeJ)!] as const;
  const zMin = Math.min(...[...m.nodes.values()].map((n) => n.z));
  let columns: BenchElement[][], beams: BenchElement[][];
  if (m.groups.length) {
    columns = kind('column').map((g) => g.elements.map((id) => elementOf.get(id)!).filter(Boolean));
    beams = kind('beam').map((g) => g.elements.map((id) => elementOf.get(id)!).filter(Boolean));
  } else {
    const frames = m.elements.filter((e) => e.type === 'frame' && m.nodes.has(e.nodeI) && m.nodes.has(e.nodeJ));
    columns = frames.filter((e) => vertical(...at(e))).map((e) => [e]);
    beams = frames.filter((e) => { const [a, b] = at(e); return horizontal(a, b) && a.z > zMin + TOL; }).map((e) => [e]);
  }
  const slabs = kind('slab').filter((g) => g.typology !== 'stair' && g.typology !== 'ramp');
  const stairs = kind('slab').filter((g) => g.typology === 'stair').length + kind('stair').length;
  const walls = kind('wall').filter((g) => !g.typology || g.typology === 'concrete' || g.typology === 'basement');
  return { columns: columns.filter((c) => c.length), beams: beams.filter((b) => b.length), slabs, stairs, walls, zMin };
}

/** How a structure reads against the criteria an engineer lays out a beam-and-slab building with. */
export function buildingCriteria(m: BenchModel): BuildingCriteria {
  const k = byKind(m);
  const shellsOf = new Map(m.shells.map((s) => [s.id, s]));
  const wallNodes = new Set(k.walls.flatMap((w) => w.shells.flatMap((id) => shellsOf.get(id)?.nodes ?? [])));
  const supportNodes = new Set(m.supports.map((s) => s.nodeId));
  const lowest = (ids: number[], dir: 1 | -1) => ids.reduce((a, b) => (dir * (m.nodes.get(b)!.z - m.nodes.get(a)!.z) < 0 ? b : a));
  const columnTop = new Set(k.columns.map((c) => lowest(c.flatMap((e) => [e.nodeI, e.nodeJ]), -1)));
  const standing = new Set<number>();
  for (const c of k.columns) {
    const base = lowest(c.flatMap((e) => [e.nodeI, e.nodeJ]), 1);
    if (m.nodes.get(base)!.z <= k.zMin + TOL || supportNodes.has(base) || columnTop.has(base) || wallNodes.has(base)) continue;
    standing.add(base);
  }
  const columnNodes = new Set(k.columns.flatMap((c) => c.flatMap((e) => [e.nodeI, e.nodeJ])).filter((id) => !standing.has(id)));
  const beamNodeCount = new Map<number, number>();
  for (const b of k.beams) for (const id of new Set(b.flatMap((e) => [e.nodeI, e.nodeJ]))) beamNodeCount.set(id, (beamNodeCount.get(id) ?? 0) + 1);
  const holds = (id: number) => columnNodes.has(id) || wallNodes.has(id) || supportNodes.has(id);

  let beamEnds = 0, onColumns = 0, onBeam = 0, free = 0;
  const spans: number[] = [];
  for (const b of k.beams) {
    const count = new Map<number, number>();
    for (const e of b) for (const id of [e.nodeI, e.nodeJ]) count.set(id, (count.get(id) ?? 0) + 1);
    const ends = [...count].filter(([, n]) => n === 1).map(([id]) => id);
    for (const id of ends) {
      beamEnds++;
      if (holds(id)) onColumns++;
      else if ((beamNodeCount.get(id) ?? 0) > 1) onBeam++;
      else free++;
    }
    if (ends.length !== 2) continue;
    const a = m.nodes.get(ends[0]!)!, z = m.nodes.get(ends[1]!)!;
    const L = Math.hypot(z.x - a.x, z.y - a.y);
    if (L < TOL) continue;
    const along = (id: number) => { const p = m.nodes.get(id)!; return ((p.x - a.x) * (z.x - a.x) + (p.y - a.y) * (z.y - a.y)) / L; };
    const stops = [...count.keys()].filter((id) => holds(id) || (beamNodeCount.get(id) ?? 0) > 1).map(along).sort((p, q) => p - q);
    for (let i = 1; i < stops.length; i++) if (stops[i]! - stops[i - 1]! > TOL) spans.push(stops[i]! - stops[i - 1]!);
  }

  let onBeams = 0, onNothing = 0;
  for (const base of standing) {
    if (beamNodeCount.has(base)) onBeams++;
    else onNothing++;
  }

  const slabArea = new Map<number, number>();
  let narrow = 0;
  for (const s of k.slabs) {
    const pts = s.shells.flatMap((id) => (shellsOf.get(id)?.nodes ?? []).map((n) => m.nodes.get(n)!)).filter(Boolean);
    if (!pts.length) continue;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const minSide = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (minSide < NARROW_SLAB_M) narrow++;
    const z = Math.round(Math.max(...pts.map((p) => p.z)) * 100) / 100;
    let area = 0;
    for (const id of s.shells) { const sh = shellsOf.get(id); if (sh) area += shoelace(sh.nodes.map((n) => m.nodes.get(n)!)); }
    slabArea.set(z, (slabArea.get(z) ?? 0) + area);
  }
  const levels = [...slabArea.keys()].sort((a, b) => a - b);
  let roofCoverage: number | null = null;
  const beamTop = Math.max(-Infinity, ...k.beams.flatMap((b) => b.flatMap((e) => [m.nodes.get(e.nodeI)!.z])));
  if (Number.isFinite(beamTop)) {
    const top = [...slabArea].find(([z]) => Math.abs(z - beamTop) < TOL)?.[1] ?? 0;
    const below = Math.max(0, ...[...slabArea].filter(([z]) => z < beamTop - TOL).map(([, a]) => a));
    let reference = below;
    if (!reference) {
      const pts = k.beams.flatMap((b) => b.flatMap((e) => [m.nodes.get(e.nodeI)!, m.nodes.get(e.nodeJ)!])).filter((p) => Math.abs(p.z - beamTop) < TOL);
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      reference = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    }
    if (reference > 0 && k.slabs.length) roofCoverage = Math.min(1.5, top / reference);
  }

  return {
    columns: k.columns.length, beams: k.beams.length,
    beamEndsOnColumns: onColumns, beamEnds, beamOnBeam: onBeam, beamFreeEnds: free,
    spans, spansOverReference: spans.filter((s) => s > REFERENCE_SPAN_M + TOL).length, spansOverLong: spans.filter((s) => s > LONG_SPAN_M + TOL).length,
    columnsOnBeams: onBeams, columnsOnNothing: onNothing,
    slabs: k.slabs.length, narrowSlabs: narrow, roofCoverage,
    stairs: k.stairs, concreteWalls: k.walls.length, levels,
  };
}
