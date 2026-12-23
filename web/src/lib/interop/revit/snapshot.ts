import type { Vec3 } from '../exchange';

export const REVIT_SCHEMA = 'stabileo.revit';
export const REVIT_CHANGES_SCHEMA = 'stabileo.revit-changes';

/**
 * Revit's analytical model as the Stabileo add-in reads it (`connect/Stabileo.Connect.Revit`):
 * SI units (m, kN, kN/m, kN/m², MPa, kN/m³), Revit's project axes (X east, Y north, Z up), ids
 * are element UniqueIds. Read by `read.ts`; the add-in only extracts, it decides nothing.
 */
export interface RevitSnapshot {
  schema: typeof REVIT_SCHEMA;
  version: 1;
  revit: string;
  document: { title: string; path: string };
  nodes: Array<{ id: string; at: Vec3 }>;
  members: RevitMember[];
  panels: RevitPanel[];
  sections: RevitSection[];
  materials: RevitMaterial[];
  supports: RevitSupport[];
  loadCases: Array<{ id: string; name: string; number: number; nature: string; category: RevitCaseCategory }>;
  loads: RevitLoad[];
  combinations: Array<{ id: string; name: string; factors: Array<{ of: string; factor: number }> }>;
}

/** The built-in subcategory of Structural Load Cases a case belongs to, language-free. */
export type RevitCaseCategory = 'dead' | 'live' | 'roofLive' | 'snow' | 'wind' | 'seismic' | 'temperature' | 'accidental' | 'other';

export type RevitRole = 'beam' | 'column' | 'brace' | 'girder' | 'member' | 'other';

/** Per end, Fx Fy Fz Mx My Mz in the member's own axes: true where released. */
export type RevitRelease = [boolean, boolean, boolean, boolean, boolean, boolean];

export interface RevitMember {
  id: string;
  role: RevitRole;
  start: Vec3;
  end: Vec3;
  /** Not a straight line: Stabileo takes its chord. */
  curved?: boolean;
  /** `AnalyticalElement.GetTransform()`'s basis: x along the member, z the section's depth. */
  ey: Vec3;
  ez: Vec3;
  /** Radians, as `CrossSectionRotation` reads; already in `ey`/`ez`. */
  rotation: number;
  section: string;
  material: string;
  releaseStart: RevitRelease;
  releaseEnd: RevitRelease;
  /** The physical element the member is associated with. */
  physical?: { id: string; family: string; type: string };
}

export interface RevitPanel {
  id: string;
  role: 'floor' | 'wall' | 'panel';
  outline: Vec3[];
  openings: Vec3[][];
  thickness: number;
  material: string;
}

export interface RevitSection {
  /** The family type's UniqueId. */
  id: string;
  family: string;
  type: string;
  /** `SectionNameKey`, the name meant for exchange (W12X26, IPE300). */
  key?: string;
  /** `StructuralSectionShape`, e.g. IWideFlange, RectangleHSS, PipeStandard, RectangleParameterized. */
  shape?: string;
  a?: number;
  /** Strong axis. */
  iy?: number;
  iz?: number;
  j?: number;
  b?: number;
  h?: number;
  tw?: number;
  tf?: number;
  t?: number;
  d?: number;
}

export interface RevitMaterial {
  id: string;
  name: string;
  /** `StructuralAssetClass`: Steel, Concrete, Wood, Basic, Generic, Plastic, Gas, Liquid. */
  class: string;
  e?: number;
  nu?: number;
  density?: number;
  fy?: number;
  fu?: number;
  fc?: number;
  alpha?: number;
}

export type RevitDof = 'fixed' | 'released' | 'spring';

export interface RevitSupport {
  id: string;
  kind: 'point' | 'line' | 'area';
  host?: string;
  at?: Vec3;
  line?: [Vec3, Vec3];
  /** X Y Z translation, X Y Z rotation. */
  dofs: [RevitDof, RevitDof, RevitDof, RevitDof, RevitDof, RevitDof];
  /** kN/m and kN·m/rad (point), kN/m² (line), kN/m³ (area) where a dof is a spring. */
  springs: [number, number, number, number, number, number];
  orient: 'project' | 'host';
}

export interface RevitLoad {
  id: string;
  case: string;
  kind: 'point' | 'line' | 'area';
  host?: string;
  orient: 'project' | 'workplane' | 'host';
  /** The work plane's axes, when oriented to it. */
  plane?: { ex: Vec3; ey: Vec3; ez: Vec3 };
  /** Point: one; line: start and end; area: the reference points. */
  points: Vec3[];
  /** kN (point), kN/m (line), kN/m² (area), one per point. */
  forces: Vec3[];
  moments: Vec3[];
  projected?: boolean;
  /** Area loads: the outline. */
  outline?: Vec3[];
}

/**
 * What Stabileo asks the add-in to change, each by the analytical member's UniqueId: a section
 * from a loaded family type, and the end forces Revit keeps for connection design.
 */
export interface RevitChanges {
  schema: typeof REVIT_CHANGES_SCHEMA;
  version: 1;
  members: Array<{
    id: string;
    section?: { name: string; catalogue?: string; family?: string };
    /** End actions on the member, in its own axes: kN and kN·m. */
    forces?: { start: { f: Vec3; m: Vec3 }; end: { f: Vec3; m: Vec3 }; combination: string };
  }>;
}
