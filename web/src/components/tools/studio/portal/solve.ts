import type { SolverInput } from '../../../../lib/engine/types';
import { computeDeformedShape, computeElementDiagram } from '../../../../lib/engine/diagrams';
import { STEEL, type Section } from '../kit/catalog';
import type { Engine } from '../kit/engine.svelte';
import { clean } from '../kit/units';
import { WORKING } from '../beam/pick';
import type { PortalState } from './state';

/** The deflections a frame is accepted with: at the eaves over its height, and of its beam over its span. */
export const SWAY = 1 / 150, SAG = 1 / 300;
/** What the loads are multiplied by before asking whether the frame buckles, and the margin it needs then for this method to hold. */
export const FACTORED = 1.5, MARGIN = 3;

/** One place of a member: moment positive when it stretches the inner side, axial force positive in tension, and where the place moves to. */
export type Station = { x: number; z: number; m: number; n: number; dx: number; dz: number };
export type Member = { stations: Station[]; /** Unit vector from the member to the outside of the frame. */ out: readonly [number, number] };
export type PortalResult = {
  model: SolverInput; members: Member[];
  peak: Station; /** Sideways at the eaves, and the largest drop of the beam, m. */ sway: number; sag: number;
  /** Outward push and lift of each base, kN, and its moment. */
  bases: { x: number; push: number; up: number; m: number }[];
  total: number;
};

type Corner = readonly [x: number, z: number];
export const corners = (s: PortalState): Corner[] => [[0, 0], [0, s.height], ...(s.rise > 0 ? [[s.span / 2, s.height + s.rise] as const] : []), [s.span, s.height], [s.span, 0]];

/** The frame with each member in `parts`. The roof's load goes with the plan, so on a slope it is part across the member and part along it. */
export function portalModel(s: PortalState, section: Pick<Section, 'a' | 'i'>, parts = 1): SolverInput {
  const line = corners(s), points = [line[0], ...line.slice(1).flatMap((to, k) => Array.from({ length: parts }, (_, j): Corner => [line[k][0] + (to[0] - line[k][0]) * (j + 1) / parts, line[k][1] + (to[1] - line[k][1]) * (j + 1) / parts]))];
  const loads: SolverInput['loads'] = [], q = s.dead + s.live;
  points.slice(1).forEach((b, k) => {
    const a = points[k], length = Math.hypot(b[0] - a[0], b[1] - a[1]), cos = (b[0] - a[0]) / length, sin = (b[1] - a[1]) / length;
    if (q <= 0 || Math.abs(cos) < 1e-9) return;
    loads.push({ type: 'distributed', data: { elementId: k + 1, qI: -q * cos * cos, qJ: -q * cos * cos } });
    if (sin) loads.push({ type: 'axialDistributed', data: { elementId: k + 1, qI: -q * cos * sin, qJ: -q * cos * sin } });
  });
  if (s.wind > 0) loads.push({ type: 'nodal', data: { nodeId: parts + 1, fx: s.wind, fz: 0, my: 0 } });
  const base = s.bases === 'fixed' ? 'fixed' as const : 'pinned' as const;
  return {
    nodes: new Map(points.map(([x, z], k) => [k + 1, { id: k + 1, x, z }])),
    materials: new Map([[1, { id: 1, e: STEEL[s.code].beam.e, nu: 0.3 }]]), sections: new Map([[1, { id: 1, a: section.a, iz: section.i }]]),
    elements: new Map(points.slice(1).map((_, k) => [k + 1, { id: k + 1, type: 'frame' as const, nodeI: k + 1, nodeJ: k + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    supports: new Map([[1, { id: 1, nodeId: 1, type: base }], [2, { id: 2, nodeId: points.length, type: base }]]), loads,
  };
}

export function solvePortal(engine: Engine, s: PortalState, section: Section): PortalResult {
  const model = portalModel(s, section), answer = engine.solve(model), ei = STEEL[s.code].beam.e * 1000 * section.i;
  const moved = new Map(answer.displacements.map(d => [d.nodeId, d])), total = (s.dead + s.live) * s.span, scale = (total + s.wind) * Math.max(s.span, s.height + s.rise);
  const members = [...answer.elementForces].sort((a, b) => a.elementId - b.elementId).map((f): Member => {
    const el = model.elements.get(f.elementId)!, a = model.nodes.get(el.nodeI)!, b = model.nodes.get(el.nodeJ)!, from = moved.get(a.id)!, to = moved.get(b.id)!;
    const moments = computeElementDiagram('moment', f, a.x, a.z, b.x, b.z).points, cos = (b.x - a.x) / f.length, sin = (b.z - a.z) / f.length;
    const bent = computeDeformedShape(a.x, a.z, b.x, b.z, from.ux, from.uz, from.ry, to.ux, to.uz, to.ry, 1, f.length, false, false, ei, f.qI, f.qJ, f.pointLoads, f.distributedLoads);
    const at = (t: number) => { const k = Math.min(bent.length - 2, Math.floor(t * (bent.length - 1))), w = t * (bent.length - 1) - k; return [bent[k].x + (bent[k + 1].x - bent[k].x) * w, bent[k].y + (bent[k + 1].y - bent[k].y) * w]; };
    return {
      out: [-sin, cos],
      stations: moments.map(({ t, value }) => {
        const x = a.x + t * (b.x - a.x), z = a.z + t * (b.z - a.z), [px, pz] = at(t);
        return { x, z, m: clean(-value, scale), n: clean(f.nStart + (f.nEnd - f.nStart) * t, total + s.wind), dx: px - x, dz: pz - z };
      }),
    };
  });
  const all = members.flatMap(m => m.stations), eaves = [2, model.nodes.size - 1].map(id => moved.get(id)!.ux);
  const held = new Map(answer.reactions.map(r => [r.nodeId, r]));
  return {
    model, members, total,
    peak: all.reduce((best, p) => (Math.abs(p.m) > Math.abs(best.m) * (1 + 1e-9) ? p : best)),
    sway: eaves.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)),
    sag: Math.max(0, ...members.slice(1, -1).flatMap(m => m.stations.map(p => -p.dz))),
    bases: [1, model.nodes.size].map((id, k) => { const r = held.get(id)!; return { x: k * s.span, push: clean(k ? -r.rx : r.rx, total + s.wind), up: clean(r.rz, total + s.wind), m: clean(r.my, scale) }; }),
  };
}

/** The multiple of its loads at which the frame buckles in its plane; infinite when nothing is compressed. It grows with the inertia. */
export function portalBuckling(engine: Engine, s: PortalState, section: Pick<Section, 'a' | 'i'>, parts = 2): number {
  if (s.dead + s.live <= 0) return Infinity;
  const { modes } = engine.solveBuckling(portalModel(s, section, parts), 1) as { modes: { loadFactor: number }[] };
  return modes[0]?.loadFactor > 0 ? modes[0].loadFactor : Infinity;
}

export type PortalUse = { /** Stress with the moments its sway adds, MPa. */ stress: number; strength: number; sway: number; sag: number; margin: number; /** The largest of the shares; above 1 it does not hold. */ worst: number };

/** What one section uses of each limit, from a frame solved with section `by`: the moments stay, and the sway and the buckling go with the inertia. */
export function useOf(s: PortalState, r: PortalResult, factor: number, by: Pick<Section, 'i'>, c: Section): PortalUse {
  const margin = factor * c.i / by.i / FACTORED, grow = margin <= 1 ? Infinity : margin >= 10 ? 1 : 1 / (1 - 1 / margin);
  const stress = Math.max(...r.members.flatMap(m => m.stations.map(p => Math.abs(p.n) / c.a + (p.m === 0 ? 0 : grow * Math.abs(p.m)) / c.w))) / 1000;
  const strength = stress / (WORKING * STEEL[s.code].beam.fy), sway = Math.abs(r.sway) * by.i / c.i / (SWAY * s.height), sag = r.sag * by.i / c.i / (SAG * s.span);
  return { stress, strength, sway, sag, margin, worst: Math.max(strength, sway, sag, MARGIN / margin) };
}

/**
 * The lightest section that holds. The frame solved with `by` tells which are worth trying; each of those is solved again,
 * because the shortening of its members moves the moments a few per cent from one section to another.
 */
export function pickPortal(engine: Engine, s: PortalState, r: PortalResult, factor: number, by: Section, sections: readonly Section[]): Section | null {
  const holds = (c: Section) => useOf(s, r, factor, by, c).worst <= 1.15 && useOf(s, solvePortal(engine, s, c), factor * c.i / by.i, c, c).worst <= 1;
  return sections.find(holds) ?? null;
}
