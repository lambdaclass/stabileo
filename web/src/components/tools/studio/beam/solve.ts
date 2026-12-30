import type { SolverInput } from '../../../../lib/engine/types';
import { computeDeformedShape, computeElementDiagram } from '../../../../lib/engine/diagrams';
import type { Engine } from '../kit/engine.svelte';
import { STEEL, type Section } from '../kit/catalog';
import { clean } from '../kit/units';
import type { BeamState } from './state';

export type Curve = [x: number, v: number][];
export type Extreme = { x: number; v: number };
export type BeamResult = {
  model: SolverInput;
  moment: Curve; shear: Curve; deflection: Curve;
  reactions: { x: number; r: number; m: number }[];
  /** Largest sagging and hogging moment, the larger of the two, shear and deflection. */
  sagging: Extreme; hogging: Extreme; peak: Extreme; shearPeak: Extreme; sag: Extreme;
  /** The deflection nearest to its limit, or farthest past it: a 300th of its span, or twice that for the tip of an overhang. */
  sagLimit: number; sagUse: number; sagWorst: Extreme;
  /** Largest bending stress, MPa, and its share of the yield strength. */
  stress: number; use: number;
  total: number;
};

export const DEFLECTION = 1 / 300;

type Bay = { from: number; to: number; q: number };

/** The stretches between supports and beyond them, with the load each carries. */
export function bays(s: BeamState): Bay[] {
  const edges = [0, ...s.supports, s.length];
  return edges.slice(1).map((to, k) => ({ from: edges[k], to, q: s.dead + (s.on[k] ? s.live : 0) })).filter(b => b.to - b.from > 1e-9);
}

export function beamModel(s: BeamState, section: Section): SolverInput {
  const tolerance = 1e-6 * s.length;
  const marks: number[] = [];
  for (const x of [...s.supports, 0, s.length, ...s.points.filter(p => p.p > 0).map(p => p.x)]) if (!marks.some(m => Math.abs(m - x) <= tolerance)) marks.push(x);
  marks.sort((a, b) => a - b);
  const at = (x: number) => marks.findIndex(m => Math.abs(m - x) <= tolerance) + 1;
  const stretches = bays(s), steel = STEEL[s.code].beam, last = s.supports.length - 1;
  const loads: SolverInput['loads'] = [];
  for (let k = 1; k < marks.length; k++) {
    const middle = (marks[k - 1] + marks[k]) / 2, q = stretches.find(b => middle > b.from && middle < b.to)?.q ?? 0;
    if (q) loads.push({ type: 'distributed', data: { elementId: k, qI: -q, qJ: -q } });
  }
  for (const p of s.points) if (p.p > 0) loads.push({ type: 'nodal', data: { nodeId: at(p.x), fx: 0, fz: -p.p, my: 0 } });
  return {
    nodes: new Map(marks.map((x, k) => [k + 1, { id: k + 1, x, z: 0 }])),
    materials: new Map([[1, { id: 1, e: steel.e, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: section.a, iz: section.i }]]),
    elements: new Map(marks.slice(1).map((_, k) => [k + 1, { id: k + 1, type: 'frame' as const, nodeI: k + 1, nodeJ: k + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    supports: new Map(s.supports.map((x, k) => [k + 1, {
      id: k + 1, nodeId: at(x),
      type: (k === 0 && s.left === 'fixed') || (k === last && s.right === 'fixed') ? 'fixed' as const : k === 0 ? 'pinned' as const : 'rollerX' as const,
    }])),
    loads,
  };
}

const extreme = (curve: Curve, better: (v: number, best: number) => boolean): Extreme =>
  curve.reduce<Extreme>((best, [x, v]) => (better(v, best.v) ? { x, v } : best), { x: curve[0]?.[0] ?? 0, v: 0 });
const farther = (v: number, best: number) => Math.abs(v) > Math.abs(best) * (1 + 1e-9);

/** Sagging positive; shear positive when it lifts the part on the left; deflection in m, down negative. */
export function solveBeam(engine: Engine, s: BeamState, section: Section): BeamResult {
  const model = beamModel(s, section);
  const answer = engine.solve(model);
  const moved = new Map(answer.displacements.map(d => [d.nodeId, d]));
  const held = new Map(answer.reactions.map(r => [r.nodeId, r]));
  const steel = STEEL[s.code].beam, ei = steel.e * 1000 * section.i;
  const total = bays(s).reduce((t, b) => t + b.q * (b.to - b.from), 0) + s.points.reduce((t, p) => t + p.p, 0);
  const moment: Curve = [], shear: Curve = [], deflection: Curve = [];
  for (const f of [...answer.elementForces].sort((a, b) => a.elementId - b.elementId)) {
    const el = model.elements.get(f.elementId)!, a = model.nodes.get(el.nodeI)!, b = model.nodes.get(el.nodeJ)!;
    const from = moved.get(a.id)!, to = moved.get(b.id)!;
    for (const [kind, curve, sign] of [['moment', moment, -1], ['shear', shear, 1]] as const)
      for (const p of computeElementDiagram(kind, f, a.x, 0, b.x, 0).points) curve.push([a.x + p.t * f.length, clean(sign * p.value, total * (kind === 'moment' ? s.length : 1))]);
    for (const p of computeDeformedShape(a.x, 0, b.x, 0, from.ux, from.uz, from.ry, to.ux, to.uz, to.ry, 1, f.length, false, false, ei, f.qI, f.qJ, f.pointLoads, f.distributedLoads)) deflection.push([p.x, p.y]);
  }
  const sagging = extreme(moment, (v, best) => v > 0 && farther(v, best)), hogging = extreme(moment, (v, best) => v < 0 && farther(v, best));
  const peak = Math.abs(hogging.v) > sagging.v ? hogging : sagging;
  const sag = extreme(deflection, farther);
  const sags = bays(s).map((b, k, all) => {
    const free = (k === 0 && s.supports[0] > 1e-9) || (k === all.length - 1 && s.supports[s.supports.length - 1] < s.length - 1e-9);
    const worst = extreme(deflection.filter(([x]) => x >= b.from - 1e-9 && x <= b.to + 1e-9), farther);
    return { worst, limit: DEFLECTION * (b.to - b.from) * (free ? 2 : 1) };
  });
  const tight = sags.reduce((a, b) => (Math.abs(b.worst.v) / b.limit > Math.abs(a.worst.v) / a.limit * (1 + 1e-9) ? b : a));
  const stress = Math.abs(peak.v) / section.w / 1000;
  return {
    model, moment, shear, deflection,
    reactions: s.supports.map((x, k) => {
      const r = held.get(model.supports.get(k + 1)!.nodeId);
      return { x, r: clean(r?.rz ?? 0, total), m: clean(r?.my ?? 0, total * s.length) };
    }),
    sagging, hogging, peak, shearPeak: extreme(shear, farther), sag, sagLimit: tight.limit, sagUse: Math.abs(tight.worst.v) / tight.limit, sagWorst: tight.worst,
    stress, use: stress / steel.fy, total,
  };
}
