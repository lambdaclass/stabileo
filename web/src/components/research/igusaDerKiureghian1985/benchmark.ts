import shared from '../../../../../engine/tests/benchmarks/igusa_der_kiureghian_1985.json';
import type { SolverInput } from '../../../lib/engine/types';
import { exactPair, floorSpectrum, perturbation, type Input, type Oscillator, type PrimaryMode } from '../spectra/frs';

export const benchmark = shared;
const t = shared.tableIII;
export const TABLE_MODES: PrimaryMode[] = t.frequencyHz.map((f, i) => ({
  omega: 2 * Math.PI * Number(f), zeta: t.damping[i], mass: 1e4 * Number(t.modalMass1e7[i]), phi: Number(t.phi9[i]), gamma: 1e4 * Number(t.participation1e7[i]),
}));
export const RATIOS = [0, ...shared.oscillator.massRatios];
export type InputName = 'wideBand' | 'narrowBand';
export const INPUTS: Record<InputName, Input> = Object.fromEntries(Object.entries(shared.input).filter(([, v]) => typeof v === 'object')
  .map(([k, v]) => [k, { omegaG: 2 * Math.PI * (v as { omegaGHz: number }).omegaGHz, zetaG: (v as { zetaG: number }).zetaG, tau: shared.input.tau }])) as Record<InputName, Input>;
export const FREQUENCIES = Array.from({ length: 30 }, (_, k) => 0.5 * 30 ** (k / 29));

export const oscillator = (ratio: number, hz: number): Oscillator => ({ omega: 2 * Math.PI * hz, zeta: shared.oscillator.damping, mass: Math.max(ratio, 1e-9) * shared.oscillator.totalMassKg / 1e3 });

export function spectrum(ratio: number, input: InputName, frequencies = FREQUENCIES): number[] {
  return frequencies.map(f => floorSpectrum(TABLE_MODES, oscillator(ratio, f), INPUTS[input], ratio > 0));
}

export const TUNED_HZ = TABLE_MODES[1].omega / (2 * Math.PI);

/** Floor spectrum of the oscillator tuned to structure mode 2, at exactly its frequency. */
export const tunedSpectrum = (ratio: number, input: InputName = 'wideBand') => spectrum(ratio, input, [TUNED_HZ])[0];

/**
 * The oscillator tuned to structure mode 2 (4.444 Hz, φ₉ = 1): Eqs. (3)–(4) against the exact pair. Without mass
 * nothing couples, and both columns give mode 2 and the oscillator as they are.
 */
export function tunedPair(ratio: number, detuning = 1) {
  const mode = TABLE_MODES[1];
  const osc = { ...oscillator(ratio, 0), omega: mode.omega * detuning };
  if (ratio === 0) {
    const apart = [{ omega: mode.omega, zeta: mode.zeta }, { omega: osc.omega, zeta: osc.zeta }];
    return { coupled: false, perturbation: apart, exact: apart };
  }
  const p = perturbation(mode, osc);
  return { coupled: true, perturbation: [p.structure, p.oscillator].sort((a, b) => a.omega - b.omega), exact: exactPair(mode, osc) };
}

export function model(): SolverInput {
  const map = <T>(data: Record<string, T>) => new Map(Object.entries(data).map(([id, value]) => [Number(id), structuredClone(value)]));
  return {
    nodes: map(shared.solver.nodes), materials: map(shared.solver.materials), sections: map(shared.solver.sections), elements: map(shared.solver.elements),
    supports: map(shared.solver.supports), loads: [], masses: structuredClone(shared.solver.masses),
  } as unknown as SolverInput;
}

type Modal = { modes: { frequency: number; displacements: { nodeId: number; ux: number }[] }[] };
export class BenchmarkFailure extends Error {}

export async function recompute(): Promise<Modal> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const modal = engine.solveModal(model(), new Map([[1, 0]]), shared.numModes) as unknown as Modal;
  if (modal.modes.length !== shared.numModes) throw new BenchmarkFailure('modal');
  return modal;
}

/** The two sticks drawn apart (internals 10 m to the right); colour is the mode shape's horizontal ordinate. */
export function projection(modal: Modal, mode: number, amplitude: number) {
  const nodes = Object.values(shared.solver.nodes);
  const shape = modal.modes[mode]?.displacements ?? [];
  const peak = Math.max(...shape.map(d => Math.abs(d.ux)), 1e-12);
  const side = (id: number) => (id >= 6 && id <= 9 ? 10 : 0);
  const xy = [...nodes.flatMap(n => [n.x + side(n.id), n.z]), 10, 0];
  const index = (id: number) => nodes.findIndex(n => n.id === id);
  const extra = nodes.length;
  const cells = Object.values(shared.solver.elements).flatMap(e => [e.nodeI === 100 && e.nodeJ === 6 ? extra : index(e.nodeI), index(e.nodeJ)]);
  cells.push(index(100), extra);
  const ux = (id: number) => shape.find(d => d.nodeId === id)?.ux ?? 0;
  return {
    xy, cells,
    displacement: [...nodes.flatMap(n => [amplitude * 6 * ux(n.id) / peak, 0]), amplitude * 6 * ux(100) / peak, 0],
    values: [...nodes.map(n => Math.abs(ux(n.id)) / peak), Math.abs(ux(100)) / peak],
  };
}

export type PublishedRow = { id: string; name: string; source: string; unit: string; reference: number; computed: number; metric: string; observed: number; tolerance: number; passed: boolean };
export const FREQUENCY_TOLERANCE = 0.005;

/** Table III frequencies against the production 11-DOF model as we read Tables I–II. */
export function publishedRows(modal: Modal): PublishedRow[] {
  return t.frequencyHz.map((text, i) => {
    const reference = Number(text);
    const computed = modal.modes[i].frequency;
    const observed = Math.abs(computed - reference) / reference;
    return { id: `f${i + 1}`, name: `frequency ${i + 1}`, source: t.source, unit: 'Hz', reference, computed, metric: 'relative difference', observed, tolerance: FREQUENCY_TOLERANCE, passed: observed <= FREQUENCY_TOLERANCE };
  });
}
