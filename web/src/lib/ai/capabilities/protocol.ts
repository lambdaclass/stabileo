/** The two shapes a model is told to the assistant in, plane and space; what both sides of the tools read, apart from the tools themselves. */
export type AnalysisMode = '2d' | '3d';

const SUPPORT_TYPES: Record<AnalysisMode, string[]> = {
  '2d': ['fixed', 'pinned', 'rollerX', 'rollerZ'],
  '3d': ['fixed3d', 'pinned3d', 'rollerXZ', 'rollerXY', 'rollerYZ'],
};

export const isSpaceProtocol = (mode: unknown): boolean => mode === '3d';
/** The drawing plane a plane model is told in: x horizontal, y vertical. A new one says so, or the app has to ask before solving it. */
export const PLANE_PROTOCOL = 'xy';
export const supportTypesFor = (space: boolean): readonly string[] => SUPPORT_TYPES[space ? '3d' : '2d'];
