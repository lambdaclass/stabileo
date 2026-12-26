import { distributedGlobalEnds, memberFrame3D, pointResultants, trapezoidPieces, type Vec3 } from '../../../engine/member-loads';
import { planePointLoad3D, pointGlobal } from '../../../engine/member-point-loads';
import type { Json } from '../snapshot-json';
import { append, type Data, entries, idOf, type LoadEntry, loadsOf, minus, nextLoad, type P3, size } from './snap';

/** A force and a couple in global axes (in a plane model, x and z are its two), at a point along a member. */
export interface Force { s: number; F: Vec3; M: Vec3 }
const NONE: Vec3 = [0, 0, 0];

/** A member's load as the forces it amounts to, each where it acts; null for one that is no force, as a temperature. */
export function forcesOf({ type, data }: LoadEntry, e: Data, at: ReadonlyMap<number, P3>, snap: Json, leftHand: boolean): Force[] | null {
  const a = at.get(idOf(e.nodeI))!, b = at.get(idOf(e.nodeJ))!, L = size(minus(b, a)), [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  if (type === 'pointOnElement') {
    const p = planePointLoad3D(data as never, dx, dy, true);
    return [{ s: Number(data.a), F: [p.px ?? 0, 0, p.pz ?? 0], M: [0, p.my ?? 0, 0] }];
  }
  if (type === 'distributed') {
    return pointResultants(Number(data.qI), Number(data.qJ ?? data.qI), Number(data.a ?? 0), Number(data.b ?? L)).map(({ mag, at: s }) => {
      const p = planePointLoad3D({ elementId: 0, a: s, p: mag, angle: data.angle, isGlobal: data.isGlobal } as never, dx, dy, true);
      return { s, F: [p.px ?? 0, 0, p.pz ?? 0], M: NONE };
    });
  }
  if (type !== 'distributed3d' && type !== 'pointOnElement3d') return null;
  const f = memberFrame3D({ nodes: new Map([...at].map(([id, p]) => [id, { id, x: p[0], y: p[1], z: p[2] }])), sections: new Map(entries(snap, 'sections')) } as never, e as never);
  if (!f) return null;
  const axes = { ex: f.ax.ex, ey: f.ax.ey, ez: f.ax.ez, L: f.ax.L };
  if (type === 'pointOnElement3d') { const { F, M } = pointGlobal(data as never, axes, leftHand); return [{ s: Number(data.a), F, M }]; }
  const { gI, gJ, a: from, b: to } = distributedGlobalEnds(data as never, axes, leftHand);
  return trapezoidPieces(gI, gJ, from, to).map(({ force, s }) => ({ s, F: force, M: NONE }));
}

/** Forces on nodes, summed by node and case, written as nodal loads. */
export class NodeForces {
  private readonly rows = new Map<string, { node: number; meta: Data; F: Vec3; M: Vec3 }>();
  add(node: number, meta: Data, F: Vec3, M: Vec3 = NONE, share = 1): void {
    const key = `${node}:${JSON.stringify(meta)}`, r = this.rows.get(key) ?? { node, meta, F: [0, 0, 0] as Vec3, M: [0, 0, 0] as Vec3 };
    for (const k of [0, 1, 2]) { r.F[k]! += F[k]! * share; r.M[k]! += M[k]! * share; }
    this.rows.set(key, r);
  }
  write(snap: Json, space: boolean): void {
    let id = nextLoad(snap);
    for (const { node, meta, F, M } of this.rows.values()) {
      if (![...F, ...M].some((v) => Math.abs(v) > 1e-9)) continue;
      const data = space ? { fx: F[0], fy: F[1], fz: F[2], mx: M[0], my: M[1], mz: M[2] } : { fx: F[0], fz: F[2], my: -M[1] };
      append(snap, 'loads', { type: space ? 'nodal3d' : 'nodal', data: { id: id++, nodeId: node, ...data, ...meta } });
    }
  }
}

/** What a load says of itself besides its value: its case, and what generated it. */
export const loadMeta = ({ caseId, generatedBy }: Data): Data => ({ ...(caseId !== undefined ? { caseId } : {}), ...(generatedBy !== undefined ? { generatedBy } : {}) });
export const nodalForce = ({ type, data }: LoadEntry): { F: Vec3; M: Vec3 } =>
  (type === 'nodal3d'
    ? { F: [Number(data.fx ?? 0), Number(data.fy ?? 0), Number(data.fz ?? 0)], M: [Number(data.mx ?? 0), Number(data.my ?? 0), Number(data.mz ?? 0)] }
    : { F: [Number(data.fx ?? 0), 0, Number(data.fz ?? data.fy ?? 0)], M: [0, -Number(data.my ?? data.mz ?? 0), 0] });
export const dropLoads = (snap: Json, gone: ReadonlySet<LoadEntry>): void => { if (gone.size) snap.loads = loadsOf(snap).filter((l) => !gone.has(l)); };
