/**
 * Which steel members make up the seismic frames of a model, from its geometry and end releases:
 * the beams that reach a column with their moment, the column lines they or the braces hold, and
 * where the braces meet a beam away from its columns or a column away from its beams.
 */
import type { Element, Node, Section } from '../store/model.svelte';
import { steelRuns, type RunModel, type SteelRun } from '../engine/steel/flange-bracing';
import { computeLocalAxes3D, memberRoll } from '../engine/local-axes-3d';
import type { SteelFunction } from './functions';

type V = [number, number, number];
export interface FrameModel extends RunModel {
  elements: ReadonlyMap<number, Element>;
  nodes: ReadonlyMap<number, Node>;
  sections: ReadonlyMap<number, Section>;
}

export interface FrameBeam { id: number; run: SteelRun; /** From the node along the beam, horizontal. */ dir: V; farEndRigid: boolean }

export interface SeismicFrame {
  /** The beams arriving with their moment at a node of a column. */
  beamsAt: Map<number, FrameBeam[]>;
  columnsAt: Map<number, number[]>;
  momentBeams: Set<number>;
  momentColumns: Set<number>;
  bracedColumns: Set<number>;
  braces: Set<number>;
  /** Braces that end on a beam between its columns, with their nodes. */
  chevron: Map<number, number[]>;
  /** The members of such beams that reach the braces' node, with the node. */
  chevronBeams: Map<number, number>;
  /** Braces that end on a column between its beams. */
  kBraces: Set<number>;
  /** Whether a column goes on above the node. */
  above(node: number): boolean;
  axes(id: number): { depth: V; width: V };
}

/** Below this slope a brace belongs to a floor or a roof, not to a vertical frame. */
const VERTICAL_PLANE = 0.25;

const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function seismicFrame(model: FrameModel, fns: ReadonlyMap<number, SteelFunction>, pinned: (id: number, node: number) => boolean): SeismicFrame {
  const pt = (id: number): V => { const p = model.nodes.get(id)!; return [p.x, p.y, p.z ?? 0]; };
  const unit = (a: V, b: V): V => { const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1; return [d[0] / L, d[1] / L, d[2] / L]; };
  const far = (e: Element, node: number) => (e.nodeI === node ? e.nodeJ : e.nodeI);
  const add = <K, T>(m: Map<K, T[]>, k: K, v: T) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };

  const at: Record<'columns' | 'beams' | 'braces', Map<number, number[]>> = { columns: new Map(), beams: new Map(), braces: new Map() };
  const braces = new Set<number>();
  for (const [id, fn] of fns) {
    const e = model.elements.get(id)!;
    if (fn === 'bracing' && Math.abs(unit(pt(e.nodeI), pt(e.nodeJ))[2]) >= VERTICAL_PLANE) braces.add(id);
    const kind = fn === 'column' ? at.columns : fn === 'beam' ? at.beams : braces.has(id) ? at.braces : null;
    if (kind) for (const node of [e.nodeI, e.nodeJ]) add(kind, node, id);
  }

  const beamIds = [...fns].filter(([, f]) => f === 'beam').map(([id]) => id);
  const runs = steelRuns(model, { line: true, ids: beamIds });
  const rigid = (id: number, node: number) => at.columns.has(node) && model.elements.get(id)!.type !== 'truss' && !pinned(id, node);
  const beamsAt = new Map<number, FrameBeam[]>();
  const momentBeams = new Set<number>();
  for (const run of new Set(runs.values())) {
    const stops = run.nodes.map((node, i) => (at.columns.has(node) ? i : -1)).filter((i) => i >= 0);
    for (const i of stops) {
      for (const side of [-1, 1]) {
        const id = run.ids[side < 0 ? i - 1 : i];
        const node = run.nodes[i]!;
        if (id === undefined || !rigid(id, node)) continue;
        const next = side < 0 ? stops.filter((k) => k < i).at(-1) : stops.find((k) => k > i);
        const end = next ?? (side < 0 ? 0 : run.nodes.length - 1);
        const [a, b] = side < 0 ? [end, i] : [i, end];
        const span: SteelRun = {
          ids: run.ids.slice(a, b), nodes: run.nodes.slice(a, b + 1), reversed: run.reversed.slice(a, b), offsets: run.offsets.slice(a, b).map((x) => x - run.offsets[a]!),
          lengths: run.lengths.slice(a, b), total: run.lengths.slice(a, b).reduce((s, x) => s + x, 0),
        };
        const last = side < 0 ? span.ids[0]! : span.ids[span.ids.length - 1]!;
        add(beamsAt, node, { id, run: span, dir: unit(pt(node), pt(run.nodes[end]!)), farEndRigid: next !== undefined && rigid(last, run.nodes[end]!) });
        for (const m of span.ids) momentBeams.add(m);
      }
    }
  }

  const above = (node: number) => (at.columns.get(node) ?? []).some((id) => pt(far(model.elements.get(id)!, node))[2] > pt(node)[2] + 1e-6);
  const lineFrom = (nodes: Iterable<number>): Set<number> => {
    const out = new Set<number>(), queue = [...nodes];
    while (queue.length) for (const id of at.columns.get(queue.pop()!) ?? []) {
      if (out.has(id)) continue;
      out.add(id);
      const e = model.elements.get(id)!;
      queue.push(e.nodeI, e.nodeJ);
    }
    return out;
  };

  const chevron = new Map<number, number[]>(), chevronBeams = new Map<number, number>(), kBraces = new Set<number>();
  const held = new Set([...model.supports.values()].map((s) => s.nodeId));
  for (const id of braces) {
    const e = model.elements.get(id)!;
    for (const node of [e.nodeI, e.nodeJ]) {
      const beams = at.beams.get(node) ?? [];
      if (!at.columns.has(node) && beams.length) { add(chevron, id, node); for (const b of beams) chevronBeams.set(b, node); }
      if ((at.columns.get(node)?.length ?? 0) > 1 && !beams.length && !held.has(node)) kBraces.add(id);
    }
  }

  return {
    beamsAt, columnsAt: at.columns, momentBeams, braces, chevron, chevronBeams, kBraces, above,
    momentColumns: lineFrom(beamsAt.keys()),
    bracedColumns: lineFrom([...at.braces.keys()].filter((node) => at.columns.has(node))),
    axes(id) {
      const e = model.elements.get(id)!, [a, b] = [pt(e.nodeI), pt(e.nodeJ)];
      const localY = e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
      const ax = computeLocalAxes3D({ id: 0, x: a[0], y: a[1], z: a[2] }, { id: 1, x: b[0], y: b[1], z: b[2] }, localY, memberRoll(e, model.sections));
      return { depth: ax.ez as V, width: ax.ey as V };
    },
  };
}

export const alongAxis = (beam: FrameBeam, axis: V): number => Math.abs(dot(beam.dir, axis));
