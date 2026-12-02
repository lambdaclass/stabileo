import type { RowStatus } from './types';
import { WALL_MESH_CHECK } from './wall-mesh-notice';

export const DEFLECTION_ROOF_SERVICE = 'rcSheets.v.deflectionRoofService';

const NEEDS: Readonly<Record<string, string>> = {
  'rcSheets.v.deflectionNoService': 'rcSheets.status.needsCases',
  'rcSheets.ts500.u.deflectionNoService': 'rcSheets.status.needsCases',
  [DEFLECTION_ROOF_SERVICE]: 'rcSheets.status.needsRoofService',
  [WALL_MESH_CHECK]: 'rcSheets.status.needsMesh',
};

/** The input a failing row lacks, as a status key, when every check it fails is a refusal for missing input that more steel cannot settle; null otherwise. */
export function missingInput(row: { status: RowStatus; verifications: readonly { label: string; ok: boolean }[] }): string | null {
  if (row.status !== 'fail') return null;
  const failing = row.verifications.filter((v) => !v.ok);
  return failing.length && failing.every((v) => NEEDS[v.label]) ? NEEDS[failing[0]!.label]! : null;
}
