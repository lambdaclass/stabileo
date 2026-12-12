import type { AnalysisResults3D } from '../../types-3d';

export interface SpanEnds { i: number; iAtJ: boolean; j: number; jAtI: boolean }

export type GravityType = 'D' | 'L' | 'S';
export type GravityFactors = Readonly<Record<GravityType, number>>;

export const GRAVITY_TYPES: readonly GravityType[] = ['D', 'L', 'S'];

const SNOW_FLOOR = 0.2;

interface CaseLike { id: number; type: string }
interface CombinationLike { factors: ReadonlyArray<{ caseId: number; factor: number }> }

/** INPRES-CIRSOC 103 Parte II §1.3.1 gravity part 1,20 D + f1 L + f2 S, f1 at its upper bound 1,00, f2 the largest of 0,20 and the project's seismic combinations' snow factor. */
export function seismicGravityFactors(cases: readonly CaseLike[], combinations: readonly CombinationLike[]): GravityFactors {
  const typeOf = new Map(cases.map((c) => [c.id, c.type]));
  let snow = SNOW_FLOOR;
  for (const c of combinations) {
    if (!c.factors.some((f) => typeOf.get(f.caseId) === 'E')) continue;
    for (const f of c.factors) if (typeOf.get(f.caseId) === 'S') snow = Math.max(snow, Math.abs(f.factor));
  }
  return { D: 1.2, L: 1.0, S: snow };
}

const factorOf = (factors: GravityFactors, type: string | undefined): number => (type === 'D' || type === 'L' || type === 'S' ? factors[type] : 0);

/** The factored gravity shear at a span's two ends, signed, from the solved load cases. */
export function gravityEndShears(perCase: ReadonlyMap<number, AnalysisResults3D>, typeOf: (caseId: number) => string | undefined, ends: SpanEnds, shear: 'Vy' | 'Vz', factors: GravityFactors): [number, number] {
  const vg: [number, number] = [0, 0];
  for (const [cid, res] of perCase) {
    const k = factorOf(factors, typeOf(cid));
    const fi = k ? res.elementForces?.find((x) => x.elementId === ends.i) : undefined;
    const fj = k ? res.elementForces?.find((x) => x.elementId === ends.j) : undefined;
    if (!fi || !fj) continue;
    const at = (f: typeof fi, end: boolean) => (shear === 'Vy' ? (end ? f.vyEnd : f.vyStart) : (end ? f.vzEnd : f.vzStart));
    vg[0] += k * at(fi, ends.iAtJ); vg[1] += k * at(fj, !ends.jAtI);
  }
  return vg;
}
