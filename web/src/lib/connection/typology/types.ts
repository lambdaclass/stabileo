/**
 * The typologies of a steel joint: what each one is made of and what its design returns. A
 * typology composes the clause modules of `lib/connection/` (bolts J.3, welds J.2, connecting
 * elements J.4, the column under flange forces J.10, the base plate J.8–J.9, prying) and never
 * restates a clause itself.
 *
 * Units inside: mm, MPa, kN, kN·m. The parts it draws are in metres, in global coordinates.
 */
import type { BoltGrade, JointCodeId } from '../provisions';

export type Typology = 'basePinned' | 'baseFixed' | 'endPlate' | 'shearTab' | 'splice' | 'gusset' | 'knee' | 'apex';
export const TYPOLOGIES: readonly Typology[] = ['basePinned', 'baseFixed', 'endPlate', 'shearTab', 'splice', 'gusset', 'knee', 'apex'];

export type V3 = { x: number; y: number; z: number };

export interface JointSection { name: string; d: number; bf: number; tf: number; tw: number; r?: number; A: number; Fy: number; Fu: number; /** The catalogue's shape: I, H, U, L, RHS, CHS… */ shape?: string }

/** What a member brings to the joint in one combination: axial (+ tension) and shear, kN, and its strong-axis moment as a vector on the joint, kN·m; `force` and `moment`, the whole of what the joint does to it, in upright axes: over every member, the reaction. */
export interface JointActions { N: number; V: number; M: V3; force?: V3; moment?: V3 }

export interface JointMember {
  id: number;
  kind: 'column' | 'beam' | 'brace';
  /** Unit vector from the joint along the member. */
  dir: V3;
  /** Angle above the horizontal, degrees (0 for a beam, 90 for a column rising from the joint). */
  inclination: number;
  section: JointSection | null;
  /** Its end forces at the joint, envelope magnitudes: axial (+ tension), shear, strong-axis moment. */
  N: number; V: number; M: number;
  /** Its weak-axis end moment at the joint, envelope magnitude, kN·m. */
  Mw?: number;
  /** The same by combination, in one order for every member of the joint. */
  actions?: JointActions[];
  /** Unit vector along its section's depth. */
  depth?: V3;
  /** A moment release at this end. */
  released: boolean;
}

export interface TypologyContext {
  nodeId: number;
  /** The joint, m. */
  origin: V3;
  members: JointMember[];
  /** The support at the node, when it is a column base. */
  support: 'fixed' | 'pinned' | null;
  /** Concrete under a base, MPa. */
  concreteFc?: number;
  /** The steel code; CIRSOC 301 when absent. */
  code?: JointCodeId;
  /** The model is a plane one, read here standing: its parts go back to the plane it is kept in (`laid`). */
  flat?: boolean;
}

export interface TypologyParams {
  plateT: number;
  boltD: number;
  boltGrade: BoltGrade;
  /** Bolt rows (and columns where the typology has two). */
  rows: number;
  weldLeg: number;
  stiffeners?: boolean;
  /** Base plate plan, mm, and anchors. */
  plateN?: number; plateB?: number; anchorD?: number; anchors?: number;
  /** Anchors in the concrete, mm: their depth, the side of the square plate under the nut (absent, the nut alone) and, when known, the distance from them to the edge of the concrete. */
  anchorEmbed?: number; anchorHead?: number; anchorEdge?: number;
}

export interface TypologyCheck { key: string; labelKey: string; demand: number; capacity: number; unit: string; ratio: number }

/** A box: centre, two in-plane unit axes and the size along u, v and their normal, metres. */
export interface Part { kind: 'plate' | 'bolt' | 'weld' | 'stiffener' | 'anchor'; center: V3; u: V3; v: V3; size: [number, number, number] }

export type TypologyState = 'designed' | 'exceeded' | 'unresolved';

export interface TypologyDesign {
  kind: Typology;
  params: TypologyParams;
  checks: TypologyCheck[];
  parts: Part[];
  state: TypologyState;
  /** Why it cannot be resolved here, a locale key. */
  unresolvedKey?: string;
  /** The moment it was left unresolved for: the member that brings it and its value, kN·m. */
  unresolvedMoment?: { member: number; value: number };
  /** The member the connection is detailed for (the beam, the brace, the column at a base). */
  mainId?: number;
  /** What the design assumed for want of data, locale keys. */
  assumptions?: string[];
  /** The values those texts name, mm. */
  assumptionValues?: Record<string, number>;
}
