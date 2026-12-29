import type { Serviceable } from './deflection';
import type { RowStatus } from './types';
import { LINTEL_MESH_CHECK, WALL_MESH_CHECK } from './wall-mesh-notice';

export const DEFLECTION_ROOF_SERVICE = 'rcSheets.v.deflectionRoofService';
export const DEFLECTION_ROOF_SERVICE_TS500 = 'rcSheets.ts500.u.deflectionRoofService';

export const roofServiceLabel = (noServiceLabel: string): string =>
  noServiceLabel === 'rcSheets.ts500.u.deflectionNoService' ? DEFLECTION_ROOF_SERVICE_TS500 : DEFLECTION_ROOF_SERVICE;

const CRACK_NO_SERVICE = 'rcSheets.ec2.v.crackNoService';

const NEEDS: Readonly<Record<string, string>> = {
  'rcSheets.v.deflectionNoService': 'rcSheets.status.needsCases',
  'rcSheets.ts500.u.deflectionNoService': 'rcSheets.status.needsCases',
  [DEFLECTION_ROOF_SERVICE]: 'rcSheets.status.needsRoofService',
  [DEFLECTION_ROOF_SERVICE_TS500]: 'rcSheets.status.needsRoofService',
  [WALL_MESH_CHECK]: 'rcSheets.status.needsMesh',
  [CRACK_NO_SERVICE]: 'rcSheets.status.needsCases',
  [LINTEL_MESH_CHECK]: 'rcSheets.status.needsMesh',
};

interface Checked {
  status: RowStatus;
  verifications: readonly { label: string; ok: boolean }[];
  demand?: object;
}

const roofUnread = (demand: Serviceable | undefined): boolean => !!demand?.service?.unsolved && !!demand.service.names.roof;

export function missingInput(row: Checked): string | null {
  if (row.status !== 'fail') return null;
  const failing = row.verifications.filter((v) => !v.ok);
  if (!failing.length || !failing.every((v) => NEEDS[v.label])) return null;
  const label = failing[0]!.label;
  return label === CRACK_NO_SERVICE && roofUnread(row.demand) ? 'rcSheets.status.needsRoofService' : NEEDS[label]!;
}
