import { isPlaneSupportType } from '../model/support-types';
import type { Support } from '../store/model.svelte';

export class SupportMappingError extends Error {}

export const AMBIGUOUS_ROLLER_Z = 'rollerZ is ambiguous in 3D. Set explicit 3D restraints before solving.';

type Restraints3D = { rx: boolean; ry: boolean; rz: boolean; rrx: boolean; rry: boolean; rrz: boolean };

function explicitDofs(r: NonNullable<Support['dofRestraints']>): Restraints3D {
  return { rx: r.tx, ry: r.ty, rz: r.tz, rrx: r.rx, rry: r.ry, rrz: r.rz };
}

export function supportDofs3D(s: Support, project2DToXZ = false): Restraints3D {
  const named = namedDofs3D(s, project2DToXZ);
  if (s.dofRestraints) return explicitDofs(s.dofRestraints);
  if (named) return named;
  const reason = s.type === 'custom3d'
    ? 'custom support without restraints; set them explicitly.'
    : AMBIGUOUS_ROLLER_Z;
  throw new SupportMappingError(`Support ${s.id} (node ${s.nodeId}): ${reason}`);
}

/**
 * A support's rotation springs about the axes of the space solve. A plane support keeps the one of its
 * plane in `kz`, which a flat model stood up in X–Z turns about Y.
 */
export function turnSprings3D(s: Support, project2DToXZ = false): { krx?: number; kry?: number; krz?: number } {
  const plane = !s.dofRestraints && isPlaneSupportType(s.type);
  return plane && project2DToXZ ? { krx: undefined, kry: s.kry ?? s.kz, krz: s.krz } : { krx: s.krx, kry: s.kry, krz: plane ? (s.krz ?? s.kz) : s.krz };
}

function namedDofs3D(s: Support, project2DToXZ: boolean): Restraints3D | undefined {
  if (project2DToXZ) {
    switch (s.type) {
      case 'fixed':
        return { rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true };
      case 'pinned':
        return { rx: true, ry: true, rz: true, rrx: true, rry: false, rrz: true };
      case 'rollerX':
        return { rx: false, ry: true, rz: true, rrx: true, rry: false, rrz: true };
      case 'rollerY':
      case 'rollerZ':
        return { rx: true, ry: true, rz: false, rrx: true, rry: false, rrz: true };
      case 'spring':
        return { rx: false, ry: true, rz: false, rrx: true, rry: false, rrz: true };
    }
  }

  switch (s.type) {
    case 'fixed':
    case 'fixed3d':
      return { rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: true };
    case 'pinned':
      return { rx: true, ry: true, rz: true, rrx: true, rry: true, rrz: false };
    case 'guidedZ':
      return { rx: true, ry: true, rz: false, rrx: true, rry: true, rrz: true };
    case 'guidedX':
      return { rx: false, ry: true, rz: true, rrx: true, rry: true, rrz: true };
    case 'pinned3d':
      return { rx: true, ry: true, rz: true, rrx: false, rry: false, rrz: false };
    case 'rollerX':
      return { rx: false, ry: true, rz: true, rrx: true, rry: true, rrz: false };
    case 'rollerY':
      return { rx: true, ry: false, rz: true, rrx: true, rry: true, rrz: false };
    case 'rollerZ':
    case 'custom3d':
      return undefined;
    case 'rollerXZ':
      return { rx: false, ry: true, rz: false, rrx: false, rry: false, rrz: false };
    case 'rollerXY':
      return { rx: false, ry: false, rz: true, rrx: false, rry: false, rrz: false };
    case 'rollerYZ':
      return { rx: true, ry: false, rz: false, rrx: false, rry: false, rrz: false };
    case 'spring':
    case 'spring3d':
      return { rx: false, ry: false, rz: false, rrx: false, rry: false, rrz: false };
    default: {
      const type: never = s.type;
      throw new SupportMappingError(`Support ${s.id} (node ${s.nodeId}): unknown support type ${String(type)}. Select a supported type and explicit 3D restraints before solving.`);
    }
  }
}
