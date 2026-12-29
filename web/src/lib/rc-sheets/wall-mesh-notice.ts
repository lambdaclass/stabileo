import type { CheckLine } from './types';

export const WALL_MESH_CHECK = 'rcSheets.v.wallMesh';
export const LINTEL_MESH_CHECK = 'rcSheets.v.lintelMesh';

export const unmeshableWalls = (walls: readonly { verifications: readonly CheckLine[] }[], platesUnified: boolean): number =>
  platesUnified ? 0 : walls.filter((w) => w.verifications.some((v) => v.label === WALL_MESH_CHECK && !v.ok)).length;
