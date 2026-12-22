/**
 * The engine's finite element analysis of a joint (`engine/src/fem/connection/joint.rs`): what
 * goes in and what comes back. Lengths in metres, forces in kN, stresses in kN/m².
 */
export type Vec3 = [number, number, number];
export type Axes = [Vec3, Vec3, Vec3];

/**
 * How a section is made, where that is known: rolled hot, with the root fillets its rolling
 * leaves (`r`, m, as tabulated, or by the rule of its standard), or cold-formed, its corners bent
 * to an inside radius (`bend`, m) that tables seldom give and the walls' design neglects.
 */
export interface FeSectionMake {
  make?: 'rolled' | 'coldFormed';
  r?: number;
  bend?: number;
}

export type FeSection = FeSectionMake & (
  | { shape: 'i'; h: number; b: number; tf: number; tw: number }
  | { shape: 'channel'; h: number; b: number; tf: number; tw: number }
  | { shape: 'angle'; h: number; b: number; t: number }
  | { shape: 'tee'; h: number; b: number; tf: number; tw: number }
  | { shape: 'box'; h: number; b: number; t: number }
  | { shape: 'flat'; b: number; t: number }
  /** Circular hollow section; `h` and `b` both its outside diameter `d`, for what sizes a section by its box. */
  | { shape: 'pipe'; d: number; t: number; h: number; b: number });

export interface FeSteel { id: string; e: number; nu: number; yieldStress: number; ultimate: number }

export interface FeMemberInput {
  id: string;
  section: FeSection;
  steel: string;
  node: Vec3;
  /** The member's axes in the frame analysis: along it from start to end, then y and z. */
  axes: Axes;
  /** Which end of the member is at the node. */
  end: 'start' | 'end';
  offset: number;
  length: number;
  cut?: [Vec3, Vec3] | null;
  meshSize?: number | null;
  /** The far end of the stub keeps its direction: a member that brings no moment to the joint. */
  rotationsHeld?: boolean;
  /** Members this one is cut to fit against: its walls stop on the surface through their mid-lines (a beam on a tube, a brace on the saddle of a chord). */
  fit?: string[];
  /** Corners of the section taken out at the end that reaches the connection, m. */
  copes?: FeCope[];
  /** The radius of the root fillets of a rolled section, m: their material goes into the walls they join. */
  rootRadius?: number;
}

export interface FeCope {
  side: 'top' | 'bottom';
  length: number;
  depth: number;
}

export interface FePlateInput {
  id: string;
  origin: Vec3;
  u: Vec3;
  v: Vec3;
  outline: [number, number][];
  openings?: [number, number][][];
  thickness: number;
  steel: string;
  meshSize?: number | null;
}

export interface FeBoltInput {
  id: string;
  position: Vec3;
  direction: Vec3;
  diameter: number;
  holeDiameter: number;
  tensileArea: number;
  headDiameter: number;
  yieldStress: number;
  preload?: number;
  tensionCapacity: number;
  shearCapacity: number;
  interaction?: 'linear' | 'combined';
  bearingFactor: number;
  anchored?: number | null;
  /** A slip-critical bolt: the design slip resistance per plane φ·μ·Du·hf·Tb and Du·Tb, kN. */
  slip?: { resistance: number; planes?: number; duTb: number } | null;
  /** A plate also takes no more than this times lc·t·Fu from the bolt, lc the clear distance ahead of the hole the way it pushes (J.3.10: φ·1,2); none leaves tearing out unchecked. */
  tearOutFactor?: number;
}

/** A block of plain concrete under the base plate, meshed in solids: sizes in m along the plate, across it and down, strengths in kPa. */
export interface FeBlockInput {
  length: number;
  width: number;
  depth: number;
  offset?: [number, number];
  e: number;
  nu: number;
  compressiveStrength: number;
  tensileStrength: number;
  frictionAngle?: number;
  dilationAngle?: number;
  meshSize?: number | null;
}

/** The block as analysed: its outer faces and its section through the plate's centre, with values at their corners (kPa, strains as ratios). */
export interface FeBlockResult {
  nodes: Vec3[];
  quads: [number, number, number, number][];
  section: [number, number, number, number][];
  displacement: Vec3[];
  minStress: number[];
  maxStress: number[];
  minStrain: number[];
  cracked: number[];
  maxCompression: number;
  maxCrushingStrain: number;
  crackedVolume: number;
  utilization: number;
}

/** Where the block lies: the centre of its top face, its axes (along the plate, across, up) and its sizes along them. */
export interface FeBlockGeometry { origin: Vec3; axes: [Vec3, Vec3, Vec3]; size: Vec3 }

export type FeWeldCriterion = 'directional' | 'aisc' | { elliptical: { transverse: number } };

/** The concrete round the anchors of a base plate, for the checks of ACI 318 chapter 17: sizes in m along the plate and across, strength in kPa (f′c, not reduced). */
export interface FePedestalInput { length: number; width: number; depth: number; offset?: [number, number]; compressiveStrength: number; cracked?: boolean; lambda?: number; supplementaryReinforcement?: boolean; friction?: number | null; postInstalled?: boolean; interaction?: 'exponential' | 'linear' }

export interface FeJointInput {
  steels: FeSteel[];
  members: FeMemberInput[];
  plates?: FePlateInput[];
  bolts?: FeBoltInput[];
  welds: { throat: number; strength: number; criterion?: FeWeldCriterion };
  weldOverrides?: { part: string; to: string; kind?: 'fillet' | 'butt' | 'none'; throat?: number | null; sides?: 'one' | 'both' | null }[];
  foundation?: { plate: string; normal: Vec3; modulus: number; block?: FeBlockInput | null; pedestal?: FePedestalInput | null; friction?: number | null } | null;
  bearing?: string | null;
  cases: { id: string; forces: { member: string; forces: [number, number, number, number, number, number] }[] }[];
  plateFactor?: number;
  /** Look for the multiple of each combination's forces at which the joint reaches a limit, up to this many times them. */
  limitUpTo?: number | null;
  options?: {
    layers?: number; bearingRing?: number; strainLimit?: number; meshFactor?: number;
    /** The length plastic strain is averaged over before it is checked, m; each plate's thickness without it. */
    strainLength?: number;
    /** The plates follow their deflection out of their plane: they buckle in compression (GMNA). */
    geometric?: boolean;
    /** The plates start out of true in the shape of a mode of buckling (GMNIA); the amplitude in m, EN 1993-1-5 C.5 without it. */
    imperfection?: { mode?: number; amplitude?: number | null; reversed?: boolean } | null;
    /** With `geometric`, each plate element is followed in its own frame (corotational). */
    corotational?: boolean;
    /** The stress a weld is checked by: averaged over segments of its seam (the engine's default) or at a point. */
    weldStress?: 'segment' | 'peak';
    /** The coefficient of friction between plates pressed on each other; they slide freely without it. */
    friction?: number;
    /** The incremental solver's control; every field the engine's own default for joints when given. */
    control?: { firstStep: number; maxStep: number; minStep: number; maxIterations: number; tolerance: number; elasticWhenSingular?: boolean };
  };
}

export interface FePlateGeometry {
  id: string; part: string; origin: Vec3; u: Vec3; v: Vec3; outline: [number, number][]; openings: [number, number][][]; thickness: number;
  /** For a wall of a member, how far it is drawn past its first and last edge across, to close the outside of a square corner. */
  reach?: [number, number];
}
export interface FeBoltGeometry { id: string; head: Vec3; end: Vec3; diameter: number; headDiameter: number; plates: string[]; anchored: boolean }
export interface FeWeldGeometry { id: string; plate: string; to: string; throat: number; sides: 'one' | 'both'; from: Vec3; until: Vec3 }
/** A seam welded in full penetration between two parts: the edge of `plate` where it meets `to`. */
export interface FeButtGeometry { id: string; plate: string; to: string; from: Vec3; until: Vec3 }
export interface FeEndGeometry { member: string; point: Vec3; axes: Axes; supported: boolean }
/** A root fillet along a member: its corner line, the faces of the two walls away from it, and its radius. */
export interface FeFilletGeometry {
  member: string;
  from: Vec3;
  until: Vec3;
  faces: [Vec3, Vec3];
  radius: number;
}

export interface FeJointGeometry {
  plates: FePlateGeometry[];
  bolts: FeBoltGeometry[];
  welds: FeWeldGeometry[];
  /** The seams welded in full penetration between two parts. */
  butts?: FeButtGeometry[];
  ends: FeEndGeometry[];
  /** The plates made one piece where they meet: the walls of a member, two lengths of one member, the seams welded in full. */
  joined?: [string, string][];
  block?: FeBlockGeometry | null;
  /** The root fillets of the rolled members, where both walls they join are laid. */
  fillets?: FeFilletGeometry[];
}

export type FeStop = 'completed' | 'collapse' | 'stepTooSmall' | 'stepLimit' | 'halted';

export interface FePlateResult {
  id: string;
  nodes: Vec3[];
  quads: [number, number, number, number][];
  bearingZone: boolean[];
  displacement: Vec3[];
  stress: number[];
  /** The principal stress of larger magnitude on each face, tension positive: behind the plate's normal (u × v), then in front of it. */
  principalStress?: [number, number][];
  plasticStrain: number[];
  contactPressure: number[];
  maxStress: number;
  /** The largest plastic strain at a point: at a weld toe or a corner it grows as the mesh is refined. */
  maxPlasticStrain: number;
  /** The plastic strain averaged over `strainLength` round each element, at each node, its largest (the one checked) and the length, m. */
  regularizedStrain?: number[];
  maxRegularizedStrain?: number;
  strainLength?: number;
  utilization: number;
}

/** A weld's stresses averaged over one segment of its seam, on one side. */
export interface FeWeldSegment { position: Vec3; length: number; stress: Vec3; equivalentStress: number; utilization: number }

export interface FeWeldResult {
  id: string;
  length: number;
  /** The utilization it is checked by: over a segment of the seam, or at a point where the peak was asked for. */
  utilization: number;
  /** The largest at a point of the seam, and over a segment `segment` long (m). */
  peakUtilization?: number;
  segmentUtilization?: number;
  segment?: number;
  /** The mean utilization along the seam: how much of the weld's strength as a whole is in use. */
  capacityUtilization?: number;
  /** The most loaded segment of each side. */
  critical?: FeWeldSegment[];
  maxPlasticStrain: number;
  /** The plastic strain averaged along the seam over `strainLength`, the one checked, and the length, m. */
  maxRegularizedStrain?: number;
  strainLength?: number;
  force: Vec3;
  points: { position: Vec3; length: number; force: Vec3; stress: Vec3; equivalentStress: number; utilization: number; plasticStrain: number }[];
}

export interface FeBoltResult {
  id: string;
  tension: number;
  shear: number;
  shearForce: Vec3;
  yielding: boolean;
  plasticElongation: number;
  bearing: { plate: string; force: number; capacity: number; utilization: number }[];
}

export interface FeEndResult { id: string; displacement: Vec3; rotation: Vec3; reactionForce: Vec3; reactionMoment: Vec3 }

export interface FeAnalysis {
  loadFactor: number;
  stop: FeStop;
  failure: string | null;
  /** Where the model lost its stiffness, when that is why it stopped: the plate (null for a bolt or a member end), the point and the motion that was free. */
  gaveWay?: { plate: string | null; at: Vec3; motion: 'ux' | 'uy' | 'uz' | 'rx' | 'ry' | 'rz' | 'p' } | null;
  steps: { loadFactor: number; iterations: number; stiffness: number; positiveDefinite: boolean; residual?: number }[];
  plates: FePlateResult[];
  welds: FeWeldResult[];
  bolts: FeBoltResult[];
  ends: FeEndResult[];
  foundations: { plate: string; maxPressure: number; force: number; bearingArea: number }[];
  block?: FeBlockResult | null;
  history: { loadFactor: number; ends: number[][] }[];
  size: { nodes: number; elements: number; equations: number };
  /** The forces on the connection as a whole: applied, given back by the supports and the ground, and what is left over over the largest. */
  balance?: FeBalance;
  /** The deviation the plates started with (GMNIA). */
  imperfection?: FeImperfectionResult | null;
}

export type FeCheckKind = 'plateStrain' | 'weldStress' | 'weldStrain' | 'weldNormal' | 'boltTension' | 'boltShear' | 'boltTensionWithShear' | 'bearing' | 'boltTearOut' | 'concreteCrushing'
  | 'slip' | 'anchorBreakout' | 'anchorPullout' | 'anchorSideBlowout' | 'anchorShearBreakout' | 'anchorPryout' | 'anchorInteraction' | 'anchorFriction'
  | 'boltSpacing' | 'boltEdge' | 'boltEdgeMax' | 'boltSpacingMax' | 'weldSizeMin' | 'weldSizeMax' | 'boltRoot';

/** The checks that are rules of detailing: reported apart, never the joint's utilization. */
export const DETAILING_KINDS: readonly FeCheckKind[] = ['boltSpacing', 'boltEdge', 'boltEdgeMax', 'boltSpacingMax', 'weldSizeMin', 'weldSizeMax', 'boltRoot'];
export const isDetailing = (kind: FeCheckKind) => DETAILING_KINDS.includes(kind);
export interface FeCheck {
  part: string;
  kind: FeCheckKind;
  demand: number;
  capacity: number;
  ratio: number;
  /** False for a level that is reported and is not a limit: a weld's stress, which stays at the strength once it yields. */
  decides: boolean;
}

export interface FeCaseResult {
  id: string;
  analysis: FeAnalysis;
  checks: FeCheck[];
  utilization: number;
  passes: boolean;
  /** Whether every rule of detailing holds; apart from `passes`, which is about strength. */
  detailingPasses: boolean;
  /** The multiple of the combination's forces at which the joint reaches a limit; not reached when it carried `factor` times them, the most looked for. */
  limit?: { factor: number; reached: boolean; lost?: boolean } | null;
  unbalancedForce: Vec3;
  unbalancedMoment: Vec3;
}

export interface FeJointResult { geometry: FeJointGeometry; cases: FeCaseResult[] }

/** A mode of buckling: the multiple of the combination's forces at which it starts, and its shape on the nodes of each plate of the analysis, the largest translation one. */
export interface FeBucklingMode { factor: number; plates: Vec3[][] }
export interface FeCaseBuckling { id: string; analysis: FeAnalysis; modes: FeBucklingMode[] }
export interface FeBuckling { geometry: FeJointGeometry; cases: FeCaseBuckling[] }

export interface FeBalance {
  appliedForce: Vec3; appliedMoment: Vec3; reactionForce: Vec3; reactionMoment: Vec3;
  forceError: number; momentError: number;
  /** The largest turn of a member end, rad: with GMNA the moments balance to its order. */
  turn: number;
  passes: boolean;
}

export interface FeImperfectionResult { mode: number; factor: number; amplitude: number; plate: string }

/** A quantity on one mesh and the mesh's size, (area / elements)^½. */
export interface FeGridValue { size: number; value: number }
export interface FeGridStudyInput { grids: FeGridValue[]; formalOrder?: number | null; safetyFactor?: number; limit?: number }
export type FeGridRegime = 'converging' | 'oscillating' | 'diverging' | 'insensitive';
export type FeGridVerdict = 'verified' | 'uncorroborated' | 'coarse' | 'bounded' | 'rejected' | 'insensitive';
export interface FeOrderCheck { order: number | null; deviation: number | null; consistent: boolean }
export interface FeGridConvergence {
  regime: FeGridRegime; verdict: FeGridVerdict;
  r21: number; r32: number; ratio: number | null; criticalRatio: number;
  order: number | null; extrapolated: number | null; change: number | null;
  gciFine: number | null; gciCoarse: number | null; smallRatio: boolean;
  formal: FeOrderCheck | null; fourth: FeOrderCheck | null;
  value: number; spread: number | null;
}
