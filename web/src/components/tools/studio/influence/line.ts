import type { SolverInput } from '../../../../lib/engine/types';
import { computeElementDiagram } from '../../../../lib/engine/diagrams';
import { STEEL, type Section } from '../kit/catalog';
import type { Engine } from '../kit/engine.svelte';
import { axles, track, type InfluenceState } from './state';

/** A stretch in which the influence line is one cubic: its values at the four nodes of `NODES`. */
export type Piece = { from: number; to: number; at: readonly [number, number, number, number] };
export type Line = Piece[];

const NODES = [1 / 8, 3 / 8, 5 / 8, 7 / 8] as const;

/** Between supports and the section watched, influence lines are cubics, so four unit loads give each stretch exactly. */
export function valueIn(piece: Piece, x: number): number {
  const t = (x - piece.from) / (piece.to - piece.from);
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    let term = piece.at[i];
    for (let j = 0; j < 4; j++) if (j !== i) term *= (t - NODES[j]) / (NODES[i] - NODES[j]);
    sum += term;
  }
  return sum;
}

/** The effect of a unit load at `x`; at the jump of a shear line, the side asked for. Nothing off the beam. */
export function valueAt(line: Line, x: number, side: 'left' | 'right' = 'left'): number {
  const first = line[0], last = line[line.length - 1], reach = 1e-9 * (last.to - first.from);
  if (x < first.from - reach || x > last.to + reach) return 0;
  const piece = side === 'left' ? line.find(p => x <= p.to + reach) : [...line].reverse().find(p => x >= p.from - reach);
  return valueIn(piece ?? last, x);
}

export function influenceModel(s: InfluenceState, section: Pick<Section, 'a' | 'i'>): { model: SolverInput; marks: number[] } {
  const tolerance = 1e-6 * s.length, marks: number[] = [];
  for (const x of [...s.supports, 0, s.length, ...(s.effect === 'reaction' ? [] : [s.at])]) if (!marks.some(m => Math.abs(m - x) <= tolerance)) marks.push(x);
  marks.sort((a, b) => a - b);
  const node = (x: number) => marks.findIndex(m => Math.abs(m - x) <= tolerance) + 1;
  return {
    marks,
    model: {
      nodes: new Map(marks.map((x, k) => [k + 1, { id: k + 1, x, z: 0 }])),
      materials: new Map([[1, { id: 1, e: STEEL[s.code].beam.e, nu: 0.3 }]]), sections: new Map([[1, { id: 1, a: section.a, iz: section.i }]]),
      elements: new Map(marks.slice(1).map((_, k) => [k + 1, { id: k + 1, type: 'frame' as const, nodeI: k + 1, nodeJ: k + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
      supports: new Map(s.supports.map((x, k) => [k + 1, { id: k + 1, nodeId: node(x), type: k ? 'rollerX' as const : 'pinned' as const }])),
      loads: [],
    },
  };
}

/** What a unit load does, at each of its places, to the moment, the shear or the reaction watched. Sagging and lifting are positive. */
export function influenceLine(engine: Engine, s: InfluenceState, section: Pick<Section, 'a' | 'i'>): Line {
  const { model, marks } = influenceModel(s, section), session = engine.prepareLoadSession2D(model);
  const seen = marks.findIndex(m => Math.abs(m - s.at) <= 1e-6 * s.length), before = seen > 0, element = before ? seen : seen + 1;
  try {
    return marks.slice(1).map((to, k): Piece => {
      const from = marks[k];
      const at = NODES.map(t => {
        const answer = session.solve([{ type: 'pointOnElement', data: { elementId: k + 1, a: t * (to - from), p: -1 } }]);
        if (s.effect === 'reaction') return answer.reactions.find(r => r.nodeId === model.supports.get(s.support + 1)!.nodeId)!.rz;
        const f = answer.elementForces.find(f => f.elementId === element)!, a = model.nodes.get(element)!, b = model.nodes.get(element + 1)!;
        const { points } = computeElementDiagram(s.effect, f, a.x, 0, b.x, 0);
        return (s.effect === 'moment' ? -1 : 1) * (before ? points[points.length - 1] : points[0]).value;
      }) as unknown as Piece['at'];
      return { from, to, at };
    });
  } finally { session.free(); }
}

/** The sum of a load per metre over the stretches where the line has the sign asked for. */
export function areaOf(line: Line, sign: 1 | -1): number {
  let sum = 0;
  for (const piece of line) {
    const step = (piece.to - piece.from) / 32;
    for (let k = 0; k < 32; k++) for (const g of [-1, 1]) sum += step / 2 * Math.max(0, sign * valueIn(piece, piece.from + step * (k + 0.5 + g / (2 * Math.sqrt(3)))));
  }
  return sign * sum;
}

/** What the axles do together with the front one at `front`. */
export function effectOf(line: Line, s: InfluenceState, front: number, side: 'left' | 'right' = 'left'): number {
  return axles(s, front).reduce((sum, { x, p }) => sum + p * valueAt(line, x, side), 0);
}

export type Worst = { front: number; back: boolean; /** kN or kN·m, the lane included. */ value: number; lane: number };

const SAMPLES = 240, GOLDEN = (Math.sqrt(5) - 1) / 2;

/** The place and heading of the vehicle whose effect, with the lane's, is the largest in magnitude. */
export function worstOf(line: Line, s: InfluenceState): Worst {
  let best: Worst = { front: s.front, back: s.back, value: 0, lane: 0 };
  const lanes = { 1: s.lane * areaOf(line, 1), [-1]: s.lane * areaOf(line, -1) } as Record<1 | -1, number>;
  for (const back of s.vehicle === 'truck' ? [s.back, !s.back] : [s.back]) {
    const way = { ...s, back }, [from, to] = track(way), step = (to - from) / SAMPLES;
    const jumps = line.flatMap(p => [p.from, p.to]).flatMap(x => axles(way, 0).map(a => x - a.x)).filter(x => x >= from && x <= to);
    for (const sign of [1, -1] as const) for (const side of ['left', 'right'] as const) {
      const value = (x: number) => sign * effectOf(line, way, x, side);
      let at = from, top = -Infinity;
      const see = (x: number) => { const v = value(x); if (v > top + 1e-12) { top = v; at = x; } };
      for (let k = 0; k <= SAMPLES; k++) see(from + step * k);
      jumps.forEach(see);
      let a = Math.max(from, at - step), b = Math.min(to, at + step);
      for (let k = 0; k < 30; k++) { const c = b - GOLDEN * (b - a), d = a + GOLDEN * (b - a); if (value(c) >= value(d)) b = d; else a = c; }
      see((a + b) / 2);
      if (top + Math.abs(lanes[sign]) > Math.abs(best.value) * (1 + 1e-9) + 1e-12) best = { front: at, back, value: sign * top + lanes[sign], lane: lanes[sign] };
    }
  }
  return best;
}
