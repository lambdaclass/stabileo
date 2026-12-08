import shared from '../../../../../engine/tests/benchmarks/der_kiureghian_neuenhofer_1992.json';
import tables from '../../../../../research/benchmarks/der-kiureghian-neuenhofer-1992/reference-results/paper-tables.json';
import type { SolverInput } from '../../../lib/engine/types';
import { correlations, omegaFor, peaks, type CoherencyCase, type Correlations, type MsrsInput, type Peak } from '../spectra/msrs';

export const benchmark = shared;
export const paperTables = tables;
export const input = shared.input as MsrsInput;
export type BeamName = 'flexible' | 'stiff';
export type CaseId = '1' | '2' | '3' | '4' | '5';
export const BEAMS: BeamName[] = ['flexible', 'stiff'];
export const CASES: CaseId[] = ['1', '2', '3', '4', '5'];
export const RESPONSES = 5;
export type Structure = { omega: number[]; a: number[][]; b: number[][][] };

export const caseSpec = (id: CaseId, vApp?: number): CoherencyCase => {
  const spec = { ...(shared.input.cases as Record<CaseId, CoherencyCase>)[id] };
  if (vApp !== undefined && spec.vApp) spec.vApp = vApp;
  return spec;
};

export function analyse(structure: Structure, id: CaseId, vApp?: number, crossSign = -1): { corr: Correlations; peaks: Peak[] } {
  const corr = correlations(structure.omega, caseSpec(id, vApp), input);
  return { corr, peaks: peaks(structure.a, structure.b, structure.omega, corr, input, crossSign) };
}

type Raw = { displacements: { nodeId: number; uz: number }[]; elementForces: { elementId: number; mEnd: number; vEnd: number; vStart: number }[] };

/** z = 10³ [u1/L, u2/L, LM/EI, L²V1/EI, L²V2/EI] with the sign conventions of the paper's Table III. */
export function responses(result: Raw, ei: number): number[] {
  const L = shared.span;
  const u = (id: number) => result.displacements.find(d => d.nodeId === id)!.uz;
  const f = (id: number) => result.elementForces.find(e => e.elementId === id)!;
  const [left, right] = shared.middleElements.map(f);
  return [1e3 * u(shared.midspanNodes[0]) / L, 1e3 * u(shared.midspanNodes[1]) / L, 1e3 * L * left.mEnd / ei,
    1e3 * L * L * left.vEnd / ei, 1e3 * L * L * right.vStart / ei];
}

export function model(beam: BeamName, settlement?: number, loads: SolverInput['loads'] = []): SolverInput {
  const ei = shared.beams[beam].eiOverM * shared.massPerLength;
  const map = <T>(data: Record<string, T>) => new Map(Object.entries(data).map(([id, value]) => [Number(id), structuredClone(value)]));
  const supports = map(shared.solver.supports) as unknown as SolverInput['supports'];
  if (settlement !== undefined) (supports.get(settlement + 1) as unknown as { dz: number }).dz = 1;
  return {
    nodes: map(shared.solver.nodes), materials: new Map([[1, { ...shared.solver.materials['1'], e: ei / 1000 }]]),
    sections: map(shared.solver.sections), elements: map(shared.solver.elements), supports, loads,
    masses: structuredClone(shared.solver.masses),
  } as unknown as SolverInput;
}

export class BenchmarkFailure extends Error {}

/** Frequencies, Table III and Table IV of one beam from the production WASM modal and static solvers. */
export async function recompute(beam: BeamName): Promise<Structure> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const ei = shared.beams[beam].eiOverM * shared.massPerLength;
  const modal = engine.solveModal(model(beam), new Map([[1, 0]]), shared.numModes) as unknown as { modes: { omega: number; displacements: { nodeId: number; uz: number }[] }[] };
  if (modal.modes.length !== shared.numModes) throw new BenchmarkFailure('modal');
  const masses = new Map(shared.solver.masses.nodal.map(m => [m.nodeId, m.massZ]));
  const influence = [0, 1, 2].map(k => engine.solve(model(beam, k)) as unknown as Raw);
  const a = influence.map(r => responses(r, ei));
  const b = Array.from({ length: RESPONSES }, () => [0, 1, 2].map(() => new Array(shared.numModes).fill(0)));
  modal.modes.forEach((mode, i) => {
    const phi = (id: number) => mode.displacements.find(d => d.nodeId === id)?.uz ?? 0;
    const loads = [...masses].map(([nodeId, m]) => ({ type: 'nodal', data: { nodeId, fx: 0, fz: mode.omega ** 2 * m * phi(nodeId), my: 0 } }));
    const z = responses(engine.solve(model(beam, undefined, loads as SolverInput['loads'])) as unknown as Raw, ei);
    const generalized = [...masses].reduce((t, [id, m]) => t + m * phi(id) ** 2, 0);
    influence.forEach((r, k) => {
      const rk = (id: number) => r.displacements.find(d => d.nodeId === id)!.uz;
      const beta = [...masses].reduce((t, [id, m]) => t + m * phi(id) * rk(id), 0) / generalized;
      z.forEach((value, q) => { b[q][k][i] = -value * beta; });
    });
  });
  return { omega: modal.modes.map(m => m.omega), a, b };
}

/** Oblique-free elevation of the beam; values are the mode shape of `mode` (or zero), in metres × 1000 / L. */
export function projection(modal: { modes: { displacements: { nodeId: number; uz: number }[] }[] }, mode: number, amplitude: number) {
  const nodes = Object.values(shared.solver.nodes);
  const shape = modal.modes[mode]?.displacements ?? [];
  const u = nodes.map(n => shape.find(d => d.nodeId === n.id)?.uz ?? 0);
  const peak = Math.max(...u.map(Math.abs)) || 1;
  return {
    xy: nodes.flatMap(n => [n.x, n.z]),
    cells: Object.values(shared.solver.elements).flatMap(e => [e.nodeI - 1, e.nodeJ - 1]),
    displacement: nodes.flatMap((_, i) => [0, amplitude * 8 * u[i] / peak]),
    values: u.map(v => v / peak),
  };
}

export type PublishedRow = {
  id: string; name: string; source: string; unit: string; reference: number; computed: number;
  metric: string; observed: number; tolerance: number; passed: boolean;
};

/** One unit in the last printed digit; for integers ending in zeros, the unit of the third significant figure. */
export function printedUnit(text: string): number {
  const digits = text.replace('-', '');
  if (digits.includes('.')) return 10 ** -digits.split('.')[1].length;
  const trailing = digits.length - digits.replace(/0+$/, '').length;
  return digits.length > 3 && trailing > 0 ? 10 ** Math.min(trailing, digits.length - 3) : 1;
}

export const TOLERANCE = { frequency: 0.002, correlation: 0.05, peak: 0.05, fraction: 0.05, omegaF: 0.05 };
const PAIRS: Record<string, [number, number]> = { kk: [0, 0], kl: [0, 1], 12: [0, 1], 21: [1, 0], 13: [0, 2], 31: [2, 0] };

/** Every number of Tables II–IX and the ω_f of p. 730, against ours (cross term with the paper's sign). */
export function publishedRows(structures: Record<BeamName, Structure>, analyses: Record<BeamName, Record<CaseId, Correlations>>): PublishedRow[] {
  const rows: PublishedRow[] = [];
  const add = (id: string, source: string, text: string, computed: number, metric: 'absolute difference' | 'relative difference', tolerance: number, unit = '') => {
    const reference = Number(text);
    const observed = metric === 'absolute difference' ? Math.abs(computed - reference) : Math.abs(computed - reference) / Math.abs(reference);
    rows.push({ id, name: id, source: `${tables.source.split(',')[0]}, ${source}`, unit, reference, computed, metric, observed, tolerance, passed: observed <= tolerance });
  };
  for (const beam of BEAMS) tables.tableII[beam].forEach((v, i) => add(`II-${beam}-${i + 1}`, 'Table II', v, structures[beam].omega[i], 'relative difference', TOLERANCE.frequency, 'rad/s'));
  tables.tableIII.forEach((row, k) => row.forEach((v, q) => add(`III-${k + 1}-z${q + 1}`, 'Table III', v, structures.flexible.a[k][q], 'absolute difference', printedUnit(v) * 1.000001)));
  for (let q = 0; q < RESPONSES; q++) (tables.tableIV as Record<string, string[][]>)[`z${q + 1}`].forEach((row, k) => row.forEach((v, i) =>
    add(`IV-z${q + 1}-${k + 1}-${i + 1}`, 'Table IV', v, structures.flexible.b[q][k][i], 'absolute difference', printedUnit(v) * 1.000001)));
  for (const id of CASES) (tables.tableV as Record<string, string[]>)[id].forEach((v, c) => {
    const [k, l] = [[0, 0], [0, 1], [0, 2]][c];
    add(`V-${id}-${k + 1}${l + 1}`, 'Table V', v, analyses.flexible[id].uu[k][l], 'absolute difference', TOLERANCE.correlation);
  });
  for (const [id, pairs] of Object.entries(tables.tableVI) as [CaseId, Record<string, Record<BeamName, string[]>>][]) {
    for (const [pair, beams] of Object.entries(pairs)) for (const beam of BEAMS) beams[beam].forEach((v, j) => {
      const [k, l] = PAIRS[pair];
      add(`VI-${id}-${pair}-${beam}-${j + 1}`, 'Table VI', v, -analyses[beam][id].us[k][l][j], 'absolute difference', TOLERANCE.correlation);
    });
  }
  for (const [id, pairs] of Object.entries(tables.tableVII) as [CaseId, Record<string, Record<BeamName, (string | null)[][]>>][]) {
    for (const [pair, beams] of Object.entries(pairs)) for (const beam of BEAMS) beams[beam].forEach((row, i) => row.forEach((v, j) => {
      if (v === null) return;
      const [k, l] = PAIRS[pair];
      add(`VII-${id}-${pair}-${beam}-${i + 1}${j + 1}`, 'Table VII', v, analyses[beam][id].ss[k][l][i][j], 'absolute difference', TOLERANCE.correlation);
    }));
  }
  for (const [beam, table] of [['flexible', tables.tableVIII], ['stiff', tables.tableIX]] as [BeamName, Record<string, string[][]>][]) {
    const label = beam === 'flexible' ? 'Table VIII' : 'Table IX';
    const s = structures[beam];
    const first = peaks(s.a, s.b, s.omega, analyses[beam]['1'], input);
    for (const id of CASES) {
      const result = peaks(s.a, s.b, s.omega, analyses[beam][id], input);
      result.forEach((p, q) => {
        const printed = table[`z${q + 1}`][Number(id) - 1];
        const key = `${beam}-z${q + 1}-${id}`;
        add(`peak-${key}-total`, label, printed[0], p.total, 'relative difference', TOLERANCE.peak);
        add(`peak-${key}-ratio`, label, printed[1], p.total / first[q].total, 'absolute difference', TOLERANCE.fraction);
        add(`peak-${key}-ss`, label, printed[2], p.ss, 'absolute difference', TOLERANCE.fraction);
        add(`peak-${key}-sd`, label, printed[3], p.sd, 'absolute difference', TOLERANCE.fraction);
        add(`peak-${key}-dd`, label, printed[4], p.dd, 'absolute difference', TOLERANCE.fraction);
      });
    }
  }
  for (const p of [3, 4]) add(`omegaF-${p}`, 'p. 730', (tables.omegaF as Record<string, string>)[String(p)], omegaFor(p, input), 'relative difference', TOLERANCE.omegaF, 'rad/s');
  return rows;
}
