import type { SolverInput } from '../../../../lib/engine/types';
import type { Engine } from '../kit/engine.svelte';
import { STEEL, type Section } from '../kit/catalog';
import { clean } from '../kit/units';
import { forcesOf, type ArchForces } from './forces';
import { axis } from './shape';
import type { ArchState } from './state';

export const SEGMENTS = 32;
const GRAVITY = 9.80665;
/** Unreinforced masonry or plain concrete: MPa and kN/m³. */
export const MASONRY = { e: 20000, weight: 23 };
/** The share of its yield a tie works at, and what sizes it. */
const TIE_STRESS = 0.5;

export type Station = { x: number; z: number; n: number; m: number; v: number };
export type ArchResult = {
  model: SolverInput;
  stations: Station[];
  /** Where the resultant passes, over the same x: the arch bends by its distance to the axis. */
  thrust: [x: number, z: number][];
  /** Deflected axis, m. */
  moved: { ux: number; uz: number }[];
  horizontal: number; vertical: [number, number];
  /** Compression positive; the largest moment, and the one a straight beam would have. */
  axial: Station; bending: Station; beamMoment: number; sag: number;
  total: number; length: number;
  /** Bending and compression together: stress (MPa) and share of the yield, for steel. */
  stress: number; use: number; worst: Station;
  /** Eccentricity of the resultant over the thickness: up to 1/6 nothing cracks, past 1/2 it leaves the masonry. */
  eccentricity: number;
  tie: { force: number; area: number } | null;
};

export type ArchSection = { a: number; i: number; w: number; e: number; /** kN per metre of arch. */ weight: number };

export function archSection(s: ArchState, section: Section): ArchSection {
  if (s.build === 'masonry') return { a: s.thickness, i: s.thickness ** 3 / 12, w: s.thickness ** 2 / 6, e: MASONRY.e, weight: MASONRY.weight * s.thickness };
  return { a: section.a, i: section.i, w: section.w, e: STEEL[s.code][section.form].e, weight: section.mass * GRAVITY / 1000 };
}

/** Downward loads at the nodes, kN: load per metre of span, own weight along the arch, and the point load shared by the two nodes beside it. */
export function archLoads(s: ArchState, xs: readonly number[], zs: readonly number[], weight: number): number[] {
  const down = xs.map(() => 0), half = s.span / 2, n = xs.length - 1;
  for (let k = 0; k < n; k++) {
    const dx = xs[k + 1] - xs[k], q = s.load + ((xs[k] + xs[k + 1]) / 2 < half ? s.half : 0);
    const p = (q * dx + weight * Math.hypot(dx, zs[k + 1] - zs[k])) / 2;
    down[k] += p; down[k + 1] += p;
  }
  if (s.point > 0) {
    const at = s.at * n, k = Math.min(n - 1, Math.floor(at));
    down[k] += s.point * (k + 1 - at); down[k + 1] += s.point * (at - k);
  }
  return down;
}

export function archModel(s: ArchState, section: Section): { model: SolverInput; down: number[]; tieArea: number } {
  const z = axis(s.curve, s.span, s.rise), n = SEGMENTS;
  const xs = Array.from({ length: n + 1 }, (_, k) => s.span * k / n), zs = xs.map((x, k) => (k === 0 || k === n ? 0 : z(x)));
  const props = archSection(s, section), down = archLoads(s, xs, zs, props.weight);
  const crown = n / 2, steel = STEEL[s.code].round;
  const freeThrust = beamMoments(xs, down)[crown] / s.rise;
  const tieArea = s.ends === 'tied' ? Math.max(1e-4, freeThrust / (TIE_STRESS * steel.fy * 1000)) : 0;
  const elements: SolverInput['elements'] = new Map(xs.slice(1).map((_, k) => [k + 1, {
    id: k + 1, type: 'frame' as const, nodeI: k + 1, nodeJ: k + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: s.ends === 'three' && k + 1 === crown,
  }]));
  if (s.ends === 'tied') elements.set(n + 1, { id: n + 1, type: 'truss', nodeI: 1, nodeJ: n + 1, materialId: 2, sectionId: 2, hingeStart: true, hingeEnd: true });
  const end = s.ends === 'fixed' ? 'fixed' as const : 'pinned' as const;
  return {
    down, tieArea,
    model: {
      nodes: new Map(xs.map((x, k) => [k + 1, { id: k + 1, x, z: zs[k] }])),
      materials: new Map([[1, { id: 1, e: props.e, nu: 0.2 }], [2, { id: 2, e: steel.e, nu: 0.3 }]]),
      sections: new Map([[1, { id: 1, a: props.a, iz: props.i }], [2, { id: 2, a: Math.max(tieArea, 1e-6), iz: 1e-8 }]]),
      elements,
      supports: new Map([[1, { id: 1, nodeId: 1, type: end }], [2, { id: 2, nodeId: n + 1, type: s.ends === 'tied' ? 'rollerX' as const : end }]]),
      loads: down.flatMap((p, k) => (p ? [{ type: 'nodal' as const, data: { nodeId: k + 1, fx: 0, fz: -p, my: 0 } }] : [])),
    },
  };
}

/** Moments of the straight simply supported beam of the same span under the same loads. */
export function beamMoments(xs: readonly number[], down: readonly number[]): number[] {
  const span = xs[xs.length - 1], left = down.reduce((s, p, k) => s + p * (span - xs[k]) / span, 0);
  return xs.map((x, j) => left * x - down.reduce((s, p, k) => s + (k < j ? p * (x - xs[k]) : 0), 0));
}

/** The engine's solution of the arch. */
export function engineForces(engine: Engine, s: ArchState, model: SolverInput): ArchForces {
  const answer = engine.solve(model), n = SEGMENTS;
  const forces = new Map(answer.elementForces.map(f => [f.elementId, f])), pieces = Array.from({ length: n }, (_, k) => forces.get(k + 1)!);
  const moved = new Map(answer.displacements.map(d => [d.nodeId, d])), held = new Map(answer.reactions.map(r => [r.nodeId, r]));
  const tie = s.ends === 'tied' ? forces.get(n + 1)!.nStart : 0;
  return {
    n: pieces.map(f => f.nStart), v: pieces.map(f => f.vStart), m: [-pieces[0].mStart, ...pieces.map(f => -f.mEnd)],
    moved: [...model.nodes.keys()].map(id => ({ ux: moved.get(id)?.ux ?? 0, uz: moved.get(id)?.uz ?? 0 })),
    horizontal: s.ends === 'tied' ? tie : Math.abs(held.get(1)?.rx ?? 0), vertical: [held.get(1)?.rz ?? 0, held.get(n + 1)?.rz ?? 0], tie,
  };
}

/** The arch as the engine solves it or, without one, by the force method: the same numbers, fast enough to follow a drag. */
export function solveArch(engine: Engine | null, s: ArchState, section: Section): ArchResult {
  const { model, down, tieArea } = archModel(s, section);
  const { n: axial, v: shear, m, moved, horizontal, vertical, tie } = engine ? engineForces(engine, s, model) : forcesOf(s, model, down);
  const n = SEGMENTS, props = archSection(s, section);
  const nodes = [...model.nodes.values()], xs = nodes.map(v => v.x), zs = nodes.map(v => v.z ?? 0);
  const total = down.reduce((a, b) => a + b, 0), scale = total * s.span;
  const stations = xs.map((x, k): Station => {
    const mean = (of: readonly number[]) => (of[Math.max(0, k - 1)] + of[Math.min(n - 1, k)]) / 2;
    return { x, z: zs[k], n: clean(-mean(axial), total), m: clean(m[k], scale), v: clean(mean(shear), total) };
  });
  const largest = (of: (p: Station) => number) => stations.reduce((best, p) => (of(p) > of(best) * (1 + 1e-9) ? p : best));
  const worst = largest(p => Math.abs(p.n) / props.a + Math.abs(p.m) / props.w);
  const stress = (Math.abs(worst.n) / props.a + Math.abs(worst.m) / props.w) / 1000;
  const eccentric = largest(p => (p.n > 0 ? Math.abs(p.m) / p.n : p.m ? Infinity : 0));
  return {
    model, stations, horizontal, total,
    thrust: horizontal > 1e-9 * total ? stations.map(p => [p.x, p.z + p.m / horizontal]) : [],
    moved, vertical,
    axial: largest(p => p.n), bending: largest(p => Math.abs(p.m)),
    beamMoment: Math.max(...beamMoments(xs, down)),
    sag: Math.max(...moved.map(d => Math.abs(d.uz))),
    length: xs.slice(1).reduce((t, x, k) => t + Math.hypot(x - xs[k], zs[k + 1] - zs[k]), 0),
    stress, use: s.build === 'steel' ? stress / STEEL[s.code][section.form].fy : 0, worst,
    eccentricity: s.build === 'masonry' ? (eccentric.n > 0 ? Math.abs(eccentric.m) / eccentric.n / s.thickness : Infinity) : 0,
    tie: s.ends === 'tied' ? { force: tie, area: tieArea } : null,
  };
}

/** The load multiple at which the arch buckles in its plane; null when none was found. */
export function* archBuckling(engine: Engine, model: SolverInput): Generator<void, number | null> {
  yield;
  const modes = (engine.solveBuckling(model, 1) as { modes?: { loadFactor: number }[] }).modes ?? [];
  const factor = modes[0]?.loadFactor;
  return factor !== undefined && Number.isFinite(factor) && factor > 0 ? factor : null;
}
