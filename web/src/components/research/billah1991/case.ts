import shared from '../../../../../engine/tests/benchmarks/billah_1991.json';
import paperData from '../../../../../research/case-studies/billah-1991/reference-results/paper-data.json';
import referenceData from '../../../../../research/case-studies/billah-1991/reference-results/reference.json';
import replayData from '../../../../../research/case-studies/billah-1991/results/stabileo_results.json';
import { freshStamp } from '../shell/editor-link';

export const benchmark = shared;
export const paper = paperData.paper;
export const sources = paperData;
export const reference = referenceData;
export const replay = replayData;

export const MPH = 0.44704;
const FT = 0.3048;
export const B = paper.deckWidthM.value;
export const CURVE = paper.figure4.points as [number, number][];
export const CURVE_END = CURVE[CURVE.length - 1][0];
/** (A2*)crit = 14.48 zeta (Sec. VI, Eq. 6), from the paper's own numbers in feet and slugs. */
export const CRITICAL_COEFFICIENT = reference.aeroelastic.criticalCoefficientFt;
export const COLLAPSE_WIND = paper.collapseWindMph.value * MPH;
export const STROUHAL = paper.strouhalNumber.value;
export const DEPTH = paper.strouhalDepthFt.value * FT;

/** A2* of the H section at a reduced velocity U/nB, read from Fig. 4; null past the end of the printed curve. */
export function a2At(ratio: number): number | null {
  if (!(ratio >= 0) || ratio > CURVE_END) return null;
  for (let k = 1; k < CURVE.length; k++) {
    const [x0, y0] = CURVE[k - 1];
    const [x1, y1] = CURVE[k];
    if (ratio <= x1) return y0 + ((ratio - x0) * (y1 - y0)) / (x1 - x0);
  }
  return null;
}

/** Total damping ratio of the torsional mode, zeta - A2* / 14.48: mechanical minus what the wind feeds in (Eqs. 3 and 5). */
export function totalDamping(zeta: number, wind: number, hz: number): number | null {
  const a2 = a2At(wind / (hz * B));
  return a2 === null ? null : zeta - a2 / CRITICAL_COEFFICIENT;
}

/** The reduced velocity where A2* reaches 14.48 zeta on the rising branch of Fig. 4, or null if the curve ends first. */
export function criticalRatio(zeta: number): number | null {
  const target = CRITICAL_COEFFICIENT * zeta;
  for (let k = 1; k < CURVE.length; k++) {
    const [x0, y0] = CURVE[k - 1];
    const [x1, y1] = CURVE[k];
    if (x0 >= 1 && y0 <= target && target <= y1) return x0 + ((target - y0) * (x1 - x0)) / (y1 - y0);
  }
  return null;
}

export const criticalWind = (zeta: number, hz: number): number | null => {
  const r = criticalRatio(zeta);
  return r === null ? null : r * hz * B;
};

/** Frequency of the vortices a fixed deck would shed, f = S U / D (Sec. III: D = 8 ft, S about 0.11). */
export const shedding = (wind: number) => (STROUHAL * wind) / DEPTH;

export type History = { t: number[]; alpha: number[]; peak: number; damping: number };

/** alpha'' + 2 (zeta - A2* / 14.48) omega alpha' + omega^2 alpha = 0 by RK4 from alpha0 (degrees), sampled every `every` seconds. */
export function simulate(zeta: number, wind: number, hz: number, alpha0 = 0.5, tEnd = 240, dt = 0.02, every = 1.1): History | null {
  const damping = totalDamping(zeta, wind, hz);
  if (damping === null) return null;
  const omega = 2 * Math.PI * hz;
  const rhs = (a: number, v: number) => [v, -2 * damping * omega * v - omega * omega * a];
  let a = alpha0;
  let v = 0;
  const out: History = { t: [0], alpha: [a], peak: Math.abs(a), damping };
  let next = every;
  const steps = Math.round(tEnd / dt);
  for (let s = 1; s <= steps; s++) {
    const k1 = rhs(a, v);
    const k2 = rhs(a + 0.5 * dt * k1[0], v + 0.5 * dt * k1[1]);
    const k3 = rhs(a + 0.5 * dt * k2[0], v + 0.5 * dt * k2[1]);
    const k4 = rhs(a + dt * k3[0], v + dt * k3[1]);
    a += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    v += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    out.peak = Math.max(out.peak, Math.abs(a));
    const t = s * dt;
    if (t >= next - 1e-9) {
      out.t.push(t);
      out.alpha.push(a);
      next += every;
    }
  }
  return out;
}

export type ModeName = '1-NT' | '0-NV' | '1-NV' | '2-NV' | '3-NV' | '4-NV';
export type Mode = { name: ModeName; hz: number; shape: number[] };
export const MODES = replay.modes as Mode[];
export const replayTorsion = (): Mode => MODES[0];

/** Fig. 3's model frequency scaled to the bridge (divided by sqrt 50), as the paper does for 1-NT. */
export const figure3Hz = (name: ModeName): number | null => {
  const row = paper.figure3ModelFrequenciesHz.rows.find((r) => r[0] === name);
  return row ? (row[1] as number) / Math.sqrt(paper.modelScale.value) : null;
};

const nodeIndex = new Map(shared.nodes.map(([id], k) => [id, k]));
const tieOrBracing = new Set(['bracing', 'tie']);
/** The viewer's geometry: x along the bridge and z up in the drawing, y (across the deck) out of it. */
export const geometry = {
  xy: shared.nodes.flatMap(([, x, , z]) => [x, z]),
  depth: shared.nodes.map(([, , y]) => y),
  cells: shared.elements.flatMap(([, , i, j]) => [nodeIndex.get(i as number)!, nodeIndex.get(j as number)!]),
};
const hidden = new Set(shared.elements.flatMap((e, k) => (tieOrBracing.has(e[1] as string) ? [k] : [])));
/** The deck's lateral X-bracing and the midspan ties are left out of the drawing so the deck reads as two girders. */
export const hiddenCell = (cell: number) => hidden.has(cell);

/** A mode shape times a deck rotation (rad for 1-NT, metres of the largest displacement for the others), split for the viewer. */
export function deform(shape: number[], amount: number): { inPlane: number[]; depth: number[]; uz: number[] } {
  const inPlane: number[] = [];
  const depth: number[] = [];
  const uz: number[] = [];
  for (let k = 0; k < shape.length; k += 3) {
    inPlane.push(shape[k] * amount, shape[k + 2] * amount);
    depth.push(shape[k + 1] * amount);
    uz.push(shape[k + 2] * amount);
  }
  return { inPlane, depth, uz };
}

export const roleOf = shared.elements.map((e) => e[1] as string);
/** Dead-load axial force (MN) of the cables and hangers; other members draw at zero, the neutral colour. */
export const deadValues = replay.deadAxialKN.map((n, k) => (roleOf[k] === 'cable' || roleOf[k] === 'hanger' ? n / 1000 : 0));

/** Stiffness (kN/m) of the springs that stand for the girders' bearings in the editor, which has no support holding only uy and uz. */
export const BEARING = 1e8;

/** The bridge in Professional: its dead load as nodal forces and the cables' and hangers' prestrain as lack-of-fit strains, one load case. */
export function editorModel(jScale: number, names: { model: string; load: string; material: string; sections: Record<string, string> }) {
  const sections = Object.entries(shared.sections) as [string, { id: number; a: number; iy: number; iz: number; j: number }][];
  const trusses = new Set(shared.trusses);
  const loads = [
    ...shared.deadLoad.map(([nodeId, fz], k) => ({ type: 'nodal3d', data: { id: k + 1, nodeId, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0, caseId: 1 } })),
    ...shared.prestrain.dtUniform.map(([elementId, dt], k) => ({ type: 'thermal', data: { id: shared.deadLoad.length + k + 1, elementId, dtUniform: 0, dtGradient: 0, strain: dt * shared.prestrain.alpha, caseId: 1 } })),
  ];
  return {
    m: 'pro', nm: names.model, lx: 'zUpStrongAxis', sv: 6, sw: freshStamp(),
    n: shared.nodes.map(([id, x, y, z]) => [id, x, y, z]),
    mt: [[1, names.material, shared.material.e, shared.material.nu, 0]],
    sc: sections.map(([key, s]) => [s.id, names.sections[key] ?? key, s.a, s.iz, { iy: s.iy, j: key === 'girder' ? s.j * jScale : s.j }]),
    e: shared.elements.map(([id, role, i, j]) => [id, trusses.has(role as string) ? 1 : 0, i, j, 1, (shared.sections as Record<string, { id: number }>)[role as string].id]),
    s: shared.supports.map(([nodeId, type], k) => (type === 'fixed' ? [k + 1, nodeId, 'fixed3d'] : type === 'anchor' ? [k + 1, nodeId, 'pinned3d'] : [k + 1, nodeId, 'spring3d', { ky: BEARING, kz: BEARING }])),
    l: loads,
    lc: [{ id: 1, name: names.load, type: 'D' }],
    ni: [Math.max(...shared.nodes.map((n) => n[0])) + 1, 2, Math.max(...sections.map(([, s]) => s.id)) + 1, Math.max(...shared.elements.map((e) => e[0] as number)) + 1, shared.supports.length + 1, loads.length + 1, 2, 1],
    _: { autoSolve: true },
  };
}
