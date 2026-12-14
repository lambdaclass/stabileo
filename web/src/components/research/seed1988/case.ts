import shared from '../../../../../engine/tests/benchmarks/seed_1988.json';
import paperData from '../../../../../research/case-studies/seed-1988/reference-results/paper-data.json';
import replayData from '../../../../../research/case-studies/seed-1988/results/stabileo_results.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const paper = paperData;
export const replay = replayData;

export type Site = 'unam' | 'sct' | 'caf' | 'cao';
export type Lake = 'sct' | 'caf' | 'cao';
export const SITES: Site[] = ['unam', 'sct', 'caf', 'cao'];
export const LAKES: Lake[] = ['sct', 'caf', 'cao'];
export const G = 9.81;
export const STOREYS: [number, number] = shared.frame.storeys as [number, number];
export const DEPTHS = shared.soil.depthRange as [number, number];
export const VELOCITIES = shared.soil.vsRange as [number, number];
const BAYS = shared.frame.bays;

export type Params = { site: Site; storeys: number; cracked: boolean; depth: number; vs: number };

export const defaults = (): Params => {
  const site = shared.defaults.site as Lake;
  return { site, storeys: shared.defaults.storeys, cracked: shared.defaults.cracked, depth: shared.soil.sites[site].depth, vs: shared.soil.sites[site].vs };
};

export const isLake = (s: Site): s is Lake => s !== 'unam';

/** The site whose report depth and clay velocity these are, if any. */
export const presetOf = (depth: number, vs: number): Lake | null => LAKES.find((s) => shared.soil.sites[s].depth === depth && shared.soil.sites[s].vs === vs) ?? null;

type Node2 = { id: number; x: number; z: number };
type Input = {
  nodes: Record<number, Node2>;
  materials: Record<number, { id: number; e: number; nu: number }>;
  sections: Record<number, { id: number; a: number; iz: number }>;
  elements: Record<number, { id: number; type: 'frame'; nodeI: number; nodeJ: number; materialId: number; sectionId: number; hingeStart: false; hingeEnd: false }>;
  supports: Record<number, { id: number; nodeId: number; type: string }>;
  loads: { type: 'nodal'; data: { nodeId: number; fx: number; fz: number; my: number } }[];
  masses: { nodal: { nodeId: number; mass: number; massX: number; iy: number }[] };
};

/** The soil column as engine/tests/benchmarks/seed_1988.rs builds it: node 1 at the surface, guided nodes that slide without rotating, the base fixed, springs G / h and half of each element's mass at its ends. */
export function column(layers: [number, number][]) {
  const { density: rho, elementHeight: dz } = shared.soil;
  const hs: number[] = [];
  const vs: number[] = [];
  for (const [h, v] of layers) {
    const n = Math.max(1, Math.ceil(h / dz - 1e-9));
    for (let k = 0; k < n; k++) {
      hs.push(h / n);
      vs.push(v);
    }
  }
  const depths = [0];
  for (const h of hs) depths.push(depths[depths.length - 1] - h);
  const count = depths.length;
  const masses = new Array(count).fill(0);
  hs.forEach((h, k) => {
    masses[k] += (rho * h) / 2;
    masses[k + 1] += (rho * h) / 2;
  });
  masses.pop();
  const input: Input = {
    nodes: Object.fromEntries(depths.map((z, k) => [k + 1, { id: k + 1, x: 0, z }])),
    materials: Object.fromEntries(vs.map((v, k) => [k + 1, { id: k + 1, e: (rho * v * v) / 1000, nu: 0.3 }])),
    sections: Object.fromEntries(hs.map((h, k) => [k + 1, { id: k + 1, a: 1, iz: (h * h) / 12 }])),
    elements: Object.fromEntries(hs.map((_, k) => [k + 1, { id: k + 1, type: 'frame' as const, nodeI: k + 1, nodeJ: k + 2, materialId: k + 1, sectionId: k + 1, hingeStart: false as const, hingeEnd: false as const }])),
    supports: Object.fromEntries(depths.map((_, k) => [k + 1, { id: k + 1, nodeId: k + 1, type: k + 1 === count ? 'fixed' : 'guidedX' }])),
    loads: [],
    masses: { nodal: masses.map((m, k) => ({ nodeId: k + 1, mass: 0, massX: m, iy: 0 })) },
  };
  return { input, masses, depths };
}

export const layersOf = (site: Lake) => shared.soil.sites[site].layers as [number, number][];

/** The column side of storey s (1 at the ground) of an n-storey frame: square, sized for the floors above at the stated stress. */
export function columnSide(storeys: number, s: number): number {
  const f = shared.frame;
  const load = f.bay * f.spacing * f.floorMass * G * (storeys - s + 1);
  return Math.max(f.columnMin, Math.ceil(Math.sqrt(load / f.columnStress) / f.columnStep - 1e-9) * f.columnStep);
}

export const nodeId = (s: number, j: number) => s * (BAYS + 1) + j + 1;

/** The building frame as the native test builds it: three bays, floors' mass at the joints (horizontal), gravity-sized columns, cracked sections as reduced moments of inertia. */
export function frame(storeys: number, cracked: boolean) {
  const f = shared.frame;
  const [fc, fb] = cracked ? [f.cracked.column, f.cracked.beam] : [1, 1];
  const nodes: Input['nodes'] = {};
  for (let s = 0; s <= storeys; s++) for (let j = 0; j <= BAYS; j++) nodes[nodeId(s, j)] = { id: nodeId(s, j), x: j * f.bay, z: s * f.storeyHeight };
  const sections: Input['sections'] = {};
  const keys = new Map<string, number>();
  const shapes: Record<number, { kind: 'column' | 'beam'; b: number; d: number }> = {};
  const section = (kind: 'column' | 'beam', b: number, d: number, factor: number) => {
    const key = `${b}x${d}x${factor}`;
    if (!keys.has(key)) {
      const id = keys.size + 1;
      keys.set(key, id);
      sections[id] = { id, a: b * d, iz: (factor * b * d ** 3) / 12 };
      shapes[id] = { kind, b, d };
    }
    return keys.get(key)!;
  };
  const elements: Input['elements'] = {};
  const columns: number[] = [];
  const add = (i: number, j: number, sectionId: number) => {
    const id = Object.keys(elements).length + 1;
    elements[id] = { id, type: 'frame', nodeI: i, nodeJ: j, materialId: 1, sectionId, hingeStart: false, hingeEnd: false };
    return id;
  };
  const [bw, bd] = f.beam;
  for (let s = 1; s <= storeys; s++) {
    const side = columnSide(storeys, s);
    const cs = section('column', side, side, fc);
    for (let j = 0; j <= BAYS; j++) columns.push(add(nodeId(s - 1, j), nodeId(s, j), cs));
    const bs = section('beam', bw, bd, fb);
    for (let j = 0; j < BAYS; j++) add(nodeId(s, j), nodeId(s, j + 1), bs);
  }
  const nodal: Input['masses']['nodal'] = [];
  let mass = 0;
  for (let s = 1; s <= storeys; s++) {
    for (let j = 0; j <= BAYS; j++) {
      const m = f.floorMass * f.spacing * (j === 0 || j === BAYS ? f.bay / 2 : f.bay);
      mass += m;
      nodal.push({ nodeId: nodeId(s, j), mass: 0, massX: m, iy: 0 });
    }
  }
  const input: Input = {
    nodes, materials: { 1: { id: 1, e: f.e, nu: f.nu } }, sections, elements,
    supports: Object.fromEntries(Array.from({ length: BAYS + 1 }, (_, j) => [j + 1, { id: j + 1, nodeId: nodeId(0, j), type: 'fixed' }])),
    loads: [], masses: { nodal },
  };
  return { input, mass, roof: nodeId(storeys, 0), columns, shapes };
}

/** A recorded spectrum (Figs. 6-1 to 6-4) in g, interpolated as the engine's spectral solver does: linearly, ends held. */
export function spectralAcceleration(site: Site, period: number): number {
  const p = shared.spectra[site] as [number, number][];
  if (period <= p[0][0]) return p[0][1];
  if (period >= p[p.length - 1][0]) return p[p.length - 1][1];
  for (let k = 0; k < p.length - 1; k++) {
    const [t1, s1] = p[k];
    const [t2, s2] = p[k + 1];
    if (period >= t1 && period <= t2) return s1 + ((period - t1) / (t2 - t1)) * (s2 - s1);
  }
  return p[p.length - 1][1];
}

export type Wasm = {
  solve_modal_2d(json: string, modes: number): string;
  solve_spectral_2d(json: string): string;
  solve_harmonic_2d(json: string): string;
};

let engine: Promise<Wasm> | null = null;
export async function wasm(): Promise<Wasm> {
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

type Mode = { period: number; omega: number; displacements: { nodeId: number; ux: number }[] };
type Modal = { modes: Mode[] };

function modal(w: Wasm, input: Input, modes: number): Modal {
  const out = JSON.parse(w.solve_modal_2d(JSON.stringify({ solver: input, densities: {} }), modes)) as Modal;
  if (!out.modes?.length || !out.modes.every((m) => Number.isFinite(m.period) && m.period > 0)) throw new Error('modal analysis failed');
  return out;
}

export type Soil = { periods: number[]; shape: number[]; amplification: [number, number][]; depth: number; vs: number };

/** The uniform column's first three modes and its surface amplification under a harmonic base acceleration, from the engine. */
export function soilWith(w: Wasm, depth: number, vs: number): Soil {
  const c = column([[depth, vs]]);
  const m = modal(w, c.input, 3);
  const grid = [...shared.soil.periods, ...m.modes.map((x) => x.period).filter((t) => t >= 0.2 && t <= 5)].sort((a, b) => a - b);
  const input = { ...c.input, loads: c.masses.map((mass, k) => ({ type: 'nodal' as const, data: { nodeId: k + 1, fx: mass, fz: 0, my: 0 } })) };
  const h = JSON.parse(w.solve_harmonic_2d(JSON.stringify({
    solver: input, densities: {}, frequencies: grid.map((t) => 1 / t), dampingRatio: shared.soil.damping, responseNodeId: 1, responseDof: 'x',
  }))) as { responsePoints: { omega: number; real: number; imag: number }[] };
  const amplification = h.responsePoints.map((p, k) => {
    const w2 = p.omega * p.omega;
    return [grid[k], Math.hypot(1 + w2 * p.real, w2 * p.imag)] as [number, number];
  });
  const disp = [...m.modes[0].displacements].sort((a, b) => a.nodeId - b.nodeId);
  const shape = disp.map((d) => d.ux / disp[0].ux);
  if (amplification.length !== grid.length || !amplification.every(([, a]) => Number.isFinite(a))) throw new Error('harmonic analysis failed');
  return { periods: m.modes.map((x) => x.period), shape, amplification, depth, vs };
}

export function layeredPeriod(w: Wasm, site: Lake): number {
  return modal(w, column(layersOf(site)).input, 1).modes[0].period;
}

export type Building = { storeys: number; cracked: boolean; site: Site; periods: number[]; baseShear: number; mass: number; ux: number[]; moment: number[] };

function spectrum(site: Site) {
  return { name: site, inG: true, points: (shared.spectra[site] as [number, number][]).map(([period, sa]) => ({ period, sa })) };
}

type Spectral = { baseShear: number; displacements: { nodeId: number; ux: number }[]; elementForces: { elementId: number; mMax: number }[] };

function spectral(w: Wasm, input: Input, m: Modal, site: Site): Spectral {
  const out = JSON.parse(w.solve_spectral_2d(JSON.stringify({
    solver: input, modes: m.modes, densities: {}, spectrum: spectrum(site), direction: 'X', rule: shared.frame.rule, xi: shared.frame.damping,
  }))) as Spectral;
  if (!Number.isFinite(out.baseShear)) throw new Error('spectral analysis failed');
  return out;
}

/** The frame's modes and its CQC response on one site's recorded spectrum, from the engine. */
export function buildingWith(w: Wasm, storeys: number, cracked: boolean, site: Site): Building {
  const fr = frame(storeys, cracked);
  const m = modal(w, fr.input, shared.frame.modes);
  const out = spectral(w, fr.input, m, site);
  const ux = [...out.displacements].sort((a, b) => a.nodeId - b.nodeId).map((d) => d.ux);
  const moment = [...out.elementForces].sort((a, b) => a.elementId - b.elementId).map((e) => e.mMax);
  return { storeys, cracked, site, periods: m.modes.slice(0, 3).map((x) => x.period), baseShear: out.baseShear, mass: fr.mass, ux, moment };
}

export type SweepRow = { storeys: number; periods: number[]; unam: number; sct: number; caf: number; cao: number };

/** The base-shear coefficient V / W of every frame height on the four spectra, yielding to the page between heights. */
export async function sweepWith(w: Wasm, cracked: boolean, cancelled: () => boolean = () => false): Promise<SweepRow[] | null> {
  const rows: SweepRow[] = [];
  for (let n = STOREYS[0]; n <= STOREYS[1]; n++) {
    if (cancelled()) return null;
    const fr = frame(n, cracked);
    const m = modal(w, fr.input, shared.frame.modes);
    const row = { storeys: n, periods: m.modes.slice(0, 3).map((x) => x.period) } as SweepRow;
    for (const site of SITES) row[site] = spectral(w, fr.input, m, site).baseShear / (fr.mass * G);
    rows.push(row);
    await new Promise((r) => setTimeout(r, 0));
  }
  return rows;
}

export const replaySweep = (cracked: boolean): SweepRow[] => replay.sweep[cracked ? 'cracked' : 'uncracked'] as SweepRow[];

export function replaySoil(site: Lake): Soil {
  const c = replay.columns[site];
  const s = shared.soil.sites[site];
  return { periods: c.periods, shape: c.shape, amplification: c.amplification as [number, number][], depth: s.depth, vs: s.vs };
}

export const replayLayered = (site: Lake) => replay.columns[site].layeredPeriod;

export function replayBuilding(storeys: number): Building {
  const r = replay.frames.find((f) => f.storeys === storeys)!;
  const row = replaySweep(false).find((x) => x.storeys === storeys)!;
  return { storeys, cracked: false, site: 'sct', periods: row.periods, baseShear: r.baseShear, mass: r.mass, ux: r.ux, moment: r.moment };
}

/** The autoplayed heights: up from the lowest frame to the tallest, and back down to the default. */
export const REPLAY_STOREYS: number[] = [
  ...Array.from({ length: STOREYS[1] - STOREYS[0] + 1 }, (_, k) => STOREYS[0] + k),
  ...Array.from({ length: STOREYS[1] - shared.defaults.storeys }, (_, k) => STOREYS[1] - 1 - k),
];

/** The recorded spectral ratio site / UNAM, read from the report's figures. */
export function recordedRatio(site: Lake): [number, number][] {
  return (shared.spectra[site] as [number, number][]).filter(([t]) => t >= 0.2).map(([t, sa]) => [t, sa / spectralAcceleration('unam', t)]);
}

export const SOIL_X = (BAYS * shared.frame.bay) / 2;

/** The viewer's lines and their displacements in drawing units: the frame's members (CQC displacements times `scale`), the soil column under it (its first mode, surface at `soilTop`), then the ground surface and the hard layer. */
export function geometry(b: Building, soil: Soil | null, scale: number, soilTop: number) {
  const fr = frame(b.storeys, b.cracked);
  const ids = Object.keys(fr.input.nodes).map(Number).sort((a, b2) => a - b2);
  const xy: number[] = ids.flatMap((id) => [fr.input.nodes[id].x, fr.input.nodes[id].z]);
  const cells: number[] = Object.values(fr.input.elements).flatMap((e) => [e.nodeI - 1, e.nodeJ - 1]);
  const displacement: number[] = b.ux.flatMap((u) => [u * scale, 0]);
  const values: number[] = b.moment.slice();
  const width = BAYS * shared.frame.bay;
  if (soil) {
    const base = ids.length;
    const n = Math.max(1, Math.ceil(soil.depth / shared.soil.elementHeight - 1e-9));
    for (let k = 0; k <= n; k++) {
      xy.push(SOIL_X, -(soil.depth * k) / n);
      displacement.push(soil.shape[k] * soilTop, 0);
    }
    for (let k = 0; k < n; k++) {
      cells.push(base + k, base + k + 1);
      values.push(0);
    }
    const start = xy.length / 2;
    xy.push(-6, 0, width + 6, 0, -6, -soil.depth, width + 6, -soil.depth);
    displacement.push(0, 0, 0, 0, 0, 0, 0, 0);
    cells.push(start, start + 1, start + 2, start + 3);
    values.push(0, 0);
  }
  return { xy, cells, displacement, values };
}

/** The frame in Basic 2D: members, fixed base, the floors' mass as horizontal point masses (mass source) and their weight as nodal loads in one case. */
export function editorModel(storeys: number, cracked: boolean, names: { model: string; load: string; material: string; column: string; beam: string }) {
  const fr = frame(storeys, cracked);
  const f = shared.frame;
  const sectionName = (id: number) => {
    const { kind, b, d } = fr.shapes[id];
    return `${kind === 'column' ? names.column : names.beam} ${Math.round(b * 100)}×${Math.round(d * 100)}`;
  };
  const ids = Object.keys(fr.input.nodes).map(Number).sort((a, b) => a - b);
  const sections = Object.values(fr.input.sections);
  const elements = Object.values(fr.input.elements);
  const masses = fr.input.masses.nodal;
  return {
    m: '2d', dp: 'xy', nm: names.model, lx: 'zUpStrongAxis', sv: 7, sw: freshStamp(),
    n: ids.map((id) => [id, fr.input.nodes[id].x, fr.input.nodes[id].z]),
    mt: [[1, names.material, f.e, f.nu, 0]],
    sc: sections.map((s) => [s.id, sectionName(s.id), s.a, s.iz]),
    e: elements.map((e) => [e.id, 0, e.nodeI, e.nodeJ, e.materialId, e.sectionId]),
    s: Object.values(fr.input.supports).map((s) => [s.id, s.nodeId, s.type]),
    l: masses.map((m, k) => ({ type: 'nodal', data: { id: k + 1, nodeId: m.nodeId, fx: 0, fy: -m.massX * G, mz: 0, caseId: 1 } })),
    lc: [{ id: 1, name: names.load, type: 'D' }],
    ms: { kind: 'custom', factors: [{ caseId: 1, factor: 0 }], points: masses.map((m) => ({ nodeId: m.nodeId, m: m.massX, horizontalOnly: true })) },
    ni: [ids.length + 1, 2, sections.length + 1, elements.length + 1, BAYS + 2, masses.length + 1, 2, 1],
    _: { autoSolve: true },
  };
}
