import metadata from 'virtual:result-change-metadata?research-page';
import type { SolverInput } from '../../../lib/engine/types';
import shared from '../../../../../engine/tests/benchmarks/timoshenko_1921.json';
import replay from '../../../../../research/benchmarks/timoshenko-1921/results/stabileo_results.json';

export const benchmark = shared;
export const precomputed = replay;
export type Variant = 'timoshenko' | 'euler' | 'shear' | 'rotary';
export type Options = { slenderness: number; elements: number; shear: boolean; rotary: boolean };
export type Mode = { frequency: number; uz: number[] };

const beam = shared.beam;

function section(slenderness: number) {
  const depth = beam.length / slenderness;
  return { depth, area: beam.width * depth, inertia: (beam.width * depth ** 3) / 12 };
}

/** Closed-form flexural frequencies (Hz) of the simply supported beam, from the equation Timoshenko derived and its limits. */
export function closedForm(slenderness: number, modes = shared.modes): Record<Variant, number[]> {
  const { area, inertia } = section(slenderness);
  const e = beam.e * 1e6;
  const g = e / (2 * (1 + beam.nu));
  const rho = beam.density;
  const kg = beam.kappa * g;
  const out: Record<Variant, number[]> = { timoshenko: [], euler: [], shear: [], rotary: [] };
  for (let n = 1; n <= modes; n++) {
    const k = (n * Math.PI) / beam.length;
    const euler = (e * inertia * k ** 4) / (rho * area);
    const shear = euler / (1 + (e * inertia * k * k) / (kg * area));
    const rotary = (e * inertia * k ** 4) / (rho * area + rho * inertia * k * k);
    const a = (rho * rho * inertia) / kg;
    const b = -(rho * area + rho * inertia * k * k * (1 + e / kg));
    const c = e * inertia * k ** 4;
    const both = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);
    for (const [key, w2] of [['timoshenko', both], ['euler', euler], ['shear', shear], ['rotary', rotary]] as const) out[key].push(Math.sqrt(w2) / (2 * Math.PI));
  }
  return out;
}

export function variantOf(o: Pick<Options, 'shear' | 'rotary'>): Variant {
  return o.shear && o.rotary ? 'timoshenko' : o.shear ? 'shear' : o.rotary ? 'rotary' : 'euler';
}

/** The same mesh as engine/tests/benchmarks/timoshenko_1921.rs: frame elements, asY = κA, rotary inertia as nodal rotary mass. */
export function model(o: Options): { input: SolverInput; densities: Map<number, number> } {
  const { area, inertia } = section(o.slenderness);
  const le = beam.length / o.elements;
  const rho = beam.density / 1000;
  const ids = Array.from({ length: o.elements + 1 }, (_, i) => i + 1);
  return {
    input: {
      nodes: new Map(ids.map((id, i) => [id, { id, x: i * le, z: 0 }])),
      materials: new Map([[1, { id: 1, e: beam.e, nu: beam.nu }]]),
      sections: new Map([[1, { id: 1, a: area, iz: inertia, ...(o.shear ? { asY: beam.kappa * area } : {}) }]]),
      elements: new Map(ids.slice(0, -1).map((id) => [id, { id, type: 'frame' as const, nodeI: id, nodeJ: id + 1, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
      supports: new Map([[1, { id: 1, nodeId: 1, type: 'pinned' as const }], [2, { id: 2, nodeId: o.elements + 1, type: 'rollerX' as const }]]),
      loads: [],
      ...(o.rotary ? { masses: { nodal: ids.map((nodeId, i) => ({ nodeId, mass: 0, iy: rho * inertia * le * (i === 0 || i === o.elements ? 0.5 : 1) })) } } : {}),
    } as unknown as SolverInput,
    densities: new Map([[1, beam.density]]),
  };
}

type RawMode = { frequency: number; displacements: { nodeId: number; ux: number; uz: number }[] };

/** The flexural modes, in order: those with more transverse than axial motion. */
export function flexural(modes: RawMode[], wanted = shared.modes): Mode[] {
  const out: Mode[] = [];
  for (const m of modes) {
    const [sx, sz] = m.displacements.reduce(([x, z], d) => [x + d.ux * d.ux, z + d.uz * d.uz], [0, 0]);
    if (sz > sx) out.push({ frequency: m.frequency, uz: [...m.displacements].sort((a, b) => a.nodeId - b.nodeId).map((d) => d.uz) });
    if (out.length === wanted) break;
  }
  return out;
}

export class SolveFailure extends Error {}

export async function solve(o: Options): Promise<Mode[]> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const { input, densities } = model(o);
  const result = engine.solveModal(input, densities, 3 * shared.modes + 4) as unknown as { modes: RawMode[] };
  const modes = flexural(result.modes);
  if (modes.length !== shared.modes || !modes.every((m, i) => Number.isFinite(m.frequency) && m.frequency > (i ? modes[i - 1].frequency : 0) && m.uz.length === o.elements + 1)) throw new SolveFailure('modes');
  return modes;
}

/** The mode shape normalised to a unit peak, with its sign fixed so the first non-zero value is positive. */
export function normalised(uz: number[]): number[] {
  const peak = Math.max(...uz.map(Math.abs), 1e-30);
  const first = uz.find((v) => Math.abs(v) > 1e-9 * peak) ?? 1;
  return uz.map((v) => (Math.sign(first) * v) / peak + 0);
}

export function editorModel(o: Options, label: string, loadCase: string) {
  const { area, inertia } = section(o.slenderness);
  const le = beam.length / o.elements;
  const ids = Array.from({ length: o.elements + 1 }, (_, i) => i + 1);
  const mid = Math.floor(o.elements / 2) + 1;
  return {
    m: '2d', dp: 'xy', nm: label, lx: 'zUpStrongAxis', sv: 6,
    sw: { resultsVersion: metadata.currentResultsVersion, resultsSchemaVersion: 1, analyses: [] },
    n: ids.map((id, i) => [id, i * le, 0]),
    mt: [[1, label, beam.e, beam.nu, (beam.density * 9.80665) / 1000]],
    sc: [[1, label, area, inertia, { b: beam.width, h: beam.length / o.slenderness }]],
    e: ids.slice(0, -1).map((id) => [id, 0, id, id + 1, 1, 1]),
    s: [[1, 1, 'pinned'], [2, o.elements + 1, 'rollerX']],
    l: [{ type: 'nodal', data: { id: 1, nodeId: mid, fx: 0, fy: -10, mz: 0, caseId: 1 } }],
    lc: [{ id: 1, name: loadCase, type: 'live' }],
    ni: [o.elements + 2, 2, 2, o.elements + 1, 3, 2, 3, 1],
    _: { autoSolve: true },
  };
}

export async function editorHash(o: Options, label: string, loadCase: string): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(editorModel(o, label, loadCase)));
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (let i = 0; i < compressed.length; i += 0x8000) binary += String.fromCharCode(...compressed.subarray(i, i + 0x8000));
  return '#data=2.' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
