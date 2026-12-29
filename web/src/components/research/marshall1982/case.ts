import shared from '../../../../../engine/tests/benchmarks/marshall_1982.json';
import replayData from '../../../../../research/case-studies/marshall-1982/results/stabileo_results.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const replay = replayData;
export type Detail = 'asBuilt' | 'original';
export type Joints = 'pinned' | 'continuous';
export type Scenario = 'night' | 'crowd' | 'design';
export type Options = { joints: Joints; scenario: Scenario; people: number };
export type LoadName = keyof typeof shared.loadCases;
export type Mix = [LoadName, number][];
export const DETAILS: Detail[] = ['asBuilt', 'original'];
export const KIP = shared.units.kip;
export const MAX_PEOPLE = 1250;
export const CONNECTIONS = shared.connections.map((c) => c.id);
const report = shared.report;

/** The loads of a scenario, as factors on the shared load cases: the crowd case holds 100 people spread evenly over both decks. */
export function mix(o: Pick<Options, 'scenario' | 'people'>): Mix {
  if (o.scenario === 'night') return [['deadMeasured', 1], ['liveNight', 1]];
  if (o.scenario === 'design') return [['deadNominal', 1], ['liveDesign', 1]];
  return [['deadMeasured', 1], ['crowd100', o.people / 100]];
}

const skipped = (d: Detail) => (d === 'asBuilt' ? 'lowerRodOriginal' : 'lowerRodAsBuilt');
const lowerRole = (d: Detail) => (d === 'asBuilt' ? 'lowerRodAsBuilt' : 'lowerRodOriginal');

/** The elements drawn and solved for a detail, in the order of the shared case. */
export const elementsOf = (d: Detail) => shared.elements.filter((e) => e[1] !== skipped(d));

/** The same 3D frame as engine/tests/benchmarks/marshall_1982.rs, for the production solve_3d. */
export function wire(d: Detail, joints: Joints, loads: Mix) {
  const pinned = joints === 'pinned';
  const starts = new Set(shared.joints.start);
  const ends = new Set(shared.joints.end);
  const sections = shared.sections as Record<string, { id: number; a: number; iy: number; iz: number; j: number }>;
  const roles = shared.roles as Record<string, string>;
  const nodal = new Map<number, number>();
  for (const [name, factor] of loads) for (const [n, fz] of shared.loadCases[name]) nodal.set(n, (nodal.get(n) ?? 0) + factor * fz);
  return {
    nodes: Object.fromEntries(shared.nodes.map(([id, x, y, z]) => [id, { id, x, y, z }])),
    materials: { 1: { id: 1, e: shared.material.e, nu: shared.material.nu } },
    sections: Object.fromEntries(Object.values(sections).map((s) => [s.id, { id: s.id, a: s.a, iy: s.iy, iz: s.iz, j: s.j }])),
    elements: Object.fromEntries(elementsOf(d).map(([id, role, i, j]) => {
      const n = id as number;
      return [n, {
        id: n, type: role === 'crossBeam' ? 'truss' : 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId: sections[roles[role as string]].id,
        releaseMyStart: pinned && starts.has(n), releaseMyEnd: pinned && ends.has(n),
      }];
    })),
    supports: Object.fromEntries(shared.supports.map((s, k) => [k + 1, { nodeId: s[0], rx: s[1], ry: s[2], rz: s[3], rrx: s[4], rry: s[5], rrz: s[6] }])),
    loads: [...nodal].sort((a, b) => a[0] - b[0]).map(([nodeId, fz]) => ({ type: 'nodal', data: { nodeId, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0 } })),
  };
}

type Raw = {
  displacements: { nodeId: number; ux: number; uz: number }[];
  elementForces: { elementId: number; nStart: number; vzStart: number }[];
  reactions: { fz: number }[];
};
/** One solve: the force at each box beam-hanger rod connection (kN, order of CONNECTIONS); per drawn member, for a rod the force at the connection whose box beam it carries, for a beam its vertical shear; the nodal ux and uz. */
export type Run = { connections: number[]; forces: number[]; ux: number[]; uz: number[] };

/** The upper rod's nut carries the whole hanger when the lower rod hangs from the box beam (as built); with a continuous rod only the box beam's own share. */
export function readRun(d: Detail, raw: Raw): Run {
  const byId = new Map(raw.elementForces.map((f) => [f.elementId, f]));
  const tension = (id: number) => byId.get(id)!.nStart;
  const connections = shared.connections.map((c) => {
    const lower = tension(c[lowerRole(d)] as number);
    if (c.floor === 'second') return lower;
    const upper = tension(c.upperRod as number);
    return d === 'asBuilt' ? upper : upper - lower;
  });
  const hanger = new Map<number, number>();
  shared.connections.forEach((c, i) => hanger.set((c.floor === 'fourth' ? c.upperRod : c[lowerRole(d)]) as number, connections[i]));
  const forces = elementsOf(d).map(([id, role]) => {
    const f = byId.get(id as number)!;
    return hanger.get(id as number) ?? (role === 'crossBeam' ? f.nStart : f.vzStart);
  });
  const disp = [...raw.displacements].sort((a, b) => a.nodeId - b.nodeId);
  const run = { connections, forces, ux: disp.map((v) => v.ux), uz: disp.map((v) => v.uz) };
  if (disp.length !== shared.nodes.length || ![...connections, ...forces, ...run.uz].every(Number.isFinite)) throw new Error('walkway solve failed');
  return run;
}

export async function solve(d: Detail, joints: Joints, loads: Mix): Promise<Run> {
  const engine = await import('../../../lib/engine/wasm-solver');
  await engine.initSolver();
  const wasm = await import('../../../lib/wasm/dedaliano_engine.js');
  return readRun(d, wasm.solve_3d(wire(d, joints, loads)) as Raw);
}

/** Per detail: the scenario shown, and the three runs the comparison needs (measured dead load, 100 people, code design load). */
export type Analysis = Record<Detail, { shown: Run; dead: number[]; crowd: number[]; design: number[] }>;

export async function analyse(o: Options): Promise<Analysis> {
  const out = {} as Analysis;
  for (const d of DETAILS) {
    const [shown, dead, crowd, design] = [
      await solve(d, o.joints, mix(o)),
      await solve(d, o.joints, [['deadMeasured', 1]]),
      await solve(d, o.joints, [['crowd100', 1]]),
      await solve(d, o.joints, mix({ scenario: 'design', people: 0 })),
    ];
    out[d] = { shown, dead: dead.connections, crowd: crowd.connections, design: design.connections };
  }
  return out;
}

const combine = (a: number[], fa: number, b: number[], fb: number) => a.map((v, i) => fa * v + fb * b[i]);

/** The replay: our native run of the pinned model on the night of the collapse, rebuilt from its two load cases. */
export function replayAnalysis(liveFactor = 1): Analysis {
  const out = {} as Analysis;
  for (const d of DETAILS) {
    const r = replay[d];
    out[d] = {
      shown: {
        connections: combine(r.deadMeasured.connections, 1, r.liveNight.connections, liveFactor),
        forces: combine(r.deadMeasured.forces!, 1, r.liveNight.forces!, liveFactor),
        ux: combine(r.deadMeasured.ux!, 1, r.liveNight.ux!, liveFactor),
        uz: combine(r.deadMeasured.uz!, 1, r.liveNight.uz!, liveFactor),
      },
      dead: r.deadMeasured.connections,
      crowd: r.crowd100.connections,
      design: combine(r.deadNominal.connections, 1, r.liveDesign.connections, 1),
    };
  }
  return out;
}

/** Mean measured ultimate capacity of each connection, kN: NBS's tests of the as-built double-rod detail, 2.0 kips more for a single rod. */
export function capacity(d: Detail, id: string): number {
  const fourth = report.capacityKip.fourth as Record<string, number[]>;
  if (id.includes('L')) return report.capacityKip.singleRodMean * KIP;
  return (fourth[id][0] + (d === 'original' ? report.capacityKip.singleRodIncrement : 0)) * KIP;
}

/** The 95 % range NBS gives for a fourth floor connection as built, kN; null where the report gives only a mean. */
export function capacityRange(d: Detail, id: string): [number, number] | null {
  const row = (report.capacityKip.fourth as Record<string, number[]>)[id];
  return d === 'asBuilt' && row ? [row[1] * KIP, row[2] * KIP] : null;
}

export type Verdict = { id: string; force: number; capacity: number; ratio: number };

/** The connection closest to (or furthest past) its measured capacity. */
export function governing(d: Detail, forces: number[]): Verdict {
  return CONNECTIONS.map((id, i) => ({ id, force: forces[i], capacity: capacity(d, id), ratio: forces[i] / capacity(d, id) }))
    .reduce((a, b) => (b.ratio > a.ratio ? b : a));
}

/** The largest fourth floor connection force, kN, and where. */
export function largestFourth(forces: number[]): { id: string; force: number } {
  return CONNECTIONS.map((id, i) => ({ id, force: forces[i] })).filter((c) => c.id.includes('U')).reduce((a, b) => (b.force > a.force ? b : a));
}

/** People spread evenly over both walkways (measured dead load) when the first connection reaches its mean measured capacity; 0 if the dead load alone does. */
export function peopleAtCapacity(d: Detail, dead: number[], crowd: number[]): { people: number; id: string } {
  let best = { people: Infinity, id: '' };
  CONNECTIONS.forEach((id, i) => {
    const people = crowd[i] > 0 ? (100 * (capacity(d, id) - dead[i])) / crowd[i] : Infinity;
    if (people < best.people) best = { people, id };
  });
  return { ...best, people: Math.max(0, best.people) };
}

/** What the code asked of the connection: 1.67 times the largest connection force under nominal dead and design live load. */
export function codeUltimate(design: number[]): number {
  return report.codeKip.factorOfSafety * Math.max(...design);
}


/** The viewer's geometry: x north and z up in the plane of the drawing, y (west) out of it. */
export function geometry(d: Detail) {
  const index = new Map(shared.nodes.map(([id], k) => [id, k]));
  return {
    xy: shared.nodes.flatMap(([, x, , z]) => [x, z]),
    depth: shared.nodes.map(([, , y]) => y),
    cells: elementsOf(d).flatMap(([, , i, j]) => [index.get(i as number)!, index.get(j as number)!]),
  };
}

/** The walkways in Basic 3D with the two load cases of the scenario: stringers hinged at the box beams when pinned, rods as frames, cross beams as struts. */
export function editorModel(d: Detail, o: Options, names: { model: string; dead: string; live: string; sections: Record<string, string> }) {
  const loads = mix(o);
  const sections = shared.sections as Record<string, { id: number; a: number; iy: number; iz: number; j: number }>;
  const roles = shared.roles as Record<string, string>;
  const starts = new Set(shared.joints.start);
  const ends = new Set(shared.joints.end);
  const pinned = o.joints === 'pinned';
  const list = elementsOf(d);
  const load: unknown[] = [];
  loads.forEach(([name, factor], c) => {
    for (const [nodeId, fz] of shared.loadCases[name]) load.push({ type: 'nodal3d', data: { id: load.length + 1, nodeId, fx: 0, fy: 0, fz: fz * factor, mx: 0, my: 0, mz: 0, caseId: c + 1 } });
  });
  const supports = shared.supports.map((s, k) => [k + 1, s[0], 'pinned3d']);
  return {
    m: '3d', nm: names.model, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: shared.nodes.map(([id, x, y, z]) => [id, x, y, z]),
    mt: [[1, 'A36', shared.material.e, shared.material.nu, 0]],
    sc: Object.entries(sections).map(([key, s]) => [s.id, names.sections[key] ?? key, s.a, s.iz, { iy: s.iy, j: s.j }]),
    e: list.map(([id, role, i, j]) => {
      const n = id as number;
      const opt = pinned && (starts.has(n) || ends.has(n)) ? { ...(starts.has(n) ? { ri: { my: true } } : {}), ...(ends.has(n) ? { rj: { my: true } } : {}) } : null;
      return [n, role === 'crossBeam' ? 1 : 0, i, j, 1, sections[roles[role as string]].id, ...(opt ? [opt] : [])];
    }),
    s: supports,
    l: load,
    lc: [{ id: 1, name: names.dead, type: 'dead' }, { id: 2, name: names.live, type: 'live' }],
    ni: [shared.nodes.length + 1, 2, Object.keys(sections).length + 1, Math.max(...shared.elements.map((e) => e[0] as number)) + 1, supports.length + 1, load.length + 1, 3, 1],
    _: { autoSolve: true },
  };
}
