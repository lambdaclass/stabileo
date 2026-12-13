import shared from '../../../../../engine/tests/benchmarks/burland_2003.json';
import paperData from '../../../../../research/case-studies/burland-2003/reference-results/paper-data.json';
import replayData from '../../../../../research/case-studies/burland-2003/results/stabileo_results.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const paper = paperData;
export const replay = replayData;
export type Foundation = keyof typeof shared.stiffness;
export const FOUNDATIONS = Object.keys(shared.stiffness) as Foundation[];
export const DEG = Math.PI / 180;
export const KA_RANGE: [number, number] = [5e5, 3e8];
export const WEIGHT_RANGE: [number, number] = [20000, 160000];
export const CG_RANGE: [number, number] = [10, 35];
export const LEAN_RANGE: [number, number] = [0, 1.5];

/** The ground's rotational stiffness (kN m/rad), the weight (kN) at the centre of gravity (m), the unloaded lean (degrees, south) and the ground lowered under the outer north strip (m). */
export type Params = { ka: number; weight: number; cg: number; leanDeg: number; lowering: number };

export const defaults = (): Params => ({
  ka: shared.stiffness[shared.defaults.stiffness as Foundation],
  weight: shared.tower.weight,
  cg: shared.tower.centreOfGravity,
  leanDeg: shared.defaults.leanDeg,
  lowering: shared.defaults.lowering,
});

const radius = shared.foundation.diameter / 2;
const strips = shared.foundation.strips as [number, number][];
const secondMoment = strips.reduce((s, [x, a]) => s + a * x * x, 0);
const NORTH_STRIP = strips[shared.extraction.strip];
const stripInner = radius - shared.foundation.diameter / strips.length;
const STRIP_FIRST_MOMENT = (2 / 3) * (radius * radius - stripInner * stripInner) ** 1.5;

/** The same model as engine/tests/benchmarks/burland_2003.rs: foundation nodes north to south (edges, one per strip, the base at the centre), then the pole upwards. */
export function layout(cg: number, leanDeg: number) {
  const xs = [...strips.map((s) => s[0]), -radius, 0, radius].sort((a, b) => a - b);
  const heights = [...shared.tower.stations];
  if (!heights.some((z) => Math.abs(z - cg) < 1e-9)) heights.push(cg);
  heights.sort((a, b) => a - b);
  const lean = leanDeg * DEG;
  const xz: [number, number][] = [...xs.map((x) => [x, 0] as [number, number]), ...heights.map((z) => [z * Math.sin(lean), z * Math.cos(lean)] as [number, number])];
  const base = xs.indexOf(0) + 1;
  const cgNode = xs.length + heights.findIndex((z) => Math.abs(z - cg) < 1e-9) + 1;
  const chain: [number, number][] = xs.slice(1).map((_, i) => [i + 1, i + 2]);
  let previous = base;
  for (let k = xs.length + 1; k <= xz.length; k++) {
    chain.push([previous, k]);
    previous = k;
  }
  const springNodes = strips.map(([x]) => xs.indexOf(x) + 1);
  return { xs, xz, base, cgNode, chain, springNodes, foundationElements: xs.length - 1 };
}

export function wire(p: Params, held = true) {
  const l = layout(p.cg, p.leanDeg);
  const modulus = p.ka / secondMoment;
  const supports: Record<number, Record<string, unknown>> = {};
  const add = (s: Record<string, unknown>) => { const id = Object.keys(supports).length + 1; supports[id] = { id, ...s }; };
  add(held ? { nodeId: l.base, type: 'pinned' } : { nodeId: l.base, type: 'spring', kx: modulus * radius * radius });
  strips.forEach(([, a], i) => add({ nodeId: l.springNodes[i], type: 'spring', ky: modulus * a }));
  const loads: { type: 'nodal'; data: { nodeId: number; fx: number; fz: number; my: number } }[] = [{ type: 'nodal', data: { nodeId: l.cgNode, fx: 0, fz: -p.weight, my: 0 } }];
  if (p.lowering !== 0) {
    const [, a] = NORTH_STRIP;
    loads.push({ type: 'nodal', data: { nodeId: l.springNodes[shared.extraction.strip], fx: 0, fz: -modulus * a * p.lowering, my: 0 } });
  }
  return {
    layout: l,
    input: {
      nodes: Object.fromEntries(l.xz.map(([x, z], k) => [k + 1, { id: k + 1, x, z }])),
      materials: { 1: { id: 1, e: (shared.rigidity * p.ka * 2 * radius) / 1000, nu: 0.2 } },
      sections: { 1: { id: 1, a: 1, iz: 1 } },
      elements: Object.fromEntries(l.chain.map(([i, j], k) => [k + 1, { id: k + 1, type: 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
      supports,
      loads,
    },
  };
}

type Raw = {
  converged: boolean;
  isStable: boolean;
  results: { displacements: { nodeId: number; ux: number; uz: number; ry: number }[]; elementForces: { elementId: number; mStart: number; mEnd: number }[] };
};

/** One P-delta equilibrium: the tilt (degrees, south), the nodal ux and uz and each element's largest bending moment (kN m); null when the engine finds it unstable. */
export type State = { tiltDeg: number; ux: number[]; uz: number[]; moment: number[] };

type Wasm = { solve_pdelta_2d(json: string, maxIter: number, tolerance: number): string; solve_buckling_2d(json: string, modes: number): string };
let engine: Promise<Wasm> | null = null;
async function wasm(): Promise<Wasm> {
  engine ??= (async () => {
    const solver = await import('../../../lib/engine/wasm-solver');
    await solver.initSolver();
    return (await import('../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
  })().catch((error) => {
    engine = null;
    throw error;
  });
  return engine;
}

function readState(p: Params, raw: Raw): State | null {
  if (!raw.converged || !raw.isStable) return null;
  const l = layout(p.cg, p.leanDeg);
  const disp = [...raw.results.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const ry = disp.find((d) => d.nodeId === l.base)!.ry;
  const moment = [...raw.results.elementForces].sort((a, b) => a.elementId - b.elementId).map((f) => Math.max(Math.abs(f.mStart), Math.abs(f.mEnd)));
  const state = { tiltDeg: p.leanDeg - ry / DEG, ux: disp.map((d) => d.ux), uz: disp.map((d) => d.uz), moment };
  if (disp.length !== l.xz.length || ![state.tiltDeg, ...state.ux, ...state.uz, ...moment].every(Number.isFinite)) throw new Error('tower solve failed');
  return state;
}

export async function equilibrium(p: Params): Promise<State | null> {
  const w = await wasm();
  const s = shared.solver;
  return readState(p, JSON.parse(w.solve_pdelta_2d(JSON.stringify(wire(p).input), s.maxIter, s.tolerance)) as Raw);
}

/** The critical load factor of the weight from linear buckling: the paper's factor of safety k_alpha / (W h) when the tower is vertical. */
export async function loadFactor(p: Params): Promise<number> {
  const w = await wasm();
  const out = JSON.parse(w.solve_buckling_2d(JSON.stringify(wire({ ...p, lowering: 0 }).input), shared.solver.modes)) as { modes: { loadFactor: number }[] };
  const factor = Math.min(...out.modes.map((m) => m.loadFactor).filter((v) => v > 0));
  if (!Number.isFinite(factor)) throw new Error('buckling failed');
  return factor;
}

/** The paper's closed form, linearised as P-delta is: theta = theta0 + (W h sin theta0 + extraction moment) / (k_alpha - W h cos theta0), the extraction moment integrated over the outer north strip as reference.py does; null past the critical stiffness. */
export function closedForm(p: Params): number | null {
  const lean = p.leanDeg * DEG;
  const wh = p.weight * p.cg;
  const extraction = -(p.ka / secondMoment) * p.lowering * STRIP_FIRST_MOMENT;
  const denominator = p.ka - wh * Math.cos(lean);
  return denominator > 0 ? (lean + (wh * Math.sin(lean) + extraction) / denominator) / DEG : null;
}

/** The tilt as the weight grows, from the engine: points [weight in MN, tilt in degrees] up to `limit` degrees. */
async function sweep(p: Params, factor: number, limit = 8, n = 18): Promise<[number, number][]> {
  const critical = factor * p.weight;
  const lean = Math.max(p.leanDeg, 0.01);
  const top = Math.min(WEIGHT_RANGE[1], critical * (1 - lean / limit));
  const out: [number, number][] = [];
  for (let k = 1; k <= n; k++) {
    const weight = (top * k) / n;
    const s = await equilibrium({ ...p, weight }).catch(() => null);
    if (s && Math.abs(s.tiltDeg) <= limit + 1) out.push([weight / 1000, s.tiltDeg]);
  }
  return out;
}

export type Analysis = { state: State | null; factor: number; curve: [number, number][]; params: Params };

export async function analyse(p: Params): Promise<Analysis> {
  const factor = await loadFactor(p);
  const state = factor > 1 ? await equilibrium(p) : null;
  return { state, factor, curve: await sweep(p, factor), params: p };
}

export function replayAnalysis(step = replay.steps.length - 1): Analysis {
  const params = { ...defaults(), weight: replay.steps[step].weight };
  const s = replay.steps[step];
  return {
    state: { tiltDeg: s.tiltDeg, ux: s.ux, uz: s.uz, moment: s.moment },
    factor: (replay.loadFactor * shared.tower.weight) / s.weight,
    curve: replay.steps.map((r) => [r.weight / 1000, r.tiltDeg]),
    params,
  };
}

/** Which preset a stiffness matches, if any. */
export const presetOf = (ka: number): Foundation | null => FOUNDATIONS.find((f) => Math.abs(shared.stiffness[f] - ka) <= 1e-9 * ka) ?? null;

/** The viewer's lines: foundation and pole elements, then one spring per strip from the foundation down to its anchor. Anchors under the extraction strip are drawn lowered. */
export function geometry(p: Params, s: State | null) {
  const l = layout(p.cg, p.leanDeg);
  const depth = shared.foundation.springDrawing;
  const xy = [...l.xz.flat(), ...strips.flatMap(([x]) => [x, -depth])];
  const anchors = strips.map((_, i) => l.xz.length + i);
  const cells = [...l.chain.flatMap(([i, j]) => [i - 1, j - 1]), ...l.springNodes.flatMap((n, i) => [n - 1, anchors[i]])];
  const displacement = s
    ? [...s.ux.flatMap((ux, i) => [ux, s.uz[i]]), ...strips.flatMap((_, i) => [0, i === shared.extraction.strip ? -p.lowering : 0])]
    : null;
  const values = [...(s ? s.moment : l.chain.map(() => 0)).map((m) => m / 1000), ...strips.map(() => 0)];
  return { xy, cells, displacement, values };
}

/** The tower in Basic 2D: the same springs, pinned base, rigid members and the weight (and the extraction's equivalent force) as one load case. */
export function editorModel(p: Params, names: { model: string; load: string; material: string; section: string }) {
  const { input, layout: l } = wire(p);
  const supports = Object.values(input.supports).map((s) => {
    const opts = (s as { ky?: number }).ky ? [{ ky: (s as { ky: number }).ky }] : [];
    return [s.id, s.nodeId, s.type, ...opts];
  });
  const loads = input.loads.map((ld, k) => ({ type: 'nodal', data: { id: k + 1, nodeId: ld.data.nodeId, fx: 0, fy: ld.data.fz, mz: 0, caseId: 1 } }));
  return {
    m: '2d', dp: 'xy', nm: names.model, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: l.xz.map(([x, z], k) => [k + 1, x, z]),
    mt: [[1, names.material, input.materials[1].e, 0.2, 0]],
    sc: [[1, names.section, 1, 1]],
    e: l.chain.map(([i, j], k) => [k + 1, 0, i, j, 1, 1]),
    s: supports,
    l: loads,
    lc: [{ id: 1, name: names.load, type: 'dead' }],
    ni: [l.xz.length + 1, 2, 2, l.chain.length + 1, supports.length + 1, loads.length + 1, 2, 1],
    _: { autoSolve: true },
  };
}
