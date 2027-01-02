import type { SolverInput } from './types';
import type { SolverInput3D } from './types-3d';
import type { ModelData } from './solver-service';
import type { Subdivision } from '../model/edit/analysis-subdivision';
import { collapseVariableModes, type VariableExpansion, type VariablePiece } from './variable-members';
import { refineInput, refinedGeometry } from './second-order/refine';
import { DEFAULT_SETTINGS } from './second-order/settings';
import { withBasicMass } from './dynamics/basic-mass';
import { solveModal, solveModal3D, solveBuckling3D } from './wasm-solver';
import { carryCertifyJob } from './certify-tags';

export const EIGEN_PIECES = DEFAULT_SETTINGS.n;

type MassModel = ModelData & { massSource?: Parameters<typeof withBasicMass>[1]['massSource'] };

export function basicModal2D(input: SolverInput, model: MassModel, n = EIGEN_PIECES) {
  const r = refineInput(input, n);
  const elements = new Map(model.elements);
  for (const [piece, parent] of r.parent) {
    const e = model.elements.get(parent);
    if (piece !== parent && e) elements.set(piece, { ...e, id: piece });
  }
  const physical = withBasicMass(r.input, { ...model, elements }, 'iy');
  const result = solveModal(physical.input, physical.densities);
  if (typeof result === 'string' || r.identity) return result;
  return carryCertifyJob(result, { ...result, meshGeometry: refinedGeometry(r) });
}

function expansionOf(sub: Subdivision): VariableExpansion {
  const members: VariableExpansion['members'] = new Map();
  const innerNodes = new Set<number>(sub.helpers);
  for (const [id, segments] of sub.segments) {
    if (segments.length < 2) continue;
    const e = sub.model.elements.get(id)!, last = sub.model.elements.get(segments[segments.length - 1]!)!;
    const a = sub.model.nodes.get(e.nodeI)!, b = sub.model.nodes.get(last.nodeJ)!;
    const inner = sub.inner.get(id) ?? [];
    for (const nd of inner) innerNodes.add(nd);
    members.set(id, {
      parentId: id,
      length: Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)),
      pieces: segments.map((pid) => ({ id: pid, sectionId: e.sectionId }) as unknown as VariablePiece),
      innerNodes: inner,
    });
  }
  return { members, innerNodes };
}

export type Meshed3D = { input: SolverInput3D; sub: Subdivision };

/** An eigen result solved on the pieces, read on the model's nodes and members, the certificate kept. */
export function onMembers<T>(result: T, sub: Subdivision): T {
  if (typeof result === 'string' || !result) return result;
  const exp = expansionOf(sub);
  if (!exp.members.size && !exp.innerNodes.size) return result;
  return carryCertifyJob(result as object, collapseVariableModes(result as never, exp) as object) as T;
}

export function basicModal3D(meshed: Meshed3D, model: MassModel) {
  const physical = withBasicMass(meshed.input, { ...meshed.sub.model, massSource: model.massSource }, 'izz');
  return onMembers(solveModal3D(physical.input, physical.densities), meshed.sub);
}

export function basicBuckling3D(meshed: Meshed3D, numModes?: number) {
  return onMembers(solveBuckling3D(meshed.input, numModes), meshed.sub);
}

/** A dynamic result solved on the pieces with the nodes along the members left out: only the model's own nodes are drawn and listed. */
export function onMemberNodes<R extends object>(result: R, sub: Pick<Subdivision, 'inner' | 'helpers'>): R {
  const inner = new Set([...sub.inner.values()].flat());
  for (const h of sub.helpers ?? []) inner.add(h);
  if (!inner.size) return result;
  const out = { ...result } as Record<string, unknown>;
  for (const [k, v] of Object.entries(out)) {
    if (Array.isArray(v) && v.length && typeof v[0] === 'object' && v[0] && 'nodeId' in v[0]) out[k] = v.filter((x: { nodeId: number }) => !inner.has(x.nodeId));
  }
  return carryCertifyJob(result, out as R);
}
