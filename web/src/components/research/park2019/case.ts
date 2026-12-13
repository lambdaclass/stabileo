import shared from '../../../../../engine/tests/benchmarks/park_2019.json';
import paperData from '../../../../../research/case-studies/park-2019/reference-results/paper-data.json';
import replayData from '../../../../../research/case-studies/park-2019/results/stabileo_results.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const paper = paperData;
export const replay = replayData;
export type Load = 'same' | 'measured';
export type Show = 'bracing' | 'columns';
export type Face = 'S' | 'E' | 'N' | 'W';
export const FACES: Face[] = ['S', 'E', 'N', 'W'];
export const SWEEP: number[] = shared.sweep;
export const KN_PER_MN = 1000;

/** The wind direction (degrees: 0 from the south, normal to a face; 45 from the south-west, on the corner) and how the load is set. */
export type Params = { load: Load; deg: number };
export const defaults = (): Params => ({ load: 'same', deg: 45 });

/** In 'measured' the direction picks one of the paper's two peak instants (Fig. 3); otherwise the face-wind peak moment turned to the direction. */
export function loading(p: Params): { forceDeg: number; moment: number } {
  if (p.load === 'measured') {
    const m = p.deg >= 22.5 ? shared.wind.measured.corner : shared.wind.measured.face;
    return { forceDeg: m.forceDeg, moment: m.momentGNm };
  }
  return { forceDeg: p.deg, moment: shared.wind.sameMomentGNm };
}

const trusses = new Set(shared.trusses);
const sectionOf = (role: string, stack: number) => {
  const key = role === 'mast' || role === 'chevron' ? `${role}${stack}` : role;
  return (shared.sections as Record<string, { id: number }>)[key].id;
};

/** The same 3D frame as engine/tests/benchmarks/park_2019.rs: a rigid diaphragm at every floor, the wind profile scaled to `moment` GN m and pushing towards `forceDeg` (0 north, 90 east). */
export function wire(forceDeg: number, moment: number) {
  const a = (forceDeg * Math.PI) / 180;
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  return {
    nodes: Object.fromEntries(shared.nodes.map(([id, x, y, z]) => [id, { id, x, y, z }])),
    materials: { 1: { id: 1, e: shared.material.e, nu: shared.material.nu } },
    sections: Object.fromEntries(Object.values(shared.sections).map((s) => [s.id, { id: s.id, a: s.a, iy: s.iy, iz: s.iz, j: s.j }])),
    elements: Object.fromEntries(shared.elements.map(([id, role, i, j, stack]) => [id, {
      id, type: trusses.has(role as string) ? 'truss' : 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId: sectionOf(role as string, stack as number),
    }])),
    supports: Object.fromEntries(shared.supports.map((nodeId, k) => [k + 1, { nodeId, rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true }])),
    loads: shared.wind.profile.map(([nodeId, f]) => ({ type: 'nodal', data: { nodeId, fx: moment * f * sin, fy: moment * f * cos, fz: 0, mx: 0, my: 0, mz: 0 } })),
    constraints: shared.diaphragms.map(([masterNode, slaveNodes]) => ({ type: 'diaphragm', masterNode, slaveNodes, plane: 'XY' })),
  };
}

/** One solve: the axial force of every member (kN, tension positive, in the case's element order) and the nodal displacements [ux, uy, uz, ...] (m, in node order). */
export type Run = { axial: number[]; u: number[] };

type Raw = { displacements: { nodeId: number; ux: number; uy: number; uz: number }[]; elementForces: { elementId: number; nStart: number }[] };

export function readRun(raw: Raw): Run {
  const byId = new Map(raw.elementForces.map((f) => [f.elementId, f.nStart]));
  const axial = shared.elements.map(([id]) => byId.get(id as number) ?? NaN);
  const disp = [...raw.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const u = disp.flatMap((d) => [d.ux, d.uy, d.uz]);
  if (disp.length !== shared.nodes.length || ![...axial, ...u].every(Number.isFinite)) throw new Error('tower solve failed');
  return { axial, u };
}

type Wasm = { solve_3d(input: unknown): unknown };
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

export async function solve(forceDeg: number, moment: number): Promise<Run> {
  return readRun((await wasm()).solve_3d(wire(forceDeg, moment)) as Raw);
}

const roleOf = shared.elements.map((e) => e[1] as string);
const indexOf = new Map(shared.elements.map((e, k) => [e[0] as number, k]));
const legIndex = FACES.map((f) => indexOf.get((shared.legs as Record<Face, number>)[f])!);

export type Member = { force: number; label: string };
/** The largest forces of a run (kN): the leg, the chevron brace and the mast column that carry most, and every leg (S, E, N, W). */
export type Summary = { leg: Member; chevron: Member; mast: Member; legs: number[] };

export function summarise(run: Run): Summary {
  const legs = legIndex.map((k) => run.axial[k]);
  const l = legs.reduce((best, n, k) => (Math.abs(n) > Math.abs(legs[best]) ? k : best), 0);
  let chevron: Member = { force: 0, label: '' };
  for (const c of shared.chevrons) {
    for (const id of c.elements) {
      const n = Math.abs(run.axial[indexOf.get(id)!]);
      if (n > chevron.force) chevron = { force: n, label: `${c.stack}${c.face}${c.corner}` };
    }
  }
  let mast: Member = { force: 0, label: '' };
  shared.elements.forEach((e, k) => {
    if (e[1] === 'mast' && Math.abs(run.axial[k]) > mast.force) mast = { force: Math.abs(run.axial[k]), label: `${e[4]}${e[5]}` };
  });
  return { leg: { force: Math.abs(legs[l]), label: FACES[l] }, chevron, mast, legs };
}

/** What the page shows: the run for the chosen load, the sweep of the same moment over the directions, and the paper's two peak instants. */
export type Analysis = { shown: Run; sweep: { deg: number; summary: Summary }[]; face: Summary; corner: Summary };

/** The structure is linear, so a wind of any direction and moment is a sum of a 1 GN m wind pushing north and one pushing east. */
export function combine(north: Run, east: Run, forceDeg: number, moment: number): Run {
  const a = (forceDeg * Math.PI) / 180;
  const [s, c] = [moment * Math.sin(a), moment * Math.cos(a)];
  return {
    axial: north.axial.map((n, k) => c * n + s * east.axial[k]),
    u: north.u.map((v, k) => c * v + s * east.u[k]),
  };
}

function sweepOf(north: Run, east: Run): Pick<Analysis, 'sweep' | 'face' | 'corner'> {
  const m = shared.wind.measured;
  return {
    sweep: SWEEP.map((deg) => ({ deg, summary: summarise(combine(north, east, deg, shared.wind.sameMomentGNm)) })),
    face: summarise(combine(north, east, m.face.forceDeg, m.face.momentGNm)),
    corner: summarise(combine(north, east, m.corner.forceDeg, m.corner.momentGNm)),
  };
}

let sweepCache: Promise<Pick<Analysis, 'sweep' | 'face' | 'corner'>> | null = null;
function sweepRuns() {
  sweepCache ??= (async () => sweepOf(await solve(0, 1), await solve(90, 1)))().catch((error) => {
    sweepCache = null;
    throw error;
  });
  return sweepCache;
}

export async function analyse(p: Params): Promise<Analysis> {
  const { forceDeg, moment } = loading(p);
  const shown = await solve(forceDeg, moment);
  return { shown, ...(await sweepRuns()) };
}

/** Our native runs of a wind pushing north and one pushing east, 1 GN m each, combined. */
export const replayRun = (forceDeg: number, moment: number): Run => combine(replay.north, replay.east, forceDeg, moment);

let replayBase: Pick<Analysis, 'sweep' | 'face' | 'corner'> | null = null;
export function replayAnalysis(p: Params = defaults()): Analysis {
  const { forceDeg, moment } = loading(p);
  replayBase ??= sweepOf(replay.north, replay.east);
  return { shown: replayRun(forceDeg, moment), ...replayBase };
}

/** Signed axial force (MN) per drawn member: chevrons and the transfer truss, or legs and mast columns; the rest draws at zero, the neutral colour. */
export function memberValues(run: Run, show: Show): number[] {
  const wanted = show === 'bracing' ? ['chevron', 'transfer'] : ['leg', 'mast'];
  return run.axial.map((n, k) => (wanted.includes(roleOf[k]) ? n / KN_PER_MN : 0));
}

const nodeIndex = new Map(shared.nodes.map(([id], k) => [id, k]));
/** The viewer's geometry: x east and z up in the plane of the drawing, y (north) out of it. */
export const geometry = {
  xy: shared.nodes.flatMap(([, x, , z]) => [x, z]),
  depth: shared.nodes.map(([, , y]) => y),
  cells: shared.elements.flatMap(([, , i, j]) => [nodeIndex.get(i as number)!, nodeIndex.get(j as number)!]),
};

const levelOf = new Map(shared.nodes.map(([id, , , z]) => [id, Math.round(z / shared.geometry.storyHeight)]));
const quarter = shared.geometry.floorsPerStack / 2;
const hiddenBeams = new Set(shared.elements.flatMap((e, k) => (e[1] === 'beam' && (levelOf.get(e[2] as number)! - shared.geometry.baseLevel) % quarter !== 0 ? [k] : [])));
/** Floor beams are drawn only where the chevrons meet the floors (every half stack), so the bracing stays legible. */
export const hiddenCell = (cell: number) => hiddenBeams.has(cell);

/** The in-plane (ux, uz) and out-of-plane (uy) parts of a run's displacements, for the viewer. */
export function displacementOf(run: Run): { inPlane: number[]; depth: number[] } {
  const inPlane: number[] = [];
  const depth: number[] = [];
  for (let k = 0; k < run.u.length; k += 3) {
    inPlane.push(run.u[k], run.u[k + 2]);
    depth.push(run.u[k + 1]);
  }
  return { inPlane, depth };
}

/** The tower in Professional (rigid diaphragms are a Professional feature): one wind load case at the floors' centres, a rigid diaphragm per floor, braces, the transfer truss and the core as trusses, fixed legs. */
export function editorModel(p: Params, names: { model: string; load: string; material: string; sections: Record<string, string> }) {
  const { forceDeg, moment } = loading(p);
  const input = wire(forceDeg, moment);
  const sections = Object.entries(shared.sections) as [string, { id: number; a: number; iy: number; iz: number; j: number }][];
  const loads = input.loads.map((l, k) => ({ type: 'nodal3d', data: { ...l.data, id: k + 1, caseId: 1 } }));
  const sectionName = (key: string) => {
    const m = /^(mast|chevron)(\d)$/.exec(key);
    return m ? `${names.sections[m[1]] ?? m[1]} ${m[2]}` : names.sections[key] ?? key;
  };
  return {
    m: 'pro', nm: names.model, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: shared.nodes.map(([id, x, y, z]) => [id, x, y, z]),
    mt: [[1, names.material, shared.material.e, shared.material.nu, 0]],
    sc: sections.map(([key, s]) => [s.id, sectionName(key), s.a, s.iz, { iy: s.iy, j: s.j }]),
    e: shared.elements.map(([id, role, i, j, stack]) => [id, trusses.has(role as string) ? 1 : 0, i, j, 1, sectionOf(role as string, stack as number)]),
    s: shared.supports.map((nodeId, k) => [k + 1, nodeId, 'fixed3d']),
    l: loads,
    lc: [{ id: 1, name: names.load, type: 'W' }],
    cn: input.constraints,
    ni: [Math.max(...shared.nodes.map((n) => n[0])) + 1, 2, Math.max(...sections.map(([, s]) => s.id)) + 1, Math.max(...shared.elements.map((e) => e[0] as number)) + 1, shared.supports.length + 1, loads.length + 1, 2, 1],
    _: { autoSolve: true },
  };
}

