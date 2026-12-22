/** The engine's ground model and its results, as `analyze_soil` reads and writes them. Metres and kN. */

export type Point = [number, number];

export type SoilLaw =
  | { model: 'elastic'; e: number; nu: number }
  | { model: 'mohrCoulomb'; e: number; nu: number; cohesion: number; frictionAngle: number; dilationAngle?: number; tensileStrength?: number | null }
  | { model: 'druckerPrager'; e: number; nu: number; cohesion: number; frictionAngle: number; dilationAngle?: number; cone?: 'compression' | 'extension' | 'planeStrain' };

export interface SoilMaterialInput {
  id: string;
  law: SoilLaw;
  unitWeight: number;
  saturatedUnitWeight?: number | null;
  k0?: number | null;
  drainage?: 'drained' | 'undrained' | 'nonPorous';
  undrainedPoisson?: number;
}

export interface SoilRegionInput { id: string; outline: Point[]; material: string }
export interface SoilPlateInput { id: string; path: Point[]; axialStiffness: number; bendingStiffness: number; weight?: number; poisson?: number }
export interface SoilAnchorInput {
  id: string;
  from: Point;
  end: { point: Point } | { fixed: { direction: Point; length: number } };
  axialStiffness: number;
  spacing?: number;
  tensionLimit?: number | null;
  compressionLimit?: number | null;
}
export type SoilLoadInput =
  | { kind: 'line'; id: string; from: Point; to: Point; start: Point; end?: Point | null }
  | { kind: 'point'; id: string; at: Point; force: Point; moment?: number }
  | { kind: 'displacement'; id: string; from: Point; to: Point; x?: number | null; y?: number | null };
export interface SoilWaterInput { id: string; level: Point[] }
export type SoilStageKind = 'k0' | 'gravity' | 'plastic' | 'safety';
export interface SoilStageInput {
  id: string;
  kind: SoilStageKind;
  from?: string | null;
  regions?: string[];
  plates?: string[];
  anchors?: Array<{ id: string; prestress?: number | null }>;
  loads?: Array<{ id: string; factor?: number }>;
  water?: string | null;
  regionWater?: Array<{ region: string; water?: string | null }>;
  resetDisplacements?: boolean;
  pore?: 'materials' | 'drained' | 'consolidated';
}

export interface SoilInput {
  kind?: 'planeStrain' | 'axisymmetric';
  materials: SoilMaterialInput[];
  regions: SoilRegionInput[];
  plates?: SoilPlateInput[];
  anchors?: SoilAnchorInput[];
  loads?: SoilLoadInput[];
  water?: SoilWaterInput[];
  watch?: Array<{ id: string; at: Point }>;
  stages: SoilStageInput[];
  mesh?: { size?: number | null; factor?: number; order?: 1 | 2 | 4; finer?: Array<{ at: Point; size: number }>; refineEnds?: boolean };
  options?: { waterWeight?: number; control?: Record<string, unknown>; safety?: { tolerance?: number; upper?: number; maxIterations?: number } };
}

export interface SoilSectionForces { axial: number; shear: number; moment: number }

export interface SoilMesh {
  order: number;
  size: number;
  nodes: Point[];
  triangles: Array<[number, number, number]>;
  regions: number[];
  plates: Array<{ id: string; beams: Array<[number, number]> }>;
  anchors: Array<{ id: string; from: Point; to: Point; fixed: boolean }>;
  fixed: Array<[number, number]>;
}

export interface SoilFields {
  sxx: number[];
  syy: number[];
  szz: number[];
  sxy: number[];
  pore: number[];
  excess: number[];
  mobilized: number[];
  plasticStrain: number[];
}

export interface SoilStageResult {
  id: string;
  kind: SoilStageKind;
  ran: boolean;
  completed: boolean;
  exhausted?: boolean;
  reached: number;
  message: string | null;
  steps: number;
  iterations: number;
  unbalance: number;
  safety: { factor: number; bounded: boolean; curve: Point[] } | null;
  active: boolean[];
  displacements: Point[];
  fields: SoilFields;
  plasticPoints: Array<{ at: Point; mode: 'yielding' | 'tensionCutOff' | 'apex' | 'elastic' }>;
  plates: Array<{ id: string; beams: Array<{ start: SoilSectionForces; end: SoilSectionForces }> }>;
  anchors: Array<{ id: string; active: boolean; force: number; yielding: boolean }>;
  reactions: Array<{ load: string; force: Point }>;
  watch: Array<{ id: string; at: Point; displacement: Point; path: Array<[number, number, number]> }>;
}

export interface SoilResult { mesh: SoilMesh; stages: SoilStageResult[] }
