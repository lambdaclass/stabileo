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

const MM = 1e-3;

/** How far beyond a combination's forces the joint's limit is looked for. */
export const LIMIT_UP_TO = 2.5;

export type JointBuild =
  | { input: FeJointInput; geometry: FeJointGeometry; /** Members no connection holds and that carry nothing. */ left: number[] }
  | { blockedKey: string; message?: string; member?: number; /** The operation that could not be laid. */ operation?: number };

export function buildJoint(study: JointStudy): JointBuild {
  if (study.members.length === 0) return { blockedKey: 'jointStudy.blocked.noMembers' };
  if (study.cases.length === 0) return { blockedKey: 'jointStudy.blocked.noCases' };
  const bad = study.cases.find((c) => Object.values(c.forces).some((f) => f.some((v) => !Number.isFinite(v))));
  if (bad) return { blockedKey: 'jointStudy.blocked.badForces' };
  const layout = jointFeLayout({
    origin: study.origin, members: study.members, connections: study.connections, ...(study.operations?.length ? { operations: study.operations } : {}), plate: study.plate, weldFexx: study.weldFexx, ...(study.directionalWelds ? { weldDirectional: true } : {}), ...(study.strainLength ? { strainLength: study.strainLength * MM } : {}), ...(study.analyses?.geometric ? { geometric: true, ...(study.analyses.corotational ? { corotational: true } : {}), ...(study.analyses.imperfection ? { imperfection: { ...study.analyses.imperfection, amplitude: study.analyses.imperfection.amplitude === null ? null : study.analyses.imperfection.amplitude * MM } } : {}) } : {}),
    cases: study.cases.map((c) => ({ id: c.id, forces: new Map(Object.entries(c.forces).map(([id, forces]) => [Number(id), forces])) })),
    meshFactor: JOINT_QUALITIES[study.quality], ...(study.findLimit ? { limitUpTo: LIMIT_UP_TO } : {}),
  });
  if (!('input' in layout)) return { blockedKey: layout.unsupportedKey, ...(layout.member !== undefined ? { member: layout.member } : {}), ...(layout.operation !== undefined ? { operation: layout.operation } : {}) };
  let geometry: FeJointGeometry;
  try { geometry = previewJointFe(layout.input); }
  catch (e) { return { blockedKey: 'jointFe.failed', message: e instanceof Error ? e.message : String(e) }; }
  const problem = assemblyProblem(layout.input, geometry);
  return problem ? { blockedKey: problem } : { input: layout.input, geometry, left: layout.left };
}
