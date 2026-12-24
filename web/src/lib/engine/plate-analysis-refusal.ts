import { inconsistentPlateSprings } from '../model/physical/plate-springs';
import { t, tp } from '../i18n';
import { nonconformingWallSlab, plateAnalysisIssue, type PlateAnalysisModel } from '../model/physical/plate-analysis';

export function plateRemeshMessage(name: string, reason: string): string | null {
  if (reason === 'ambiguousSweep') return tp('plates.remeshAmbiguousSweep', { name });
  if (reason === 'beamCompatibility') return tp('plates.remeshBeamCompatibility', { name });
  if (reason === 'shellEdits') return tp('plates.meshFieldsKept', { names: name });
  return null;
}

export function plateAnalysisRefusal(model: PlateAnalysisModel): string | null {
  const issue = plateAnalysisIssue(model);
  if (!issue) return inconsistentPlateSprings(model) ? t('foundation.inconsistentPlateSprings') : null;
  if (issue.kind === 'wallSlab') return wallSlabMessage(issue.joint, model);
  if (issue.kind === 'ambiguousSweep') return issue.names.map(name => plateRemeshMessage(name, issue.kind)).join(' ');
  return tp(issue.kind === 'invalid' ? 'plates.analysisInvalid' : 'plates.analysisNeedsMesh', { names: issue.names.join(', ') });
}

/** The stair or ramp whose plate a joint names by its key («q12»): its flights are not meshed again to meet a slab. */
function stairOf(model: PlateAnalysisModel, key: string): string | null {
  const id = Number(key.slice(1));
  if (key[0] !== 'q' || !Number.isInteger(id)) return null;
  for (const g of model.groups?.values() ?? []) if ((g.data as { circulation?: unknown } | undefined)?.circulation && g.members?.quads?.includes(id)) return g.name ?? null;
  return null;
}

function wallSlabMessage(joint: NonNullable<ReturnType<typeof nonconformingWallSlab>>, model: PlateAnalysisModel): string {
  const stair = stairOf(model, joint.wall);
  if (stair) return tp('plates.analysisStairOnSlab', { stair, slab: joint.slab });
  if ('node' in joint) return tp('plates.analysisWallSlab', joint);
  const { wall, slab, contact } = joint;
  return tp('plates.analysisWallSlabFace', { wall, slab, nodes: contact.join(', ') });
}

export function wallSlabRefusal(model: PlateAnalysisModel): string | null {
  const joint = nonconformingWallSlab(model);
  return joint && wallSlabMessage(joint, model);
}

export class PlateAnalysisError extends Error {}
