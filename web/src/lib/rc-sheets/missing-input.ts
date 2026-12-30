import type { RowStatus } from './types';
import { LINTEL_MESH_CHECK, WALL_MESH_CHECK } from './wall-mesh-notice';

export const DEFLECTION_ROOF_SERVICE = 'rcSheets.v.deflectionRoofService';

const NEEDS: Readonly<Record<string, string>> = {
  'rcSheets.v.deflectionNoService': 'rcSheets.status.needsCases',
  [DEFLECTION_ROOF_SERVICE]: 'rcSheets.status.needsRoofService',
  [WALL_MESH_CHECK]: 'rcSheets.status.needsMesh',
  [LINTEL_MESH_CHECK]: 'rcSheets.status.needsMesh',
};

export function missingInput(row: { status: RowStatus; verifications: readonly { label: string; ok: boolean }[] }): string | null {
  if (row.status !== 'fail') return null;
  const failing = row.verifications.filter((v) => !v.ok);
  return failing.length && failing.every((v) => NEEDS[v.label]) ? NEEDS[failing[0]!.label]! : null;
}
