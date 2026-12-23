/**
 * The model every reader produces and every writer consumes: SI units (m, kN, MPa, kN/m³),
 * right-handed global axes with Z up, members oriented by Stabileo's rule
 * (`engine/local-axes-3d.ts`) turned by `roll`. Ids are the source program's, as text.
 */

export const EXCHANGE_SCHEMA = 'stabileo.exchange';
export const EXCHANGE_VERSION = 1;

export type Vec3 = [number, number, number];
export type Dof = 'tx' | 'ty' | 'tz' | 'rx' | 'ry' | 'rz';
export const DOFS: readonly Dof[] = ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'];

export type MaterialKind = 'steel' | 'concrete' | 'timber' | 'aluminium' | 'masonry' | 'other';

export interface XMaterial {
  id: string;
  name: string;
  kind: MaterialKind;
  e: number;
  nu: number;
  rho: number;
  fy?: number;
  fu?: number;
  fc?: number;
  alpha?: number;
}

export type XShape = 'I' | 'H' | 'U' | 'L' | 'T' | 'RHS' | 'CHS' | 'rect' | 'circle' | 'generic';

export interface XSection {
  id: string;
  name: string;
  /** The name in Stabileo's catalogue, when the section is one of it. */
  catalogue?: string;
  shape?: XShape;
  a: number;
  /** About local y: the strong axis of a beam drawn upright. */
  iy: number;
  iz: number;
  j?: number;
  b?: number;
  h?: number;
  tw?: number;
  tf?: number;
  t?: number;
  /** Shear areas paired with `iy` and `iz`, m²: the member deforms in shear (Timoshenko). Absent: it does not. */
  asy?: number;
  asz?: number;
  /** Two catalogue profiles built up, `arrangement` as `engine/generators/built-up-section.ts` names it; gap in metres. */
  composition?: { profile: string; arrangement: string; gap: number };
}

export interface XRelease { t?: boolean; my?: boolean; mz?: boolean }

export interface XMember {
  id: string;
  name?: string;
  i: string;
  j: string;
  section: string;
  material: string;
  kind: 'frame' | 'truss';
  /** Degrees about local x from Stabileo's default axes. */
  roll?: number;
  releaseI?: XRelease;
  releaseJ?: XRelease;
  behaviour?: 'tension' | 'compression';
  /** Rigid ends: where the member's ends sit from its nodes, global or along its own axes. */
  offset?: { frame: 'global' | 'local'; i?: Vec3; j?: Vec3 };
}

export interface XShell {
  id: string;
  nodes: string[];
  material: string;
  thickness: number;
}

export interface XSupport {
  node: string;
  fixed: Record<Dof, boolean>;
  springs?: Partial<Record<Dof, number>>;
}

export interface XNode { id: string; x: number; y: number; z: number; name?: string }

export type XCaseType = 'D' | 'L' | 'Lr' | 'S' | 'W' | 'E' | 'T' | 'R' | 'other';

export interface XLoadCase {
  id: string;
  name: string;
  type: XCaseType;
  selfWeight?: { axis: 'X' | 'Y' | 'Z'; factor: number; members?: string[] };
}

export type MemberLoadFrame = 'local' | 'global' | 'projected';

export type XLoad =
  | { kind: 'nodal'; case: string; node: string; f: Vec3; m: Vec3 }
  | { kind: 'memberLine'; case: string; member: string; frame: MemberLoadFrame; q1: Vec3; q2: Vec3; a?: number; b?: number }
  | { kind: 'memberPoint'; case: string; member: string; frame: 'local' | 'global'; p: Vec3; m?: Vec3; a: number }
  | { kind: 'memberTemperature'; case: string; member: string; dt: number; dtz?: number; dty?: number }
  | { kind: 'shellPressure'; case: string; shell: string; frame: 'local' | 'global' | 'projected'; q: number; dir?: Vec3 }
  /**
   * A load over a floor's area, kN/m² in global axes, carried to the members that frame the
   * outline: Stabileo keeps it as a floor load definition (`model/loads/floor-definitions.ts`).
   */
  | { kind: 'area'; case: string; outline: Vec3[]; f: Vec3; distribution?: 'twoWay' | 'oneWay' };

/** A rigid floor: its nodes keep their relative positions in plan, and move freely out of it. */
export interface XDiaphragm { id: string; nodes: string[] }

/** What the source counts as mass: the members' and shells' own weight when `elements`, and each case's loads times its factor. */
export interface XMass { elements: boolean; cases: Array<{ case: string; factor: number }> }

export interface XLevel { name: string; z: number }

export interface XCombination {
  id: string;
  name: string;
  factors: Array<{ case: string; factor: number }>;
}

export interface ExchangeModel {
  schema: typeof EXCHANGE_SCHEMA;
  version: typeof EXCHANGE_VERSION;
  name: string;
  /** `supports: 'absent'`: the source has no supports to give (a detailing model), so none it lacks are differences. */
  source?: { format: string; file?: string; units?: string; upAxis?: 'Y' | 'Z'; supports?: 'absent' };
  nodes: XNode[];
  materials: XMaterial[];
  sections: XSection[];
  members: XMember[];
  shells: XShell[];
  supports: XSupport[];
  loadCases: XLoadCase[];
  loads: XLoad[];
  combinations: XCombination[];
  /**
   * How the source solved its combinations: each as one load case (`solveEach`, needed for
   * second order or members that work one way only), or as the sum of the cases' results.
   */
  analysis?: { pdelta?: boolean; combinations?: 'solveEach' | 'superpose' };
  diaphragms?: XDiaphragm[];
  mass?: XMass;
  /** The source's stories, bottom to top. */
  levels?: XLevel[];
}

export function emptyExchange(name: string): ExchangeModel {
  return {
    schema: EXCHANGE_SCHEMA, version: EXCHANGE_VERSION, name,
    nodes: [], materials: [], sections: [], members: [], shells: [], supports: [],
    loadCases: [], loads: [], combinations: [],
  };
}

export const ALL_FIXED: Record<Dof, boolean> = { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true };
export const PINNED: Record<Dof, boolean> = { tx: true, ty: true, tz: true, rx: false, ry: false, rz: false };
