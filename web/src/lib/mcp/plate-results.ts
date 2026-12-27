/**
 * A plate's results as an engineer reads them: the extremes of its moments, membrane forces,
 * transverse shears and deflection over its mesh, in the plate's own axes, each with where it is
 * and the engine's bound turned to those axes; the same read along a line; and the error of the
 * mesh, which no certificate covers.
 */
import { modelStore } from '../store/model.svelte';
import type { DiscretizationEstimate } from '../store/discretization.svelte';
import { estimableInputOf } from '../engine/solver-service';
import { hasCertify, runCertify } from '../engine/certify-jobs';
import { nodalAverage } from '../engine/contour-scale';
import { sampleAlongLine, type V3 } from '../engine/shell-line';
import { shellCentreRows, shellLocalAxes, type ShellCentreRow, type ShellModel, type Tensor6 } from '../engine/shell-results';
import type { ShellBound } from '../engine/wasm-solver';
import type { AnalysisResults3D } from '../engine/types-3d';
import type { PlateFrame } from '../model/physical/plate';
import type { PlateRegion } from './plate-regions';
import { errorText } from '../utils/error-text';
import { displacementEvidence, shellBoundOf } from './evidence';
import type { Scope } from './scope';
import { sig } from './tool';

export const PLATE_QUANTITIES = ['m_uu', 'm_vv', 'm_uv', 'n_uu', 'n_vv', 'n_uv', 'q_u', 'q_v'] as const;
export type PlateQuantity = (typeof PLATE_QUANTITIES)[number];
const UNIT: Record<PlateQuantity, string> = { m_uu: 'kNm_per_m', m_vv: 'kNm_per_m', m_uv: 'kNm_per_m', n_uu: 'kN_per_m', n_vv: 'kN_per_m', n_uv: 'kN_per_m', q_u: 'kN_per_m', q_v: 'kN_per_m' };
export const keyOf = (q: PlateQuantity) => `${q}_${UNIT[q]}`;

type Vec = [number, number, number];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const comp = (t: Tensor6, a: Vec, b: Vec) => dot(a, [t.xx * b[0] + t.xy * b[1] + t.zx * b[2], t.xy * b[0] + t.yy * b[1] + t.yz * b[2], t.zx * b[0] + t.yz * b[1] + t.zz * b[2]]);
const tidy = (v: Vec) => v.map((x) => sig(Math.abs(x) < 1e-12 ? 0 : x));

export const shellModel = (): ShellModel => ({ nodes: modelStore.nodes, plates: modelStore.plates, quads: modelStore.quads } as unknown as ShellModel);

export interface PlateElement { kind: 'plate' | 'quad'; id: number; nodes: readonly number[]; values: Partial<Record<PlateQuantity, number>>; row: ShellCentreRow }

/** One plate's elements in one result, their centre values turned to the plate's axes. */
export function plateElements(p: PlateRegion, rows: readonly ShellCentreRow[]): { elements: PlateElement[]; curved: number } {
  const { keys, frame } = p;
  const elements: PlateElement[] = [];
  let curved = 0;
  for (const row of rows) {
    if (!keys.has(`${row.kind === 'quad' ? 'q' : 'p'}${row.id}`)) continue;
    if (!row.global) { curved++; continue; }
    const { moment, stress, normal, shear } = row.global;
    const side = dot(normal, frame.n) < 0 ? -1 : 1;
    const nodes = (row.kind === 'quad' ? modelStore.quads.get(row.id) : modelStore.plates.get(row.id))?.nodes ?? [];
    elements.push({
      kind: row.kind, id: row.id, nodes, row,
      values: {
        m_uu: side * comp(moment, frame.u, frame.u), m_vv: side * comp(moment, frame.v, frame.v), m_uv: side * comp(moment, frame.u, frame.v),
        n_uu: comp(stress, frame.u, frame.u) * row.thickness, n_vv: comp(stress, frame.v, frame.v) * row.thickness, n_uv: comp(stress, frame.u, frame.v) * row.thickness,
        ...(shear ? { q_u: side * dot(shear, frame.u), q_v: side * dot(shear, frame.v) } : {}),
      },
    });
  }
  return { elements, curved };
}

/** The engine's bound on an element's own components, carried to a component in the plate's axes. */
export function boundInPlate(q: PlateQuantity, b: ShellBound, e: PlateElement, frame: PlateFrame): number | null {
  const axes = shellLocalAxes(e.kind, e.nodes.map((n) => modelStore.nodes.get(n)!));
  if (!axes) return null;
  const on = (d: Vec) => [Math.abs(dot(axes.ex, d)), Math.abs(dot(axes.ey, d))] as const;
  const [cu, su] = on(frame.u), [cv, sv] = on(frame.v);
  const turned = (xx: number, yy: number, xy: number) =>
    q.endsWith('uu') ? cu * cu * xx + su * su * yy + 2 * cu * su * xy
      : q.endsWith('vv') ? cv * cv * xx + sv * sv * yy + 2 * cv * sv * xy
        : cu * cv * xx + su * sv * yy + (cu * sv + su * cv) * xy;
  const value = q.startsWith('m') ? turned(b.mx, b.my, b.mxy)
    : q.startsWith('n') ? turned(b.sigmaXx, b.sigmaYy, b.tauXy) * e.row.thickness
      : b.qx === null || b.qy === null ? NaN : q === 'q_u' ? cu * b.qx + su * b.qy : cv * b.qx + sv * b.qy;
  return Number.isFinite(value) ? value : null;
}

/** An allowance for the arithmetic between the solution and the number given, far above it and far below the bound of any real model. */
const ARITHMETIC = 1e-12;
const upTo = (v: number) => Number((v * 1.005).toPrecision(3));

const centre = (nodes: readonly number[]): Vec => {
  const c: Vec = [0, 0, 0];
  for (const id of nodes) { const n = modelStore.nodes.get(id)!; c[0] += n.x / nodes.length; c[1] += n.y / nodes.length; c[2] += (n.z ?? 0) / nodes.length; }
  return c;
};

export interface PlateResultSet { scope: Scope; name: string; result: AnalysisResults3D }

/** The extremes of one plate over the results given, each naming its result when there are several. */
export function plateExtremes(p: PlateRegion, sets: readonly PlateResultSet[]) {
  const { frame } = p;
  type Hit = { value: number; e: PlateElement; set: PlateResultSet };
  const best = new Map<PlateQuantity, { max: Hit; min: Hit }>();
  type Face = { value: number; face: 'top' | 'bottom'; e: PlateElement; set: PlateResultSet };
  let stress = null as Face | null;
  type Moved = { value: number; node: number; set: PlateResultSet };
  let low = null as Moved | null, high = null as Moved | null;
  let count = 0, curved = 0;
  const model = shellModel();
  for (const set of sets) {
    const own = plateElements(p, shellCentreRows(set.result, model));
    count = own.elements.length + own.curved;
    curved = own.curved;
    const nodes = new Set(own.elements.flatMap((e) => [...e.nodes]));
    for (const e of own.elements) {
      for (const q of PLATE_QUANTITIES) {
        const value = e.values[q];
        if (value === undefined || !Number.isFinite(value)) continue;
        const hit = { value, e, set };
        const b = best.get(q);
        if (!b) best.set(q, { max: hit, min: hit });
        else { if (value > b.max.value) b.max = hit; if (value < b.min.value) b.min = hit; }
      }
      const up = dot(e.row.global!.normal, frame.n) >= 0;
      for (const face of ['top', 'bottom'] as const) {
        const f = e.row[(face === 'top') === up ? 'top' : 'bottom'];
        if (f && (!stress || f.vonMises > stress.value)) stress = { value: f.vonMises, face, e, set };
      }
    }
    for (const d of set.result.displacements) {
      if (!nodes.has(d.nodeId)) continue;
      const w = d.ux * frame.n[0] + d.uy * frame.n[1] + d.uz * frame.n[2];
      if (!high || w > high.value) high = { value: w, node: d.nodeId, set };
      if (!low || w < low.value) low = { value: w, node: d.nodeId, set };
    }
  }
  const several = sets.length > 1;
  const uncovered = new Set<string>();
  const covered = (bound: number | null, why: string) => {
    if (bound !== null) return { certified_within: upTo(bound) };
    uncovered.add(why);
    return {};
  };
  const said = (q: PlateQuantity, h: Hit) => {
    const b = shellBoundOf(h.set.scope, h.e.kind, h.e.id);
    const bound = 'status' in b ? null : boundInPlate(q, b, h.e, frame);
    return {
      value: sig(h.value), at_m: tidy(centre(h.e.nodes)), element: h.e.id, ...(several ? { result: h.set.name } : {}),
      ...covered(bound === null ? null : bound + ARITHMETIC * Math.max(1, Math.abs(h.value)), 'status' in b ? b.reason ?? b.status : 'the engine gave no bound for some of these quantities'),
    };
  };
  const moved = (d: typeof low) => {
    const e = displacementEvidence(d!.set.scope, false);
    const reach = Math.abs(frame.n[0]) + Math.abs(frame.n[1]) + Math.abs(frame.n[2]);
    return {
      value: sig(d!.value * 1000), node: d!.node, at_m: tidy(centre([d!.node])), ...(several ? { result: d!.set.name } : {}),
      ...covered(e.status === 'certified' ? e.bound! * reach : null, e.reason ?? e.status),
    };
  };
  const worst = stress as Face | null;
  const carried = PLATE_QUANTITIES.filter((q) => best.has(q) && (best.get(q)!.max.value !== 0 || best.get(q)!.min.value !== 0));
  const extremes = {
    ...Object.fromEntries(carried.map((q) => [keyOf(q), { max: said(q, best.get(q)!.max), min: said(q, best.get(q)!.min) }])),
    ...(low && high ? { w_mm: { max: moved(high), min: moved(low) } } : {}),
  };
  const zero = PLATE_QUANTITIES.filter((q) => best.has(q) && !carried.includes(q));
  return {
    plate: p.id, name: p.name, thickness_m: p.thickness, elements: count, mesh_m: p.mesh_m,
    axes: { u: tidy(frame.u), v: tidy(frame.v), n: tidy(frame.n) },
    extremes,
    ...(zero.length ? { zero_everywhere: zero } : {}),
    ...(uncovered.size ? { without_a_bound: [...uncovered] } : {}),
    ...(worst ? { largest_von_mises: { value_MPa: sig(worst.value / 1000), face: worst.face, at_m: tidy(centre(worst.e.nodes)), element: worst.e.id, ...(several ? { result: worst.set.name } : {}) } } : {}),
    ...(curved ? { curved_elements_left_out: curved } : {}),
  };
}

/** A quantity along a straight line on a plate, from the average of the elements round each node; null where the line is off it. */
export function alongLine(p: PlateRegion, r: AnalysisResults3D, q: PlateQuantity | 'w', from: V3, to: V3, points: number): Array<{ s_m: number; value: number | null }> {
  const { frame } = p;
  const { elements } = plateElements(p, shellCentreRows(r, shellModel()));
  const nodal = q === 'w'
    ? new Map(r.displacements.map((d) => [d.nodeId, 1000 * (d.ux * frame.n[0] + d.uy * frame.n[1] + d.uz * frame.n[2])]))
    : nodalAverage(elements.flatMap((e) => (e.values[q] === undefined ? [] : [{ nodes: e.nodes, value: e.values[q]! }])));
  const shells = elements.filter((e) => e.nodes.every((n) => nodal.has(n))).map((e) => ({
    corners: e.nodes.map((id): V3 => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0]; }), values: e.nodes.map((n) => nodal.get(n)!),
  }));
  return sampleAlongLine(from, to, shells, points, 0.01).map((x) => ({ s_m: sig(x.s), value: x.value === null ? null : sig(x.value) }));
}

const WHY: Record<string, string> = {
  unloaded: 'the plates carry no load in it', noStrainEnergy: 'the plates carry no strain energy in it', tooCoarse: 'the mesh is too coarse to estimate from', nonFinite: 'the estimate did not give a number',
};

/** The estimated error of the mesh in one result (energy norm, Zienkiewicz–Zhu), which is not an error of any one number. */
export async function meshError(r: AnalysisResults3D): Promise<Record<string, unknown>> {
  const input = estimableInputOf(r);
  if (!input || input.dim !== '3d' || !hasCertify('estimate_discretization_3d')) return { status: 'not_estimated', reason: 'this result was not solved on its own (a combination added from its cases): ask for one of its load cases' };
  let e: DiscretizationEstimate;
  try { e = await runCertify('estimate_discretization_3d', [input.wire()]); } catch (err) { return { status: 'not_estimated', reason: errorText(err, 'error') }; }
  if (e.relativeError === null || e.relativeError === undefined || !Number.isFinite(e.relativeError)) return { status: 'not_estimated', reason: WHY[e.unestimableReason ?? ''] ?? 'the engine gave no estimate' };
  return {
    status: 'estimated', method: 'Zienkiewicz-Zhu, energy norm', percent: Number((100 * e.relativeError).toPrecision(3)),
    reading: `An estimate over the whole model, not a bound and not the error of one number.${e.exceedsThreshold ? ' It is above the app\'s 5 % threshold: solve again with a smaller mesh_m (edit_plates) and compare the values you use.' : ''}`,
  };
}
