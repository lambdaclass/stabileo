import type { SolverInput } from '../../../../lib/engine/types';
import type { Engine } from '../kit/engine.svelte';
import { STEEL, type Section } from '../kit/catalog';
import { WORKING } from '../beam/pick';
import { solveBeam } from '../beam/solve';
import { PLACES, beamOf, type Ends, type VibrationState } from './state';

export const GRAVITY = 9.80665;
const PARTS = 16;
export const MODES = 3;

/** βL of the first three modes: the roots of cos·cosh = ±1 and of tan = tanh. */
export const BETA: Record<Ends, readonly number[]> = {
  simple: [Math.PI, 2 * Math.PI, 3 * Math.PI],
  oneFixed: [3.926602312, 7.068582746, 10.21017612],
  bothFixed: [4.730040745, 7.853204624, 10.99560784],
  cantilever: [1.875104069, 4.694091133, 7.854757438],
};

export type Mode = { frequency: number; /** Position along the beam and displacement, the largest 1. */ shape: [x: number, v: number][] };
export type Vibration = { model: SolverInput; modes: Mode[]; /** kg/m, with the beam itself. */ mass: number; /** Stress over what is allowed, and deflection over its limit, under what it carries. */ bending: number; sag: number };

/** kg/m of the beam and what it carries. */
export const massOf = (s: VibrationState, section: Pick<Section, 'mass'>) => s.carried * 1000 / GRAVITY + section.mass;

/** The frequencies of an ideal beam, Hz: βₙ²/2πL² · √(EI/m). */
export const handbook = (s: VibrationState, section: Pick<Section, 'mass' | 'i'>): number[] =>
  BETA[s.ends].map(b => b * b / (2 * Math.PI * s.length ** 2) * Math.sqrt(STEEL[s.code].beam.e * 1e6 * section.i / massOf(s, section)));

export function vibrationModel(s: VibrationState, section: Section, parts = PARTS): SolverInput {
  const last = parts + 1, steel = STEEL[s.code].beam;
  const supports: SolverInput['supports'] = new Map([[1, { id: 1, nodeId: 1, type: s.ends === 'simple' ? 'pinned' as const : 'fixed' as const }]]);
  if (s.ends !== 'cantilever') supports.set(2, { id: 2, nodeId: last, type: s.ends === 'bothFixed' ? 'fixed' : 'rollerX' });
  return {
    nodes: new Map(Array.from({ length: last }, (_, k) => [k + 1, { id: k + 1, x: s.length * k / parts, z: 0 }])),
    materials: new Map([[1, { id: 1, e: steel.e, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: section.a, iz: section.i }]]),
    elements: new Map(Array.from({ length: parts }, (_, k) => [k + 1, { id: k + 1, type: 'frame' as const, nodeI: k + 1, nodeJ: k + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    supports,
    loads: s.carried > 0 ? Array.from({ length: parts }, (_, k) => ({ type: 'distributed' as const, data: { elementId: k + 1, qI: -s.carried, qJ: -s.carried } })) : [],
  };
}

type RawMode = { frequency: number; displacements: { nodeId: number; ux: number; uz: number }[] };

/** The first modes that bend the beam; those that stretch it along its axis are left out. */
export function vibrate(engine: Engine, s: VibrationState, section: Section): Vibration {
  const model = vibrationModel(s, section), mass = massOf(s, section), all = 3 * model.nodes.size;
  let bending: RawMode[] = [];
  for (let count = 6; ; count = Math.min(2 * count, all)) {
    const { modes } = engine.solveModal({ ...model, loads: [] }, new Map([[1, mass / section.a]]), count) as { modes: RawMode[] };
    bending = modes.filter(m => Math.max(...m.displacements.map(d => Math.abs(d.uz))) > Math.max(...m.displacements.map(d => Math.abs(d.ux))));
    if (bending.length >= MODES || count === all) break;
  }
  if (bending.length < MODES) throw new Error('the beam has fewer than three bending modes');
  const statics = solveBeam(engine, beamOf(s), section);
  return {
    model, mass, bending: statics.stress / (WORKING * STEEL[s.code].beam.fy), sag: statics.sagUse,
    modes: bending.slice(0, MODES).map(m => {
      const moved = new Map(m.displacements.map(d => [d.nodeId, d.uz])), raw = [...model.nodes.values()].map((n): [number, number] => [n.x, moved.get(n.id) ?? 0]);
      const top = raw.reduce((best, [, v]) => (Math.abs(v) > Math.abs(best) * (1 + 1e-6) ? v : best), 0);
      return { frequency: m.frequency, shape: raw.map(([x, v]) => [x, v / top]) };
    }),
  };
}

/** The lightest section that holds what the beam carries and vibrates fast enough for the place. */
export function pickQuiet(engine: Engine, s: VibrationState, sections: readonly Section[]): Section | null {
  const by = sections[0], solved = solveBeam(engine, beamOf(s), by), fy = STEEL[s.code].beam.fy;
  return sections.find(c => handbook(s, c)[0] >= PLACES[s.place] * (1 + 1e-4) && Math.abs(solved.peak.v) / c.w / 1000 <= WORKING * fy && solved.sagUse * by.i / c.i <= 1) ?? null;
}
