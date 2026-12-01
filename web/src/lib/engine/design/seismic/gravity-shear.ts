import type { AnalysisResults3D } from '../../types-3d';

export interface SpanEnds { i: number; iAtJ: boolean; j: number; jAtI: boolean }

export const gravityFactor = (type: string | undefined): number => (type === 'D' ? 1.2 : type === 'L' ? 1.0 : 0);

/** The gravity shear 1,2D + L at a span's two ends, signed, from the solved load cases. */
export function gravityEndShears(perCase: ReadonlyMap<number, AnalysisResults3D>, typeOf: (caseId: number) => string | undefined, ends: SpanEnds, shear: 'Vy' | 'Vz'): [number, number] {
  const vg: [number, number] = [0, 0];
  for (const [cid, res] of perCase) {
    const k = gravityFactor(typeOf(cid));
    const fi = k ? res.elementForces?.find((x) => x.elementId === ends.i) : undefined;
    const fj = k ? res.elementForces?.find((x) => x.elementId === ends.j) : undefined;
    if (!fi || !fj) continue;
    const at = (f: typeof fi, end: boolean) => (shear === 'Vy' ? (end ? f.vyEnd : f.vyStart) : (end ? f.vzEnd : f.vzStart));
    vg[0] += k * at(fi, ends.iAtJ); vg[1] += k * at(fj, !ends.jAtI);
  }
  return vg;
}
