import shared from '../../../../../engine/tests/benchmarks/der_kiureghian_neuenhofer_1992.json';
import { correlations, peaks, type CoherencyCase, type MsrsInput } from '../spectra/msrs';
import { ldrBasis, modalBasis, participation, type Basis } from '../spectra/ldr';

export type BeamName = 'flexible' | 'stiff';
export type Beam = { flexibility: number[][]; unitResponses: number[][]; influence: number[][]; omega: number[]; shapes: number[][] };
export type Replay = Record<BeamName, Beam> & { mass: number[]; dofs: number[] };
export const COUNTS = [3, 6, 9];
export const REFERENCE_MODES = 16;
export const CASE = '4';
const input = shared.input as MsrsInput;

export function basis(replay: Replay, beam: BeamName, kind: 'ldr' | 'modes', count: number): Basis {
  const b = replay[beam];
  return kind === 'ldr' ? ldrBasis(b.flexibility, replay.mass, b.influence, count) : modalBasis(b.omega, b.shapes, replay.mass, count);
}

export function msrsPeaks(replay: Replay, beam: BeamName, basisOf: Basis, caseId = CASE): number[] {
  const b = replay[beam];
  const a = shared.reference[beam].a;
  const eff = participation(basisOf, replay.mass, b.influence, b.unitResponses);
  const corr = correlations(basisOf.omega, (shared.input.cases as Record<string, CoherencyCase>)[caseId], input);
  return peaks(a, eff, basisOf.omega, corr, input, -1).map(p => p.total);
}

const studied = new WeakMap<Beam, Map<string, number[]>>();

/** msrsPeaks of `count` Ritz vectors or modes, kept per beam so the page computes each basis once. */
export function studyPeaks(replay: Replay, beam: BeamName, kind: 'ldr' | 'modes', count: number): number[] {
  const b = replay[beam];
  const cache = studied.get(b) ?? new Map<string, number[]>();
  studied.set(b, cache);
  const key = `${kind}-${count}`;
  if (!cache.has(key)) cache.set(key, msrsPeaks(replay, beam, basis(replay, beam, kind, count)));
  return cache.get(key)!;
}

/** The beam with a basis vector as displacement (its ordinate as colour). */
export function projection(replay: Replay, vector: number[], amplitude: number) {
  const nodes = Object.values(shared.solver.nodes);
  const at = new Map(replay.dofs.map((id, i) => [id, vector[i]]));
  const peak = Math.max(...vector.map(Math.abs), 1e-12);
  return {
    xy: nodes.flatMap(n => [n.x, n.z]),
    cells: Object.values(shared.solver.elements).flatMap(e => [e.nodeI - 1, e.nodeJ - 1]),
    displacement: nodes.flatMap(n => [0, amplitude * 8 * (at.get(n.id) ?? 0) / peak]),
    values: nodes.map(n => (at.get(n.id) ?? 0) / peak),
  };
}

export class BenchmarkFailure extends Error {}

/** Flexibility, unit-load responses, influence vectors and all modes of one beam from the production WASM solvers. */
export async function recompute(beam: BeamName, replay: Replay): Promise<Beam> {
  const engine = await import('../../../lib/engine/wasm-solver');
  const { model, responses } = await import('../derKiureghianNeuenhofer1992/benchmark');
  await engine.initSolver();
  const ei = shared.beams[beam].eiOverM * shared.massPerLength;
  type Raw = Parameters<typeof responses>[0];
  const uz = (r: Raw, id: number) => r.displacements.find(d => d.nodeId === id)!.uz;
  const flexibility = replay.dofs.map(() => new Array(replay.dofs.length).fill(0));
  const unitResponses: number[][] = [];
  replay.dofs.forEach((node, j) => {
    const r = engine.solve(model(beam, undefined, [{ type: 'nodal', data: { nodeId: node, fx: 0, fz: 1, my: 0 } }])) as unknown as Raw;
    replay.dofs.forEach((other, i) => { flexibility[i][j] = uz(r, other); });
    unitResponses.push(responses(r, ei));
  });
  const influence = [0, 1, 2].map(k => { const r = engine.solve(model(beam, k)) as unknown as Raw; return replay.dofs.map(id => uz(r, id)); });
  const modal = engine.solveModal(model(beam), new Map([[1, 0]]), replay.dofs.length) as unknown as { modes: { omega: number; displacements: { nodeId: number; uz: number }[] }[] };
  if (modal.modes.length !== replay.dofs.length) throw new BenchmarkFailure('modal');
  return {
    flexibility, unitResponses, influence, omega: modal.modes.map(m => m.omega),
    shapes: modal.modes.map(m => replay.dofs.map(id => m.displacements.find(d => d.nodeId === id)!.uz)),
  };
}
