/**
 * What the engine proved about one reported number. The certificate store keeps a bound per kind
 * of quantity (displacements over every DOF, end forces per member, diagram values per member
 * with the gap between stations, reactions per node); a number is covered only by the bound of
 * its own kind, and a value derived from several (a sum) by the sum of theirs.
 */
import { certificateStore } from '../store/certificate.svelte';
import { resultsStore } from '../store/results.svelte';
import { diagramBound3D } from '../engine/certificate-read';
import type { Diagram3DKind } from '../engine/diagrams-3d';
import type { ForceBound3D, ReactionBound3D, ShellBound, StationBound3D } from '../engine/wasm-solver';
import type { Scope } from './scope';

export type EvidenceStatus = 'certified' | 'not_certified' | 'pending' | 'not_computed';

export interface Evidence {
  status: EvidenceStatus;
  /** What the bound is: which certificate of the engine covers the number. */
  certificate?: 'displacement' | 'member_end_force' | 'diagram' | 'diagram_extreme' | 'reaction' | 'reaction_sum' | 'shell_centre' | 'frequency_enclosure' | 'buckling_factor' | 'pdelta_fixed_point';
  /** |exact − reported| ≤ bound, in the unit of the number it covers. */
  bound?: number;
  unit?: string;
  reason?: string;
}

type Done = Extract<ReturnType<typeof certificateStore.forScope>, { status: 'done' }>;

/** The certificate state of a scope; a case that is the base solve itself reads the base solve's when the bundle holds none. */
function stateOf(scope: Scope): ReturnType<typeof certificateStore.forScope> {
  const same = scope.kind === 'case' && !!resultsStore.results3D && resultsStore.perCase3D.get(scope.id) === resultsStore.results3D;
  const own = certificateStore.forScope(true, scope);
  return same && own.status !== 'done' ? certificateStore.forScope(true, { kind: 'single' }) : own;
}

function without(scope: Scope, state: ReturnType<typeof certificateStore.forScope>): Evidence | null {
  if (state.status === 'pending') return { status: 'pending', reason: 'the engine was still computing the certificate when the answer was given' };
  if (state.status === 'idle') {
    return { status: 'not_computed', reason: scope.kind === 'case' && resultsStore.perCombo3D.size === 0 && resultsStore.perCase3D.size > 1
      ? 'with more than one loaded case and no combinations the engine certifies nothing; add combinations (set_combinations) and solve again'
      : 'the engine computed no certificate for this result' };
  }
  const d = state as Done;
  if (d.certificate.status !== 'certified') return { status: 'not_certified', reason: d.certificate.reason };
  return null;
}

const missing = (what: string): Evidence => ({ status: 'not_certified', reason: `the result is certified, but the engine gave no bound for ${what}` });

/** The certificate of the whole result: the displacement bound, the evidence `solve` summarises. */
export function resultEvidence(scope: Scope): Evidence & { displacement_bound_m?: number } {
  const state = stateOf(scope);
  const no = without(scope, state);
  if (no) return no;
  const c = (state as Done).certificate as { absBound: number };
  return { status: 'certified', certificate: 'displacement', bound: c.absBound, unit: 'm or rad', displacement_bound_m: c.absBound };
}

/** A node's displacement component: the bound on every DOF of the solution, in m for translations and rad for rotations. */
export function displacementEvidence(scope: Scope, rotation: boolean): Evidence {
  const state = stateOf(scope);
  const no = without(scope, state);
  if (no) return no;
  const b = ((state as Done).certificate as { absBound: number }).absBound;
  return rotation
    ? { status: 'certified', certificate: 'displacement', bound: b * 1000, unit: 'mrad' }
    : { status: 'certified', certificate: 'displacement', bound: b * 1000, unit: 'mm' };
}

const REACTION_KEYS = ['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const;
type ReactionKey = (typeof REACTION_KEYS)[number];

export function reactionEvidence(scope: Scope, node: number, component: ReactionKey): Evidence {
  const state = stateOf(scope);
  const no = without(scope, state);
  if (no) return no;
  const rb = (state as Done).reactionBounds.get(node) as ReactionBound3D | undefined;
  const v = rb?.[component];
  if (v === undefined || !Number.isFinite(v)) return missing(`the reaction ${component} at node ${node}`);
  return { status: 'certified', certificate: 'reaction', bound: v, unit: component.startsWith('m') ? 'kN·m' : 'kN' };
}

/** A sum of reactions: bounded by the sum of each node's bound, and only when every node has one. */
export function reactionSumEvidence(scope: Scope, nodes: number[], component: ReactionKey): Evidence {
  const state = stateOf(scope);
  const no = without(scope, state);
  if (no) return no;
  let sum = 0;
  for (const n of nodes) {
    const v = ((state as Done).reactionBounds.get(n) as ReactionBound3D | undefined)?.[component];
    if (v === undefined || !Number.isFinite(v)) return missing(`the reaction ${component} at node ${n}, one of the terms of the sum`);
    sum += v;
  }
  return { status: 'certified', certificate: 'reaction_sum', bound: sum, unit: component.startsWith('m') ? 'kN·m' : 'kN' };
}

const END_KEY: Record<string, keyof ForceBound3D> = { N: 'n', Vy: 'vy', Vz: 'vz', T: 't', My: 'my', Mz: 'mz' };
const KIND: Record<string, Diagram3DKind> = { N: 'axial', Vy: 'shearY', Vz: 'shearZ', T: 'torsion', My: 'momentY', Mz: 'momentZ' };

/** A member's internal force: the end-force bound at an end, the diagram bound (with the gap between stations) for an extreme along it. */
export function memberForceEvidence(scope: Scope, member: number, component: string, at: 'start' | 'end' | 'max' | 'min' | 'absmax'): Evidence {
  const state = stateOf(scope);
  const no = without(scope, state);
  if (no) return no;
  const unit = ['T', 'My', 'Mz'].includes(component) ? 'kN·m' : 'kN';
  if (at === 'start' || at === 'end') {
    const fb = (state as Done).forceBounds.get(member) as ForceBound3D | undefined;
    const v = fb?.[END_KEY[component]!] as number | undefined;
    if (v === undefined || v === null || !Number.isFinite(v)) return missing(`the ${component} at the ends of member ${member}`);
    return { status: 'certified', certificate: 'member_end_force', bound: v, unit };
  }
  const sb = (state as Done).stationBounds.get(member) as StationBound3D | undefined;
  const d = diagramBound3D(sb, KIND[component]!);
  if (!d) return missing(`the ${component} diagram of member ${member}`);
  return { status: 'certified', certificate: 'diagram_extreme', bound: d.extreme, unit };
}

/** The bound that covers every station of a member's diagram, for the extremes `member_results` lists. */
export function diagramEvidence(scope: Scope, member: number): Record<string, number> | null {
  const state = stateOf(scope);
  if (without(scope, state)) return null;
  const sb = (state as Done).stationBounds.get(member) as StationBound3D | undefined;
  if (!sb) return null;
  const out: Record<string, number> = {};
  for (const [c, k] of Object.entries(KIND)) {
    const d = diagramBound3D(sb, k);
    if (d) out[`${c}_${['T', 'My', 'Mz'].includes(c) ? 'kNm' : 'kN'}`] = d.extreme;
  }
  return out;
}

/** What the engine proved about one shell element's centre values, in its own axes, or why nothing is. */
export function shellBoundOf(scope: Scope, kind: 'quad' | 'plate', id: number): ShellBound | Evidence {
  const state = stateOf(scope);
  const no = without(scope, state);
  if (no) return no;
  const d = state as Done;
  const own = d.shellBounds.get(`${kind}:${id}`) as ShellBound | undefined;
  if (own) return own;
  const unit = certificateStore.shellUnitBound(kind, id);
  if (!unit) return missing(`shell element ${id}`);
  const times = (v: number) => v * (d.certificate as { absBound: number }).absBound * (1 + 4 * Number.EPSILON);
  return {
    ...unit, sigmaXx: times(unit.sigmaXx), sigmaYy: times(unit.sigmaYy), tauXy: times(unit.tauXy), mx: times(unit.mx), my: times(unit.my), mxy: times(unit.mxy),
    qx: unit.qx === null ? null : times(unit.qx), qy: unit.qy === null ? null : times(unit.qy),
  };
}
