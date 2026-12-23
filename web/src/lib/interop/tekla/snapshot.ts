import type { Vec3 } from '../exchange';

export const TEKLA_SCHEMA = 'stabileo.tekla';
export const TEKLA_CHANGES_SCHEMA = 'stabileo.tekla-changes';

/**
 * A Tekla Structures model as the Stabileo bridge reads it through the Open API
 * (`connect/Stabileo.Connect.Tekla`): SI units (m, kN, kN/m, kN/m², MPa, kN/m³), the model's
 * global axes (Z up), parts by GUID. The physical model always; Tekla's own analysis model, when
 * the user made one, for the nodes, end conditions and supports it states.
 */
export interface TeklaSnapshot {
  schema: typeof TEKLA_SCHEMA;
  version: 1;
  tekla: string;
  model: { name: string; path: string };
  parts: TeklaPart[];
  plates: Array<{ id: string; profile: string; material: string; outline: Vec3[]; thickness: number }>;
  materials: TeklaMaterial[];
  analysis?: TeklaAnalysis;
  loadGroups: Array<{ id: string; name: string; type: string }>;
  loads: TeklaLoad[];
}

/** `PROFILE_TYPE` report property: I, L, U, C, T, Z, B (plate or solid rectangle), RO (round bar), RU (pipe), M (tube). */
export type TeklaProfileType = 'I' | 'L' | 'U' | 'C' | 'T' | 'Z' | 'B' | 'RO' | 'RU' | 'M' | string;

export interface TeklaPart {
  id: string;
  kind: 'beam' | 'column' | 'polybeam' | 'panel' | 'footing' | 'other';
  name: string;
  profile: string;
  material: string;
  /** `MATERIAL_TYPE` report property: STEEL, CONCRETE, TIMBER, MISC. */
  materialType: string;
  /** The ends of `GetCenterLine(false)`: the profile's centre, positions and end offsets applied. */
  start: Vec3;
  end: Vec3;
  /** The part's coordinate system's y: the direction the profile's height points. */
  axisY: Vec3;
  profileType?: TeklaProfileType;
  /** Report properties of the profile, SI: m, m², m⁴. */
  props?: { a?: number; iy?: number; iz?: number; j?: number; h?: number; b?: number; tw?: number; tf?: number; t?: number; d?: number };
}

export interface TeklaMaterial {
  name: string;
  type: string;
  e?: number;
  nu?: number;
  density?: number;
  alpha?: number;
}

/** Per dof, X Y Z translation and X Y Z rotation in the member's own axes. */
export type TeklaDof = 'fixed' | 'free' | 'spring' | 'partial';

export interface TeklaEnd {
  dofs: [TeklaDof, TeklaDof, TeklaDof, TeklaDof, TeklaDof, TeklaDof];
  springs: [number, number, number, number, number, number];
  /** The end is a support (the node is restrained), not a joint to other members. */
  support: boolean;
}

export interface TeklaAnalysis {
  name: string;
  nodes: Array<{ id: string; at: Vec3 }>;
  /** Each analysis bar of a part, through its nodes in order. */
  members: Array<{ part: string; nodes: string[]; start: TeklaEnd; end: TeklaEnd }>;
  combinations: Array<{ id: string; name: string; factors: Array<{ group: string; factor: number }> }>;
}

export interface TeklaLoad {
  id: string;
  group: string;
  kind: 'point' | 'line' | 'area' | 'uniform';
  /** The part it is attached to, if any. */
  part?: string;
  points: Vec3[];
  /** Global: kN (point), kN/m (line), kN/m² (area, uniform). */
  forces: Vec3[];
  moments: Vec3[];
}

/** What Stabileo asks Tekla to change, each part by GUID: its profile, and its end forces for connections. */
export interface TeklaChanges {
  schema: typeof TEKLA_CHANGES_SCHEMA;
  version: 1;
  parts: Array<{
    id: string;
    profile?: string;
    /** The values for the End conditions UDAs (shear1/2, axial1/2, moment1/2): kN and kN·m, magnitudes of the governing combination. */
    endForces?: { shear: [number, number]; axial: [number, number]; moment: [number, number]; combination: string };
  }>;
}
