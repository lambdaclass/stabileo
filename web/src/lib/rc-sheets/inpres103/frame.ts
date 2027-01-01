import type { Settings103 } from '../../codes/inpres103/basis';
import type { BeamContext, BeamDemand, BeamRow } from '../beam-row';
import type { ColumnContext, ColumnDemand, ColumnRow } from '../column-row';
import type { Fmt } from '../format';
import { overstrength103 } from './beam';
import { columnInpres103, footOverstrength103 } from './column';
import { columnActions103 } from './frame-actions';
import { barsAt, type Framing103, type JointContext103 } from './joint';
import type { ColumnActions103, WallShare103 } from './types';

type P = { x: number; y: number };

export interface FrameDesign103 {
  settings: Settings103;
  beams: readonly BeamRow[];
  columns: readonly ColumnDemand[];
  nodes: ReadonlyMap<number, P>;
  beamCtx: (d: BeamDemand) => BeamContext;
  columnCtx: (d: ColumnDemand, capacity: ReadonlyMap<string, ColumnActions103>) => ColumnContext;
  fmt: Fmt;
  /** What the building's walls take of each case. */
  walls?: readonly WallShare103[];
  /** Every column of the project, those of the frame under what capacity design asks of them. */
  design: (capacity: ReadonlyMap<string, ColumnActions103>) => ColumnRow[];
}

const ROUNDS = 5;

/** The spans the earthquake's frame is made of, with the moments their hinges reach. */
export function framing103(o: Pick<FrameDesign103, 'settings' | 'beams' | 'nodes' | 'beamCtx'>): Framing103[] {
  return o.beams.flatMap((row) => {
    const d = row.demand, a = d.line && o.nodes.get(d.line.startNode), b = d.line && o.nodes.get(d.line.endNode), c = o.beamCtx(d);
    if (!a || !b || !c.seismic?.inpres) return [];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-6) return [];
    const at = (s: 'start' | 'span' | 'end') => (s === 'span' ? row.adopted.at?.span ?? row.adopted : barsAt(row, s));
    return [{ row, mo: overstrength103(d, c, at, row.adopted.stirrups.dia, o.settings), way: [(b.x - a.x) / l, (b.y - a.y) / l] as [number, number], slab: c.slabSteel?.[d.key] ?? [] }];
  });
}

/**
 * The columns of the frame designed for what its beams' hinges, as armed, bring them. A storey under
 * the first point of inflection follows the hinge at its column's foot, and a joint takes the hoops of
 * the storey over it: both are read off the columns as designed and the columns designed again.
 */
export function capacityColumns103(o: FrameDesign103): { rows: ColumnRow[]; joint: JointContext103 } {
  const framing = framing103(o), spans = framing.map((f) => ({ demand: f.row.demand, mo: f.mo, way: f.way }));
  const fc = (d: ColumnDemand) => o.columnCtx(d, new Map()).mat.fc, first = o.columns[0], fy = first ? o.columnCtx(first, new Map()).mat.fy : 420;
  let feet: Map<string, { x: number; y: number }> | undefined, hoops: Map<string, { x: number; y: number }> | undefined, actions = new Map<string, ColumnActions103>(), rows: ColumnRow[] = [], last = '';
  for (let round = 0; round < ROUNDS; round++) {
    const next = columnActions103({ settings: o.settings, spans, columns: o.columns, fc, fy, ...(o.walls ? { walls: o.walls } : {}), ...(feet ? { feet } : {}), ...(hoops ? { hoops } : {}) }), key = JSON.stringify([...next.actions]);
    if (key === last) break;
    last = key; actions = next.actions;
    rows = o.design(actions);
    const framed = rows.filter((r) => actions.has(r.key));
    feet = new Map(framed.filter((r) => next.byFoot.has(r.key)).map((r) => [r.key, footOverstrength103(r.demand, o.columnCtx(r.demand, actions), r.adopted)]));
    hoops = new Map(framed.flatMap((r) => { const n = columnInpres103(r.demand, o.columnCtx(r.demand, actions), r.adopted, o.fmt).needs; return n ? [[r.key, { x: tidy(n.x), y: tidy(n.y) }] as const] : []; }));
  }
  return { rows, joint: { settings: o.settings, framing, actions, fc, fy, moc: (r) => footOverstrength103(r.demand, o.columnCtx(r.demand, actions), r.adopted) } };
}

/** Rounded so that a round that changes nothing reads as one. */
const tidy = (x: number): number => Math.round(x * 100) / 100;
