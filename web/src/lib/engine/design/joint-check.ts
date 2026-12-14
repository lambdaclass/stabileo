/**
 * The beam-column joints of the model checked for shear (§15.4, `checkJointShear`), each at the
 * top of a column where beams frame in, along each plan direction on its own.
 *
 * For each combination and direction: the beams framing in along it, each with its end moment at
 * the joint on its governing axis and its effective depth, give the tensions T = |M|/jd (both
 * added, the lateral case's sense, which reads a gravity joint on the safe side); the column below
 * gives its shear along that direction. Aj is the column's depth along the direction by its width
 * across it (§15.4.2.4). The column is continuous when another rises above; the beam when beams
 * frame in from both sides; the joint confined when beams frame into all four faces, each at least
 * three quarters of the column's width (§15.2.8).
 */
import { checkJointShear, type JointShearCheck } from '../detailing/joint-shear';
import { computeLocalAxes3D, memberRoll } from '../local-axes-3d';
import { memberOffsetAt, type OffsetCarrier } from '../member-offsets';
import type { AnalysisResults3D } from '../types-3d';

type N = { id: number; x: number; y: number; z?: number };
/** With its declared insertion (`Element.offset`): a beam framing in off the column's axis. */
type E = { id: number; nodeI: number; nodeJ: number; rollAngle?: number } & OffsetCarrier;

export interface JointMember { id: number; kind: 'beam' | 'column'; b: number; h: number; d: number; fc: number; axis: 'My' | 'Mz' }

export interface JointResult {
  nodeId: number; columnId: number; direction: string;
  check: JointShearCheck; combo: string | null;
}

export function modelJointChecks(input: {
  nodes: ReadonlyMap<number, N>;
  elements: ReadonlyMap<number, E>;
  members: ReadonlyMap<number, JointMember>;
  perCombo: ReadonlyMap<number, AnalysisResults3D>;
  comboNames?: ReadonlyMap<number, string>;
  /** Section rotations, for a `local` insertion offset on a rotated section. */
  sections?: ReadonlyMap<number, { rotation?: number }>;
}): JointResult[] {
  const at = new Map<number, number[]>();
  for (const [id] of input.members) {
    const e = input.elements.get(id);
    if (!e) continue;
    for (const n of [e.nodeI, e.nodeJ]) at.set(n, [...(at.get(n) ?? []), id]);
  }
  const Z = (n: N) => n.z ?? 0;
  const out: JointResult[] = [];
  for (const [nodeId, ids] of at) {
    const node = input.nodes.get(nodeId);
    if (!node) continue;
    // The column below this node, whose top it is.
    const below = ids.find((id) => {
      const m = input.members.get(id)!, e = input.elements.get(id)!;
      if (m.kind !== 'column') return false;
      const other = input.nodes.get(e.nodeI === nodeId ? e.nodeJ : e.nodeI);
      return !!other && Z(other) < Z(node) - 1e-3;
    });
    if (below === undefined) continue;
    const above = ids.some((id) => {
      const m = input.members.get(id)!, e = input.elements.get(id)!;
      const other = input.nodes.get(e.nodeI === nodeId ? e.nodeJ : e.nodeI);
      return m.kind === 'column' && !!other && Z(other) > Z(node) + 1e-3;
    });
    const col = input.members.get(below)!, ce = input.elements.get(below)!;
    const cA = input.nodes.get(ce.nodeI)!, cB = input.nodes.get(ce.nodeJ)!;
    const localY = ce.localYx !== undefined && ce.localYy !== undefined && ce.localYz !== undefined
      ? { x: ce.localYx, y: ce.localYy, z: ce.localYz } : undefined;
    const cax = computeLocalAxes3D({ id: cA.id, x: cA.x, y: cA.y, z: Z(cA) }, { id: cB.id, x: cB.x, y: cB.y, z: Z(cB) }, localY, memberRoll(ce, input.sections));
    const directions = [
      { axis: cax.ez, depth: col.h, width: col.b },
      { axis: cax.ey, depth: col.b, width: col.h },
    ];
    const vertical = Math.hypot(cax.ex[0], cax.ex[1]) <= 1e-12;
    const beams = ids.filter(id => input.members.get(id)!.kind === 'beam').map(id => {
      const e = input.elements.get(id)!;
      const far = input.nodes.get(e.nodeI === nodeId ? e.nodeJ : e.nodeI)!;
      const dx = far.x - node.x, dy = far.y - node.y;
      const length = Math.hypot(dx, dy);
      const ux = dx / length, uy = dy / length;
      const face = vertical && length > 0 && Math.abs(Z(far) - Z(node)) <= 1e-12 * length
        ? directions.findIndex(({ axis }) => Math.abs(axis[0] * uy - axis[1] * ux) <= 1e-12) : -1;
      const sign = face < 0 ? 0 : Math.sign(ux * directions[face]!.axis[0] + uy * directions[face]!.axis[1]);
      return { id, face, sign, atStart: e.nodeI === nodeId, m: input.members.get(id)! };
    });
    const faces = new Set(beams.filter(b => b.face >= 0 && b.m.b >= 0.75 * directions[b.face]!.width)
      .map(b => b.face + ':' + b.sign));
    const confined = faces.size === 4;
    const colOff = memberOffsetAt(ce, nodeId, input.nodes, input.sections);
    for (const face of new Set(beams.map(b => b.face))) {
      const along = beams.filter(b => b.face === face);
      const { axis, depth, width } = directions[face] ?? { axis: [0, 0, 0] as const, depth: 0, width: 0 };
      const angle = (Math.atan2(axis[1], axis[0]) * 180 / Math.PI + 180) % 180;
      const dir = face < 0 ? '—' : Math.abs(axis[1]) <= 1e-12 ? 'X' : Math.abs(axis[0]) <= 1e-12 ? 'Y' : `${Number(angle.toFixed(6))}°`;
      const continuousBeam = along.some(b => b.sign === 1) && along.some(b => b.sign === -1);
      const offAxis = Math.max(0, ...along.map(b => {
        const offset = memberOffsetAt(input.elements.get(b.id)!, nodeId, input.nodes, input.sections);
        return Math.abs((offset.y - colOff.y) * axis[0] - (offset.x - colOff.x) * axis[1]);
      }));
      const beamEccentricity = offAxis > 1e-9 ? Math.max(0, width / 2 - offAxis) : undefined;
      let worst: { check: JointShearCheck; combo: string | null } | null = null;
      for (const [cid, res] of input.perCombo) {
        const forces = new Map(res.elementForces.map((f) => [f.elementId, f]));
        const cf = forces.get(below);
        if (!cf) continue;
        const colTopAtJ = ce.nodeJ === nodeId;
        const vy = colTopAtJ ? cf.vyEnd : cf.vyStart, vz = colTopAtJ ? cf.vzEnd : cf.vzStart;
        const Vcol = Math.abs(face === 0 ? vz : vy);
        const incident = along.map((b) => {
          const f = forces.get(b.id);
          const M = f ? (b.m.axis === 'My' ? (b.atStart ? f.myStart : f.myEnd) : (b.atStart ? f.mzStart : f.mzEnd)) : 0;
          return { elementId: b.id, endMoment: M, d: b.m.d, side: (M >= 0 ? 1 : -1) as 1 | -1 };
        });
        const check = checkJointShear({
          unsupportedOrientation: face < 0, fc: col.fc, columnDepth: depth, columnWidth: width, beamWidth: Math.max(...along.map((b) => b.m.b)),
          ...(beamEccentricity !== undefined ? { beamEccentricity } : {}),
          beams: incident, columnShear: Vcol,
          columnContinuity: above ? 'continuous' : 'other', beamContinuity: continuousBeam ? 'continuous' : 'other',
          confinement: confined ? 'confined' : 'unconfined',
        });
        const supported = (c: JointShearCheck) => c.status !== 'UNSUPPORTED';
        const better = !worst
          || (!supported(worst.check) && supported(check))
          || (supported(worst.check) && supported(check) && check.utilization > worst.check.utilization);
        if (better) {
          worst = { check, combo: input.comboNames?.get(cid) ?? String(cid) };
        }
      }
      if (worst) out.push({ nodeId, columnId: below, direction: dir, ...worst });
    }
  }
  return out.sort((a, b) => a.nodeId - b.nodeId || a.direction.localeCompare(b.direction));
}
