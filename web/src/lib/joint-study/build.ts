/**
 * A joint study built into the engine's model: its members and connections laid out
 * (`connection/fe/layout.ts`), assembled by the engine, and checked to be the joint that was
 * stated. What cannot be built is answered with the key of why and the member it is about.
 */
import { jointFeLayout } from '../connection/fe/layout';
import { previewJointFe } from '../connection/fe/kernel';
import { assemblyProblem } from '../connection/fe/assembly-check';
import type { FeJointGeometry, FeJointInput } from '../connection/fe/types';
import { JOINT_QUALITIES, type JointStudy } from './study';
import type { Operation } from './operations';

const MM = 1e-3;

/** How far beyond a combination's forces the joint's limit is looked for. */
export const LIMIT_UP_TO = 2.5;

export type JointBuild =
  | { input: FeJointInput; geometry: FeJointGeometry; /** Members no connection holds and that carry nothing. */ left: number[] }
  | {
    blockedKey: string; message?: string; member?: number;
    /** The operation that could not be laid, and the joint laid without the operations refused, to be seen and placed on. */
    operation?: number; geometry?: FeJointGeometry;
  };

export function buildJoint(study: JointStudy): JointBuild {
  if (study.members.length === 0) return { blockedKey: 'jointStudy.blocked.noMembers' };
  if (study.cases.length === 0) return { blockedKey: 'jointStudy.blocked.noCases' };
  const bad = study.cases.find((c) => Object.values(c.forces).some((f) => f.some((v) => !Number.isFinite(v))));
  if (bad) return { blockedKey: 'jointStudy.blocked.badForces' };
  const lay = (operations: readonly Operation[] | undefined) => jointFeLayout({
    origin: study.origin, members: study.members, connections: study.connections, ...(operations?.length ? { operations: [...operations] } : {}), plate: study.plate, weldFexx: study.weldFexx, ...(study.directionalWelds ? { weldDirectional: true } : {}), ...(study.strainLength ? { strainLength: study.strainLength * MM } : {}), ...(study.weldStress ? { weldStress: study.weldStress } : {}), ...(study.friction ? { friction: study.friction } : {}), ...(study.analyses?.geometric ? { geometric: true, ...(study.analyses.corotational ? { corotational: true } : {}), ...(study.analyses.imperfection ? { imperfection: { ...study.analyses.imperfection, amplitude: study.analyses.imperfection.amplitude === null ? null : study.analyses.imperfection.amplitude * MM } } : {}) } : {}),
    cases: study.cases.map((c) => ({ id: c.id, forces: new Map(Object.entries(c.forces).map(([id, forces]) => [Number(id), forces])) })),
    meshFactor: JOINT_QUALITIES[study.quality], ...(study.findLimit ? { limitUpTo: LIMIT_UP_TO } : {}),
  });
  const layout = lay(study.operations);
  if (!('input' in layout)) {
    const blocked = { blockedKey: layout.unsupportedKey, ...(layout.member !== undefined ? { member: layout.member } : {}), ...(layout.operation !== undefined ? { operation: layout.operation } : {}) };
    return layout.operation === undefined ? blocked : { ...blocked, ...withoutRefused(study.operations ?? [], layout.operation, lay) };
  }
  let geometry: FeJointGeometry;
  try { geometry = previewJointFe(layout.input); }
  catch (e) { return { blockedKey: 'jointFe.failed', message: e instanceof Error ? e.message : String(e) }; }
  const problem = assemblyProblem(layout.input, geometry);
  return problem ? { blockedKey: problem } : { input: layout.input, geometry, left: layout.left };
}

/** The joint's geometry laid without the operation refused, nor any other refused after it is taken away; nothing when it still cannot be laid. */
function withoutRefused(operations: readonly Operation[], refused: number, lay: (operations: readonly Operation[]) => ReturnType<typeof jointFeLayout>): { geometry?: FeJointGeometry } {
  let rest = operations.filter((o) => o.id !== refused);
  for (let tries = 0; tries <= operations.length; tries++) {
    const again = lay(rest);
    if ('input' in again) {
      try { return { geometry: previewJointFe(again.input) }; } catch { return {}; }
    }
    if (again.operation === undefined) return {};
    const next = again.operation;
    rest = rest.filter((o) => o.id !== next);
  }
  return {};
}
