/** What `postprocess::moment_curvature` takes and gives: m, MPa, kN, 1/m; compression positive. */
export type SectionOutline = { shape: 'circle'; diameter: number } | { shape: 'polygon'; points: Array<[number, number]> };

export type ConcreteLaw = { type: 'concrete_mander'; fco: number; fcc: number; eps_co: number; eps_cu?: number; eps_sp?: number; ft: number };

export type BarLaw =
  | { law: 'bilinear'; e: number; fy: number; hardening?: number; epsSu: number }
  | { law: 'hardening'; e: number; fy: number; fu: number; epsSh: number; epsSu: number };

export interface MomentCurvatureInput {
  outline: SectionOutline;
  core?: SectionOutline;
  bars: Array<{ x: number; y: number; area: number }>;
  concrete: ConcreteLaw;
  coreConcrete?: ConcreteLaw;
  steel: BarLaw;
  axial: number;
  /** Where the most compressed edge lies, rad from x. */
  direction: number;
  strengthLoss?: number;
}

export interface CurvaturePoint {
  curvature: number; moment: number;
  /** The moment about the other axis, where the plane of bending is not one of the section's own. */
  transverse: number;
  edgeStrain: number; coreStrain: number;
  /** Of the bar farthest from the compressed edge, negative in tension. */
  barStrain: number;
  /** From the most compressed edge, m. */
  neutralAxis: number | null;
}

export type UltimateCause = 'barFracture' | 'coreCrushing' | 'concreteCrushing' | 'strengthLoss' | 'axialLost';

export interface MomentCurvature {
  status: 'complete' | 'axialTooLarge' | 'unfinished';
  points: CurvaturePoint[];
  cracking: CurvaturePoint | null;
  firstYield: CurvaturePoint | null;
  spalling: CurvaturePoint | null;
  nominal: CurvaturePoint | null;
  peak: CurvaturePoint | null;
  ultimate: { point: CurvaturePoint; cause: UltimateCause } | null;
  bilinear: { yieldCurvature: number; moment: number; ultimateCurvature: number; ductility: number; stiffness: number } | null;
  /** kN·m², of the uncracked concrete alone. */
  grossStiffness: number;
}
